# Phase 2 web frontend — auth hardening, role dashboards, course player, live class

This change delivers the Phase 2 web frontend for the adaptive learning platform: HttpOnly-cookie auth transport replacing the original localStorage token approach, forgot/reset password pages, four role-specific dashboards, a course player with adaptive quiz, and a Jitsi-embedded live class page. The new code lives in `apps/web/src/pages/`, `hooks/`, and `components/`; an older parallel `src/screens/` tree and a legacy `src/api.ts` with bearer-token logic remain in the repo but are not wired into the router. The build, typecheck, and lint passes all report clean; E2E tests could not execute in the CI environment and are unverified at runtime.

**Watch for:** (1) The legacy `src/api.ts` with `localStorage` token reads and `Authorization` header injection still ships in the bundle — it's not routed, but the code is present and callable. (2) `smoke.spec.ts` from Phase 1 reads `localStorage.getItem("al-token")` directly inside a test `page.evaluate`, inconsistent with the cookie-only model. (3) TutorDashboard fetches the full class list and filters client-side rather than querying a server-filtered endpoint. (4) Playwright E2E tests are known non-running; there is no mock-server or component-test fallback that actually executes.

**Verdict**: NEEDS_CHANGES

---

## High-level view

The auth transport switch is clean where it matters: `lib/api.ts` sends only `credentials:'include'`, `lib/auth.ts` stores no tokens, and `useAuth.tsx` initialises exclusively from `sessionStorage` user. The forgot/reset password pages POST to the correct backend endpoints and are routed as public routes in `App.tsx`.

The role-based dashboard router dispatches correctly on `user.role`. Student, Parent, and Admin dashboards call the specified API endpoints; there are no hardcoded demo values in the new page components. TutorDashboard fetches the full `/api/v1/classes` list rather than a server-filtered one, then narrows it in-browser by matching `assignedTutorId`. The task spec says "fetches `/api/v1/classes` (filtered)", which is ambiguous, but client-side filtering leaks the full class roster to the tutor's browser and misses classes whose shape doesn't include an `arms` or `classArm` property.

The course player gets a signed video URL via `GET /api/v1/lessons/:id/video` and runs the adaptive quiz through `POST /api/v1/adaptive/next` followed by `POST /api/v1/progress`. The live class page dynamically injects the Jitsi External API script from `meet.jit.si`, acquires a JWT from `GET /api/v1/live/sessions/:id/token`, and gates the "End Session" button on `TUTOR` or `ADMIN` role.

A dead `src/api.ts` with bearer-token and `localStorage` logic remains in the bundle alongside the nine `src/screens/` components that import it. None are reachable through the router, but the token-reading code ships in the final JS artifact and creates confusion about the auth model.

The E2E suite exists as syntactically valid TypeScript but is entirely unexecuted. The original `smoke.spec.ts` from Phase 1 reads `localStorage.getItem("al-token")` inside a `page.evaluate`, directly contradicting the cookie-only transport.

---

<details>
<summary>Issues (5)</summary>

1. **Legacy bearer-token code in bundle** — `src/api.ts` exports `getToken`/`setToken` backed by `localStorage` and injects `Authorization: Bearer` headers. It is not routed but it ships. Remove the file (and the nine `src/screens/*.tsx` files that import it) or replace them with equivalents using `lib/api.ts`.

2. **`smoke.spec.ts` reads `localStorage("al-token")`** — The Phase 1 E2E test at `e2e/smoke.spec.ts` calls `localStorage.getItem("al-token")` inside a `page.evaluate` to construct an auth header, directly contradicting the HttpOnly-cookie model. This test needs to be rewritten or deleted; leaving it creates a false impression that the old token path is still expected to work.

3. **TutorDashboard client-side class filtering** — `TutorDashboard` fetches `/api/v1/classes` (the full list) and filters client-side by `assignedTutorId`. A tutor's browser receives every class record in the system. If the backend supports a `?tutorId=` query parameter or a scoped endpoint, that should be used instead. If it does not, a server-side fix is needed before this can be considered correct.

4. **E2E tests unexecuted** — All 16 Playwright tests fail with `ERR_CONNECTION_REFUSED` in the recorded run. The commit message documents this explicitly. The requirement calls for E2E specs covering auth flows, all four role dashboards, and course player. Shipping a known-failing test suite does not satisfy that requirement; a CI step or documented local runbook for running these tests must exist before the feature is considered verified.

5. **`smoke.spec.ts` heading mismatch** — `smoke.spec.ts` expects the page heading `"Hello Samira"` on the student dashboard and navigates to hash routes (`/#/grading`, `/#/admin`), but the new router uses path-based routes (`/dashboard`, `/courses/:id`). The test will never pass against the new app. This needs to be updated or removed.

</details>

<details>
<summary>Details</summary>

### Cookie-only auth transport

The user object in `sessionStorage` is not the access token, so XSS can read the user's role and email but cannot steal the session cookie. This is the right trade-off given the HttpOnly constraint.

### Legacy `src/api.ts` and `src/screens/` tree

`src/api.ts` (370 lines) defines `getToken`/`setToken` backed by `localStorage`, a `request()` function that injects `Authorization: Bearer <token>` headers, and a `login()` function that calls `setToken(result.accessToken)`. Nine screen components (`AdminConsole`, `Authoring`, `CoursePlayer`, `Dashboard`, `Feed`, `Grading`, `Inbox`, `LiveClass`, `ParentPortal`) import from this file. None are referenced in `App.tsx` or `main.tsx`, so they are not reachable at runtime — but they compile and are included in the Vite bundle. Any code that calls `getToken()` from the browser console can read a stored token if one exists from a previous session. The correct fix is to delete the files entirely, not just leave them unreachable. **confirmed** — `src/api.ts:3-14` contains `localStorage` token read/write; all nine screen imports verified by grep.

### Role-based dashboard routing — TutorDashboard class filtering

TutorDashboard queries `/api/v1/classes` and then narrows the response client-side:

```ts
const myClasses = allClasses.data?.filter((cls) => {
  if (cls.classArm) return cls.classArm.assignedTutorId === user?.id;
  if (cls.arms) return cls.arms.some((a) => a.assignedTutorId === user?.id);
  return false;
}) ?? [];
```

A class whose API shape has neither a top-level `classArm` nor an `arms` array will be silently excluded, leaving the tutor's list looking empty when it should not be. The spec says "fetches `/api/v1/classes` (filtered)"; the parenthetical most naturally means a server-filtered response (e.g. `?tutorId=...`), not a client-side pass. **confirmed** — `TutorDashboard.tsx:52-56`.

### CoursePlayerPage adaptive quiz userId

The `QuizSection` passes `userId` from the React auth context to `POST /api/v1/adaptive/next`. If the backend identifies the user from the session cookie, this is redundant; if it doesn't, it creates a gap where a client can pass any userId. **possible** — depends on backend implementation not reviewed here.

### LiveClassPage end-session gate

The end-session button is conditionally rendered based on `user?.role === "TUTOR" || user?.role === "ADMIN"` — this is a UI gate only. The backend must enforce the same role check on `POST /api/v1/live/sessions/:id/end`. **possible** — not verifiable from the frontend diff alone.

### E2E test coverage

The new test files in `e2e/` cover the specified scenarios syntactically: `auth.spec.ts` tests login rendering, invalid-credentials error display, 2FA redirect, forgot-password rendering, and unauthenticated redirect. `dashboard.spec.ts` tests dashboard heading rendering for all four roles using `sessionStorage` injection and mocked API responses. `course-player.spec.ts` tests sidebar module rendering and lesson click.

What is not tested: reset-password form submission, sneak-peek modal flow, adaptive quiz progression, Jitsi embed load, and the end-session flow. These are acceptable gaps for a first E2E pass.

The critical issue is that none of these tests ran. The commit message records all 16 as failing with `ERR_CONNECTION_REFUSED`. A test file that has never executed against the actual app provides no quality signal. The dashboard tests inject a user into `sessionStorage` before navigation — this only works if the app reads `sessionStorage` synchronously on render, which the `useEffect` initialisation in `AuthProvider` does not guarantee; there may be a race where the route guard redirects before the state is set. **likely** — the `useEffect` runs after the first render, so `isLoading` starts `true` and the guard waits; the injection happens before `goto('/dashboard')`, so timing should be fine — but this hasn't been confirmed by an actual run.

`smoke.spec.ts` from Phase 1 uses `localStorage.getItem("al-token")` and hash-based routes, both incompatible with the new app. It should be rewritten or deleted. **confirmed** — `smoke.spec.ts:30-33`.

</details>

---

<details>
<summary>File map</summary>

| File | Change |
|---|---|
| `src/lib/api.ts` | New cookie-only fetch client, no token handling |
| `src/lib/auth.ts` | New auth utilities; sessionStorage user, no token storage |
| `src/hooks/useAuth.tsx` | New auth context; initialises from sessionStorage only |
| `src/pages/auth/ForgotPasswordPage.tsx` | New; POSTs to `/api/v1/auth/password-reset/request` |
| `src/pages/auth/ResetPasswordPage.tsx` | New; reads token+email from URL params, POSTs confirm endpoint |
| `src/pages/auth/LoginPage.tsx` | New login form |
| `src/pages/auth/RegisterPage.tsx` | New registration form (admin-only route) |
| `src/pages/auth/TwoFactorPage.tsx` | New TOTP verification form |
| `src/pages/dashboard/index.tsx` | New role-based dashboard router |
| `src/pages/dashboard/StudentDashboard.tsx` | New; fetches classes, progress, feed |
| `src/pages/dashboard/TutorDashboard.tsx` | New; fetches all classes (client-filtered), submissions, billing stats |
| `src/pages/dashboard/ParentDashboard.tsx` | New; fetches linked students, sneak-peek modal |
| `src/pages/dashboard/AdminDashboard.tsx` | New; 4-tab UI: Users, Classes, Audit Log, Work Logs |
| `src/pages/courses/CoursePlayerPage.tsx` | New; lesson sidebar, HTML5 video, adaptive quiz |
| `src/pages/live/LiveClassPage.tsx` | New; Jitsi IFrame embed, attendance list, end-session gate |
| `src/hooks/useCourseData.ts` | New; `useCourseModules`, `useLessonDetail` |
| `src/hooks/useLiveData.ts` | New; `useLiveSession`, `useLiveAttendance` |
| `src/hooks/useApi.ts` | New TanStack Query wrapper |
| `src/api.ts` | **Pre-existing legacy file** — localStorage token + bearer header; not routed but ships in bundle |
| `src/screens/*.tsx` | **Pre-existing legacy screens** — import from `src/api.ts`; not routed |
| `src/App.tsx` | New router; mounts all Phase 2 pages, removed placeholder dashboard |
| `e2e/auth.spec.ts` | New; 5 auth-flow tests (unexecuted) |
| `e2e/dashboard.spec.ts` | New; 4 role-dashboard tests (unexecuted) |
| `e2e/course-player.spec.ts` | New; 2 course-player tests (unexecuted) |
| `e2e/smoke.spec.ts` | Phase 1 legacy; uses `localStorage` token and hash routes — incompatible with new app |

Full diff: `git diff HEAD~2..HEAD~1 -- apps/web`

</details>
