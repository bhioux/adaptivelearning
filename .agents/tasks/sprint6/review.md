# Sprint 6 — Client-side proctoring, tutor screening pipeline, parent progress summaries

Sprint 6 adds three interconnected features across the full stack: client-side quiz proctoring (incident capture in the browser, session lifecycle tied to the quiz component), a tutor screening pipeline (5-step wizard, four CRUD endpoints, LLM-generated application summaries), and weekly parent progress notifications (LLM-summarised or template, delivered via `notify()`). The backend lands a new `tutor_applications` schema model, four tutor routes, an augmented proctoring `GET /sessions` endpoint, and the notification tail of the progress-report job. The frontend adds a wizard page, extends two dashboards, and wires proctoring events into `CoursePlayerPage`. A second commit addressed review findings from an earlier pass: routing guard tightened, a status-load `useEffect` added, cleanup path confirmed, and two weak tests replaced with behaviorally meaningful ones. 52 tests pass per the recorded commit result.

**Watch for:**
- **confirmed** — The proctoring ADMIN list and the TUTOR list return bare arrays with no `total` field. The tutor applications list (`GET /tutor/applications`) does include `total`, so the response shapes are inconsistent; callers that want to paginate the proctoring endpoint have no total to work with.
- **confirmed** — `GET /proctoring/sessions` (TUTOR path) joins through `class_arms.class_id → class_enrollments.class_id`, which surfaces every student enrolled in the class, not just the arm. A tutor assigned to Arm A of a class sees sessions for students in Arm B.
- **confirmed** — The parent notification in `progressReports.ts` sends one `notify()` call per parent in a sequential `for...of` loop inside a job processor; if a parent lookup fails mid-loop the job throws and may retry, sending duplicate notifications to already-notified parents.
- **likely** — `TutorApplicationPage` submits a URL-type `<input>` for the resume without validating it matches `z.string().url()` on the client; a blank or malformed URL passes through until the server rejects it, with no inline error shown per field — the error appears only as a generic toast at step 5.
- **confirmed** — `POST /tutor/apply` upserts unconditionally with `status: "pending"`. A tutor with a previously-rejected application can resubmit and the rejection is silently overwritten, giving admins no history of the prior decision.

**Verdict**: NEEDS_CHANGES

---

## High-level view

All 13 deliverables from the sprint spec are present and structurally correct. The schema model, routes, shared types, wizard page, dashboard panels, and routing guard all land where the spec requires. The LLM gating pattern (check `FREE_LLM_API_KEY`, call OpenRouter, fall back to template on any failure) is consistent across both the tutor summary and the parent progress notification.

The proctoring `GET /sessions` endpoint has two shape gaps. The ADMIN path returns a bare array where every other paginated endpoint in this sprint returns `{ data, total, limit, offset }`. The TUTOR path expands to class-level scope rather than arm-level, so a tutor sees sessions for students they may not directly teach. Neither is a security breach — the RBAC boundary holds — but the TUTOR over-scoping and the missing `total` field are correctness issues that affect consumers.

The parent notification loop is not idempotent. If the job fails after notifying the first two parents and BullMQ retries it, those two parents get duplicate notifications. The existing email send (`sendProgressReportEmail`) sits outside the loop, so the same asymmetry applies between email and in-app notifications on retry.

The test suite hits all the required RBAC and logic paths: template summary, upsert correctness, ADMIN-only gates for the two admin tutor endpoints, and the two proctoring RBAC cases. The parent notification path in `progressReports.test.ts` is mocked with an empty `parent_student_map` result, so the happy path where `notify()` is actually called is not covered.

---

<details>
<summary>Issues (6)</summary>

1. **Proctoring list missing `total`** — `GET /proctoring/sessions` returns a bare array for both ADMIN and TUTOR; the ADMIN path supports `limit`/`offset` but provides no total count, making pagination impossible. Wrap the response in `{ sessions, total, limit, offset }` and add a `count()` call in a `$transaction` mirroring the tutor applications pattern.

2. **TUTOR proctoring scope is class-wide, not arm-wide** — The endpoint fetches `class_arms` by `assigned_tutor_id` to get `class_id` values, then fetches all `class_enrollments` for those classes. If a class has multiple arms with different tutors, each tutor sees all students in the class. Query by `arm_id` on `class_enrollments` (if that join exists) or add `arm_id` to the enrollment query to restrict to the tutor's assigned arm.

3. **Parent notification loop not idempotent on retry** — `progressReports.ts` fires `notify()` sequentially in a `for...of`; a failure mid-loop causes BullMQ to retry the whole job, re-notifying parents already processed in the previous attempt. Either collect all parent IDs and call `notify()` in a batch that is atomic/idempotent, or move the loop into its own idempotent job step.

4. **Resume URL client-side validation missing** — `TutorApplicationPage` uses `<input type="url">` but provides no per-field validation feedback. A user who enters an invalid URL only sees an error at step 5's generic error area, after already navigating through the full wizard. Add inline validation on the URL field, mirroring the `subjects.length === 0` guard used for other steps.

5. **Parent notification not tested with actual notify calls** — `progressReports.test.ts` stubs `parent_student_map.findMany` to return `[]`, so the `for...of` loop body never executes in tests. Add a test case that returns one or more parents and asserts `notify` is called with the correct payload.

6. **Resubmission silently resets a rejected application to `pending`** — `POST /tutor/apply` upserts unconditionally, so a tutor whose application was rejected can POST again and the status reverts to `pending`. An admin who already reviewed the application has no indication the application was previously rejected. Add a guard: if the existing status is `rejected` or `approved`, either require an explicit `forceResubmit` flag or return 409 and let the tutor contact support.

</details>

<details>
<summary>Details</summary>

## Proctoring session list: response shape and TUTOR scoping

The new `GET /proctoring/sessions` endpoint handles ADMIN and TUTOR differently and both paths have issues.

The ADMIN branch calls `findMany` with `skip`/`take` but returns a bare array. The surrounding sprint endpoints — tutor applications, in particular — return `{ applications, total, limit, offset }`. Without `total`, a client implementing pagination cannot know when it has reached the last page. This is **confirmed** by reading lines 112–130 of the new route block. A `$transaction` wrapping `findMany` and `count()` would bring it in line with the tutor pattern.

The TUTOR branch constructs its student set by walking `class_arms → classes → class_enrollments`. `class_arms.class_id` is the parent class, so the join retrieves every student enrolled in that class regardless of which arm they belong to. If a class has arms A and B with different tutors, Tutor A sees Tutor B's students. The schema has an `arm_id` on `class_enrollments`? — not confirmed, since `class_enrollments` only has `class_id` and `user_id`. If arm-level scoping is a requirement, `class_enrollments` needs an `arm_id` column, or the TUTOR path should be explicitly documented as class-scoped (and the spec updated).

**confirmed** for the array-only shape issue. **confirmed** for the class-wide scoping (the SQL path is fully traceable in the diff).

## Parent notification retry safety

`runProgressReportsJob` runs `sendProgressReportEmail` first, then queries `parent_student_map`, then loops over parents calling `notify()`. If `notify()` throws on parent N (database error, Redis hiccup), BullMQ retries the whole job. Parents 1..N-1 get a second notification. The email also resends.

The idiomatic fix is to either wrap the loop in a try-catch per parent (log failures, continue) so the job succeeds even if one notification fails, or move the parent notification into a separate job step that can be retried independently. The current `attempts: 3, backoff: exponential` on the queue means a transient failure at the last parent triggers two more full re-runs.

**confirmed** — the sequential loop with no per-item catch is at lines 108–115 of the new `progressReports.ts` block.

## Proctoring client lifecycle (CoursePlayerPage)

The `🔒 Monitored` badge is shown whenever `user?.role === "STUDENT"`, including before `started` becomes true. A student sees "Monitored" before any proctoring session exists, which is a minor UX inconsistency — the badge implies active monitoring before the session has actually been created.

## Tutor screening: routes and schema

All four tutor endpoints follow the established project pattern: `sessionAuth` at router level, `requireRoles` per route, Zod validation, `AppError` helpers, `logAudit` on mutations, `notify` on state changes. The upsert-on-apply behaviour resets the application to `pending` on resubmit, which lets a tutor revise their details before review — this is the intended behaviour but is not documented in the route comment, which matters for the ADMIN reviewer who would otherwise wonder why a previously-rejected application came back as `pending`.

More importantly, the upsert has no guard on the current status. A tutor with a `rejected` or `approved` application can resubmit at any time and the status silently reverts to `pending`, overwriting the reviewed_by and reviewed_at that the admin set. The `reviewed_by` and `reviewed_at` fields are not preserved in the upsert's `update` clause. This means an admin's decision can be erased without any audit trail on the application record (the audit log captures the action, but the application row loses the reviewed state). The fix is to check the existing status before upserting and either block resubmission for non-pending applications or preserve the review fields.

## Test coverage

52 tests pass. The five new tests in `tutor.test.ts` cover: (1) template summary string when `FREE_LLM_API_KEY` is absent, (2) `upsert` called with correct `where` and field values, (3) TUTOR blocked from `GET /tutor/applications`, (4) TUTOR blocked from `PATCH /tutor/applications/:id`, (5a) TUTOR with no arms returns `[]`, (5b) STUDENT blocked from `GET /proctoring/sessions`. These address the highest-risk RBAC and LLM-fallback paths.

Not tested:
- LLM API returning a non-OK status (the `logger.warn` + template fallback path in `generateAiSummary`)
- `GET /tutor/application` returning 404 for a user with no application
- `notify()` actually called with correct payload in the parent notification loop
- Double-end protection in `CoursePlayerPage` (session already null on cleanup after `handleQuizComplete`)

The gap in the parent notification test is worth closing because it is the only new async side-effect in an existing job processor; it is easy to regress silently.

## Vitest pool configuration

The switch to `pool: "forks"` with `singleFork: false` resolves module-isolation problems that `vi.resetModules()` within a shared worker cannot fully address. Without it, re-importing the same module in different `describe` blocks risks picking up stale module state between tests. `forceRerunTriggers: []` disables file-watch reruns, appropriate for CI.

</details>

---

<details>
<summary>File map</summary>

| File | Change |
|---|---|
| `packages/backend/prisma/schema.prisma` | Added `tutor_applications` model and reverse relation on `users` |
| `packages/backend/src/config/env.ts` | Added optional `FREE_LLM_API_KEY` field |
| `packages/backend/src/modules/tutor/routes.ts` | New file — four tutor screening endpoints |
| `packages/backend/src/modules/proctoring/routes.ts` | Added `GET /proctoring/sessions` for TUTOR/ADMIN |
| `packages/backend/src/jobs/progressReports.ts` | Added parent summary notification after email send |
| `packages/backend/src/main.ts` | Mounted `tutorRouter` at `/api/v1` |
| `packages/shared/src/types.ts` | Added `TutorApplication`, `TutorApplicationResponse`, `ProctoringSessionResponse`, `ProctoringIncidentRequest` |
| `packages/backend/tests/tutor.test.ts` | New file — 6 tests covering tutor RBAC, upsert, LLM fallback, proctoring RBAC |
| `packages/backend/tests/progressReports.test.ts` | Added `parent_student_map` stub to existing mock |
| `packages/backend/vitest.config.ts` | Switched to `forks` pool for module isolation |
| `apps/web/src/App.tsx` | Registered `/tutor/apply` under `ProtectedRoute roles=["TUTOR"]` |
| `apps/web/src/pages/courses/CoursePlayerPage.tsx` | Added proctoring session lifecycle, incident events, Monitored badge |
| `apps/web/src/pages/dashboard/TutorDashboard.tsx` | Added proctoring sessions table with colour-coded integrity score |
| `apps/web/src/pages/tutor/TutorApplicationPage.tsx` | New file — 5-step tutor application wizard |
| `apps/web/src/pages/dashboard/AdminDashboard.tsx` | Added `tutors` tab with approve/reject actions |

Full diff: `git -C d:\dev\apps\adaptivelearning\.worktrees\sprint6 diff master...HEAD`

</details>
