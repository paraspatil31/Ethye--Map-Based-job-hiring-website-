# Operational Runbook: Monitoring, Metrics & Alert Thresholds

**Target Audience:** DevOps, Platform Operators  
**Monitoring Stack:** Cloud Monitoring (BetterStack / Sentry / UptimeRobot / PaaS Metrics)

---

## 1. Health Probe Endpoints

| Endpoint | Probe Type | Frequency | Success Criteria | Failure Action |
|---|---|---|---|---|
| `/api/healthz` | **Liveness** | Every 30s | HTTP 200 within 2000ms | Restart container if 3 consecutive checks fail. |
| `/api/readyz` | **Readiness** | Every 10s | HTTP 200 (`status: "ready"`, DB connected) | Remove instance from traffic load balancer. |

---

## 2. Key Alert Thresholds & Severity

| Metric | Warning Threshold | Critical Threshold | Severity | Immediate Action |
|---|---|---|---|---|
| **API Availability** | 1 failed ping | 2 consecutive failed pings | **P1** | Check container status, check MongoDB Atlas connectivity. |
| **5xx Error Rate** | > 1% over 5m | > 5% over 2m | **P1** | Inspect Pino error logs, consider rolling back last deploy. |
| **p95 Request Latency** | > 500ms over 5m | > 1500ms over 2m | **P2** | Check slow MongoDB queries, verify indexes (`2dsphere`). |
| **Alert Fanout Lag** | Pending jobs > 5m | Pending jobs > 15m | **P2** | Check `/api/readyz` worker status; restart worker loop. |
| **Container Memory** | RSS > 350MB (70%) | RSS > 450MB (90%) | **P2** | Check memory leak in in-memory caches, recycle container. |
| **Auth Abuse (429/401)** | > 20 failures/min | > 100 failures/min | **P2** | Review IP blocklist, activate Turnstile bot protection. |

---

## 3. Pino Structured Logging & Privacy Rules

All logs emitted by `apps/server` follow strict privacy protection:
- **Scrubbed Fields:** Passwords, tokens, cookies, auth headers, and user GPS coordinates (`*.coordinates`, `*.homeLocation`) are automatically redacted by Pino.
- **Request Correlation:** Every log entry includes `reqId` matching the HTTP response header `X-Request-Id`.
- **Querying Logs by Request ID:**
  ```bash
  # In cloud log viewer or terminal:
  pnpm exec pino-pretty < server.log | grep "reqId\":\"<ID>\""
  ```

---

## 4. Monitoring Service Configuration Guide (BetterStack / UptimeRobot)

1. **Create Liveness Monitor:**
   - URL: `https://api.ethye.com/api/healthz`
   - Method: `GET`
   - Expected Status: `200`
   - Check Interval: `30 seconds`
   - Alert Channel: Email / Slack / Telegram webhook
2. **Create Deep Readiness Monitor:**
   - URL: `https://api.ethye.com/api/readyz`
   - Method: `GET`
   - Expected String in Body: `"status":"ready"`
   - Check Interval: `60 seconds`
   - Alert Channel: DevOps Slack / Pager channel
