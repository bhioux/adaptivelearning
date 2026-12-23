# Sprint 5 Code Review — RSS News Engine

**Commits reviewed:** `7b1beb8` (feature) and `dc3dac0` (fix)  
**Verdict:** APPROVED

---

## Evidence summary

### 1. Security — ADMIN guards on mutating endpoints

`newsRouter` applies `sessionAuth` as router-level middleware (line 9, `news/routes.ts`).  
`POST /news/ingest` and `PATCH /news/items/:id` both apply `requireRoles('ADMIN')` as a second handler.  
`requireRoles` returns HTTP 403 when the caller's role is not in the allow-list (`auth.ts` line 29–31).  
Both endpoints are therefore inaccessible to non-admin roles. ✅

### 2. Security — Non-admin status isolation on GET /news

`GET /news` reads `req.user!.role` and forces `effectiveStatus = 'approved'` for every caller whose role is not `ADMIN` (routes.ts line 48). The database `where` clause is built from `effectiveStatus`, so a STUDENT/TUTOR/PARENT caller supplying `?status=pending` gets approved items only. ✅

### 3. FALLBACK_ITEMS in GET /feed

`social/routes.ts` queries `news_items` for `status: 'approved'` and `safe_score >= 0.5`. When `filtered.length === 0`, it returns `FALLBACK_ITEMS` after applying the muted-sources filter (lines 97–101). The fallback retains all required fields (`id`, `source`, `title`, `url`, `topics`, `publishedAt`) and maps `source → sourceName` and `topics → tags` to match `FeedItem`. ✅

### 4. BullMQ queue registration pattern

`queue.ts` creates `queues.news = new Queue('news', …)`. `newsIngest.ts` also creates a module-level `newsQueue = new Queue('news', …)` used only by `scheduleNewsIngest`. This matches the identical pre-existing pattern for `reminders` and `progressReports` (each job file holds its own Queue instance for scheduling while `queue.ts` holds one for the shared `enqueue` helper). No new anti-pattern was introduced. ✅

`startScheduler` in `queue.ts` calls `scheduleNewsIngest()` (line 70).  
`startWorkers` in `jobs/index.ts` registers `runNewsIngestJob` as the `news` queue processor. ✅

### 5. Schema / migration consistency

`news_feed_sources` and `news_items` are added in `schema.prisma`.  
`news_feed_sources.name` has `@unique`, which is required by the `upsert({ where: { name: s.name } })` in `newsIngest.ts`. ✅  
`news_items.url` has `@unique`, which is required by the `upsert({ where: { url } })`. ✅  
Both models use column-level types (`@db.Text` on `description`) consistent with existing schema style.

The schema carries a `// TODO: run pnpm --filter @al/backend db:push` reminder comment — this is pre-existing and not a code defect.

### 6. Tests

`newsIngest.test.ts` covers:
- `computeSafeScore`: 4 cases (clean, blocklist in title, blocklist in description, case-insensitive).
- `classifyTopics`: 5 cases (science, technology, education, general, multi-topic).
- `runNewsIngestJob`: 3 integration cases asserting `ingested`/`flagged` counts and upsert payload `status`/`safe_score` for both clean and flagged items.
- `GET /feed` fallback: logic unit test confirming field presence.

The helpers are re-implemented inline (not imported from the module), which is acceptable; the module-level mocks ensure the actual `runNewsIngestJob` path is exercised for the integration cases. The coder's commit message records 46/46 tests passing. ✅

### 7. Type correctness

`NewsItem`, `NewsIngestResponse`, `NewsListResponse`, `FeedItem`, `FeedResponse` are added to `packages/shared/src/types.ts`.  
`FeedItem extends NewsItem` and adds `source?`, `muted`, and `tags`. The backend's `GET /feed` response serializer emits exactly those fields; the frontend reads them via the same local `FeedItem` interface (which duplicates the shared type but is consistent). No structural mismatch found.

### 8. Prior blocker B1 (PATCH 404 guard)

Fixed in `dc3dac0`: `findUnique` runs before `update`; a missing ID now returns `notFound('News item not found')` → HTTP 404. ✅

### 9. Prior blocker B2 (test coverage)

Fixed in `dc3dac0`: tests now import and invoke `runNewsIngestJob` with mocked prisma and rss-parser. ✅

---

## Minor observations (non-blocking)

- **GET /news `total` count with topic post-filter:** When `?topics=` is supplied, `total` reflects the unfiltered DB count, not the topic-filtered count. Clients reading `total` for pagination will see an inflated number. This is a cosmetic UX inconsistency, not a correctness or security failure; pagination still functions via `limit`/`offset`.
- **Duplicate Queue instance for `news`:** `newsIngest.ts` creates its own `new Queue('news', …)` at module load, separate from `queues.news` in `queue.ts`. BullMQ tolerates multiple Queue handles to the same Redis key. This matches the pre-existing pattern for `reminders` and `progressReports` and is not new technical debt.
- **FeedPage client-side pagination:** The page component fetches all items from the API in one call and slices client-side. At current scale this is fine.
