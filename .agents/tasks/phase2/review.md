# Phase 2 web frontend: auth hardening, role dashboards, course player, live class

This change delivers the complete Phase 2 web layer for the adaptive learning platform. It introduces cookie-only authentication (replacing a prior Bearer-token approach), forgot/reset-password flows, four role-specific dashboards, a course player with adaptive quiz, a Jitsi-embedded live class page, and Playwright E2E tests covering all of these. The implementation is a full replacement of placeholder screen files with real, API-wired components structured around TanStack Query and React Router. The coder reports zero TypeScript errors, zero lint warnings, a successful Vite build, and 20/20 backend tests passing; E2E tests are syntactically valid but could not execute without a running dev server.

**Watch for:** A legacy `src/api.ts` file remains in the bundle with `localStorage` token storage and `Authorization` header injection — the FEAT-002 requirement is met in `lib/api.ts` and `lib/auth.ts`, but this dead file is never deleted (confirmed). The TutorDashboard fetches the full class list and filters client-side rather than using a server-side filtered endpoint (confirmed). The `/reset-password` route is behind `PublicRoute`, which blocks authenticated users from following a reset link while logged in (confirmed). There is no E2E test for the LiveClassPage (confirmed).

**Verdict**: NEEDS_CHANGES

---

## High-level view

The auth transport is correctly implemented in `lib/api.ts` (cookie-only, `credentials:'include'`, no token reads) and `lib/auth.ts` (sessionStorage for user object, no token storage). `useAuth.tsx` initializes solely from `getStoredUser()`. All three files satisfy FEAT-002 as written. The problem is `src/api.ts`, a 370-line file that was not part of the new structure but was never removed. It calls `localStorage.getItem("al-token")` and injects an `Authorization: Bearer` header on every request. The `screens/` directory imports it. Neither `screens/` nor `router.tsx` are imported from `main.tsx` or `App.tsx`, so they are dead code today — but the file is in the TypeScript compilation unit and gets included in the type-checked project. If any future import accidentally reaches `src/api.ts`, the token-based path is live.

The forgot-password and reset-password pages exist, are routed, and POST to the correct backend endpoints. One behavioral gap: `/reset-password` is wrapped in `PublicRoute`, which redirects authenticated users to `/dashboard`. A parent or student who receives a reset link while still logged in with an expired session stored in sessionStorage will be bounced before they can use it. The fix is to make `/reset-password` a plain (not public, not protected) route.

The dashboard router correctly switches on `user.role` and renders the matching dashboard. StudentDashboard hits `/api/v1/classes`, `/api/v1/progress`, and `/api/v1/feed` with no hardcoded data. ParentDashboard fetches `/api/v1/parents/students` and POSTs to `/api/v1/parents/sneak_peek/sessions/:id`. AdminDashboard covers all four required tabs with the correct endpoints. The TutorDashboard hits `/api/v1/classes` but filters the full list client-side rather than passing a tutor filter to the backend — this works at small scale but transfers unnecessary data and may expose class records the tutor shouldn't see.

CoursePlayerPage fetches modules and lessons via sidebar hooks, retrieves the signed video URL from `GET /api/v1/lessons/:id/video`, and drives adaptive quiz through `POST /api/v1/adaptive/next` followed by `POST /api/v1/progress`. The HTML5 `<video>` element is rendered by `VideoPlayer`. LiveClassPage fetches a JWT from `GET /api/v1/live/sessions/:id/token`, loads the Jitsi IFrame API from `meet.jit.si`, and passes the token at initialization. The end-session button is conditionally rendered for TUTOR and ADMIN roles only.

E2E coverage addresses auth flows, all four role dashboards, and the course player. The LiveClassPage has no E2E test, so the Jitsi initialization path, the attendance fetch, and the end-session button are untested.

---

<details>
<summary>Issues (5)</summary>

1. **Legacy `src/api.ts` with token-based auth** — `src/api.ts` reads `localStorage("al-token")` and injects `Authorization: Bearer` on every request. The file is not imported by any page today, but it ships in the TypeScript project and is one accidental import away from re-enabling the insecure path. Delete it and the matching `src/router.tsx` dead file.

2. **TutorDashboard fetches all classes, filters client-side** — `TutorDashboard` calls `GET /api/v1/classes` without any filter parameter and then filters by `assignedTutorId` in the browser. If the backend supports a query param (e.g., `?tutorId=`), use it; otherwise the backend should expose a filtered endpoint. The current approach sends all class records to every tutor.

3. **`/reset-password` behind `PublicRoute` blocks email link use** — `PublicRoute` redirects authenticated users to `/dashboard`. A user who opens their reset-link email while still signed in cannot complete the password reset. Remove the `PublicRoute` wrapper on `/reset-password` (and optionally `/forgot-password`) — these pages should be accessible regardless of auth state.

4. **No E2E test for LiveClassPage** — The Jitsi initialization, attendance list render, and end-session button visibility are not covered by any E2E spec. Add a `live-class.spec.ts` with a mocked token endpoint and Jitsi API stub.

5. **`smoke.spec.ts` uses `localStorage.getItem("al-token")` and hash routing** — The old smoke tests read a Bearer token from localStorage and navigate via `/#/path` hash routes. These are incompatible with the new cookie-auth and browser-history router. They will fail in any CI environment that runs all Playwright specs. Either remove `smoke.spec.ts` or rewrite it using the new auth pattern.

</details>

---

<details>
<summary>Details</summary>

### Dead `src/api.ts` with token-based auth in the same project

`src/api.ts` (370 lines) defines `getToken()` / `setToken()` reading and writing `localStorage.getItem("al-token")`, and the `request()` function injects `Authorization: Bearer ${token}` on every fetch. This file is imported by all ten files under `src/screens/` — `Authoring.tsx`, `AdminConsole.tsx`, `CoursePlayer.tsx`, `Dashboard.tsx`, `Grading.tsx`, `Inbox.tsx`, `LiveClass.tsx`, `ParentPortal.tsx`, `Feed.tsx`, and `Router.tsx`. None of those screens are imported from `App.tsx` or `main.tsx`, so they are unreachable at runtime today.

The concern is not that the insecure path is active — it isn't. The concern is that the file exists in the TypeScript compilation scope, TypeScript type-checks it, and the build includes it in the dependency graph. If any new feature accidentally imports from `../api` instead of `../lib/api`, the token path is live. FEAT-002 explicitly requires that `src/lib/api.ts` use ONLY `credentials:'include'` with no Authorization header injection from JS. The presence of `src/api.ts` creates an ongoing maintenance hazard that contradicts that requirement. The fix is to delete `src/api.ts`, `src/router.tsx`, and the entire `src/screens/` directory.

### `/reset-password` blocked for authenticated users

```tsx
<Route
  path="/reset-password"
  element={
    <PublicRoute>
      <ResetPasswordPage />
    </PublicRoute>
  }
/>
```

`PublicRoute` checks `isAuthenticated` (which is true whenever sessionStorage has a `currentUser` entry) and redirects to `/dashboard`. A user whose session hasn't expired in sessionStorage — but whose password needs to be reset — cannot reach the page from their email link. The correct behavior for a password-reset flow is to allow the page unconditionally; authentication state is irrelevant when the user is acting on a one-time token from email. The same applies to `/forgot-password`, though the impact there is lower because that page doesn't require the token from the email.

### TutorDashboard class filtering

`TutorDashboard` calls `GET /api/v1/classes` with no filter and then runs:

```ts
const myClasses = allClasses.data?.filter((cls) => {
  if (cls.classArm) return cls.classArm.assignedTutorId === user?.id;
  if (cls.arms) return cls.arms.some((a) => a.assignedTutorId === user?.id);
  return false;
});
```

This sends the complete class roster to the browser for every tutor. If the backend supports a `?tutorId=` or similar query parameter, it should be used here. If it does not, the backend endpoint should be updated to accept it. Client-side filtering on data the tutor shouldn't necessarily see in full is a data exposure issue, not just a performance concern.

### `smoke.spec.ts` incompatibility with new auth and routing

`smoke.spec.ts` navigates to `/#/path` hash routes and reads a Bearer token from localStorage:

```ts
const token = localStorage.getItem("al-token");
const res = await fetch("/api/v1/courses", { headers: { Authorization: `Bearer ${token}` } });
```

The new app uses browser-history routing (no hash) and HttpOnly cookie auth. These tests will fail on any CI run that includes all Playwright specs. If they are intentionally preserved as legacy integration tests targeting a separate environment, they need to be isolated with a separate config or tagged. Otherwise, delete them.

### Live class E2E gap

`auth.spec.ts`, `dashboard.spec.ts`, and `course-player.spec.ts` cover their respective flows with mocked API responses. There is no equivalent for `LiveClassPage`. The Jitsi initialization code (CDN script load, `window.JitsiMeetExternalAPI` constructor call), the attendance list render, and the conditional end-session button for TUTOR/ADMIN are all untested.

</details>

---

<details>
<summary>File map</summary>

| File | Change |
|---|---|
| `src/lib/api.ts` | New cookie-only fetch client |
| `src/lib/auth.ts` | New sessionStorage-based auth utilities |
| `src/hooks/useAuth.tsx` | New auth context initialized from sessionStorage only |
| `src/App.tsx` | Full route table: public, protected, admin-only |
| `src/pages/auth/ForgotPasswordPage.tsx` | New — POST `/api/v1/auth/password-reset/request` |
| `src/pages/auth/ResetPasswordPage.tsx` | New — POST `/api/v1/auth/password-reset/confirm` |
| `src/pages/auth/LoginPage.tsx` | New login form with 2FA redirect |
| `src/pages/auth/TwoFactorPage.tsx` | New TOTP verification form |
| `src/pages/auth/RegisterPage.tsx` | New admin-only user creation form |
| `src/pages/dashboard/index.tsx` | Role-based dashboard router |
| `src/pages/dashboard/StudentDashboard.tsx` | Fetches classes, progress, feed |
| `src/pages/dashboard/TutorDashboard.tsx` | Fetches all classes (client-filtered), submissions, billing |
| `src/pages/dashboard/ParentDashboard.tsx` | Fetches linked students, sneak-peek modal |
| `src/pages/dashboard/AdminDashboard.tsx` | 4-tab admin UI with users, classes, audit, work logs |
| `src/pages/courses/CoursePlayerPage.tsx` | Lesson sidebar, video player, adaptive quiz |
| `src/pages/live/LiveClassPage.tsx` | Jitsi embed, attendance list, end-session button |
| `src/components/courses/LessonSidebar.tsx` | Collapsible module/lesson sidebar |
| `src/components/courses/VideoPlayer.tsx` | HTML5 video or placeholder |
| `src/components/live/ChatPlaceholder.tsx` | Local-state chat stub |
| `src/hooks/useCourseData.ts` | Course module and lesson detail hooks |
| `src/hooks/useLiveData.ts` | Live session and attendance hooks |
| `src/hooks/useApi.ts` | TanStack Query wrapper for `lib/api` |
| `src/api.ts` | **Dead file** — legacy token-based client, should be deleted |
| `src/router.tsx` | **Dead file** — legacy hash router, should be deleted |
| `src/screens/*.tsx` (10 files) | **Dead files** — import `src/api.ts`, not reachable from App |
| `e2e/auth.spec.ts` | Auth flow E2E tests |
| `e2e/dashboard.spec.ts` | Role dashboard E2E tests |
| `e2e/course-player.spec.ts` | Course player E2E tests |
| `e2e/smoke.spec.ts` | **Incompatible** — uses hash routing and localStorage token |

Full diff range: `19a3975..HEAD -- apps/web`
</details>
