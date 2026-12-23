# Sprint 5 Code Review — RSS News Engine

**Verdict: CHANGES_REQUESTED**

---

## Evidence summary

Build/test evidence from commit message: `pnpm typecheck 4/4`, `pnpm build 3/3`, `pnpm --filter @al/backend test 45/45`. All green. The review below is based on static analysis of the diff and unchanged callers.

---

## Blockers

### B1 — `PATCH /news/items/:id` returns HTTP 500 for an unknown ID

**File:** `packages/backend/src/modules/news/routes.ts`, line 100  
**Path:** Admin sends `PATCH /api/v1/news/items/<non-existent-id>` → `prisma.news_items.update()` throws `PrismaClientKnownRequestError` with code `P2025` ("Record to update not found") → `toErrorPayload` in `packages/backend/src/middleware/errors.ts` does not recognise Prisma errors, so it falls into the generic branch and returns `500 INTERNAL_ERROR` with the raw Prisma message.

Every other mutating route in the codebase that accepts an arbitrary ID first calls `findUnique` / `findFirst` and throws `notFound()` before calling `update` (see `courses/routes.ts` line 321–322, `notifications/routes.ts` line 45–46, `live/routes.ts` line 258). This endpoint skips that guard.

**User-visible consequence:** The admin moderating a stale queue row (already moderated by a concurrent tab, or deleted) sees a generic 500 instead of a 404, and the error leaks Prisma internals to the response body.

**Correction:**
```ts
const existing = await prisma.news_items.findUnique({ where: { id: req.params.id } });
if (!existing) return next(notFound('News item not found'));
const item = await prisma.news_items.update({ where: { id: req.params.id }, data: { status: parsed.data.status } });
```
Import `notFound` from `'../../errors/AppError'` (already imported in the file via `badRequest`).

---

### B2 — `runNewsIngestJob` unit test does not exercise the function

**File:** `packages/backend/src/jobs/newsIngest.test.ts`, lines 93–131 (`describe('runNewsIngestJob')`)  
**Evidence:** `runNewsIngestJob` is never imported in the test file (search confirms no `import.*newsIngest` match). The `seeds sources and upserts items` test sets up mocks, calls `vi.doMock('rss-parser', ...)` *after* the static imports have already resolved (which has no effect in Vitest's ESM execution model), and then asserts only that `upsert` was **not** called — a trivially true assertion that proves nothing. The `marks flagged items as pending` test only exercises the locally re-implemented `computeSafeScore` helper.

The result is that the ingest job's main execution path — seed branch, per-source parse loop, `ingested`/`flagged`/`skipped` counters, `upsert` calls — has zero test coverage despite the commit message claiming "12 new newsIngest tests".

**Consequence:** Regressions in `runNewsIngestJob` itself will not be caught by CI.

**Correction:** Import `runNewsIngestJob` from `'./newsIngest'`. Use `vi.mock('rss-parser', ...)` (hoisted, not `vi.doMock`) to intercept `parseURL`. Call `await runNewsIngestJob({} as Job)` and assert the return value `{ ingested, skipped, flagged }` and that `prisma.news_items.upsert` was called with the correct `create` payload, including `status: 'pending'` for the flagged item.

---

## Non-blocking observations (not blockers, recorded for awareness)

### N1 — `GET /news?topics=…` returns a stale `total`

`packages/backend/src/modules/news/routes.ts` lines 50–68: `total` is computed by `prisma.news_items.count({ where: { status } })` before the in-process topic post-filter. When a caller passes `?topics=Science`, `items.length` may be less than `total`, making cursor/offset pagination unreliable. The current frontend does not use this endpoint with a topics param, so there is no live breakage, but the wire contract is incorrect. No frontend code is currently affected.

### N2 — Fallback triggers on empty topic-match, not only on empty DB

`packages/backend/src/modules/social/routes.ts` line 92: `if (filtered.length === 0)` fires when `dbItems` is non-empty but the user's topic preference matches nothing. The comment says "before first ingest" but the condition is broader. Result: users with narrow topic prefs see fallback static items rather than an empty list, which may be confusing. No security or data-loss consequence.

### N3 — Duplicate `Queue('news')` connection

`packages/backend/src/jobs/newsIngest.ts` line 88 creates a module-level `new Queue('news', ...)` with `maxRetriesPerRequest: 1`, while `packages/backend/src/lib/queue.ts` line 22 creates `queues.news` with `maxRetriesPerRequest: 3`. Two Queue clients connect to the same Redis key on startup. The scheduler uses the local instance; the manual-trigger endpoint uses `queues.news`. This wastes one connection and the two instances have different retry configurations. `scheduleNewsIngest()` should reuse `queues.news` from `'../lib/queue'` instead.

---

## Checklist

| Requirement | Result |
|---|---|
| `POST /news/ingest` requires ADMIN | ✅ `requireRoles('ADMIN')` applied |
| `PATCH /news/items/:id` requires ADMIN | ✅ `requireRoles('ADMIN')` applied |
| Non-admins cannot query pending/rejected | ✅ `effectiveStatus` guard on line 46 |
| `GET /feed` FALLBACK_ITEMS preserved when DB returns 0 items | ✅ Present, though condition is broader than documented |
| `news` queue registered following existing pattern | ✅ Added to `WorkerName`, `workerNames`, `queues` map, and `startScheduler()` |
| `news_feed_sources` and `news_items` schema models added | ✅ Schema updated; project uses `db push` (no migration files required) |
| Tests cover `safe_score` | ✅ 4 cases via local re-implementation |
| Tests cover topic classification | ✅ 5 cases via local re-implementation |
| Tests cover fallback behaviour | ✅ 1 case |
| Tests cover `runNewsIngestJob` execution | ❌ Function never called in tests (B2) |
| `PATCH /news/items/:id` handles unknown ID safely | ❌ Returns 500 on `P2025` (B1) |
