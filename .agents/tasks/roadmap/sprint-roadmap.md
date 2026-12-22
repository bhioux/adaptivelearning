# Adaptive Learning Platform — Sprint Roadmap to Completion

Read-only investigation report. Produced from a full review of the repo at `d:\dev\apps\adaptivelearning` (git `master`, remote `git@github.com:bhioux/adaptivelearning.git`), all plan documents (`IMPLEMENTATION_PLAN.md`, `doc.md`, `Adaptive Learning Product brief.md`, `adaptive learning project timeline.md`), the in-flight Phase-2 workflow artifacts under `.agents/tasks/phase2/`, the backend source, the web app source, the UI prototypes, and CI. No source files were modified.

## Summary answer

The platform is roughly **50% of the way to shippable** and the shape is good: a working Express/Prisma/BullMQ modular monolith with real auth (JWT rotation, TOTP 2FA, RBAC), a working React web client with role screens and an E2E suite, an IRT adaptive engine, xAPI persistence, provider-agnostic video/live token signing, and a HiFi prototype design system. What remains is concentrated in six areas: (1) finishing the interrupted Phase-2 workflow — several planned endpoints were never written (module/item CRUD, live-session end, sneak-peek parent validation, certificates) and its output is **uncommitted** on `master`; (2) real email/Resend delivery and notification jobs (everything currently logs tokens to the console); (3) live video and secure video playback are token-shaped but not embedded in the client; (4) the social news engine, proctoring sidecar, tutor screening pipeline, and Stripe/Paystack billing are stubs or absent; (5) mobile is a bare `package.json` — a scope decision is required; (6) all deployment-checklist items in `IMPLEMENTATION_PLAN.md` are unchecked and there is no deploy pipeline. The roadmap below schedules 9 sprints (~18 weeks) that close every gap, sequenced so each sprint's dependencies already exist.

Verification status observed today (read-only): `pnpm --filter @al/backend exec tsc --noEmit` ✅, `pnpm --filter @al/web exec tsc --noEmit` ✅, `pnpm lint` ✅ (0 warnings), `pnpm --filter @al/backend test` ✅ (6 files, 20 tests). The Playwright run recorded in `apps/web/test-results/.last-run.json` is `status: failed` with 1 failed test — the web E2E gate is currently red and must be re-run/fixed before anything ships.

---

## 1. Current-state inventory

### Monorepo and infra
- pnpm workspaces + Turborepo (`pnpm-workspace.yaml`, `turbo.json` with `build/test/typecheck/lint` tasks). Root scripts: `pnpm dev/build/test/lint/typecheck/format` (`package.json`).
- `docker-compose.yml`: local Postgres 16 + Redis 7 + backend service. `packages/backend/Dockerfile` exists and CI builds it on `main`.
- CI (`.github/workflows/ci.yml`): install → `pnpm lint` → `pnpm typecheck` → `pnpm build` → `pnpm test` → `pnpm --filter @al/backend generate` → Docker build on `main`. **No deploy job, no Playwright job, no integration tests against a DB.**
- Observability present: `packages/backend/src/observability/otel.ts`, `sentry.ts`; `lib/logger.ts` (pino); `GET /healthz` in `src/main.ts`.

### Backend (`packages/backend`) — implemented
- **Auth/users** (`src/modules/users/routes.ts`): `POST /auth/login` (rate-limited, returns `tfaRequired` + `sessionId`), `POST /auth/verify-2fa`, `GET /auth/totp/setup`, `POST /auth/totp/enable|disable`, `POST /auth/refresh` (rotation: deletes and re-creates `refresh_tokens` rows), `POST /auth/logout`, `GET /auth/me`; email verification `POST /auth/verify-email` + `POST /auth/verify-email/confirm` (tables `email_verification_tokens`); password reset `POST /auth/password-reset/request` + `/confirm` (tables `password_reset_tokens`, rate-limited, enumeration-safe); parent linking `GET|POST /parents/students`; admin `GET|POST /users`, `GET|PUT|DELETE /users/:id` (PUT supports `resetPassword` returning a temp password). `serializeUser` includes `display_name`/`avatar`.
- **Classes** (`src/modules/classes/routes.ts`): `GET|POST /classes`, `GET|POST /classes/:id/arms`, `PUT|DELETE /class_arms/:id`, `GET|POST /classes/:id/enrollments`, `DELETE /classes/:id/enrollments/:userId` (tables `classes`, `class_arms`, `class_enrollments`).
- **Courses** (`src/modules/courses/routes.ts`): `GET|POST /courses`, `GET /courses/:id`, `GET /courses/:id/modules`, `GET /courses/:courseId/lessons`, `GET /lessons/:id` (with assessments + items), `GET /lessons/:id/video` (signed playback via `lib/video.ts`), `POST /lessons`, `POST /assessments`, `POST|GET /progress`, `GET /submissions/pending`, `PATCH /submissions/:id/grade`.
- **Live** (`src/modules/live/routes.ts`): `POST /live/sessions`, `GET /live/rooms/:roomId`, `GET /live/sessions/:id`, `POST /live/sessions/:id/attendance`, `GET /live/sessions/:id/attendance`, `GET /live/sessions/:id/token` (join-token minting via `lib/live.ts`: jitsi/daily/livekit/none), `POST /parents/sneak_peek/sessions/:sessionId` (duration capped at `SNEAK_PEEK_MAX_SECONDS`=120, one per parent per day, writes `parent_sneak_peek_logs`).
- **Social** (`src/modules/social/routes.ts`): `GET /feed` (in-memory `FALLBACK_ITEMS` filtered by `social_feed_prefs`), `PUT /feed/prefs`.
- **Billing** (`src/modules/billing/routes.ts` + `billing/payouts.ts`): `GET /billing/invoices`, `GET /billing/payouts`, `GET /billing/tutor-stats/:tutorId`, `POST /billing/payouts` (aggregates verified `tutor_work_logs` into `payouts` rows and marks logs `PROCESSED`), `POST /billing/checkout` (creates a `PENDING` invoice; `checkoutUrl: null`, note "Stripe/Paystack checkout not configured (Phase 5)").
- **Proctoring** (`src/modules/proctoring/routes.ts`): no longer a 501 stub — `POST /proctoring/sessions`, `POST /proctoring/sessions/:id/incident` (penalty map `tab_switch/blur/audio/face_lost/fullscreen_exit` reduces `proctoring_sessions.integrity_score`), `POST /proctoring/sessions/:id/end`, `GET /proctoring/scores/:sessionId`. Incidents persist to `proctoring_incidents`.
- **Adaptive** (`src/modules/adaptive/engine.ts` + `routes.ts`): 2PL IRT helpers (`probabilityCorrect`, `estimateAbility`, `mastery`, `selectNextItem`) with unit tests; routes `GET /adaptive/mastery/:lessonId`, `POST /adaptive/next`.
- **Interop** (`src/modules/interop/routes.ts`): `POST|GET /xapi/statements` (persists to `scorm_xapi_records`), `POST /scorm/records`, `GET /lti/launch` (returns `configured: false` stub).
- **Notifications** (`src/modules/notifications/routes.ts` + `lib/notify.ts`): `GET /notifications`, `POST /notifications/read-all`, `POST /notifications/:id/read`, `GET|PUT /notifications/prefs`, `POST /notifications/send` (admin). In-app channel only; `notify()` writes a `notifications` row best-effort.
- **News** (`src/modules/news/routes.ts`): `POST /news/ingest` and `GET /news` return stub payloads ("RSS aggregator not implemented yet (Phase 4)", empty items).
- **Infra libs**: `lib/tokens.ts` (JWT access + hashed opaque refresh), `lib/totp.ts` (otplib RFC 6238), `lib/cookies.ts` (HttpOnly `al_access_token`/`al_refresh_token`), `lib/rateLimit.ts` (in-memory), `lib/audit.ts` (writes `audit_logs`), `lib/queue.ts` + `jobs/index.ts` (BullMQ workers `reminders`, `progressReports`, `payouts`), `lib/video.ts` (Bunny/Cloudflare/Mux signed URLs), `lib/live.ts` (Jitsi/Daily/LiveKit tokens), `lib/xapi.ts`, `middleware/auth.ts` (`sessionAuth` accepts Bearer or cookie; `requireRoles`), `middleware/errors.ts`, `middleware/cors.ts` (written but **not mounted** in `main.ts`), observability init.
- **Schema** (`prisma/schema.prisma`): enums `Role` (STUDENT/TUTOR/PARENT/ADMIN); models `users`, `email_verification_tokens`, `password_reset_tokens`, `parent_student_map`, `classes`, `class_arms`, `live_sessions`, `live_attendance`, `parent_sneak_peek_logs`, `tutor_work_logs`, `courses`, `modules`, `lessons`, `assessments`, `items`, `submissions`, `social_feed_prefs`, `invoices`, `payouts`, `scorm_xapi_records`, `refresh_tokens`, `audit_logs`, `class_enrollments`, `proctoring_sessions`, `proctoring_incidents`, `notifications`, `notification_prefs`.
- **Seed** (`prisma/seed.js`): admin/tutor/parent/student (password from `SEED_PASSWORD`), one parent-student link, one class + arm + enrollment, one course/module/lesson/quiz with 2 items, feed prefs, audit rows.
- **Tests** (`packages/backend/tests/`): pure unit tests only — `tokens`, `env`, `errors`, `video` (URL signing), `live` (token minting incl. Jitsi/Daily JWT verification), `adaptive` (IRT math). 20/20 pass today. **No route-level integration tests; no DB-backed tests.**

### Web app (`apps/web`) — implemented
- Vite + React 19 + TS (`vite.config.ts` proxies `/api` → `localhost:8000`), `@al/shared` workspace dep, `styles.css` ported from `ui-prototype/design-tokens.css` (EdX orange `#eb7441`, Coursera blue `#0056d2`, Inter, light/dark via `data-theme`).
- Minimal hash router (`src/router.tsx`) — no react-router, no Tailwind, no TanStack Query (deliberate deviation from the FEAT-002 plan; works, fewer deps).
- `src/api.ts`: full typed client (localStorage `al-token` Bearer; login/2FA-flag handling, courses/lessons/items, progress submit, feed + prefs, pending submissions + grade (PATCH), admin users CRUD, parent students/link/sneak-peek, live session create/join/token, classes + enrollments, video playback, notifications inbox).
- Screens (`src/screens/`): `Dashboard` (course grid from `/courses`, but hero stats, "Recommended for you", feed cards are **hardcoded demo content**; greeting hardcoded "Hello Samira"), `CoursePlayer` (lesson list, video element with signed URL, quiz radio items, submit answers), `LiveClass` (create session by arm ID, join + attendance, token preview, links out to Jitsi room URL), `Grading` (pending submissions + score submit), `ParentPortal` (linked students, link by UUID, sneak-peek request form), `AdminConsole` (user create/delete table — no class management or audit viewer), `Authoring` (create course/lesson/assessment — no module or item authoring), `Feed` (prefs editor over fallback items), `Inbox` (notifications), `Onboarding` (static 5-step wizard placeholder).
- Auth UI gaps: login shows a text message when `tfaRequired` (no code-entry screen calling `/auth/verify-2fa`); no forgot/reset-password screens; no self-register (admin-only user creation exists).
- E2E: `apps/web/e2e/smoke.spec.ts` (5 specs: admin all screens, tutor grading, student dashboard/feed, parent portal, course player lesson) + `playwright.config.ts` (baseURL 5173, chromium). Last recorded run failed 1 test.

### Mobile (`apps/mobile`)
- Scaffold only: `package.json` (name `@al/mobile`, no deps/scripts) and `README.md`. The design assets exist (`ui-prototype/mobile/*.html`, `mobile/styles.css`, `mobile/flutter-theme.dart`) but no Flutter/RN app.

### UI prototype (`ui-prototype/`)
- 9 web role pages + 10 mobile pages + `design-tokens.css`, `styles.css`, `shell.js`; README claims Lighthouse Accessibility/SEO/Best Practices 100. This is the Phase-0 deliverable and it is done.

### In-flight workflow (do not duplicate — schedule as current work)
- Workflow `wf_eb7a783c0b38cfa4` is **paused** mid-`feat-001-coder` ("Interrupted by agent restart"); `feat-002-coder`, `feat-003-coder`, and the convergence loop (verdict file `.agents/tasks/phase2/verdict.json`) are pending. All FEAT statuses in `.agents/tasks/phase2/features/*.json` still read `"pending"` even though much of FEAT-001/002/003 has landed **uncommitted** in the working tree (git status shows ~17 modified and ~20 untracked files, single commit `5d34da6` on `master`).

---

## 2. Gap analysis against IMPLEMENTATION_PLAN.md phases

Phase mapping uses `IMPLEMENTATION_PLAN.md`'s numbering (the doc.md timeline's Phase 7 items fold into Phase 5/6 below).

| Plan phase | Status | Evidence / remaining work |
|---|---|---|
| **Phase 0** HiFi prototypes, tokens, component library | **Done** | `ui-prototype/` complete incl. mobile screens and `flutter-theme.dart`. Component inventory = `ui-prototype/styles.css`; React port exists in `apps/web/src/styles.css`. Formal "design spec sign-off" step never happened — accept the prototypes as v1.0 and record it. |
| **Phase 1** Infra, DB, auth, queues, observability | **Mostly done** | Monorepo, CI, Docker, Prisma schema, Neon/Redis env, JWT rotation, TOTP, RBAC, BullMQ queues/workers, OTel/Sentry hooks all exist. Gaps: CORS middleware written but not mounted (`middleware/cors.ts` unused in `main.ts` — cross-origin deploys will break; dev works only via the Vite proxy); rate limiting is per-route/in-memory only (`lib/rateLimit.ts`, mounted on login + password-reset only); 2FA pending sessions are an in-memory `Map` in `users/routes.ts` (lost on restart, broken with >1 instance); no secrets manager; no backup/PITR config. |
| **Phase 2** Onboarding portals, class config, notifications, admin console | **In progress (paused workflow) + gaps** | Landed: email-verification and password-reset endpoints, parent-student linking, class/arm/enrollment CRUD, grading endpoint, notifications module + prefs, admin user CRUD with audit trail. Missing: module/item CRUD endpoints (plan FEAT-001 steps 3 — `POST/PUT/DELETE /modules`, `POST/PUT/DELETE /items`; only reads and lesson/assessment creation exist, so quiz items can only be created by `prisma/seed.js`); `POST /live/sessions/:id/end` (FEAT-001 step 4); sneak-peek parent→student relationship validation (FEAT-001 step 4 — current handler rate-limits but never checks `parent_student_map` against the session's arm/class); certificate placeholder endpoint; `GET /audit/logs` read endpoint (audit rows are written by `lib/audit.ts` but nothing reads them); tutor work-log endpoints (no route touches `tutor_work_logs` for create/verify — only read-side stats); Resend email delivery (tokens are logged: "dev: deliver via Resend in prod"); role onboarding portals (web `Onboarding.tsx` is static); 2FA/password-reset UI on web; role-specific dashboards (single `Dashboard.tsx` serves all roles with hardcoded demo stats). |
| **Phase 3** Course player, live classroom, social feed, xAPI | **Partially done** | Player renders lessons/video/quiz and submits answers; signed video URLs implemented for Bunny/Cloudflare/Mux but **no provider account/upload pipeline is wired** (`VIDEO_PROVIDER=none` default; `modules.video_url` is the only source, and nothing writes it besides seed/manual DB edits). Live sessions + attendance + join tokens exist, but the web client only links out to a Jitsi URL — no embedded classroom, chat, whiteboard, recording; sneak-peek issues no viewable stream token. Social feed is in-memory fallback items; the RSS aggregator (`/news/*`) returns empty stubs; no `news_items`/moderation tables exist in the schema. xAPI emission is implemented on learner actions (`lib/xapi.ts`, called from courses/adaptive/proctoring/live routes) — good. Certificates: absent. Lesson-completion tracking: absent (progress = `submissions` only; no completion/`lesson_progress` model), which blocks certificates and accurate dashboards. |
| **Phase 4** Adaptive engine, sneak-peek enforcement, AI proctoring, sentiment | **Partially done** | IRT engine + `/adaptive/next` + `/adaptive/mastery/:lessonId` exist with tests, but the web quiz does not call them (CoursePlayer renders all items statically). Proctoring session/incident/score endpoints exist (client-reported incidents) — no Python sidecar (`AI_SIDECAR_URL` points at `localhost:8010`, nothing listens), no webcam/gaze/audio analysis, no incident review UI. Sneak-peek time-boxing is a DB row + cap; no auto-terminating listen-only stream token. Tutor AI screening pipeline (resume parsing, speech analysis, admin review queue): not started, no schema. Sentiment analysis / LLM parent summaries: not started. |
| **Phase 5** Billing, payouts, cron, SCORM/xAPI/LTI, security audits | **Stub-level** | `calculateDuePayouts()` works and `POST /billing/payouts` triggers it; nothing schedules it (BullMQ `payouts` worker exists but `enqueue()` is never called and there is no cron trigger or cron-jobs.org webhook endpoint). Stripe/Paystack keys are parsed in `config/env.ts` but no SDK integration, checkout URL, webhook, receipts, refunds. Payout scheduling/dispute flow: absent. Interop: xAPI statement store + SCORM record ingestion exist; LTI launch is a stub; no grade passback, no content import/export. Security audits (SAST/DAST, dep scanning, pen test, GDPR/FERPA tooling): not started. |
| **Phase 6** Beta, QA, deployment, mobile, launch | **Not started** | Playwright smoke suite exists but is red and not in CI; no load tests, no UAT, no staging deploy, no runbooks/rollback, mobile app absent, launch items unchecked. |

**External-service dependency ledger** (what is stubbed/missing and where it plugs in):

| Dependency | State | Integration point |
|---|---|---|
| Neon Postgres / Redis (Upstash) | Local defaults only; prod provisioning absent | `packages/backend/.env.example`, `docker-compose.yml` |
| Resend (email) | **Missing** — tokens logged to pino | `users/routes.ts` verify-email/password-reset handlers; future `lib/email.ts` |
| OneSignal (push) | **Missing** | `lib/notify.ts` (in-app only); `notification_prefs.channels` |
| Video: Bunny / Cloudflare Stream / Mux | Signing implemented, **no accounts/upload flow** | `lib/video.ts`, `modules.video_url`, `GET /lessons/:id/video` |
| Live: Jitsi (default) / Daily / LiveKit | Token minting implemented for all three; **client embed + listen-only enforcement missing** | `lib/live.ts`, `GET /live/sessions/:id/token`, `apps/web/src/screens/LiveClass.tsx` |
| Cloudinary (avatars/media) | **Missing** | `users.avatar_url` column exists, nothing writes it |
| Stripe / Paystack | **Missing** (keys parsed only) | `config/env.ts` (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`), `POST /billing/checkout` |
| Python AI sidecar | **Missing** | `AI_SIDECAR_URL`, `proctoring` routes |
| cron-jobs.org / internal scheduler | **Missing** | `lib/queue.ts` `enqueue()` unused; `jobs/reminders.ts`, `jobs/progressReports.ts` are TODO stubs |
| OAuth2 (Google/Apple) | **Missing** | `users` table has no provider-identity model |

---

## 3. Sprint roadmap to completion

Gates are the repo's real commands. Every sprint ends with: `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm --filter @al/backend test` all green, plus the sprint-specific gates listed. Playwright gates assume backend + web dev servers and a freshly seeded DB (`pnpm --filter @al/backend db:push` + `db:seed`).

### Sprint 1 (Weeks 1–2) — Land the interrupted Phase 2
**Goal:** finish and commit everything the paused workflow `wf_eb7a783c0b38cfa4` was built to deliver; leave `master` clean and pushed.
**Deliverables**
- Resume the workflow (or finish by hand, matching its FEAT files): complete FEAT-001 remainder in `packages/backend/src/modules/courses/routes.ts` — module CRUD (`POST/PUT/DELETE /modules`), item CRUD (`POST/PUT/DELETE /items`, ADMIN) so quiz authoring is possible without seed scripts; `POST /live/sessions/:id/end` in `live/routes.ts` (ADMIN/TUTOR, set `ended_at`); parent→student validation in `POST /parents/sneak_peek/sessions/:sessionId` (verify a `parent_student_map` row links the requester to a student enrolled — via `class_enrollments`/`class_arms` — in the session's arm); `GET /certificates/:courseId/:userId` returning 501 (documented Phase-3 placeholder).
- Add `GET /audit/logs` (ADMIN, paged) reading `audit_logs`; add tutor work-log endpoints (`POST /billing/work-logs` TUTOR, `PATCH /billing/work-logs/:id/verify` ADMIN) writing `tutor_work_logs`.
- Mount `middleware/cors.ts` in `src/main.ts` before routers; add a global `rateLimit()` on `/api/v1`.
- Web: add 2FA code screen calling `POST /auth/verify-2fa` (replace the text-only hint in `App.tsx` login), forgot/reset-password screens wired to `/auth/password-reset/*`; make `Dashboard.tsx` render real per-role data (student progress via `GET /progress`, tutor assigned arms + grading count, parent linked students, admin counts) and remove hardcoded "Samira"/demo stats; split into role dashboards matching `ui-prototype/{student-dashboard,tutor-grading,parent-sneak-peek,admin-console}.html`; add module/item authoring forms to `Authoring.tsx`; add audit-log viewer + class/arm management to `AdminConsole.tsx`; add "End session" and enrollment flows to `LiveClass.tsx`/admin screens; extend `apps/web/e2e/smoke.spec.ts` for the new screens.
- Extend `packages/backend/tests/` with route-level tests (supertest against the Express app with a mocked/stubbed prisma or a test DB) for the new endpoints; update `.agents/tasks/phase2/*` statuses and get `verdict.json` = APPROVED; commit on `master` and push.
**Dependencies:** none (starts now).
**Acceptance:** every endpoint above returns documented codes for happy path + 401/403/404/400; RBAC enforced (`requireRoles`); audit rows written for admin mutations; web screens load without demo-only content.
**Gate:** the four repo commands green; `pnpm --filter @al/web exec playwright test` fully green (fix the currently failing spec in `test-results/.last-run.json`); `git status` clean and pushed.

### Sprint 2 (Weeks 3–4) — Email delivery, notification jobs, scheduler
**Goal:** make verification, reset, reminders and reports actually reach users.
**Deliverables**
- `packages/backend/src/lib/email.ts` (Resend SDK, HTML templates, dev-mode "log token" fallback behind `NODE_ENV`); call it from verify-email and password-reset handlers in `users/routes.ts`; add Resend env vars (`RESEND_API_KEY`, `APP_URL`) to `config/env.ts` + `.env.example`.
- Implement `jobs/reminders.ts` and `jobs/progressReports.ts` for real (aggregate `submissions` per student per week → `notify()` + email; reminder rules over live sessions/assessments); replace the in-memory 2FA `pendingTfaSessions` Map with a Redis or DB-backed store.
- Internal scheduler: repeatable BullMQ jobs (add `queue.add` with `repeat`) or a `POST /jobs/run` endpoint; add a cron-jobs.org webhook route with an HMAC-shared-secret check (`CRON_WEBHOOK_SECRET`).
- Web: preference center screen backed by `GET|PUT /notifications/prefs`; inbox unread badge polling.
**Dependencies:** Sprint 1 (endpoints and UI shells exist).
**Acceptance:** with Resend sandbox keys, a seeded user can verify email and reset password end-to-end from the web UI; a manually triggered cron webhook enqueues and runs all three workers with log evidence.
**Gate:** repo commands green; new backend unit/integration tests for token delivery paths and job processors; manual check of received sandbox emails.

### Sprint 3 (Weeks 5–6) — Classroom engine: video pipeline, progress model, certificates, adaptive loop
**Goal:** make self-paced learning complete and measurable.
**Deliverables**
- Decide and provision the video provider (see Risks — default Bunny Stream). Add upload/attach flow: admin sets `modules.video_url` (Bunny video id) via Authoring UI; backend `GET /lessons/:id/video` already signs playback — set `VIDEO_PROVIDER=bunny` + keys in env; verify signed URL playback in `CoursePlayer`.
- Add a lesson-completion model (`lesson_progress` table: user, lesson, completed_at, seconds) + `POST /progress/complete` and fold completion into `GET /progress`; drive dashboard progress tiles from it.
- Certificates: `GET /certificates/:courseId/:userId` real implementation (completion check + generated PDF/HTML certificate record; add `certificates` table if persistence is needed).
- Wire the adaptive loop: `CoursePlayer.tsx` fetches `POST /adaptive/next` (and `GET /adaptive/mastery/:lessonId`) instead of rendering all items at once; submit `intendedDifficulty` from the served item.
- Cloudinary (or Bunny-derived) avatar upload for `users.avatar_url` — admin/user profile edit.
**Dependencies:** Sprint 1 item/authoring endpoints; Sprint 2 not required.
**Acceptance:** a student can finish a seeded course lesson-by-lesson with adaptive item selection, see progress advance, and retrieve a certificate; videos play via signed URLs.
**Gate:** repo commands green; Playwright spec covering player → adaptive quiz → progress → certificate; backend tests for completion and certificate endpoints.

### Sprint 4 (Weeks 7–8) — Live classroom and enforced sneak-peek
**Goal:** real live sessions with chat/attendance and a genuinely time-boxed parental view.
**Deliverables**
- Embed the classroom in `LiveClass.tsx` (Jitsi IFrame API first; keep `lib/live.ts` provider switch) instead of linking out; add end-session control calling the Sprint-1 endpoint; render attendance list live.
- Sneak-peek enforcement: mint a **120-second, listen-only, view-only** join token (extend `lib/live.ts` with a parent grant — LiveKit permission grants or Daily `isOwner:false/elevated` semantics depending on the provider decision) returned by `POST /parents/sneak_peek/...`; web shows the countdown and auto-disconnects; backend rejects expired grants; keep the daily cap and audit log.
- Chat: persist messages (add `live_chat_messages` table + `GET/POST /live/sessions/:id/messages`) so chat survives reloads; moderation hooks optional.
**Dependencies:** provider decision (Risks); Sprint 1 endpoints.
**Acceptance:** tutor creates a session, students join with attendance recorded, parent gets exactly one 120-second listen-only view that auto-terminates and is audit-logged; chat messages persist.
**Gate:** repo commands green; Playwright spec for session lifecycle + parent countdown (can use a short duration override in dev); backend tests for token TTL and grant validation.

### Sprint 5 (Weeks 9–10) — Social news engine
**Goal:** replace fallback feed items with a real curated aggregator.
**Deliverables**
- Schema: `news_items` (source, title, url, topics, published_at, safe_score, moderated) + moderation queue fields; Prisma migration.
- RSS/API ingest worker (BullMQ `news` queue, or extend an existing worker) with dedupe, per-topic classification, safe-content filtering (keyword/provider allowlist), moderation queue for flagged items; implement `POST /news/ingest` + `GET /news` for real; rewrite `GET /feed` in `social/routes.ts` to query `news_items` filtered by `social_feed_prefs` (keep the in-memory list only as empty-DB fallback).
- Admin moderation UI (extend `AdminConsole.tsx` or a new screen) and student feed paging.
**Dependencies:** Sprint 2 scheduler (ingest cadence); none from Sprints 3–4.
**Acceptance:** after one ingest run against configured feeds, `/feed` shows real per-preference items; flagged items sit in the moderation queue until approved.
**Gate:** repo commands green; backend tests for ingest dedupe/filtering and feed preference queries; Playwright spec for feed + prefs.

### Sprint 6 (Weeks 11–12) — AI engines: proctoring sidecar, tutor screening, sentiment
**Goal:** deliver the AI differentiators behind the existing API surface.
**Deliverables**
- Python FastAPI sidecar service (new `services/proctoring-sidecar/` or `packages/ai/`): gaze/tab/audio inference endpoints; backend `proctoring/routes.ts` forwards webcam/audio evidence or the browser posts directly with a short-lived signed grant; incidents flow into `proctoring_incidents` and the integrity score stays server-owned.
- Web proctoring UX inside the quiz: camera consent, incident capture (tab-switch/blur/fullscreen exit), integrity indicator; tutor/admin incident review screen using `GET /proctoring/scores/:sessionId`.
- Tutor screening pipeline: schema (`tutor_applications` with resume URI, parsed skills JSON, status), admin CRUD + review queue endpoints, and an AI-assisted parse step (sidecar or LLM API) — replaces the static `Onboarding.tsx` wizard with the real 5-step flow writing profile/availability/subjects.
- Sentiment/feedback summaries for parents: LLM-generated weekly summary job writing into `notifications` (guarded prompt, human-readable fallback) — scope can shrink to a template-based summary if the LLM budget decision is deferred.
**Dependencies:** Sprints 1 (endpoints), 2 (jobs/notify), 3 (lesson context) — after live infra (Sprint 4) only for anything touching live sessions.
**Acceptance:** a proctored quiz produces incidents and a score a tutor can review; a tutor application moves through parsed → reviewed → approved; parents receive a weekly summary notification.
**Gate:** repo commands green; sidecar has its own tests (pytest) and runs in docker-compose; backend integration tests for proctoring ingest; Playwright spec for tutor application + review queue.

### Sprint 7 (Weeks 13–14) — Billing, payouts, interoperability
**Goal:** money and standards compliance.
**Deliverables**
- Payments: integrate the chosen provider (Stripe primary, Paystack for NGN-region decision) — `POST /billing/checkout` returns a real session/checkout URL; webhook route (`POST /billing/webhooks/:provider`) with signature verification flipping `invoices.status` to `PAID` + `paid_at`; receipts via Resend; refund handling.
- Payouts: admin verification UI over `tutor_work_logs` (Sprint 1 endpoints), scheduled payout runs via the Sprint-2 scheduler calling `calculateDuePayouts()`, payout status transitions (`PENDING → ISSUED → COMPLETED`), dispute flagging; notify tutors.
- Interop: grade passback endpoint exporting `submissions` scores as xAPI/SCORM results; LTI v1.3 launch behind a configured platform (or explicitly de-scope — see Risks); content export (course/modules/items JSON) endpoint.
**Dependencies:** Sprint 2 (email + scheduler) before payout scheduling; provider decisions before checkout.
**Acceptance:** a test-mode payment marks an invoice paid and triggers a receipt email; a scheduled payout run creates payouts only from verified logs and notifies tutors; grade export returns correct statements.
**Gate:** repo commands green; webhook handler unit tests with signed fixtures; payout scheduling test; Playwright spec for admin invoice/payout screens and tutor payout view.

### Sprint 8 (Weeks 15–16) — Mobile scope decision and delivery
**Goal:** close the "cross-platform availability" differentiator at the agreed scope.
**Deliverables (path A — responsive web first, recommended default):** PWA manifest + installable `apps/web`, mobile-specific layout fixes validated against `ui-prototype/mobile/`; document deferral of native apps and remove app-store items from the launch DoD.
**Deliverables (path B — Flutter app):** new `apps/mobile` Flutter project consuming `flutter-theme.dart`; auth + dashboards + course player + feed screens hitting the same `/api/v1`; app-store submission prep in Sprint 9.
**Dependencies:** backend API complete through Sprint 7; CORS mounted (Sprint 1) so a non-proxied mobile client can authenticate.
**Acceptance:** path A: Lighthouse PWA-installable and mobile prototype parity on phone viewport; path B: login → dashboard → lesson flow works on device/emulator.
**Gate:** repo commands green (path B adds Flutter analyze/test); manual device check.

### Sprint 9 (Weeks 17–18) — Beta, hardening, deployment, launch
**Goal:** production readiness and go-live.
**Deliverables**
- CI upgrades: Playwright job in `.github/workflows/ci.yml` (services: postgres/redis, seeded DB), dependency scanning (Dependabot/npm audit gate), Docker image publish to a registry; staging deploy job (Render/Fly per decision) and production blue/green or rolling deploy with migration rehearsal.
- Infra: Neon + Upstash provisioning with real secrets (GitHub Actions secrets → env), `CORS_ORIGIN` set to prod domains, rate limiting backed by Redis (replace in-memory `lib/rateLimit.ts`), backups/PITR verification, runbooks + rollback steps documented in `README.md`/new `DEPLOY.md`.
- QA: full E2E matrix per role, k6 load test against staging with an SLA target, accessibility re-audit of the React app (prototype already scores 100 — verify the port), UAT cohort + triage, hotfix process.
- Launch: soft-launch cohort, monitoring (Sentry/OTel dashboards), post-launch review; tick every remaining `IMPLEMENTATION_PLAN.md` deployment-checklist box.
**Dependencies:** all prior sprints.
**Acceptance:** staging and prod deploy green from a tagged commit; rollback rehearsed and timed; checklist items checked off in the plan document.
**Gate:** full CI (including E2E + Docker publish) green on `main`; load-test report meets target; pen-test/security sign-off recorded.

---

## 4. Risks and open decisions for the user

1. **Uncommitted work at risk.** All Phase-2 progress lives uncommitted on `master` (single commit `5d34da6`). Finish/resume workflow `wf_eb7a783c0b38cfa4` and commit before anything else; consider a `develop` branch + PR flow from Sprint 1 onward.
2. **Video provider.** `lib/video.ts` supports Bunny/Cloudflare/Mux with signing, but the plan's primary is Bunny. Decide provider and account ownership; affects Sprint 3 upload pipeline and cost model.
3. **Live provider + sneak-peek enforceability.** Default is public `meet.jit.si`. True listen-only/view-only 120s enforcement is hard on vanilla Jitsi; LiveKit permission grants and Daily meeting tokens map cleanly to the guardrail. Decide self-hosted Jitsi vs LiveKit vs Daily before Sprint 4 — this is the differentiating feature, so provider capability should drive it.
4. **Payment provider per region.** Stripe vs Paystack (env only parses Stripe keys today). Decide launch regions and provider set before Sprint 7.
5. **Mobile scope.** Native Flutter (plan/doc promise App Store + Play Store), responsive web/PWA, or defer. Recommend PWA-first given `apps/mobile` is an empty scaffold; app-store submission is the single largest unchecked checklist item.
6. **Web auth transport.** Backend sets HttpOnly cookies **and** returns `accessToken`; the web client stores the token in `localStorage` (`apps/web/src/api.ts`, key `al-token`). localStorage tokens are XSS-exposed; cookies with SameSite=Strict + CSRF handling are the safer default since the Vite proxy keeps everything same-origin. Decide and converge in Sprint 1–2.
7. **AI scope and budget.** Python sidecar (gaze/audio) vs third-party proctoring API; LLM usage for screening/sentiment summaries. Affects Sprint 6 size; template-based summaries are a viable fallback.
8. **Seed/demo data strategy.** Current seed is minimal but E2E depends on it (course/player spec, seeded credentials + `SEED_PASSWORD`). Decide whether to grow a demo dataset (multiple courses/modules/items per difficulty band so the adaptive engine is demonstrable) and whether seeds run in CI for the E2E job.
9. **Scheduler choice.** cron-jobs.org webhooks vs BullMQ repeatable jobs vs both. Recommend BullMQ repeats internally + optional external cron trigger kept behind HMAC.
10. **Known technical debt to schedule (not blockers):** CORS middleware unmounted; in-memory rate limiter and 2FA sessions (single-instance only); `GET /progress` returns only the caller's submissions (tutor/parent views of a student's progress need a parameterized endpoint — add in Sprint 3); dashboard hardcodes demo content until Sprint 1; missing schema models for `news_items`, lesson completion, certificates, tutor applications, chat messages, OAuth identities; `db:push --accept-data-loss` should be replaced by versioned migrations before any production data exists (Sprint 9 gate).

## 5. Definition of Done — final release

Mapped to the unchecked `IMPLEMENTATION_PLAN.md` deployment checklist:

- [ ] Infra provisioned, DNS, TLS, monitoring → Sprint 9 (Neon/Upstash provisioning, prod domains in `CORS_ORIGIN`, OTel/Sentry live dashboards; Sentry/OTel code already initializes in `src/main.ts`).
- [ ] Migrations applied, backups verified → Sprint 9 (switch from `db:push` to versioned Prisma migrations; Neon PITR/backup restore rehearsal).
- [ ] Secrets rotated, least-privilege → Sprint 9 (real JWT secrets, Resend/Stripe/provider keys from a secrets store; `.env.example` stays value-free).
- [ ] Load tests passed (target SLA) → Sprint 9 (k6 against staging; record numbers).
- [ ] Security pen-test signed off → Sprint 9 (SAST/dep scanning in CI from Sprint 9 setup, external pen test, GDPR/FERPA data-retention doc).
- [ ] App store approvals → only if mobile path B is chosen in Sprint 8; otherwise explicitly de-scoped and this item closed as N/A with the user's sign-off.
- [ ] Runbooks + on-call → Sprint 9 (`DEPLOY.md`).
- [ ] Rollback rehearsed → Sprint 9 (timed rollback drill on staging).
- [ ] Go-live + post-launch monitoring → Sprint 9 end (soft-launch cohort, Sentry/OTel watch, hotfix path).

Feature-level DoD (per repo convention): code + tests + lint/typecheck/build green + Playwright coverage for user-visible flows + audit logging on admin mutations + feature documentation in `README.md`.

---

## 6. Decision record (locked by product owner)

| # | Decision | Chosen option | Roadmap impact |
|---|---|---|---|
| D1 | Video provider | **Bunny Stream** (default) | Sprint 3 unchanged: `VIDEO_PROVIDER=bunny`, upload/attach flow writes Bunny video ids into `modules.video_url`; `lib/video.ts` signed playback already implemented. Requires Bunny library id + access key env vars. |
| D2 | Live classroom provider | **Vanilla Jitsi free tier** (`meet.jit.si`) | Sprint 4 rescoped: embed via Jitsi IFrame API works, but provider-level listen-only/view-only enforcement is **not achievable** on vanilla free Jitsi. Mitigation to implement instead: short-TTL signed join token, server-side duration enforcement (auto-expire + end the room from the backend where possible), UI countdown with forced auto-disconnect, daily cap, and full audit logging. Provider-level enforcement (LiveKit permission grants / Daily meeting tokens) recorded as a future upgrade path when budget allows. |
| D3 | Payments | **Bachs.io** (`bachs.io`) | Sprint 7 rewritten: replace Stripe-env parsing with `BACHS_*` env vars; integrate via hosted checkout (create checkout, redirect user, webhook confirms collection), webhook signature verification flips `invoices.status` → `PAID`; refunds and receipts (via Resend from Sprint 2) supported. No Node SDK assumed — integrate over REST so the backend stays provider-agnostic; marketplace/tutor payout disbursement via Bachs Connect is a later option, manual payout records remain the default. |
| D4 | Mobile scope | **Flutter native** (path B) | Sprint 8 delivers a real `apps/mobile` Flutter app (auth, role dashboards, course player, feed) consuming `ui-prototype/mobile/flutter-theme.dart` tokens and `/api/v1`; app-store submission prep moves into Sprint 9 and the "App store approvals" checklist item stays in the Definition of Done. |
| D5 | Web auth transport | **Most secure option: HttpOnly cookies + CSRF protection** | Sprint 1–2 convergence task: web client stops storing `accessToken` in `localStorage` (`apps/web/src/api.ts`, key `al-token`) and authenticates purely via HttpOnly, `Secure`, `SameSite=Strict` cookies already set by `lib/cookies.ts`; add CSRF double-submit token middleware for state-changing routes; keep Bearer-token acceptance in `middleware/auth.ts` permanently — the Flutter client (D4) needs it since native HTTP clients cannot rely on cookies. |
| D6 | AI budget | **Free tier only; no self-hosting** | Sprint 6 rescoped: drop the self-hosted Python sidecar entirely. Keep the existing server-owned proctoring model (browser-captured incidents → `proctoring_incidents` → server-computed `integrity_score`) and strengthen client capture (tab-switch/blur/fullscreen/camera-consent hooks). Tutor screening parsing and parent progress summaries use a free-tier LLM API **only if** free keys are provided, with deterministic template-based generation as the always-available fallback so no sprint is blocked on AI spend. Webcam gaze/audio analysis is deferred (recorded as future work). |

These decisions supersede the corresponding items in §4 (Risks and open decisions). All sprint goals, dependencies, gates, and the final Definition of Done in §3/§5 otherwise stand as written.
