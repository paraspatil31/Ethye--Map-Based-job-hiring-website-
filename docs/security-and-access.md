# JobNearby — Security and Access

> Findings below come from reading the uploaded code. Severity: **Critical** = fix before anything else, **High** = fix before public launch, **Medium** = fix in MVP, **Low** = hardening.
>
> Status note (23 Oct 2026): section 1 records the 1 Oct 2026 audit. For current status see the checklist in section 7 and `docs/security-audit-SEC-006.md`. Section 8 covers the native mobile app.

## 1. Security audit of the current code

### 1.1 Critical

| # | Finding | Where | Impact | Fix |
|---|---|---|---|---|
| C1 | **Real-looking secrets are committed.** `.env.example` contains what appears to be a live MongoDB Atlas connection string (with username and password) and a JWT secret. `.replit` `[userenv.shared]` contains another `JWT_SECRET`. A real `.env` file is also inside the zip. | `.env.example`, `.replit`, `.env` | Anyone with the zip/repo can read/modify the whole database and forge login tokens for any user. | **Rotate now:** change the Atlas DB user password, create a new JWT secret, remove secrets from files and git history (`git filter-repo`/BFG), keep `.env.example` with placeholders only, store real values in Replit Secrets. Restrict Atlas network access (IP allow-list). Treat all existing secrets as compromised. |
| C2 | **Any logged-in user can edit or delete any other user.** `PUT /users/:id` and `DELETE /users/:id` require a token but never check that `:id` equals the caller (or that the caller is admin). | `user.controller.ts`, `user.routes.ts` | Account takeover of profiles, mass deletion of users. | Enforce `req.auth.userId === :id` or admin role. Prefer `/me` endpoints. |
| C3 | **Unauthenticated user listing and creation.** `GET /users` returns every user (name, email, location, and more), `GET /users/:id` is public, and `POST /users` lets anyone create accounts (including recruiters) without limits. | `user.routes.ts` | Full PII leak; spam accounts; role abuse. | Remove these public routes. Registration only via the auth flow with verification and rate limits. Admin-only user listing. |
| C4 | **Public `GET /users/nearby-seekers`** returns seeker profiles with precise `geoLocation` to anyone. | `user.controller.ts`, `MapExplorer.tsx` | Exposes people's home locations and personal data. Stalking and safety risk. | **Delete the endpoint and the map layer entirely** (decision D2: employers never see seeker location). No replacement. |

### 1.2 High

| # | Finding | Fix |
|---|---|---|
| H1 | `GET /events` (SSE) and `POST /notify/apply` are **unauthenticated**; the role is taken from a query string (`?role=recruiter`), so anyone can subscribe as a recruiter or spam every recruiter with fake "applicant" events. | Authenticate SSE via cookie/token; derive role from the token; send events only to the specific job owner; drop `/notify/apply` (server creates events when a real application is saved). |
| H2 | No **rate limiting** on login/register. | `express-rate-limit` + Redis; per-IP and per-account lockout/backoff; CAPTCHA after repeated failures. |
| H3 | `cors()` allows **all origins**; no `helmet` security headers. | Allow-list origins; add `helmet` (CSP, HSTS, X-Content-Type-Options, frame-ancestors). |
| H4 | JWT in **`localStorage`** (`jn_token`), 7-day lifetime, no refresh, no revocation. XSS anywhere = token theft. | Short-lived access token (≈15 min) + rotating refresh token in `httpOnly; Secure; SameSite=Lax` cookie; server-side revocation list. |
| H5 | **No input validation** beyond a few `if` checks. Query parameters (`type`, `search`, `page`, `limit`, `radius`) are used directly in Mongo filters; job fields are unbounded in length. | Zod schemas on every route (body, query, params); reject unknown keys; cap lengths; coerce numbers; use `mongo-sanitize`-style protection against `$`-operators. |
| H6 | Applications are **not stored or authorised** server-side; recruiter/seeker dashboards use hard-coded mock data. Any future implementation must not copy this pattern. | Build Application model with ownership checks (see §3). |

### 1.3 Medium

| # | Finding | Fix |
|---|---|---|
| M1 | Password policy is only "≥ 8 chars"; no breach check. | If passwords stay (admins only), require 10+ chars, check against common-password list. |
| M2 | Register response distinguishes "email already exists" (user enumeration); login messages are generic (good). | Return the same generic response for register, login and password reset whether or not the email exists. |
| M3 | Server-side calls to public **Nominatim** without a proper User-Agent/caching; browser also calls it directly. | Server-side geocoding proxy with cache and a compliant provider; rate-limit. |
| M4 | Error handler returns `err.message` in non-production and Mongo validation messages verbatim in all environments. | Return generic messages + error codes; log details server-side only. |
| M5 | `express.json()` has no explicit body size limit. | `express.json({ limit: "100kb" })`. |
| M6 | `mongodb-memory-server` fallback silently swaps to an in-memory DB if Atlas fails in non-prod. | Fine for dev, but log loudly and never enable in staging/production (already blocked in production). |
| M7 | `.replit` exposes several ports (5173, 8080, 8081, 8082, 25351). | Expose only what is needed. |
| M8 | Dev `allowedHosts: true` in Vite config. | Dev only; ensure not used in production build/preview. |

### 1.4 Low / hygiene
- Add `pnpm audit` in CI; `minimumReleaseAge: 1440` in `pnpm-workspace.yaml` is a good supply-chain control — keep it.
- pino already redacts `authorization` and `cookie` headers (good). Also redact `phone`, `email`, `password` and token fields.
- Add `robots.txt` rules for authenticated pages.
- `Users.tsx`, `UserForm.tsx`, `UserList.tsx` are admin-style demo pages exposed at `/users` to everyone. Remove or gate behind admin.

## 2. Roles and access model

### 2.1 Roles
| Role | Description |
|---|---|
| **Guest** | Not logged in. Can browse map and job list (public fields only). |
| **Seeker** | Verified email or Google account. Can apply, save jobs, manage own profile, alerts. |
| **Employer** | Verified email + business profile. Can post jobs, see applicants for own jobs. |
| **Admin / Moderator** | Internal. Verify businesses, remove jobs, suspend users, view reports. |

A user may hold both `seeker` and `employer` roles (e.g., a shop owner who also looks for work).

### 2.2 Permission matrix

| Action | Guest | Seeker | Employer | Admin |
|---|:-:|:-:|:-:|:-:|
| View job list / map (public fields) | ✅ | ✅ | ✅ | ✅ |
| View job contact number | ❌ | ✅ (if employer allows) | ✅ own | ✅ |
| Apply to job | ❌ | ✅ | ❌ | ❌ |
| Save job / create alert | ❌ | ✅ | ❌ | ❌ |
| Edit own profile | ❌ | ✅ | ✅ | ✅ |
| Create job | ❌ | ❌ | ✅ (verified email) | ✅ |
| Edit/close **own** job | ❌ | ❌ | ✅ | ✅ any |
| See applicants of **own** job | ❌ | ❌ | ✅ | ✅ |
| See seeker profile | ❌ | own only | only applicants to own jobs, and only the fields the seeker chose to share — **never location or distance** | ✅ |
| List all users | ❌ | ❌ | ❌ | ✅ |
| Verify business / remove job / suspend user | ❌ | ❌ | ❌ | ✅ |
| Report job/user | ❌ | ✅ | ✅ | — |

### 2.3 Enforcement rules (for developers)
1. **Deny by default.** Every route declares `requireAuth` + `requireRole` (or is explicitly public).
2. **Seeker location is write-only.** No endpoint, projection, log line, notification or UI may return a seeker's location (exact, rounded, area, or distance) to anyone but that seeker. Add a test that scans API responses for `homeLocation`/`geoLocation` on user objects.
3. **Ownership check in the query,** not after: e.g. `Job.findOne({ _id, businessId: { $in: myBusinessIds } })`.
4. **Never trust the client for role, userId, or businessId.** Take them from the verified token/session.
5. **Whitelist fields** on update (already done in `updateJob`; keep and extend). Never allow `role`, `status`, `verification`, `roles`, or `phone` to be changed through profile update.
6. **Response DTOs.** Use explicit projections. Never return `passwordHash`, tokens, or another user's phone/email.
7. **Public job fields:** id, title, category, type, pay, address (approximate if home-based), location, business name, posted date, contact only per employer preference.

## 3. Authentication design (target, no paid SMS)
- **Sign-in methods:** Continue with Google (verify the Google ID token on the server) and email + password with a verification link. No SMS OTP at launch (decision D1).
- **Passwords:** hash with bcrypt (cost 12, already used) or argon2id; minimum 10 characters; check against a common-password list; password reset by emailed one-time link (hashed token, 30-minute expiry, single use).
- **Email verification required** before applying to a job or posting a job.
- **Sessions:** access token JWT (15 min), refresh token (30 days, rotating, stored hashed, revocable). Cookies `httpOnly`, `Secure`, `SameSite=Lax`; CSRF protection for cookie-authenticated mutating requests.
- **Anti-abuse (replaces OTP):** Cloudflare Turnstile on register/login/forgot-password; rate limits per IP and per email with lockout/backoff; block disposable-email domains; per-account daily caps (jobs posted, applications sent); trust score reduced by reports.
- **Phone number:** stored as an optional contact detail, validated for format only, shown to an employer only after the seeker applies. Treat as unverified everywhere in the UI ("not verified").
- **Admins:** email + password + TOTP 2FA required.
- **Re-auth** (password or Google) for sensitive actions: change email, delete account.
- **Future:** phone OTP can be added later without changing the model (`phoneVerifiedAt`).

- **Mobile app (MOB-001):** same methods and abuse controls, with app-specific storage and token handling in section 8.

## 4. Data protection and privacy (India — DPDP Act 2023)
| Topic | Requirement |
|---|---|
| Consent | Explicit, granular consent at signup for profile visibility to employers and for location use. Store consent record + timestamp. |
| Purpose limitation | Location is used only for job matching and alerts. |
| Data minimisation | No résumé, email or exact address required to apply. |
| Location privacy | **Seeker location is never exposed to employers or any other user** (no coordinates, no area, no distance). It is used only for the seeker's own job search and alerts and is never returned by any API. Job locations (business premises) are public. |
| Contact privacy | Seeker phone shared with an employer only after the seeker applies (or explicitly opts in). Employer phone shown per job setting. Consider masked calling later. |
| Rights | Access/export, correction, deletion (`DELETE /me` hard-deletes or anonymises within 30 days), grievance officer contact page. |
| Minors | Age gate: 18+ by default. Part-time student roles for 16–17 need explicit policy and legal review before enabling. |
| Retention | Applications and messages: delete/anonymise 12 months after job closes; auth/security logs 30 days. |
| Breach | Incident runbook; notify Data Protection Board and affected users as required. |
| Processors | List and contract with hosting, email, analytics vendors (and SMS if added later). Keep data in India region where possible. |

## 5. Trust and safety (job-marketplace specific)
- **Scam prevention:** block postings that ask seekers for money ("registration fee", "security deposit"), and auto-flag phrases; show a safety tips banner on apply.
- **Business verification tiers:** email-verified → shop photo + address → GST/Udyam number → "Verified" badge.
- **Moderation queue:** first job by a new employer is reviewed; later jobs auto-publish with post-hoc review and report-driven removal.
- **Reporting/blocking** on every job and profile.
- **Abuse limits:** max active jobs per unverified employer (e.g., 3), max applications per seeker/day (e.g., 50).
- **Safety for seekers meeting employers:** in-app tips (meet at business premises, tell someone), and hide seeker location.

## 6. Infrastructure security
- Atlas: IP allow-list or private endpoint, least-privilege DB user, TLS only, backups + tested restore, audit logs on production.
- Secrets: platform secret manager; separate secrets per environment; rotation schedule (90 days).
- HTTPS everywhere (HSTS); WAF/CDN (Cloudflare) with bot protection on auth endpoints.
- Dependency hygiene: Dependabot/Renovate, `pnpm audit` in CI, lockfile committed (present).
- Logging: structured, PII-redacted; alert on spikes of 401/403/429.
- Uploads: signed URLs, content-type + size limits, virus scan, strip EXIF (GPS) from photos.

## 7. Security acceptance checklist (gate for public launch)
- [x] All committed secrets cataloged for rotation; `.env` untracked and verified with CI scanner (SEC-006 Workstream 1).
- [x] Users routes locked down (C2, C3, C4 fixed with automated tests proving 401/403 and allow-list serializers).
- [x] SSE authenticated with JWT algorithm pinning (`HS256`); notify endpoints authenticated (SEC-004, SEC-006).
- [x] Zod validation on environment and inputs; body size limits enforced (`100kb` global body parser cap).
- [x] Rate limiting active; CORS restricted to allowed origins in production; standard security headers added (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, etc.).
- [x] Access token in 15-min JWT / rotating refresh token in httpOnly cookie with tokenVersion revocation (AUTH-003, SEC-006).
- [x] Ownership and IDOR tests for jobs, applications, profiles, and notifications (SEC-006 Workstream 2 & 4).
- [x] Upload paths enforce server-side size limits, magic bytes (PDF & DOCX with `word/document.xml`), and path traversal sanitization (SEC-006 Workstream 3).
- [x] AI agent safety rules formalized in `docs/agent-safety.md` and enforced via CI secret checks (SEC-006 Workstream 5).
- [ ] Production Atlas secret rotation and IP allow-list configuration by human administrator.
- [ ] Incident runbook and formal DPDP grievance officer contact page published.

## 8. Mobile app security (MOB-001)

### 8.1 Tokens and storage
- Access token in memory only. Refresh token only in the platform secure store (Android Keystore). Nothing sensitive in plain app storage, logs, crash reports or analytics.
- Single in-flight refresh: parallel requests wait for one refresh, because reusing a rotated token triggers global revocation (AUTH-003).
- Logout clears secure storage, query cache, recent searches and the device push token.
- `allowBackup` disabled so tokens and caches are not copied into device backups.

### 8.2 Network and bundle
- HTTPS only; cleartext traffic blocked. Certificate pinning is not in v1 (operational risk); revisit later.
- Everything in the app bundle is public. No secrets in it. Any maps key is restricted by package name and signing SHA. Client config contains only public values.
- Release builds use code shrinking (R8). Debug builds never connect to production.

### 8.3 Deep links
- HTTPS App Links verified by `assetlinks.json` on the production domain, plus a custom scheme.
- Route allow-list: `jobs/:id`, `businesses/:id`, `auth/verify-email`, `auth/reset-password`, `notifications/:id`. Anything else opens Home.
- All link parameters are untrusted: validate ids, send tokens only to the API, never log or store them, no open redirects.
- Links that need login go to login first, then return to the target.

### 8.4 Push notifications
- Payload carries only `notificationId`, `type`, `jobId`, `forRole` and short localized text. No coordinates, phone numbers, emails or application contents (decision D2 and DPDP).
- Device tokens are per device, capped per user, deleted on logout and pruned when FCM reports them invalid.
- Prefer direct FCM from the server over a third-party relay unless pre-flight check 23 approves otherwise.

### 8.5 Abuse protection on mobile
- Turnstile is browser-oriented. Mobile approach is decided in pre-flight check 8 (WebView-hosted widget, or rate limits plus email verification until native attestation is added).
- Rate limits must account for shared mobile carrier IPs (check 13).

### 8.6 Location
- Foreground location only, requested in context after a user tap, never on launch. Seeker location is used for search only and never reaches employer-facing responses (D2).

### 8.7 Credentials and releases (human only)
- Android signing keystores, Play Console access, Firebase service accounts and production OAuth secrets are never given to coding agents (see `docs/agent-safety.md` section 1.5).
- A human hosts `assetlinks.json`, creates the store listing, completes the Data Safety form and publishes the privacy policy.

### 8.8 Website freeze
- MOB PRs must not change `apps/client`. Backend changes are additive. Website unit tests and E2E suites must stay green on every backend change.

### 8.9 Mobile acceptance checklist (gate for the mobile release)
- [ ] Refresh token only in secure storage; single-flight refresh test passes.
- [ ] Logout clears secure storage, caches, recents and the device token.
- [ ] Deep-link allow-list and malformed-URL tests pass; no token appears in logs.
- [ ] Push payloads verified to contain no personal or location data.
- [ ] Bundle scan finds no server secrets; maps key restricted.
- [ ] `allowBackup` disabled; HTTPS only; release build shrunk.
- [ ] Privacy policy URL, Data Safety form and DPDP review completed by a human.

## 9. Administrative Backoffice & Moderation Security (ADMIN-001, AUTH-005)

### 9.1 Role Isolation & Privilege Escalation Defenses
- Internal type `StoredRole = "seeker" | "recruiter" | "admin"`.
- Public input normalization `normalizeRole` and `CanonicalRole` strictly restrict inputs to `"seeker" | "recruiter"`.
- Any attempt to pass `"admin"` to public registration, `/api/me`, `/api/users/add-role`, or mobile auth fails validation and is rejected.
- Admin role can only be granted via an interactive human-run CLI script (`apps/server/src/scripts/grant-admin.ts`) requiring typed confirmation `CONFIRM_GRANT_ADMIN` and an audit log record. In production, an explicit `--allow-production` flag is mandatory.

### 9.2 Admin Authentication, Sessions, and Re-Authentication
- Separate dedicated endpoints mounted under `/api/admin/auth/*`.
- Two-Factor Authentication (TOTP) is enforced; credentials return a temporary token until 6-digit TOTP verification passes.
- Short sessions: Access tokens expire in 15 minutes and live in client memory only. Refresh tokens are scoped to httpOnly cookies (`__Host-admin_rt`) with an absolute 8-hour maximum session ceiling (`ADMIN_SESSION_MAX_HOURS`).
- High-risk destructive actions (ban, suspend, remove job, restore job) require recent re-authentication (`requireRecentReauth`), verifying an `X-Admin-Reauth` elevation token created within the last 15 minutes.
- Production Gate: Admin router refuses to mount in production unless `ADMIN_ENABLED === "true"` and TOTP secrets are configured.

### 9.3 Idempotent 8-Step Ban Procedure & Peppered Identity Blocklist
When an administrator executes a user ban (`POST /api/admin/users/:id/ban`), the server executes an idempotent, fail-safe cascade:
1. Validates that the caller is not banning themselves or another administrator.
2. Updates `user.status = 'banned'` with a moderation snapshot (`reasonCode`, `note`, `by`, `at`).
3. Increments `tokenVersion` and revokes all active web and mobile refresh sessions.
4. Deletes all associated push device tokens (`DeviceModel.deleteMany`).
5. Closes all active Server-Sent Events (SSE) notification streams (`closeUserStreams`).
6. Pauses all recruiter job listings (`status = 'paused'`, `moderationStatus = 'actioned'`).
7. Inserts HMAC-SHA256 peppered hashes of the user's email and Google ID into `BlockedIdentityModel` using server-side secret `BLOCK_PEPPER`. Plaintext emails are never stored.
8. Writes an append-only audit trail entry.

### 9.4 Job Moderation Transition Table
Admin actions enforce strict state-machine rules documented in code and verified by tests:
- `clean` or `flagged` $\rightarrow$ `under_review`: Admin claims listing.
- `under_review` $\rightarrow$ `clean`: Admin clears listing; status restored.
- `under_review` or `flagged` $\rightarrow$ `actioned`: Admin suspends (`status = 'paused'`) or removes (`status = 'removed'`).
- `actioned` $\rightarrow$ `clean`: Admin restores listing; previous status restored.
While a listing is `under_review` or `actioned`, all employer owner mutations (edit, resume, duplicate) are blocked with `403 MODERATION_LOCKED`.

### 9.5 Universal Public Cutoff Helper (`publicJobFilter`)
All public endpoints (`GET /api/jobs`, `GET /api/jobs/nearby`, `GET /api/jobs/:id`, business pages, applications, and alert fan-out) use the centralized query helper `publicJobFilter()`:
`{ status: "active", moderationStatus: { $nin: ["under_review", "actioned"] } }`.
No removed, paused, or moderated job can leak into public search or notifications.

### 9.6 Append-Only Audit Trail
- Model: `AdminAuditLogModel` stores `{ actorId, action, targetType, targetId, before, after, reasonCode, note, ip, userAgent, createdAt }`.
- Append-only: No update, patch, or delete endpoints exist for audit logs.
- Compound indexes ensure efficient forensic queries by actor, target, and timestamp.
- Before/after snapshots are strictly allow-listed DTOs containing safe status fields only — never passwords, secrets, or personal data.

## 10. Business hub: offers, campaigns and analytics (proposed)

- **Privacy:** businesses never see who viewed them or where that person is (D2). Counters are daily totals with no user id, IP or location; counts below a small threshold are hidden. No targeting of individuals by location.
- **Labels:** paid placements are labelled "Sponsored"; sponsored items never hide organic ones.
- **Content moderation:** offers, text and images are reviewed on report and by the admin team; fake discounts, brand impersonation, prohibited products and misleading claims are removed with a reason code and an audit entry. Prohibited categories and Indian advertising and consumer rules need legal review (to verify).
- **Verification:** paid features require a verified business address. Large businesses and branches need a verification rule (BIZ-013).
- **Abuse:** counter inflation by bots, fake offers, QR link abuse (no open redirects; links resolve only to our own business pages), image uploads (type, size, content checks, location metadata removed).
- **Payments (later):** gateway keys are human-held secrets; webhooks verified and idempotent; refunds, GST and invoices reviewed by an accountant.
- **Data:** business contact details are public by design and are shown only if the owner chooses; owner accounts follow the existing deletion and export rules; image and counter retention to be decided.
- **Public cutoff:** removed, expired or moderated businesses and offers disappear from every public surface, including cached and shared views where possible.
- **Checklist (proposed):** [ ] counters contain no personal data; [ ] image pipeline strips location metadata; [ ] sponsored labels present; [ ] offer takedown tested end to end; [ ] legal review of advertising and privacy wording completed.

- **Tooling additions (13 Dec 2026):** Swagger UI is for staging and local only, never production, behind sign-in or an IP allow-list, with no production credentials; Dependabot pull requests are never auto-merged and are reviewed under `CODEOWNERS`; axe accessibility checks run in CI; map tile attribution is shown if a 3D or vector map is used.
- **Verified in the code (13–14 Dec 2026):** the `helmet`, `express-rate-limit` and `mongo-sanitize` packages are not installed. The server sets its own headers (`nosniff`, frame deny, referrer policy, HSTS in production), uses a custom in-memory rate limiter, and limits bodies to 100 KB. For `SEC-007` (14 Dec 2026), the `<meta>` CSP in `apps/client/index.html` was tightened (`default-src 'self'`, removed `unsafe-eval`, removed wildcard `*`/`http:`/`https:`, restricted `script-src` to `'self' https://challenges.cloudflare.com`, `img-src` to `'self' data: blob: https://*.tile.openstreetmap.org`, `connect-src` to `'self' https://challenges.cloudflare.com https://*.tile.openstreetmap.org ws: wss:`, and added `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`). The web host should also emit this policy as an HTTP response header (adding `frame-ancestors 'none'`).
