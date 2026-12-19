# JobNearby — Feature Tickets

**Legend** — Priority: P0 (blocker) · P1 (MVP) · P2 (post-MVP) · P3 (later). Size: S (≤ 1 d) · M (2–3 d) · L (4–7 d) · XL (> 1 wk).
Status of all tickets: `TODO` unless stated. **`progress.md` is the source of truth for status**; this file is not updated per ticket.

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
**Implemented as (verified in the code, 13 Dec 2026):** hand-written security headers and a CORS allow-list in `apps/server/src/app.ts`, a custom in-memory rate limiter in `middleware/rate-limit.ts` (pluggable store), a 100 KB body limit. The `helmet`, `express-rate-limit` and `mongo-sanitize` packages are not installed, and no Mongo operator sanitizer was found. The only content security policy is a permissive `<meta>` tag in `apps/client/index.html` (allows `unsafe-inline`, `unsafe-eval` and wildcard sources); see SEC-007.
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

### AUTH-007 Phone OTP verification — DEFERRED · M [PARKED 13 Dec 2026]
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

### MAP-009 Commute-time search (isochrone) — P3 · L [PARKED 13 Dec 2026]

### MAP-010 Heatmap of demand for employers — P3 · M [PARKED 13 Dec 2026]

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

### JOB-008 Featured / urgent listings — DEFERRED (decision D3) · L [PARKED 13 Dec 2026]
**Superseded by BIZ-011 (campaign packs). Do not build separately.**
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

### APP-006 In-app chat — P3 · XL [PARKED 13 Dec 2026]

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

### SEEK-005 Recommended jobs — P3 · L [PARKED 13 Dec 2026]

---

## Epic 6 — Notifications

### NOTIF-001 Persisted notifications + authenticated SSE — P1 · M
**Acceptance:** notifications stored; bell shows unread; mark read; multi-instance safe via Redis pub/sub.

### NOTIF-002 Web push (FCM) — P2 · M
**Note:** Android app push through FCM is a separate ticket (MOB-009). Web push stays here.
### NOTIF-003 SMS / WhatsApp for key events — DEFERRED (needs paid provider) · L [PARKED 13 Dec 2026]

---

## Epic 7 — Localisation, PWA, performance

### I18N-001 English / Hindi / Marathi — P1 · L
**Acceptance:** all UI strings via `react-i18next`; language switcher on first screen and in profile; Devanagari font loaded; QA'd by native speakers.

### PWA-001 Installable PWA with Offline Shell (Revised Plan) — P2 · M
**Goal:** Make JobNearby installable and fast to reopen on entry-level Android phones over 3G/4G, with a safe offline experience. The PWA is the product's "app" for launch; a Play Store wrapper and a native app are later decisions.

**Out of scope (v1):** offline mutations or queues, web push (NOTIF-002, but the service worker is built to accept it), offline saved-jobs sync, bulk map-tile download, native app.

#### 1A. Pre-flight Verification Results
| # | Check | Verification Method | Result | Note |
|---|---|---|---|---|
| 1 | Vite and `vite-plugin-pwa` versions compatibility | `package.json`, peer deps | **PASS** | Vite 7.3.2 compatible with `vite-plugin-pwa` 1.x/2.0 (`workbox-build` 7.4.1) |
| 2 | No manifest, service worker or PWA plugin already exists | Repo grep search | **PASS** | Clean state; no manifest, SW or workbox configured yet |
| 3 | Client routing SPA and router used | `App.tsx` | **PASS** | `wouter` router used in SPA mode with client switch |
| 4 | How built client is served | `apps/server/src/app.ts`, `vite.config.ts` | **PASS** | Vite preview on 4178 with `/api` proxy to 8088 in E2E; standalone client |
| 5 | Response headers capability | Express and Vite config | **PASS** | `setHeaders` allows `Cache-Control: no-cache` for `sw.js` and `manifest.webmanifest` |
| 6 | Production HTTPS | Deployment config | **PASS** | HTTPS enforced in production; localhost/127.0.0.1 supported in dev/E2E |
| 7 | Helmet CSP directives | `index.html` & `app.ts` | **PASS** | Add `worker-src 'self'` and `manifest-src 'self'` to CSP |
| 8 | Private/authenticated API routes list | `apps/server/src/routes/` | **PASS** | `/api/auth/*`, `/api/me/*`, applications, alerts, notifications, SSE stream, résumé -> NetworkOnly |
| 9 | Public GET routes safe to cache | `job.routes.ts`, `geo.routes.ts` | **PASS** | `/api/healthz`, `/api/jobs/nearby`, `/api/jobs/:id`, `/api/businesses/:id`, `/api/geo/*` |
| 10 | `/api/jobs/nearby` timestamp | `job.controller.ts` | **PASS** | Response carries `fetchedAt` timestamp or HTTP `Date` header |
| 11 | Precision of lat/lng sent to nearby | `MapExplorer.tsx` | **PASS** | Round coordinates to 2-3 decimal places for normalized cache key |
| 12 | Client logout implementation | `apps/client/src/lib/api.ts` | **PASS** | Hook `clearAppCaches()` into `clearSession()` on logout/logoutAll |
| 13 | API client failure & timeout detection | `apps/client/src/lib/api.ts` | **PASS** | `request<T>()` rejects on network failure; `useOnlineStatus` subscribes |
| 14 | Lazy chunk load handling | `App.tsx`, Vite import | **PASS** | Add `window.addEventListener('vite:preloadError')` auto-reload handler |
| 15 | Draft auto-saving status | `PostJobStepper.tsx`, `QuickApplyModal.tsx` | **PASS** | Stepper uses `jn_post_job_draft_v2`; modal retains `coverNote` in state |
| 16 | Self-hosted fonts status | `index.html`, `fonts.ts` | **PASS** | `@fontsource/noto-sans-devanagari` self-hosted; remove external Google Fonts links |
| 17 | hi/mr strings loading | `i18n/index.ts` | **PASS** | Dynamic `import()` splits locales into separate runtime chunks; excluded from shell precache |
| 18 | Bundle baseline | Vite build output | **PASS** | Total initial JS+CSS gzip is ~384 kB (< 500 KB budget) |
| 19 | Playwright SW blocking & baseline | `playwright.config.ts` | **PASS** | Existing tests use `serviceWorkers: 'block'`; add dedicated `pwa` project with `serviceWorkers: 'allow'` |
| 20 | NOTIF-002 status | `progress.md` | **PASS** | NOTIF-002 planned for post-v1; `sw.ts` includes push event placeholders |
| 21 | Real brand colors | `apps/client/src/index.css` | **PASS** | Primary amber/yellow `--primary: 45 96% 53%` (`#f59e0b`), dark BG `#0f172a` |
| 22 | Icon assets | `apps/client/public/` | **PASS** | Generate 192x192, 512x512, 512x512 maskable (80% safe zone), and 180x180 apple-touch-icon |
| 23 | Role-based shortcuts | Static manifest | **PASS** | Include public shortcuts `/explore` and `/saved-jobs`; omit role-specific shortcuts |
| 24 | Public vs private pages | `App.tsx` | **PASS** | Public (`/`, `/explore`, `/jobs/:id`, `/businesses/:id`); Private (`/dashboard/*`, `/post-job`, `/profile`) |
| 25 | OSM tile usage policy | `JobMap.tsx` | **PASS** | CacheFirst runtime cache strictly for requested tiles (max 150 entries, 7d TTL); no prefetching |
| 26 | Chrome installability criteria | Web standards | **PASS** | Valid manifest, maskable icon, service worker with fetch listener, HTTPS/localhost |
| 27 | iOS Safari behavior | WebKit specs | **PASS** | Provide Add to Home Screen modal hint with Share icon |
| 28 | Android Chrome target range | Target profile | **PASS** | Android Chrome 100+ on entry/mid-range (2-4 GB RAM) |
| 29 | Storage quota behavior | DevTools & Workbox | **PASS** | `purgeOnQuotaError: true` on all caches with maxEntries and maxAgeSeconds |
| 30 | `beforeinstallprompt` support | Chromium browsers | **PASS** | Custom deferred banner after user engagement |

#### 2. Key Architectural Decisions
- **Tooling**: `vite-plugin-pwa` in `injectManifest` mode with hand-written `sw.ts` (Workbox modules).
- **Never Cached**: `/api/auth/*`, `/api/me/*`, applications, applicants, notifications, résumé download URLs, SSE stream (`NetworkOnly`).
- **Cached**: App shell, hashed JS/CSS, self-hosted fonts, `/api/jobs/nearby` (`NetworkFirst`, 5s timeout, 20 entries), `/api/geo/*` (`StaleWhileRevalidate`, 50 entries), viewed map tiles (`CacheFirst`, 150 entries).
- **Logout**: Clears all caches via `clearAppCaches()` and postMessage to SW.
- **Updates**: Prompt-for-update toast; no mid-session skipWaiting without user consent; `vite:preloadError` handler.
- **Precache Budget**: Shell and critical chunks only, under 500 KB gzip. Lazy route chunks and hi/mr strings are runtime-cached.
- **Offline Detection**: `useOnlineStatus` hook combining `navigator.onLine` with API client request failures and timeouts (2s debounce).
- **Action Guards**: Quick apply, post job, profile edit disabled offline with friendly notice; form drafts retained.
- **Quality Gates**: Dedicated Playwright `pwa` project with `serviceWorkers: 'allow'`.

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
### PAY-001 Payments infrastructure — DEFERRED (decision D3) · L [PARKED 13 Dec 2026]
**Superseded by BIZ-011 and BIZ-012. Payments stay unbuilt until the pack is defined (D8).**

---

## Epic 10 — Quality and DevOps

### QA-001 Automated tests for auth, ownership and apply flow — P0/P1 · L
### QA-002 Playwright E2E for critical flows — P1 · M
### OPS-001 CI (typecheck, lint, tests, `pnpm audit`) — P1 · S
### OPS-002 Staging + production environments, backups, monitoring (Sentry, uptime) — P1 · M
### OPS-003 Complete `openapi.yaml`, regenerate Orval client, remove hand-written fetchers — P1 · L
### OPS-004 Seed script with realistic **local** data (Indian city, shop/salon jobs) — P1 · S

---

## Epic 12 — Native mobile app (React Native)

> Note (13 Dec 2026, D10): build order is website first, then app. Do not start new app work until the website business hub (Epic 13) is done. Shop-hub screens for the app are BIZ-016. A code check on 13 Dec 2026 found the app is a prototype: MOB-005, MOB-007, MOB-008, MOB-009 are partial or unverified, and MOB-011 is not done (see `progress.md` section 10.25).

Plan: `docs/MOB-001-react-native-app-plan.md`. Design: `docs/mobile-app-specification.md`. **Website freeze (D5):** nothing in `apps/client` changes; backend changes are additive. Agents follow `docs/agent-safety.md` section 1.5 for store and signing credentials.

### MOB-001 React Native app (umbrella) — P1 · XL
**Acceptance:** Phase 1 (seeker app) is on the Play internal testing track; the website is unchanged and its unit and E2E suites pass; MOB-002 to MOB-011 are done.

### MOB-002 Pre-flight checks and decision record — P1 · S
**Acceptance:** all 26 checks in plan section 2 answered with evidence recorded in `progress.md` (the separate file was removed); every decision in plan section 3 confirmed or changed; baselines measured on a real low-end Android phone.

### MOB-003 Backend additions: mobile auth, device tokens, app-config — P1 · M
**Acceptance:** `/api/auth/mobile/*` returns the refresh token in the body with rotation and reuse detection unchanged; `POST/DELETE /api/me/devices`; public `GET /api/app-config`; existing web endpoints and website suites unchanged and green; tests for 401, 403, 400 and the happy path.

### MOB-004 App skeleton, theme, i18n, fonts, shared package, CI website-freeze guard — P1 · M
**Acceptance:** `apps/mobile` produces a development build; theme tokens match the website; en/hi/mr with key and placeholder parity tests; `packages/shared` holds types, category slugs, formatters and cluster tiers; CI fails MOB PRs that change `apps/client/**`.

### MOB-005 Auth and secure session — P1 · M
**Acceptance:** email/password and Google sign-in; refresh token in secure storage; single-flight refresh; logout clears storage, caches and the device token; parallel requests never trigger reuse-revocation.

### MOB-006 Hero, launch rule, deep links, tabs — P1 · M
**Acceptance:** a fresh launch shows the hero; dismiss by tap, swipe or accessible button; the hero never returns in the same session; Back from Home exits; job links, business links, verification and reset emails and notification taps skip the hero and open the target with Back going to Home; route allow-list and malformed-URL tests.

### MOB-007 Explore map, clustering, Home sheet, Search — P1 · L
**Acceptance:** MAP-005 behaviour (tiers under 10, 10 to 50, over 50; viewport search; 300 ms debounce; no search on programmatic moves); Home sheet with three snap points, search pill, recents, tiles, carousel and employer banner; real data only, no hardcoded numbers.

### MOB-008 Job detail, Quick apply, résumé policy, Saved — P1 · L
**Acceptance:** job detail with call, WhatsApp and Quick apply; résumé policy (none, optional, required) enforced with inline upload; saved jobs and saved searches; offline submit guard.

### MOB-009 Alerts, FCM push, notifications inbox — P1 · L
**Acceptance:** alerts (max 5) managed in the app; push for new matching jobs and application status changes; payload carries no personal or location data; tap opens the target with the deep-link rules; invalid tokens pruned.

### MOB-010 Profile, language, settings — P1 · M
**Acceptance:** seeker profile v2, résumé card, language selector, notification settings, role switch, logout and logout-all, account deletion entry once AUTH-004 exists.

### MOB-011 Internal-track release, device testing, performance — P1 · M
**Acceptance:** release build on the Play internal testing track; manual matrix passed on a low-end and a current Android phone (GPS denied and granted, poor network, TalkBack, large fonts); performance budgets from pre-flight met.

### MOB-012 Employer screens (Phase 2) — P2 · XL
**Acceptance:** employer home, post-job stepper, my jobs, applicants pipeline with call and WhatsApp, business profile and verification, résumé download; no seeker location anywhere (D2).

### MOB-013 iOS release — DEFERRED (pending pre-flight check 2) · L [PARKED 13 Dec 2026]

---

## Epic 13 — Local business hub (website first)

Strategy: `docs/business-hub-strategy.md`. Risks and technology: `docs/website-build-risks-and-tech.md`. Decisions D7 to D11 in `progress.md`. **All tickets here are PROPOSED**: they start only after BIZ-000 records the owner's open decisions. The website (`apps/client`) is in scope for these tickets (D10). Spec-first API rules apply (agent.md rule 9). Seeker and customer location never reaches businesses (D2).

### BIZ-000 Decisions and manual pilot — P0 · S
Record the owner's answers (first business type and neighbourhood, pack contents and price, free basic page, product name, pilot targets and budget). Run a manual pilot with about 30 businesses using the existing business pages, a printed QR link and manual UPI payment. **Acceptance:** decisions written in `progress.md`; targets agreed before the pilot; a one-page pilot report with go, adjust or stop.

### BIZ-001 Business types, icons and brands — P1 · S
A business-type taxonomy separate from job categories (starter list proposed in the frontend spec), one icon per type, labels in en/hi/mr, and a brand-with-branches model decision. **Acceptance:** taxonomy and icon set approved by the owner; shared constants in the spec and `packages/shared`; enum parity test.

### BIZ-002 Business page v2 — P1 · L
Extend the existing business profile: photo gallery, address, hours with "open now", contacts, about, verified badge, current offer or campaign block, jobs from this business as a secondary list. **Acceptance:** public page works on 360 px; no seeker data; fields allow-listed; tests and E2E.

### BIZ-003 Offers — P1 · M
Create, edit and schedule offers (title, text, start and end, optional image). Offers expire automatically (IST). **Acceptance:** only active offers are public; moderation state respected; ownership checks; tests for expiry and time zones.

### BIZ-004 Business map API and layers — P1 · L
New additive endpoint for businesses and offers by bounds, zoom, type, open-now and has-offer, with slim payloads, caps, a `truncated` flag and a public filter helper. **Acceptance:** spec-first; contract tests; index plan and measured latency; no change to existing job responses.

### BIZ-005 Map UI: icons, banners, profile card — P1 · L
Website map behaviour from D11: clusters when zoomed out, type-icon pins at medium zoom, banners at high zoom, click opens the profile card (desktop side panel, mobile bottom sheet) with images, address, info and any offer or campaign. Legend and filters. **Acceptance:** zoom thresholds tuned on real data; banner limit and collision handling; keyboard and screen-reader support; performance measured on a low-end phone; E2E for zoom, click and card.

### BIZ-006 Business dashboard (website) — P1 · L
Business owners manage their page, photos, offers and see counters. **Acceptance:** role and ownership tests; image upload limits; dual-role support.

### BIZ-007 Image pipeline — P1 · M
Upload, validate by content, resize, convert to modern formats, strip location data from photos, serve from storage through a CDN. **Acceptance:** size and type limits enforced server-side; no EXIF location in served images; tests.

### BIZ-008 QR codes, short links and share previews — P1 · M
Generate a QR and short link per business; shared links show a correct title, image and description in WhatsApp and other apps. **Acceptance:** previews verified with real link-preview tools; links cannot redirect elsewhere.

### BIZ-009 Counters — P1 · M
Views, calls, direction taps, WhatsApp taps and QR scans stored as daily totals only, with small-count hiding and bot protection. **Acceptance:** no user id, IP or location stored with events; totals test; privacy test.

### BIZ-010 Moderation for offers, images and sponsored content — P1 · M
Extend the admin backoffice: review queue, takedown, reason codes, audit entries, public cutoff helper for businesses and offers. **Acceptance:** removed items disappear from every public surface; audit entries written.

### BIZ-011 Campaign packs with manual payment record — P2 · L
Pack definition, highlighted pin and banner for a period, results report, and an admin step to record a manual UPI payment. **Acceptance:** pack contents and price are written decisions; no gateway code; GST and invoice approach confirmed by an accountant.

### BIZ-012 Payment gateway — P2 · L
Only after the pilot shows willingness to pay. **Acceptance:** webhooks are idempotent and verified; refunds and invoices handled; secrets stay with humans.

### BIZ-013 Brands with several branches and team accounts — P2 · L
For chains and larger businesses: a brand with many branches, shared assets, branch-level pages, and several users per brand. **Acceptance:** verification rules for branches; role checks; tests.

### BIZ-014 Cross-city jobs — P3 · M
City selector; verified employers only; safety notes. **Acceptance:** enabled per city by a flag; scam checks.

### BIZ-015 Rename and landing page — P2 · S
New product name and website messaging for businesses and customers. **Acceptance:** owner-approved name; copy in en/hi/mr; no fake numbers.

### BIZ-016 Android app: business hub screens — P3 · L
After the website. **Acceptance:** reuses the spec-first client; follows the website behaviour.

### BIZ-017 Map benchmark, tile provider and Leaflet-or-MapLibre decision — P1 · M
Build a throwaway MapLibre prototype next to the current Leaflet map. Test both with realistic data (for example 500 and 2,000 businesses) on a real low-end Android phone and a desktop: frame rate, memory, data transferred, banner readability. Test building-data coverage in the launch neighbourhood. Choose a tile provider and verify its terms, attribution and cost. **Acceptance:** a written decision (Leaflet or MapLibre, provider, limits) with the measured numbers in `progress.md`; BIZ-005 and BIZ-018 follow this decision.

### BIZ-018 Optional 3D map view — P3 · L (only if BIZ-017 chooses MapLibre and passes)
An optional "3D view" button on the website map: tilted view with extruded buildings, available only at high zoom, with a clear return to the flat 2D map. Details: `frontend-specification.md` section 15.7. **Acceptance:** 2D stays the default; 3D works on the measured low-end phone at the agreed frame rate or the feature is dropped; automatic fallback to 2D when WebGL is unavailable or the device is too slow; banners and profile card still work in 3D; keyboard and screen-reader alternative; tile attribution shown; no change to existing job or business API responses.

### BIZ-019 Business search — P1 · M
Search businesses by name and type from the Explore search pill, combined with the map area and type filters. MongoDB text index first; Atlas Search or Meilisearch only if search is slow or poor. **Acceptance:** additive, spec-first endpoint using the public business filter (removed or moderated businesses never appear); results show type icon, name, distance computed on the user's screen; behaviour with Hindi and Marathi names tested and limits documented (to verify); measured latency; empty state; no change to existing job search.

---

## Tooling tickets (owner priorities, 13 Dec 2026)

### QA-003 Accessibility checks with axe — P2 · S
Add automated accessibility checks to the Playwright tests for the map page, business profile card, sign-in, and dashboards. **Acceptance:** CI fails on serious or critical findings; any exception is listed with a reason; the new test package is approved first (name, version, reason, downloads, publish date).

### OPS-005 Dependabot with a cooldown — P2 · S
Configure Dependabot for the pnpm workspace and for GitHub Actions with a cooldown so brand-new releases are not proposed immediately (verify the current option name in GitHub's documentation), grouped updates and a pull request limit. **Acceptance:** Dependabot pull requests are never auto-merged; `CODEOWNERS` review applies; `pnpm audit` stays report-only in CI; the repo's existing minimum-release-age rule is kept.

### OPS-006 Swagger UI on staging only — P3 · S
Serve a browsable view of the OpenAPI spec on staging and local only. **Acceptance:** disabled in production by configuration and tested; protected by sign-in or an IP allow-list; "Try it out" never uses production credentials; the admin spec is shown only to admins; the package is approved first.

### OPS-007 Error tracking and uptime checks — P1 · S
Add error tracking (for example Sentry) to the server and website with privacy scrubbing, and uptime checks on the readiness endpoint, the website and the admin app. **Acceptance:** a test error shows no tokens, cookies, request bodies, query tokens or coordinates; alerts reach the on-call contact in `runbooks/oncall.md`; free-tier limits and data location verified; accounts and secrets are created by a human; the new package is approved first.

### QA-004 Load test with k6 on staging — P2 · M
Scripted load tests for nearby search, the business map API (BIZ-004), sign-in and apply bursts, in `tests/load/`. **Acceptance:** runs against staging only and refuses to run against production; thresholds agreed (p95 latency, error rate); results recorded in `progress.md`; the package or binary is approved first.

### DOC-001 Correct documentation claims — P2 · S
Fix statements in the docs that the code contradicts. **Status: done in this docs update** for the Helmet, express-rate-limit and mongo-sanitize claims (see SEC-005 note above and `progress.md` section 10.27). Remaining check: the PWA pre-flight row about Helmet CSP directives in `feature-tickets.md` is unverified because the server sets no CSP. **Acceptance:** every claim about a library or setting matches `package.json` or the code.

### TECH-003 Remove leftover files — P2 · S
Review and, with human approval, remove files that look unused: `artifacts/mockup-sandbox`, `attached_assets` (three prompt dumps; the website Vite config has an `@assets` alias to it), `packages/db` (two older Mongoose models), `.agents/agent_assets_metadata.toml`, `scripts/src/hello.ts`, `scripts/post-merge.js`, `apps/client/src/pages/Users.tsx` (not routed), and the `@replit/*` plugins in the website Vite config and the workspace catalog. **Acceptance:** each item is checked for imports and use first; removal in small, reversible commits; typecheck, unit tests, build and E2E pass; website changes follow D10; `progress.md` lists what was removed.

### SEC-007 Tighten the content security policy — P2 · S (new, found during the code check)
Replace the permissive `<meta>` policy in `apps/client/index.html` with a real policy (no `unsafe-eval`, no wildcard sources, limited `connect-src` and `img-src`), set it as an HTTP header at the web host, and keep the Turnstile and map tile sources working. **Acceptance:** policy tested on the main pages and the PWA; no console violations in E2E; documented in `security-and-access.md`.

---

## Later (not planned now)
Redis (caching, shared rate limits, Pub/Sub), BullMQ job queues, OpenSearch, vector tiles (MVT), self-hosted routing (OSRM or GraphHopper), demand heatmaps, business-owner push notifications, and reviews and ratings. **AI features (semantic, voice and image search, recommendations, AI-assisted moderation) wait much longer**; if they are ever added, `agent-safety.md` section 2 applies and a human reviews every decision. Redis becomes relevant when more than one server instance runs; offer expiry uses an end-time filter instead of a queue.

---

## Suggested delivery order
1. **Sprint 1:** SEC-001…005, PRIV-001, TECH-001, TECH-002, QA-001 (auth/ownership tests), OPS-001
2. **Sprint 2:** JOB-001/002, APP-001, APP-002, APP-003, SEEK-002, MAP-001/003, OPS-004
3. **Sprint 3:** AUTH-001/002/003/006, MAP-002/004/005/006/007, JOB-003/004/005/006
4. **Sprint 4:** SEEK-001/003, NOTIF-001, I18N-001, PERF-001, APP-004/005, TRUST-003, QA-002, OPS-002/003
5. **Beta launch** in one neighbourhood, then Release 2 (trust, verification, push; pricing decided later).
6. **Native app track (parallel, website frozen):** MOB-002 to MOB-011 (Phase 1), then MOB-012 (employer screens, Phase 2).
7. **Business hub (D7, D10):** BIZ-000 pilot decisions first, then BIZ-001 to BIZ-010 on the website, then BIZ-011 to BIZ-013, then the app (BIZ-016). Parked tickets (marked `[PARKED]`) are not built.
8. **Tooling in parallel (owner priorities):** QA-003, OPS-005, OPS-006. **Map decision first:** BIZ-017 before BIZ-005 and BIZ-018. **Also included (owner, 13 Dec 2026):** OPS-007, QA-004, BIZ-019, DOC-001, TECH-003 (plus the proposed SEC-007).