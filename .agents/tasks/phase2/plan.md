# Implementation Plan: Phase 2 - Backend Completion & Web Frontend

## Overview
This plan implements Phase 2 of the Adaptive Learning Platform, completing backend route implementations and building the React web frontend from scratch.

## Dependencies
- Backend: Express, Zod, Prisma, bcryptjs, jsonwebtoken (existing)
- Web: React, React Router, TanStack Query, Tailwind CSS, Vite (to add)
- Shared types: @al/shared workspace package

---

## FEAT-001: Backend Route Implementations

### 1. User Management Enhancements
**Files:** `packages/backend/src/modules/users/routes.ts`

Add email verification flow:
- `POST /api/v1/auth/verify-email` - Generate verification token, send via Resend (placeholder), store token in DB
- `GET /api/v1/auth/verify-email/:token` - Verify token, mark email as verified

Add password reset flow:
- `POST /api/v1/auth/forgot-password` - Generate reset token, send email
- `POST /api/v1/auth/reset-password` - Validate token, set new password

Add parent-student linking:
- `POST /api/v1/users/:id/link-student` - ADMIN/PARENT can link students
- `DELETE /api/v1/users/:id/unlink-student/:studentId` - Remove link
- `GET /api/v1/users/:id/students` - List linked students

Update `serializeUser` to include `display_name` and `avatar` fields.

**Verify:** `pnpm --filter @al/backend test` passes, `pnpm build` succeeds.

---

### 2. Class Enrollment Endpoints
**Files:** `packages/backend/src/modules/classes/routes.ts`

Add enrollment endpoints:
- `POST /api/v1/classes/:id/enroll` - ADMIN only, create class_enrollments record
- `DELETE /api/v1/classes/:id/enroll/:userId` - ADMIN only, remove enrollment
- `GET /api/v1/classes/:id/students` - TUTOR/ADMIN, list enrolled students with user profile join

**Verify:** `pnpm --filter @al/backend test` passes.

---

### 3. Courses Module CRUD
**Files:** `packages/backend/src/modules/courses/routes.ts`

Add module endpoints:
- `POST /api/v1/modules` - Create module (ADMIN)
- `PUT /api/v1/modules/:id` - Update module (ADMIN)
- `DELETE /api/v1/modules/:id` - Delete module if no lessons (ADMIN)

Add assessment item endpoints:
- `POST /api/v1/items` - Create item (ADMIN)
- `PUT /api/v1/items/:id` - Update item (ADMIN)
- `DELETE /api/v1/items/:id` - Delete item (ADMIN)

Add grading endpoint:
- `PUT /api/v1/submissions/:id/grade` - TUTOR role, set score, feedback, status=GRADED

Add certificate placeholder:
- `GET /api/v1/certificates/:courseId/:userId` - Return 501 NOT_IMPLEMENTED

**Verify:** `pnpm --filter @al/backend test` passes.

---

### 4. Live Sessions Improvements
**Files:** `packages/backend/src/modules/live/routes.ts`

Add session end:
- `POST /api/v1/live/sessions/:id/end` - ADMIN/TUTOR, set ended_at timestamp

Improve sneak-peek validation:
- In `POST /parents/sneak_peek/sessions/:sessionId`, verify parent-student relationship via parent_student_map before allowing access.

**Verify:** `pnpm --filter @al/backend test` passes.

---

### 5. News Module Review
**Files:** `packages/backend/src/modules/news/routes.ts`

Existing stubs (`POST /news/ingest`, `GET /news`) are adequate placeholders for Phase 4 RSS aggregator. No changes needed.

---

### 6. Shared Types Updates
**Files:** `packages/shared/src/types.ts`

Add types as needed:
```typescript
export interface EmailVerificationResponse { ok: boolean; message: string; }
export interface PasswordResetResponse { ok: boolean; message: string; }
export interface ParentStudentLink { parentId: string; studentId: string; }
```

---

## FEAT-002: Web Frontend Setup & Auth Pages

### 1. Initialize Vite Project
**Files:** `apps/web/package.json`, `apps/web/vite.config.ts`, `apps/web/tsconfig.json`, `apps/web/index.html`

Update package.json:
```json
{
  "name": "@al/web",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview",
    "typecheck": "tsc --noEmit",
    "lint": "eslint src/**/*.ts src/**/*.tsx --max-warnings=0"
  },
  "dependencies": {
    "@al/shared": "workspace:*",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "react-router-dom": "^6.26.0",
    "@tanstack/react-query": "^5.51.0"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "^4.3.0",
    "tailwindcss": "^3.4.0",
    "postcss": "^8.4.0",
    "autoprefixer": "^10.4.0",
    "typescript": "^5.5.0",
    "vite": "^5.4.0",
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0"
  }
}
```

**Verify:** `pnpm install` succeeds, `pnpm --filter @al/web dev` starts Vite.

---

### 2. Create App Structure
**Files:** 
- `apps/web/src/layouts/MainLayout.tsx`
- `apps/web/src/layouts/AuthLayout.tsx`
- `apps/web/src/layouts/DashboardLayout.tsx`
- `apps/web/src/lib/api.ts`
- `apps/web/src/lib/auth.ts`
- `apps/web/src/hooks/useAuth.ts`
- `apps/web/src/hooks/useApi.ts`

Directory structure:
```
apps/web/src/
├── layouts/
│   ├── MainLayout.tsx
│   ├── AuthLayout.tsx
│   └── DashboardLayout.tsx
├── pages/
│   ├── auth/
│   ├── dashboard/
│   ├── courses/
│   └── live/
├── components/
│   ├── ui/
│   ├── forms/
│   └── shared/
├── hooks/
├── lib/
└── styles/
    └── globals.css
```

---

### 3. Design Tokens & Base Components
**Files:** 
- `apps/web/tailwind.config.js`
- `apps/web/src/styles/globals.css`
- `apps/web/src/components/ui/Button.tsx`
- `apps/web/src/components/ui/Input.tsx`
- `apps/web/src/components/ui/Card.tsx`
- `apps/web/src/components/ui/Badge.tsx`
- `apps/web/src/components/ui/Modal.tsx`
- `apps/web/src/components/ui/Toast.tsx`

Design tokens from `ui-prototype/design-tokens.css`:
- Primary: `#EB7441` (EdX orange)
- Secondary: `#0056D2` (Coursera blue)
- Canvas: `#F9F8F6` (EdX cream)
- Font: Inter

---

### 4. Authentication Pages
**Files:**
- `apps/web/src/pages/auth/LoginPage.tsx`
- `apps/web/src/pages/auth/TwoFactorPage.tsx`
- `apps/web/src/pages/auth/RegisterPage.tsx`
- `apps/web/src/App.tsx`
- `apps/web/src/main.tsx`

Login flow:
1. User enters email/password
2. POST to `/api/v1/auth/login`
3. If `tfaRequired: true`, redirect to `/verify-2fa` with sessionId
4. Otherwise, store tokens, redirect to `/dashboard`

---

## FEAT-003: Dashboard & Feature Pages

### 1. Student Dashboard
**Files:** `apps/web/src/pages/dashboard/StudentDashboard.tsx`

Features:
- Enrolled classes grid (from GET /classes)
- Progress overview (from GET /progress)
- Social feed widget (from GET /feed)
- Continue learning hero card

Layout: Follow `ui-prototype/student-dashboard.html`

---

### 2. Tutor Dashboard
**Files:** `apps/web/src/pages/dashboard/TutorDashboard.tsx`

Features:
- Assigned classes (filter by assigned_tutor_id)
- Grading queue (submissions pending review)
- Work logs summary (from GET /billing/tutor-stats/:tutorId)

Layout: Follow `ui-prototype/tutor-grading.html`

---

### 3. Parent Dashboard
**Files:** `apps/web/src/pages/dashboard/ParentDashboard.tsx`

Features:
- Linked students list
- Sneak-peek access to live sessions
- Progress reports

Layout: Follow `ui-prototype/parent-sneak-peek.html`

---

### 4. Admin Dashboard
**Files:** `apps/web/src/pages/dashboard/AdminDashboard.tsx`

Features:
- User management table
- Class management
- Audit logs viewer

Layout: Follow `ui-prototype/admin-console.html`

---

### 5. Course Player
**Files:**
- `apps/web/src/pages/courses/CoursePlayerPage.tsx`
- `apps/web/src/components/courses/LessonSidebar.tsx`
- `apps/web/src/components/courses/VideoPlayer.tsx`
- `apps/web/src/pages/courses/QuizComponent.tsx`

Features:
- Lesson navigation sidebar
- Video player placeholder (HTML5)
- Quiz/assessment component
- Progress tracking

Layout: Follow `ui-prototype/course-player.html`

---

### 6. Live Class Page
**Files:**
- `apps/web/src/pages/live/LiveClassPage.tsx`
- `apps/web/src/components/live/ChatPlaceholder.tsx`

Features:
- WebRTC video placeholder
- Chat placeholder component
- Attendance display
- Join session button

Layout: Follow `ui-prototype/live-class.html`

---

## Digest

| File | Block | Test | Verified |
|------|-------|------|----------|
| packages/backend/src/modules/users/routes.ts | User management routes (lines 1-300) | tests/users.test.ts | pnpm test passes |
| packages/backend/src/modules/classes/routes.ts | Class enrollment routes (lines 1-150) | tests/classes.test.ts | pnpm test passes |
| packages/backend/src/modules/courses/routes.ts | Module/Item/Grading routes (lines 1-200) | tests/courses.test.ts | pnpm test passes |
| packages/backend/src/modules/live/routes.ts | Session end + sneak-peek validation | tests/live.test.ts | pnpm test passes |
| packages/shared/src/types.ts | New type exports | - | pnpm build passes |
| apps/web/src/** | React frontend | - | pnpm --filter @al/web build passes |
