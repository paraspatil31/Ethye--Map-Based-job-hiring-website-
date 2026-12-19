# Operational Runbook: Emergency Kill-Switches

**Target Audience:** Platform Operators, Security Incident Responders  
**Purpose:** Rapid containment of runaway loops, abusive traffic, credential stuffing, or third-party quota exhaustion.

---

## 1. Available Kill-Switches & Environment Toggles

| Switch / Variable | Default | Emergency Value | Effect / Mitigation |
|---|---|---|---|
| `ADMIN_ENABLED` | `true` | `false` | Immediately closes all `/api/admin/*` endpoints with HTTP 503. Blocks all admin actions if admin panel is under credential attack or compromised. |
| `ALERT_WORKER_ENABLED` | `true` | `false` | Suspends the background alert fanout loop without stopping the main web server. Halts email and SSE push dispatch during email provider quota exhaustion or runaway alert storms. |
| `TURNSTILE_SECRET_KEY` | *(Secret)* | *(Enforced)* | Enforces Cloudflare Turnstile token validation on auth endpoints (`/login`, `/register`). Rejects automated bot attacks. |
| `TRUST_PROXY` | `0` | `1` / `true` | Instructs Express to parse `X-Forwarded-For` from reverse proxy / CDN (Cloudflare). Ensures IP-based rate limiting functions accurately under attack. |

---

## 2. Procedure: Activating an Emergency Kill-Switch

### Step 1: Set Variable in PaaS / Cloud Dashboard
1. Log in to the hosting provider (Render / Railway / Fly / AWS ECS).
2. Go to **Environment Variables**.
3. Add or update the variable (e.g., `ALERT_WORKER_ENABLED=false`).
4. Save and trigger a rolling restart of the container service.

### Step 2: Verification
1. Check the server logs on startup:
   ```
   [alert-fanout] Alert worker is disabled via ALERT_WORKER_ENABLED=false.
   ```
2. Verify deep readiness endpoint:
   ```bash
   curl -s https://api.ethye.com/api/readyz | jq .worker
   ```
   Should reflect the updated worker state:
   ```json
   { "running": false }
   ```

---

## 3. Procedure: Deactivating & Resuming Normal Operations

Once the underlying incident or quota constraint is resolved:
1. Revert the variable back to its normal state (e.g. `ALERT_WORKER_ENABLED=true`).
2. Restart the container service.
3. Check worker health via `/api/readyz` to verify worker resumes cleanly.
4. Run pending job sweep:
   The alert service will automatically resume processing any backlogged pending alerts via `sweepPendingJobAlerts()`.
