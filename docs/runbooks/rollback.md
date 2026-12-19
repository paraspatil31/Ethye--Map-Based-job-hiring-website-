# Operational Runbook: Rollback Procedure

**Target Audience:** Platform Operator, On-Call Engineer  
**Emergency Target:** Complete rollback in **under 5 minutes**

---

## 1. When to Rollback Immediately (Trigger Conditions)

Initiate an emergency rollback without hesitation if ANY of the following occur within 30 minutes of a production deploy:
- **5xx Spike:** HTTP 500/502/503 errors exceed 2% of total requests over any 2-minute window.
- **Deep Readiness Fails:** `/api/readyz` returns 503 or fails to respond for more than 60 seconds.
- **Critical Flow Broken:** Users cannot login, search nearby jobs, or post jobs.
- **Severe Latency:** `p95` response latency exceeds 1500ms platform-wide.
- **Unintended Data Loss / Corruption:** Database writes are failing or corrupting records.

---

## 2. Instant Container Rollback (Fastest - < 2 minutes)

### Option A: PaaS / Cloud Dashboard (Render / Railway / Fly / AWS)
1. Open the hosting control panel.
2. Navigate to **Deployments / Releases**.
3. Locate the previous stable deployment (marked as successful).
4. Click **Rollback to this revision** / **Redeploy previous build**.
5. The platform will immediately start old container instances and route incoming traffic once health checks pass.

### Option B: GitHub Actions Manual Dispatch
1. Go to **Actions** -> **CI/CD Pipeline**.
2. Click **Run workflow**.
3. Choose branch or tag corresponding to the previous stable release.
4. Select `target_env: production`.
5. Approve the production deployment gate.

---

## 3. Database Compatibility & Rollback Considerations

### Rule of Expanding Before Contracting
All JobNearby migrations follow backward-compatible schema principles:
- **Never rename columns/keys** in a single release.
- **Never delete keys** until all running code has ceased reading or writing to them.
- New code must tolerate the absence of new fields.

Because all migrations are backward compatible:
- **Container rollback does NOT require database restoration** in 99% of cases. The previous container code will safely read the upgraded database schema without error.

### When Database Snapshot Restoration Is Required
Only restore the database snapshot if:
1. Destructive data mutation occurred (e.g. data was deleted or incorrectly transformed).
2. Follow the snapshot restoration steps in [`database.md`](database.md).

---

## 4. Post-Rollback Steps

1. Verify system health using the smoke test:
   ```bash
   node scripts/smoke-test.cjs https://api.ethye.com
   ```
2. Check readiness probe:
   ```bash
   curl -i https://api.ethye.com/api/readyz
   ```
3. Announce status to team / war room:
   - "Production rolled back to `<PREVIOUS_SHA>`. System healthy. Traffic normal."
4. Open a post-mortem incident report (see [`incident-response.md`](incident-response.md)).
5. Retain failed deployment logs for root cause analysis before re-triggering any deploy.
