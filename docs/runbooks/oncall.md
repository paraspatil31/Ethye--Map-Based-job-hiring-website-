# Operational Runbook: On-Call Rotation & Escalation Policy

**Target Audience:** Engineering Team, Operators, Incident Handlers  
**Timezone:** Indian Standard Time (IST, UTC+5:30)

---

## 1. On-Call Responsibilities & Coverage

During the Neighborhood Beta launch:
- **Active Hours:** 08:00 IST – 22:00 IST (Peak usage window for local job seekers and neighborhood employers).
- **Off-Hours Coverage:** Automated P1 critical alerting (outage / data loss) escalates directly via phone / SMS / push notification.
- **Acknowledgement Target:**
  - **P1:** Within **15 minutes**
  - **P2:** Within **30 minutes**

---

## 2. Escalation Hierarchy

```mermaid
flowchart TD
    Alert[Automated Alert Fired] --> Primary[Level 1: Primary On-Call Engineer]
    Primary -->|Unacknowledged in 15m or Unresolved in 45m| Secondary[Level 2: Tech Lead / Secondary]
    Secondary -->|Unresolved in 90m or Severe Breach| Founder[Level 3: Platform Lead / Founder]
```

### Escalation Directory (Fill with Active Contacts)

| Role | Name | Primary Channel | Secondary Channel |
|---|---|---|---|
| **Primary On-Call** | Operator Rota (Weekly) | Slack: `@oncall-primary` | Mobile Phone / SMS |
| **Secondary / Tech Lead** | Technical Lead | Slack: `@tech-lead` | Mobile Phone |
| **Data Protection Officer (DPO)** | Privacy Officer | Email: `privacy@ethye.com` | Phone |
| **Platform Founder** | Founder | Slack: `@founder` | Phone |

---

## 3. Shift Handover Checklist

Conducted every Monday at 10:00 IST:
1. [ ] **Review Past Incidents:** Any open P2/P3 tickets or recent alerts.
2. [ ] **Check Quotas & Resources:**
   - MongoDB Atlas disk space and connection count.
   - Transactional email quota (Brevo / Resend).
   - Cloudflare Turnstile request count.
3. [ ] **Pending Migrations / Deploys:** Review upcoming releases scheduled for the week.
4. [ ] **Verify Contact Details:** Confirm phone numbers and notification settings in monitoring tools.
