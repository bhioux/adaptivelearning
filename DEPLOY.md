# DEPLOY.md — Adaptive Learning Platform Deployment Runbook

## Prerequisites

- Node 20 (`nvm use 20`)
- pnpm 9 (`npm i -g pnpm@9`)
- Docker Desktop (for local compose)
- Flutter SDK ≥ 3.22 (for mobile builds)
- k6 (standalone binary — https://k6.io/docs/get-started/installation/)
- Neon account (https://neon.tech) — PostgreSQL hosting
- Upstash account (https://upstash.com) — Redis hosting
- Bachs.io account — payment processing
- Cloudinary account — image/avatar storage
- Bunny Stream account — secure video delivery

## Environment Variables Reference

All variables are listed in `packages/backend/.env.example`. Security-critical variables that **must be rotated before production**:

| Variable | Note |
|---|---|
| `JWT_ACCESS_SECRET` | 64-char random secret. `openssl rand -hex 32` |
| `JWT_REFRESH_SECRET` | 64-char random secret. `openssl rand -hex 32` |
| `CRON_WEBHOOK_SECRET` | Match the shared secret configured in cron-jobs.org |
| `BACHS_WEBHOOK_SECRET` | Bachs.io webhook signing secret from the dashboard |

Never commit real secrets. Store all production values in GitHub Actions secrets.

## First-Time Deploy

1. **Provision Neon DB:** Create a project and copy the connection string to `DATABASE_URL`.
2. **Provision Upstash Redis:** Create a database and copy the TLS URL to `REDIS_URL`.
3. **Set GitHub secrets:** In repo Settings → Secrets → Actions, add:
   - `DATABASE_URL` (production Neon URL)
   - `REDIS_URL` (Upstash TLS URL)
   - `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`
   - `BACHS_SECRET_KEY`, `BACHS_WEBHOOK_SECRET`
   - `CRON_WEBHOOK_SECRET`
   - `STAGING_DEPLOY_HOOK` (Render/Fly deploy hook URL)
   - `SEED_PASSWORD` (dev seed only — omit for production seed)
4. **Run migrations:** Before starting the server for the first time:
   ```bash
   pnpm --filter @al/backend db:migrate:deploy
   ```
5. **Seed production data (optional):** The seed script creates dev accounts. Skip in production or run with a rotated `SEED_PASSWORD`.
6. **Trigger CI:** Push to master. CI runs lint → test → Docker publish → staging deploy hook.

## Routine Deploy

1. Merge feature branch to master.
2. CI pipeline runs automatically:
   - `lint-typecheck-build-test` — lint, typecheck, build, unit tests, dependency audit
   - `e2e` — Playwright end-to-end tests against a live Postgres + Redis
   - `docker-publish` — builds and pushes `ghcr.io/<org>/adaptivelearning:<sha>` and `:latest`
   - `deploy-staging` — POSTs to `STAGING_DEPLOY_HOOK` to trigger the staging deployment
3. Smoke test staging manually: open the app, verify login, verify /healthz.
4. Promote to production: update the production host to pull the same image tag, or update the deploy hook URL.

## Rollback Procedure

### Application rollback

1. Revert the commit on master: `git revert <sha> && git push origin master`.
2. CI builds and deploys the reverted image automatically.
3. Alternatively, on the hosting platform (Render/Fly) manually select the previous deploy to roll back without a code change.

### Database rollback

Neon supports Point-in-Time Recovery (PITR):
1. In the Neon console, go to Branches → Create branch from timestamp.
2. Point your `DATABASE_URL` to the new branch.
3. Verify data integrity, then promote the branch to main.

> **Important:** Prisma migrations are forward-only. If a migration introduced a schema change that must be undone, write a new migration (`prisma migrate dev --name revert_<change>`) rather than deleting migration files.

## Monitoring

- **Sentry:** Set `SENTRY_DSN` to the DSN from your Sentry project. Errors and performance traces are automatically captured via `@sentry/node`.
- **OpenTelemetry:** Set `OTEL_ENDPOINT` to your OTLP collector (e.g. Honeycomb, Grafana Cloud). Traces are exported automatically.
- **Health check:** `GET /healthz` returns `{"ok":true,"service":"backend","node":"<version>"}`. Use this for load-balancer and uptime checks.

## k6 Load Test

Run against staging before promoting to production:

```bash
# First obtain a valid bearer token from the staging /auth/login endpoint
k6 run --env TEST_TOKEN=<bearer_token> --env BASE_URL=https://staging.yourdomain.com packages/backend/load-tests/baseline.js
```

Target SLA: p95 latency < 500 ms, error rate < 1%.

## Mobile Builds

```bash
# Android
flutter build apk --release

# iOS
flutter build ipa
```

See Sprint 9 notes for App Store / Play Store submission preparation. Actual submission to stores is a manual gate.

## Notes

- External security pen-test: **pending** — schedule with a third-party vendor before go-live.
- App Store / Play Store submission: **pending** — manual gate after build.
- `db:migrate:deploy` requires a live `DATABASE_URL`. It cannot run without a reachable database.
