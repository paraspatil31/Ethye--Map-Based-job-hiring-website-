# JobNearby — Security and Access

> Findings below come from reading the uploaded code. Severity: **Critical** = fix before anything else, **High** = fix before public launch, **Medium** = fix in MVP, **Low** = hardening.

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
