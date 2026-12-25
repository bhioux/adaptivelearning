# Sprint 9 Review — Evidence Report

Commit: `816a298` feat(ci,infra): Sprint 9  
Diff base: `HEAD~1` (`dae8798`)

---

## 1. Migration SQL (`packages/backend/prisma/migrations/20260101000000_baseline/migration.sql`)

**Table coverage:** 33 models in `schema.prisma`; 33 `CREATE TABLE IF NOT EXISTS` statements in the migration. All table names match exactly. ✓  
**`migration_lock.toml`:** created with `provider = "postgresql"`. ✓  
**`db:migrate` / `db:migrate:deploy` scripts:** added to `package.json`. ✓  
**`IF NOT EXISTS` on tables and indexes:** used throughout all `CREATE TABLE` and `CREATE INDEX` statements. ✓

**BLOCKER — `CREATE TYPE IF NOT EXISTS` is not valid PostgreSQL syntax.**

`migration.sql` line 5:
```sql
CREATE TYPE IF NOT EXISTS "Role" AS ENUM ('STUDENT', 'TUTOR', 'PARENT', 'ADMIN');
```

PostgreSQL has never supported `IF NOT EXISTS` on `CREATE TYPE`. The syntax was added for `CREATE TABLE` (9.1) and `CREATE INDEX` (9.5), but not for `CREATE TYPE`. Running `prisma migrate deploy` against any database will fail immediately with a parse error (`ERROR: syntax error at or near "IF"`), blocking the entire migration.

The commit verification evidence lists `typecheck`, `lint`, `build`, and unit tests — but not an actual `db:migrate:deploy` run against PostgreSQL — so this error was not caught.

**Correction:** Replace line 5 with a `DO` block that traps `duplicate_object`:
```sql
DO $$ BEGIN
  CREATE TYPE "Role" AS ENUM ('STUDENT', 'TUTOR', 'PARENT', 'ADMIN');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
```

---

## 2. `rateLimit.ts` (`packages/backend/src/lib/rateLimit.ts`)

- Imports `redis` from `./redis`. ✓  
- Uses `redis.incr(redisKey)` then `redis.expire(redisKey, ttlSeconds)` when `count === 1`. ✓  
- Full `try/catch`: Redis errors fall through to the existing in-memory sliding-window fallback. ✓  
- Sets `Retry-After` header on rate-limit hit in both paths. ✓  
- Exported signature `rateLimit(options?): (req, res, next) => void` unchanged. TypeScript allows `async () => Promise<void>` to satisfy `() => void` by design; no type error. ✓

---

## 3. Security — `main.ts`

- `import helmet from "helmet"` added (line 3). ✓  
- `import { cors } from "./middleware/cors"` added (line 26). ✓  
- `app.use(helmet())` mounted at line 33, before all routers. ✓  
- `app.use(cors)` mounted at line 34, before all routers. ✓  
- `helmet` added to `dependencies` in `package.json` at `^8.3.1`. ✓  
- `.env.example` annotated with `SECURITY:` comments on `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `BACHS_WEBHOOK_SECRET`, and `CRON_WEBHOOK_SECRET`. ✓

---

## 4. CI YAML (`.github/workflows/ci.yml`)

**`lint-typecheck-build-test` job:** `pnpm audit --audit-level=high` step added. ✓

**`e2e` job:**
- `needs: lint-typecheck-build-test`. ✓  
- `postgres:16-alpine` service with `POSTGRES_DB/USER/PASSWORD`, port `5432`, health-check via `pg_isready`. ✓  
- `redis:7-alpine` service with port `6379`, health-check via `redis-cli ping`. ✓  
- `DATABASE_URL` and `REDIS_URL` env vars set. ✓  
- Steps: install → `db:migrate:deploy` → `db:seed` → Playwright install → Playwright test → artifact upload on failure. ✓  
- `actions/upload-artifact@v4` used. ✓

**`docker-publish` job:**
- `needs: lint-typecheck-build-test`; `if: github.ref == 'refs/heads/master'`. ✓  
- `docker/login-action@v3` for GHCR. ✓  
- `docker/build-push-action@v6` with `push: ${{github.ref == 'refs/heads/master'}}` (evaluates to boolean). ✓  
- Tags: `ghcr.io/<repo>:<sha>` and `:latest`. ✓

**`deploy-staging` job:**
- `needs: docker-publish`; `if: github.ref == 'refs/heads/master'`. ✓  
- `curl -f -X POST "${{secrets.STAGING_DEPLOY_HOOK}}"`. ✓

YAML structure is valid; no indentation or expression syntax issues found.

---

## 5. k6 load test (`packages/backend/load-tests/baseline.js`)

- `vus: 50`, `duration: '30s'`. ✓  
- Thresholds: `http_req_duration: ['p(95)<500']`, `http_req_failed: ['rate<0.01']`. ✓  
- Traffic split: `roll < 0.70` → GET `/healthz` (70%), `roll < 0.90` → GET `/api/v1/courses` (20%), else POST `/api/v1/auth/login` (10%). ✓

---

## 6. DEPLOY.md

Sections present: Prerequisites, Environment Variables Reference, First-Time Deploy, Routine Deploy, Rollback Procedure (application + database PITR), Monitoring, k6 Load Test, Mobile Builds, Notes. All required areas covered. ✓

---

## Summary

One blocker found. All other deliverables are correct.

| # | Area | Result |
|---|------|--------|
| 1 | Migration SQL — table coverage | ✓ |
| 1 | Migration SQL — `CREATE TYPE IF NOT EXISTS` | **BLOCKER** |
| 2 | rateLimit.ts — INCR+EXPIRE, fallback, signature | ✓ |
| 3 | helmet + cors in main.ts | ✓ |
| 4 | CI YAML — all jobs | ✓ |
| 5 | k6 script | ✓ |
| 6 | DEPLOY.md | ✓ |
