# Operational Runbook: Deployment Procedure

**Target Audience:** Platform Operator, DevOps  
**System:** JobNearby / Ethye Platform  
**Target Environments:** Staging (`staging-api.ethye.com`), Production (`api.ethye.com`)

---

## 1. Overview & Architecture

JobNearby deploys as an immutable Docker container running Node 22 on Alpine Linux.
- **Port:** `8080`
- **Health Checks:**
  - Liveness: `GET /api/healthz` (200 OK)
  - Readiness: `GET /api/readyz` (200 OK with DB ping and worker status)
- **Deployment Strategy:** Rolling zero-downtime container replacement. Old containers drain connections gracefully over 10 seconds.

---

## 2. Pre-Deployment Checklist

Before deploying any commit to production:
1. [ ] **CI Passing:** The commit must have passed all tests, typechecks, security scans, and Playwright E2E tests in GitHub Actions.
2. [ ] **Staging Verified:** The change must have run successfully on Staging for at least 30 minutes with zero unexpected 5xx errors.
3. [ ] **Database Migrations Reviewed:** If schema changes are included, verify backward compatibility (expanding before contracting). Check that migration scripts are idempotent.
4. [ ] **Database Snapshot:** For any schema migration, take an on-demand snapshot in MongoDB Atlas (`docs/runbooks/database.md`).
5. [ ] **Website Freeze Respected:** Ensure Decision D5 is preserved (`apps/client` untouched).

---

## 3. Staging Deployment

### Automated Trigger
Every push or merge to the `main` branch automatically builds and deploys to Staging via GitHub Actions.

### Verification
Run the smoke test script against staging:
```bash
node scripts/smoke-test.cjs https://staging-api.ethye.com
```

Expected output:
- `[PASS] https://staging-api.ethye.com/api/healthz returned HTTP 200`
- `[PASS] https://staging-api.ethye.com/api/readyz returned HTTP 200`

---

## 4. Production Deployment

### Manual Approval Gate
Production deployments are gated behind GitHub Environment `production`.
1. Navigate to **Actions** in GitHub repository.
2. Select the latest successful pipeline on `main`.
3. Click **Review Deployments** on the `deploy-production` job.
4. Enter an approval note (e.g., `Approved release v0.9.2 - OPS-002`) and approve.

### CLI / Direct Container Deployment (Alternative)
If deploying directly to a container PaaS (Render / Railway / Fly / AWS ECS):
1. Build the production image:
   ```bash
   docker build -t ethye-server:latest -f apps/server/Dockerfile .
   ```
2. Run database migrations:
   ```bash
   # From a secure bastion or one-off runner:
   pnpm --filter @workspace/server migrate up
   ```
3. Deploy the container image:
   ```bash
   docker tag ethye-server:latest registry.your-paas.com/ethye-server:<GIT_SHA>
   docker push registry.your-paas.com/ethye-server:<GIT_SHA>
   ```

---

## 5. Post-Deployment Verification

1. Run the smoke test immediately:
   ```bash
   node scripts/smoke-test.cjs https://api.ethye.com
   ```
2. Verify deep readiness endpoint:
   ```bash
   curl -s https://api.ethye.com/api/readyz | jq .
   ```
   Must return:
   ```json
   {
     "status": "ready",
     "database": "connected",
     "worker": { "running": true },
     "buildId": "..."
   }
   ```
3. Monitor logs for 15 minutes:
   - Check error rate (`level >= 50` in Pino logs).
   - Check response latencies (`p95 < 250ms`).
   - If error rate exceeds 1%, execute [Rollback Runbook](rollback.md) immediately.
