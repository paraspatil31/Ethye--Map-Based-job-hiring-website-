# JobNearby — Feature Tickets

**Legend** — Priority: P0 (blocker) · P1 (MVP) · P2 (post-MVP) · P3 (later). Size: S (≤ 1 d) · M (2–3 d) · L (4–7 d) · XL (> 1 wk).
Status of all tickets: `TODO` unless stated. Update status in `progress.md`.

---

## Epic 0 — Security hotfix (P0, do first)

### SEC-001 Rotate and remove committed secrets — P0 · S
**Why:** `.env.example`, `.replit`, and `.env` contain what look like real Atlas credentials and JWT secrets.
**Tasks:** rotate Atlas DB user password + create new user; generate new `JWT_SECRET`; put values only in Replit Secrets; replace `.env.example` with placeholders; delete `.env` from repo; purge git history; restrict Atlas IP allow-list.
**Acceptance:** repo grep finds no credentials; old credentials no longer work; app runs using secrets from environment only.

### SEC-002 Lock down user endpoints — P0 · M
**Files:** `user.routes.ts`, `user.controller.ts`
**Tasks:** delete public `GET /users`, `GET /users/:id`, `POST /users`; make `PUT/DELETE /users/:id` require `req.auth.userId === id` (or admin); add `/me` endpoints; remove `/users` demo pages (`Users.tsx`, `UserForm.tsx`, `UserList.tsx`) from the router.
**Acceptance:** tests prove 401 (no token), 403 (other user's id), 200 (own id); `GET /users` returns 404/401 for non-admin.

### SEC-003 Delete the nearby-seekers feature — P0 · S
**Decision D2:** employers never see seeker location.
**Files:** `user.controller.ts` (`nearbySeekers`), `user.routes.ts`, `MapExplorer.tsx` (line ≈314, seekers layer)
**Tasks:** delete the endpoint, route and map layer; remove any UI that shows seeker distance or area to employers; remove `geoLocation` from every user response.
**Acceptance:** `GET /users/nearby-seekers` returns 404; employer map shows jobs only; no user object returned by any API contains location fields (automated test).

### PRIV-001 Seeker location privacy guarantee — P0 · S
**Tasks:** keep `geoLocation`/`homeLocation` private to the owner; applicant DTO for employers excludes location, area and distance; background geocode of seeker address (currently in `register`) stays server-side only; add API-response test.
**Acceptance:** test fails if any non-owner response contains seeker location data.

### SEC-004 Authenticate SSE and remove `/notify/apply` — P0 · M
**Files:** `notifications.routes.ts`, `notifications.ts`, `SeekerDashboard.tsx`, `RecruiterDashboard.tsx`
**Tasks:** derive user/role from token, not `?role=`; per-user subscriber map; server emits `applicant_applied` only from the apply endpoint (see APP-001) to the job owner; delete `/notify/apply`.
**Acceptance:** cannot subscribe without valid token; a recruiter receives events only for own jobs.

### SEC-005 Baseline API hardening — P0 · M
**Tasks:** `helmet`, CORS allow-list, `express.json({limit:"100kb"})`, `express-rate-limit` on auth/write routes, Zod validation on all existing routes, generic error messages in production, env validation at startup.
**Acceptance:** requests over limit get 429; malformed body/query get 400 with code; startup fails if required env is missing.

### TECH-001 Consolidate duplicate backend — P0 · M
**Tasks:** decide `apps/server` (controllers/models) as canonical; delete legacy `artifacts/api-server` route files and duplicate `job.ts`/`user.ts` models; ensure only one `Job` schema (with `category`, `geoLocation`).
**Acceptance:** single API entry point; `pnpm typecheck` and build pass; no imports of `@workspace/db` legacy models remain.

### TECH-002 Fix stale docs and config — P0 · S
**Tasks:** rewrite `replit.md` (Mongo + Mongoose, Node 20), align README ports and units; add real `.env.example`.
**Acceptance:** a new developer can run the app following README only.

---

## Epic 1 — Authentication and accounts

### AUTH-001 Google sign-in + email/password with email verification — P1 · L
**Why:** no paid SMS at launch (decision D1).
**Tasks:** `POST /auth/google` (verify Google ID token server-side); email/password register + login; verification email with one-time link; forgot/reset password; transactional email provider on a free tier; user upsert by email; JWT access + refresh cookie; frontend "Continue with Google" button + email form; optional phone number field (unverified).
**Acceptance:** Google user created on first login; email user cannot apply/post until verified; reset link single-use and expires; the same generic response is returned whether or not an email exists; passwords never logged.

### AUTH-006 Signup abuse protection (replaces OTP) — P1 · M
**Tasks:** Cloudflare Turnstile on register/login/forgot; rate limits per IP and email; disposable-email blocklist; daily caps on jobs and applications per account.
**Acceptance:** scripted signups are blocked; limits return 429; caps enforced server-side.

### AUTH-007 Phone OTP verification — DEFERRED · M
**Revisit when there is budget.** Options: Firebase Phone Auth or an Indian SMS provider (check pricing and DLT requirements at that time). Adds a "verified phone" badge.

### AUTH-002 Role and profile setup — P1 · M
**Tasks:** "Find a job / Hire someone" chooser; `roles[]` on user; allow adding the second role later; migration `recruiter → employer`.
**Acceptance:** a user can hold both roles and switch context from the header.

### AUTH-003 Refresh tokens, logout, session management — P1 · M
**Acceptance:** access token 15 min; refresh rotates; logout revokes; token no longer stored in `localStorage`.

### AUTH-004 Account deletion and data export — P2 · M
**Acceptance:** `DELETE /me` anonymises PII and removes profile/applications within 30 days; export returns user's data as JSON.

### AUTH-005 Admin login with 2FA — P2 · M

---

## Epic 2 — Map-based job discovery (core differentiator)

### MAP-001 Unify nearby-jobs API and client — P1 · S
**Why:** `JobMap.tsx` calls `/api/jobs/nearby?lat&lng&radiusKm` but backend reads `latitude`, `longitude`, `radius` (metres); `MapExplorer` uses another wrapper.
**Acceptance:** one documented query contract (`lat`, `lng`, `radiusKm`), one hook `useNearbyJobs`, both pages use it.

### MAP-002 Filters: category, type, pay, posted-within, verified — P1 · M
**Files:** `job.controller.ts` (`nearbyJobs`), `MapExplorer.tsx`
**Acceptance:** filters combine with distance; results sorted by distance; response includes `distance` (metres) and category facet counts.

### MAP-003 Kilometres and INR everywhere — P1 · S
**Tasks:** replace mile slider (1–25 mi) with km chips (1, 2, 5, 10, 25); replace USD/San Francisco sample data; `Intl` formatters.
**Acceptance:** no "mi", "$", or US city strings in UI.

### MAP-004 Mobile-first Explore layout with bottom sheet — P1 · L
**Acceptance:** at 360 px width the map is full-screen with a 3-snap bottom sheet; chips scroll horizontally; tap pin ↔ card syncs with list.

### MAP-005 Marker clustering and viewport search — P1 · M
**Acceptance:** 1,000 jobs render smoothly (≥ 50 fps pan); "Search this area" uses map bounds; max 200 results per request.

### MAP-006 Location UX: permission, fallback, area search — P1 · M
**Acceptance:** no GPS prompt on page load; denied permission shows area search; last location remembered.

### MAP-007 Geocoding proxy with cache — P1 · M
**Why:** browser and server call public Nominatim directly (policy violation at scale).
**Tasks:** `/geo/search` and `/geo/reverse` proxy with caching and rate limits; swap provider by env var (Photon/Pelias/Mapbox/Google); remove direct client calls (`MapExplorer.tsx` line ≈207) and server `geocodeLocation` in register.
**Acceptance:** no browser requests to nominatim.openstreetmap.org.

### MAP-008 Shareable map URLs — P2 · S
**Acceptance:** `/explore?lat=&lng=&r=&cat=` restores the view.

### MAP-009 Commute-time search (isochrone) — P3 · L

### MAP-010 Heatmap of demand for employers — P3 · M

---

## Epic 3 — Jobs (employer side)

### JOB-001 Job model v2 (category, pay object, contact preference, status, expiry) — P1 · M
**Acceptance:** schema per `technical-architecture.md` §3; migration script maps `salary` string → `pay`; indexes created; job auto-expires after `expiresAt`.

### JOB-002 Category taxonomy for local + professional work — P1 · S
**Acceptance:** enum shared between client/server; icons and colours defined; `audience` field ("local"/"professional").

### JOB-003 Post-job stepper (≤ 2 minutes) — P1 · L
**Acceptance:** 5-step flow from the spec; location required via map pin or "use current location"; drafts auto-saved; validated with Zod; posted job appears on map within 5 seconds.

### JOB-004 Manage my jobs (edit, pause, close, mark filled, duplicate) — P1 · M
**Acceptance:** owner-only; closing hides from map; "filled" prompts to mark hired applicant.

### JOB-005 Job detail page `/jobs/:id` with share link — P1 · M
**Acceptance:** public route; OpenGraph tags for WhatsApp preview; call/WhatsApp buttons obey `contactPreference`.

### JOB-006 Business profile — P1 · M
**Acceptance:** employer creates a business (name, category, address pin, photos); jobs reference `businessId`.

### JOB-007 Business verification (email → photo → GST/Udyam) — P2 · L

### JOB-008 Featured / urgent listings — DEFERRED (decision D3) · L
Charges and pricing will be discussed later. Do not build payment features yet.

### JOB-009 Bulk import / agent-assisted posting for onboarding shops — P3 · M

---

## Epic 4 — Applications (currently mock-only)

### APP-001 Application model + apply endpoint — P1 · M
**Files:** new `application.model.ts`, `application.controller.ts`; replaces the mock logic in `SeekerDashboard.tsx` `applyToJob`.
**Acceptance:** `POST /jobs/:id/apply` requires seeker; unique `{jobId, seekerId}` (duplicate → 409); creates notification for owner; increments `applicationsCount`.

### APP-002 Seeker "My applications" with status timeline — P1 · M
**Files:** `AppliedJobs.tsx`, `SeekerDashboard.tsx`
**Acceptance:** real data; status changes visible; withdraw works; mock arrays removed.

### APP-003 Employer applicants pipeline — P1 · L
**Files:** `RecruiterDashboard.tsx` (remove `INITIAL_APPLICANTS`)
**Acceptance:** owner-only list per job; status transitions validated server-side; history recorded; filters by status, experience and skills. **No location or distance is shown to employers.**

### APP-004 Contact actions: call / WhatsApp (with consent) — P1 · M
**Acceptance:** seeker phone shared only after applying; employer sees "Call"/"WhatsApp" buttons; click events tracked.

### APP-005 Quick-apply with saved profile and optional message — P1 · S

### APP-006 In-app chat — P3 · XL

---

## Epic 5 — Seeker features

### SEEK-001 Profile v2 without résumé requirement — P1 · M
**Files:** `SeekerProfile.tsx`, `user.controller.ts`, new `seekerProfile` model
**Acceptance:** category, skills, experience, availability, expected pay; completion meter (no location is shared with employers); `PUT /me/seeker-profile`.

### SEEK-002 Saved jobs — P1 · S
**Files:** `SavedJobs.tsx`
**Acceptance:** save/unsave from card, pin popup and detail; persisted server-side; list shows expired/closed state.

### SEEK-003 Job alerts (area + category + type) — P1 · L
**Acceptance:** alert settings saved; worker fans out to matching seekers within radius when a job is published; in-app notification within 1 minute; per-alert enable/disable.

### SEEK-004 Résumé upload (optional) — P2 · M
**Acceptance:** signed-URL upload, PDF/DOCX ≤ 5 MB, virus scan; employers see it only for applicants.

### SEEK-005 Recommended jobs — P3 · L

---

## Epic 6 — Notifications

### NOTIF-001 Persisted notifications + authenticated SSE — P1 · M
**Acceptance:** notifications stored; bell shows unread; mark read; multi-instance safe via Redis pub/sub.

### NOTIF-002 Web push (FCM) — P2 · M
### NOTIF-003 SMS / WhatsApp for key events — DEFERRED (needs paid provider) · L

---

## Epic 7 — Localisation, PWA, performance

### I18N-001 English / Hindi / Marathi — P1 · L
**Acceptance:** all UI strings via `react-i18next`; language switcher on first screen and in profile; Devanagari font loaded; QA'd by native speakers.

### PWA-001 Installable PWA with offline shell — P2 · M
### PERF-001 Code splitting and bundle budget — P1 · M
**Acceptance:** initial JS < 250 KB gz; Leaflet lazy-loaded; Lighthouse mobile performance ≥ 80.

---

## Epic 8 — Trust, safety, admin

### TRUST-001 Report job/user — P2 · M
### TRUST-002 Moderation queue (first-post review, keyword flags for fee scams) — P2 · L
### ADMIN-001 Admin panel (users, businesses, jobs, reports) — P2 · L
### TRUST-003 Safety tips and scam warnings in apply flow — P1 · S

---

## Epic 9 — Analytics and monetisation

### ANL-001 Employer analytics (views, applies, conversion) — P2 · M
**Note:** the dashboard currently shows fake `views`; implement view counting (deduplicated per session).
### ANL-002 Product analytics events — P2 · S
### PAY-001 Payments infrastructure — DEFERRED (decision D3) · L

---

## Epic 10 — Quality and DevOps

### QA-001 Automated tests for auth, ownership and apply flow — P0/P1 · L
### QA-002 Playwright E2E for critical flows — P1 · M
### OPS-001 CI (typecheck, lint, tests, `pnpm audit`) — P1 · S
### OPS-002 Staging + production environments, backups, monitoring (Sentry, uptime) — P1 · M
### OPS-003 Complete `openapi.yaml`, regenerate Orval client, remove hand-written fetchers — P1 · L
### OPS-004 Seed script with realistic **local** data (Indian city, shop/salon jobs) — P1 · S

---

## Suggested delivery order
1. **Sprint 1:** SEC-001…005, PRIV-001, TECH-001, TECH-002, QA-001 (auth/ownership tests), OPS-001
2. **Sprint 2:** JOB-001/002, APP-001, APP-002, APP-003, SEEK-002, MAP-001/003, OPS-004
3. **Sprint 3:** AUTH-001/002/003/006, MAP-002/004/005/006/007, JOB-003/004/005/006
4. **Sprint 4:** SEEK-001/003, NOTIF-001, I18N-001, PERF-001, APP-004/005, TRUST-003, QA-002, OPS-002/003
5. **Beta launch** in one neighbourhood, then Release 2 (trust, verification, push; pricing decided later).
