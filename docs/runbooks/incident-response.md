# Operational Runbook: Incident Response & Data Breach Protocol

**Target Audience:** Incident Commander, Platform Operators, Privacy Officer  
**Scope:** Service Disruption, Security Incidents, and Indian DPDP Personal Data Breaches

---

## 1. Severity Classification Matrix

| Severity | Description | Target Response | Target Resolution | Escalation |
|---|---|---|---|---|
| **P1 - Critical** | Platform outage, database unavailable, active security compromise, or data loss. | **< 15 minutes** | **< 2 hours** | Founder, Tech Lead, Operator on call |
| **P2 - Major** | Core feature impaired (e.g., alert fanout stalled, search failing, 5xx > 2%). | **< 30 minutes** | **< 4 hours** | On-call engineer, Tech Lead |
| **P3 - Minor** | Non-critical feature degraded (e.g. admin report export slow, avatar upload failing). | **< 4 hours** | **< 24 hours** | Development team |
| **P4 - Low** | Cosmetic glitches, non-blocking UI anomalies. | Next business day | Next sprint | Normal ticket triage |

---

## 2. Incident Response Workflow

### Phase 1: Detection & Triage
1. Alert fires (from BetterStack / Sentry / user report).
2. Primary on-call acknowledges alert in team channel.
3. Determine Severity (P1/P2/P3/P4).
4. For P1/P2: Open an Incident War Room (Slack / Discord channel `#incident-<DATE>`).
5. Designate roles:
   - **Incident Commander (IC):** Directs investigation and coordinates tasks.
   - **Communications Lead:** Drafts customer updates and status page notices.

### Phase 2: Containment & Stabilization
1. Apply appropriate [Kill-Switches](kill-switches.md) if under DDoS, credential stuffing, or worker runaway.
2. If triggered by a bad deployment, execute [Rollback Runbook](rollback.md) immediately.
3. Capture diagnostic logs and system metrics before restarting or terminating containers.

### Phase 3: Resolution & Verification
1. Verify system health using the smoke test:
   ```bash
   node scripts/smoke-test.cjs https://api.ethye.com
   ```
2. Confirm `/api/readyz` returns status `ready`.
3. Monitor error rates for at least 30 minutes.

### Phase 4: Post-Mortem & Review
- Complete a blameless post-mortem document within 48 hours for all P1 and P2 incidents.
- Track remediation action items with owners and due dates.

---

## 3. Indian DPDP Act & CERT-In Personal Data Breach Protocol

Under the **Digital Personal Data Protection Act (DPDP Act 2023)** and **CERT-In Directives**:

### CERT-In Cybersecurity Incident Reporting
- **Deadline:** Within **6 hours** of noticing the incident.
- **Reporting Channel:** Email `incident@cert-in.org.in` or via CERT-In portal.
- **Mandatory Log Retention:** System and application logs must be securely preserved for **180 days** within Indian jurisdiction.

### Data Protection Board of India (DPBI) & Data Principal Notification
If personal data (identities, phone numbers, resumes, location history) is compromised:
1. **Notify Data Protection Board (DPBI):**
   - Nature of breach, affected systems, estimated number of individuals impacted.
   - Immediate containment actions taken.
   - Contact details of Data Protection Officer (DPO).
2. **Notify Affected Users (Data Principals):**
   - Clear, plain-language description of what data was accessed.
   - Potential risks and recommended precautions (e.g., password reset, revoking sessions).
   - Contact channel for assistance.

---

## 4. Status Communication Templates

### Public Status Page - Incident Acknowledged (P1)
> **Investigating - Service Disruption**  
> We are currently investigating an issue affecting JobNearby services. Users may experience difficulty loading listings or logging in. Our engineering team is actively working to resolve the issue. Next update in 20 minutes.

### Public Status Page - Incident Resolved
> **Resolved - All Systems Operational**  
> The issue affecting job search and login has been fully resolved. All services are operating normally. We apologize for any inconvenience caused.
