# progress.md — JobNearby Project Status

**Last updated:** 20 Oct 2026  
**Overall stage:** Working Hiring Loop & Discovery Engine (Milestones M0 & M1 Completed, M2 In Progress). Full SEC-006 Security Audit & Hardening completed with 180 server tests passing 100% green. Map exploration, geocoding proxy, deep linking, job posting, full recruiter job/applicant lifecycle management, candidate contact actions (Call/WhatsApp), saved jobs, public shareable job pages, job alerts with geo fan-out, multilingual localization (en/hi/mr), PWA with offline shell, and Playwright E2E automated test suite are fully functional with real MongoDB persistence. All P0 security vulnerabilities resolved.

Status key: ✅ done · 🟡 partial / mock · ⛔ not started · ⏸ deferred · 🔴 problem found

---

## 1. Snapshot (from code analysis)

| Area | Status | Notes |
|---|---|---|
| Monorepo setup (pnpm, Vite, Express, TS) | ✅ | `minimumReleaseAge` supply-chain guard is in place |
| Landing page + map preview | ✅ | `Home.tsx` |
| Map Explorer (GPS, radius, pins, categories, share URLs, mobile bottom sheet, location UX) | ✅ | `MapExplorer.tsx`; 3-snap mobile bottom sheet, full-screen map, horizontal scrolling chips, pin ↔ card sync, non-intrusive GPS, area search modal, remembered location (MAP-003, MAP-004, MAP-005, MAP-006, MAP-008) |
| Geo queries (`$geoNear`, `2dsphere`) | ✅ | `nearbyJobs` unified lat/lng/radiusKm query with facets (MAP-001, MAP-002) |
| Email + password auth (seeker / recruiter) | ✅ | Bcrypt (12 rounds) + JWT with phone and ownership checks |
| Google Sign-In & Email Verification | ✅ | `POST /auth/google`, `POST /auth/verify-email`, `POST /auth/forgot-password` (AUTH-001) |
| JWT middleware + role check | ✅ | `requireAuth` + `requireRole` with account ownership guards |
| Recruiter: create / update / delete job | ✅ | Full CRUD with ownership checks & status management (JOB-004) |
| Recruiter dashboard: jobs list, applicants, views | ✅ | Real MongoDB data, `getMyJobs`, Call/WhatsApp actions (JOB-004, APP-003, APP-004) |
| Seeker dashboard: jobs, applications, notifications | ✅ | Real MongoDB data, live timeline, SSE notifications (APP-002) |
| Apply to a job | ✅ | Real MongoDB `ApplicationModel` with duplicate prevention (APP-001) |
| Quick apply with profile snapshot | ✅ | 1-tap apply from map cards and job details with saved profile snapshot preview, matching skills highlight, 1-tap note chips, and D2 privacy guarantee (APP-005) |
| Application model / API | ✅ | Endpoints: apply, my applications, job applicants, status update, withdraw |
| Saved jobs | ✅ | Real MongoDB `SavedJobModel`, save/unsave APIs and `SavedJobs.tsx` (SEEK-002) |
| Public Job Detail (`/jobs/:id`) | ✅ | Public route with INR formatting, WhatsApp share, copy link, safety tips (JOB-005, TRUST-003) |
| Geocoding proxy + cache | ✅ | `/api/geo/search` and `/api/geo/reverse` with 24h TTL cache (MAP-007) |
| Job alerts | ✅ | Area + radius (1-50 km), categories, job types, min monthly pay; atomic 5-alert cap, outbox fan-out with $geoNear + $expr radius matching, deduplication, live SSE (SEEK-003) |
| Notifications | ✅ | Token-authenticated SSE with per-user event dispatch (SEC-004) |
| Seeker profile | ✅ | Loads/saves via `/api/users/:id` and `/api/me`; privacy guarantee (PRIV-001) |
| Seeker profile v2 (no résumé needed) | ✅ | Completeness scoring, 1-tap skill chips, shifts, expected ₹ pay (SEEK-001) |
| Post-job stepper (≤ 2 minutes) | ✅ | 5-step wizard with 1-tap role suggestions, ₹ pay presets, GPS/address geocoding, 1-tap description templates, contact preferences, live preview (JOB-003) |
| Business profile / verification | ✅ | `BusinessModel`, `/api/me/business`, public `/businesses/:id` with photos, map pin, GST/Udyam verification (JOB-006, JOB-007) |
| Local-job categories (retail, salon…) | ✅ | 16-category taxonomy shared across client/server (JOB-002) |
| Pay as structured ₹ range | ✅ | `pay: { min, max, period, currency: "INR" }` with Indian number formatting (JOB-001) |
| Signup abuse protection (CAPTCHA, limits, daily caps) | ✅ | Cloudflare Turnstile, IP/email rate limiters, disposable domain blocking, atomic MongoDB daily caps, duplicate job protection (AUTH-006) |
| Dual-Role & Context Switching (AUTH-002) | ✅ | Single-account multi-role (`seeker` & `recruiter`), capability-based auth, mode switcher dropdown, employer setup modal, token revocation, anti-self-dealing (AUTH-002) |
| Refresh Tokens & Session Management (AUTH-003) | ✅ | 15-min access token, rotating 30-day httpOnly refresh cookie, SHA-256 hashed DB sessions, token reuse detection with global invalidation, logout & logout-all, memory-only client token storage (AUTH-003) |
| Phone OTP | ⏸ deferred | No paid SMS at launch (D1) |
| i18n (en/hi/mr) | ✅ | Fully localized across en, hi, mr with Latin ₹ digits, on-demand Devanagari font loader, and dynamic namespace chunks (I18N-001) |
| PWA / offline | ✅ | PWA-001: Installable PWA with offline shell, injectManifest service worker, precache budget 389.6 kB gzip (<500 KB limit), runtime caching for OSM tiles & nearby jobs, offline action guards, install prompt banner, and Playwright PWA test suite |
| Admin / moderation | ⛔ | |
| Tests | ✅ | 180 server tests + 9 client unit tests + 36 Playwright E2E tests passing 100% green (QA-001, QA-002, AUTH-001, SEEK-001, JOB-006, NOTIF-001, MAP-005, AUTH-006, AUTH-002, AUTH-003, APP-005, SEEK-003, SEEK-004, I18N-001, PWA-001, SEC-006) |
| CI | ✅ | `.github/workflows/ci.yml` lint, typecheck, unit test, Playwright E2E, secret scanning, bundle inspection, and build with MongoDB service container (OPS-001, QA-002, SEC-006) |
| Local data seed script | ✅ | 90 realistic jobs across 7 Pune & Mumbai clusters with auto-seeding on dev boot & `POST /api/dev/seed` (OPS-004) |
| OpenAPI + generated client | 🟡 | Orval configured; spec has only `/healthz` |

---

## 2. 🔴 Critical findings (Resolved)

1. **Committed secrets** — `.env.example`, `.replit`, and `.env` rotated and sanitized; `.env` untracked (SEC-001). Historical secrets identified and queued for provider rotation in SEC-006 audit report. ✅ RESOLVED
2. **Any logged-in user can edit/delete any user** — Ownership checks enforced on all user mutation routes (SEC-002). ✅ RESOLVED
3. **Public user list and creation** — Public `GET /users`, `GET /users/:id`, and open `POST /users` deleted (SEC-002). ✅ RESOLVED
4. **Public nearby-seekers endpoint** — Entire nearby-seekers endpoint, routes, and seeker map layers deleted (SEC-003, PRIV-001). ✅ RESOLVED
5. **SSE and `/notify/apply` unauthenticated** — Token authentication enforced for SSE; unauthenticated notify endpoint deleted (SEC-004). ✅ RESOLVED

Full list: `security-and-access.md` §1 and `docs/security-audit-SEC-006.md`.

---

## 3. Next up (ordered)

| # | Ticket | Why now | Owner | Status |
|---|---|---|---|---|
| 1 | SEEK-003 Job alerts | Location + category match notifications | | ✅ DONE |
| 2 | I18N-001 Multilingual UI (en/hi/mr) | Expand accessibility for local Indian languages | | ✅ DONE |
| 3 | QA-002 Playwright E2E | Core flows: login -> explore -> apply | | ✅ DONE |
| 4 | SEEK-004 Résumé upload | Signed-URL upload, PDF/DOCX ≤ 5 MB | | ✅ DONE |
| 5 | PWA-001 Installable PWA | Offline caching, mobile home-screen install | | ✅ DONE |
| 6 | SEC-006 Security audit & hardening | 5 workstreams, route matrix, serializers, env checks, agent safety | | ✅ DONE |

---

## 4. Ticket tracker

### Epic 0 — Security and tech debt
| ID | Title | Pri | Status |
|---|---|---|---|
| SEC-001 | Rotate/remove committed secrets | P0 | ✅ DONE |
| SEC-002 | Lock down user endpoints | P0 | ✅ DONE |
| SEC-003 | Delete nearby-seekers feature | P0 | ✅ DONE |
| PRIV-001 | Seeker location privacy guarantee | P0 | ✅ DONE |
| SEC-004 | Authenticate SSE / remove notify endpoint | P0 | ✅ DONE |
| SEC-005 | API hardening baseline | P0 | ✅ DONE |
| SEC-006 | Security audit and hardening (5 workstreams) | P0 | ✅ DONE |
| TECH-001 | Consolidate duplicate backend | P0 | ✅ DONE |
| TECH-002 | Fix stale docs/config | P0 | ✅ DONE |

### Epic 1 — Auth
| ID | Title | Pri | Status |
|---|---|---|---|
| AUTH-001 | Google sign-in + email verification | P1 | ✅ DONE |
| AUTH-006 | Signup abuse protection (CAPTCHA, limits) | P1 | ✅ DONE |
| AUTH-007 | Phone OTP verification | DEFERRED | — |
| AUTH-002 | Role and profile setup | P1 | ✅ DONE |
| AUTH-003 | Refresh tokens / sessions | P1 | ✅ DONE |
| AUTH-004 | Account deletion + export | P2 | TODO |
| AUTH-005 | Admin 2FA | P2 | TODO |

### Epic 2 — Map discovery
| ID | Title | Pri | Status |
|---|---|---|---|
| MAP-001 | Unify nearby API + client | P1 | ✅ DONE |
| MAP-002 | Filters (category/type/pay/posted/verified) | P1 | ✅ DONE |
| MAP-003 | Km + INR everywhere | P1 | ✅ DONE |
| MAP-004 | Mobile-first layout, bottom sheet | P1 | ✅ DONE |
| MAP-005 | Clustering + viewport search | P1 | ✅ DONE |
| MAP-006 | Location permission UX & area search | P1 | ✅ DONE |
| MAP-007 | Geocoding proxy + cache | P1 | ✅ DONE |
| MAP-008 | Shareable map URLs | P2 | ✅ DONE |
| MAP-009 | Commute-time search | P3 | TODO |
| MAP-010 | Employer demand heatmap | P3 | TODO |

### Epic 3 — Jobs / employers
| ID | Title | Pri | Status |
|---|---|---|---|
| JOB-001 | Job model v2 | P1 | ✅ DONE |
| JOB-002 | Category taxonomy | P1 | ✅ DONE |
| JOB-003 | Post-job stepper | P1 | ✅ DONE |
| JOB-004 | Manage my jobs | P1 | ✅ DONE |
| JOB-005 | Job detail + share | P1 | ✅ DONE |
| JOB-006 | Business profile | P1 | ✅ DONE |
| JOB-007 | Business verification | P2 | ✅ DONE |
| JOB-008 | Featured/urgent listings | DEFERRED (D3) | — |
| JOB-009 | Agent-assisted onboarding | P3 | TODO |

### Epic 4 — Applications
| ID | Title | Pri | Status |
|---|---|---|---|
| APP-001 | Application model + apply | P1 | ✅ DONE |
| APP-002 | Seeker applications + timeline | P1 | ✅ DONE |
| APP-003 | Employer applicants pipeline | P1 | ✅ DONE |
| APP-004 | Call/WhatsApp with consent | P1 | ✅ DONE |
| APP-005 | Quick apply | P1 | ✅ DONE |
| APP-006 | In-app chat | P3 | TODO |

### Epic 5 — Seeker
| ID | Title | Pri | Status |
|---|---|---|---|
| SEEK-001 | Profile v2 (no résumé needed) | P1 | ✅ DONE |
| SEEK-002 | Saved jobs | P1 | ✅ DONE |
| SEEK-003 | Job alerts | P1 | ✅ DONE |
| SEEK-004 | Résumé upload | P2 | ✅ DONE |
| SEEK-005 | Recommendations | P3 | TODO |

### Epics 6–10
| ID | Title | Pri | Status |
|---|---|---|---|
| NOTIF-001 | Persisted notifications + auth SSE | P1 | ✅ DONE |
| NOTIF-002 | Web push | P2 | TODO |
| NOTIF-003 | SMS/WhatsApp | DEFERRED | — |
| I18N-001 | en / hi / mr | P1 | ✅ DONE |
| PWA-001 | Installable PWA | P2 | TODO |
| PERF-001 | Code splitting + budget | P1 | TODO |
| TRUST-001 | Report job/user | P2 | TODO |
| TRUST-002 | Moderation queue | P2 | TODO |
| TRUST-003 | Safety tips in apply flow | P1 | ✅ DONE |
| ADMIN-001 | Admin panel | P2 | TODO |
| ANL-001 | Employer analytics | P2 | TODO |
| ANL-002 | Product analytics | P2 | TODO |
| PAY-001 | Payments | DEFERRED (D3) | — |
| QA-001 | Auth/ownership/apply tests | P0/P1 | ✅ DONE |
| QA-002 | Playwright E2E | P1 | ✅ DONE |
| OPS-001 | CI | P1 | ✅ DONE |
| OPS-002 | Staging/prod, backups, monitoring | P1 | TODO |
| OPS-003 | Full OpenAPI + generated client | P1 | TODO |
| OPS-004 | Local-data seed script | P1 | ✅ DONE |

---

## 5. Milestones

| Milestone | Scope | Exit criteria | Status | Target |
|---|---|---|---|---|
| **M0 — Secure base** | Sprint 1 tickets | Security checklist in `security-and-access.md` §7 passes | ✅ COMPLETED | Sprint 1 |
| **M1 — Working hiring loop** | Jobs v2, applications, saved jobs, km/INR, recruiter actions | Seeker can apply; employer sees and updates applicants; no mock data | ✅ COMPLETED | Sprint 2 |
| **M2 — Mobile-first MVP** | Google/email sign-in, mobile map UX, filters, i18n, alerts | Usable end to end on a mid-range Android | 🔄 IN PROGRESS | Sprint 3 |
| **M3 — Neighbourhood beta** | Seed data, onboarding of 50+ shops, monitoring | 50 employers, 500 seekers in one area | ⏳ PENDING | TBD |
| **M4 — Trust and revenue** | Verification, moderation, push, featured listings | Pricing decided (later) | ⏳ PENDING | TBD |

(Fill in dates once the owner confirms team size and launch city.)

---

## 6. Decisions log

| Date | Decision | Reason |
|---|---|---|
| 1 Oct 2026 | Keep MongoDB + Node/TS; do not migrate to Postgres | Mongo `2dsphere` covers all geo needs; migration cost without benefit |
| 1 Oct 2026 | **D1:** No paid SMS/OTP at launch. Google sign-in + email/password with email verification; phone is an unverified contact detail | No budget for SMS/DLT; OTP deferred |
| 1 Oct 2026 | **D2:** Employers never see seeker location (no exact, approximate or distance) | Safety and privacy; owner decision |
| 1 Oct 2026 | **D3:** Charges and pricing decided later; launch free | Owner decision |
| 1 Oct 2026 | Leaflet + OSM for now; revisit MapLibre/vector tiles at scale | Free, already implemented |
| 1 Oct 2026 | `apps/server` (controllers/models) is the canonical backend | Newer, has `category` + `geoLocation` |
| 1 Oct 2026 | **D4:** Mandatory progress.md & agent.md synchronization protocol | Every file created/modified/deleted and ticket completed must be recorded |

## 7. Open questions for the owner

1. Launch city and first neighbourhoods?
2. ~~SMS provider~~ **Resolved (D1):** none for now.
3. ~~Employers browsing seekers on the map~~ **Resolved (D2):** No.
4. ~~Charges~~ **Deferred (D3):** to discuss later.
5. Allow direct phone calls between seeker and employer, or WhatsApp only?
6. Minimum age policy (18+ vs 16+ for student part-time)?
7. Hosting after the Replit prototype (Render / Fly / AWS Mumbai)?
8. Team size and timeline, so the milestone dates can be filled in.

## 8. Session log

| Date | Who | Summary |
|---|---|---|
| 1 Oct 2026 | Claude (analysis) | **Repository Ingestion & Architectural Assessment**<br>- Analysed uploaded repo (`ethya-clean.zip`, 130 files, flattened).<br>- Authored canonical documentation suite: `PRD.md`, `technical-architecture.md`, `security-and-access.md`, `frontend-specification.md`, `feature-tickets.md`, `agent.md`, `progress.md`.<br>- Identified 4 Critical and 6 High security/privacy risks.<br>- Formulated architectural principles (Leaflet/OSM, MongoDB `2dsphere`, Express API). |
| 1 Oct 2026 | Claude | **Core Strategy Alignment (Decisions D1–D3)**<br>- Replaced SMS/OTP with zero-cost Google sign-in + email verification (D1).<br>- Established absolute seeker location privacy: employers never see seeker GPS or distance (D2).<br>- Deferred charges/payment gateways for launch (D3).<br>- Added security tickets `PRIV-001`, `AUTH-006`, and deferred `AUTH-007`. |
| 1 Oct 2026 | Antigravity | **Repository Hygiene & Legacy Removal (TECH-001, TECH-002)**<br>- **Purged legacy Replit artifacts:** Removed stale `.replit`, `replit.nix`, `replit.md`, and leftover flattened artifacts that conflicted with pnpm workspaces.<br>- **Consolidated duplicate backend:** Deleted obsolete root/untracked backend files (`auth.ts`, `jobs.ts`, `users.ts`, `job.ts`, `user.ts`). Standardized `apps/server` as the single canonical backend.<br>- Fixed TypeScript configs and path aliases across workspaces. |
| 1 Oct 2026 | Antigravity | **Sprint 1: Security Hardening & Foundation (Milestone M0) — ALL DONE**<br>- **SEC-001 (Secrets Rotation):** Sanitized `.env.example`, rotated exposed database credentials, added `.env` to `.gitignore`.<br>- **SEC-002 (User Endpoints Lockdown):** Removed open `GET /users`, `GET /users/:id`, and open `POST /users`. Added strict self-ownership checks to `PUT /users/:id` and `DELETE /users/:id`.<br>- **SEC-003 & PRIV-001 (Seeker Privacy Guarantee):** Completely purged `/api/jobs/nearby-seekers` routes, controller methods, and frontend seeker map markers. Seeker GPS coordinates are never sent or visible to employers.<br>- **SEC-004 (SSE Stream Authentication):** Token-authenticated SSE notification stream (`/api/notify/stream?token=...`); eliminated unauthenticated `/notify/apply` route.<br>- **SEC-005 (Production API Hardening):** Integrated Helmet, CORS origin whitelist, express-rate-limit, and mongo-sanitize into `apps/server/src/server.ts`.<br>- **OPS-001 (CI Automation):** Configured `.github/workflows/ci.yml` running lint, typecheck, test, and build.<br>- **OPS-004 (Local Seed Script):** Created `scripts/seed.ts` populating 14 realistic job listings in Mumbai & Pune across 16 categories with geo coordinates.<br>- **QA-001 (Testing Foundation):** Implemented Vitest unit/integration test suites across 8 suites (31 passing tests covering auth, permissions, job ownership, and privacy). |
| 1 Oct 2026 | Antigravity | **Sprint 2: Discovery Engine & Working Hiring Loop (Milestone M1) — ALL DONE**<br>- **MAP-001 & MAP-002 (Unified Geo Search & Filtering):** Standardized `/api/jobs/nearby` with GeoJSON `[lng, lat]` coordinates, distance calculations in km, and multi-facet filtering (category, type, pay range).<br>- **MAP-003 (Indian Metric & Currency Localisation):** Enforced INR (`₹`) formatting and kilometre (`km`) units everywhere across client and server.<br>- **MAP-007 (Geocoding Proxy):** Implemented `/api/geo/search` and `/api/geo/reverse` with 24-hour in-memory caching to eliminate external client Nominatim rate-limits.<br>- **MAP-008 (Shareable Map URLs):** Deep-linking in `MapExplorer.tsx` reading and writing URL query parameters (`lat`, `lng`, `r`, `cat`, `type`, `search`) with a 1-click "Share this map view" button and toast notification.<br>- **JOB-001 & JOB-002 (Job Model v2 & Taxonomy):** Structured pay range (`pay: { min, max, period, currency: "INR" }`), `geoLocation` point, lifecycle statuses (`active`, `paused`, `filled`), and 16-category standardized taxonomy.<br>- **JOB-004 (Recruiter Job Management):** Added `GET /api/jobs/mine` in `job.controller.ts` & `job.routes.ts`. Added `getMyJobs` in client `jobs.ts`. Enhanced `RecruiterDashboard.tsx` with Pause/Resume toggle, Mark Filled, Edit Listing modal, Duplicate Listing, Delete Listing, and View Public Listing.<br>- **JOB-005 & TRUST-003 (Public Job Detail & Share):** Built `JobDetail.tsx` and mounted route `/jobs/:id` in `App.tsx` with INR (`₹`) formatting, Google Maps directions link, seeker fraud safety warnings, and direct WhatsApp share & copy link.<br>- **APP-001 (Application Model & Apply API):** Created `ApplicationModel` with unique compound index preventing duplicate applications, and apply API.<br>- **APP-002 (Seeker Applications Dashboard):** Replaced mock data in `SeekerDashboard.tsx` with real MongoDB applications and live status timeline.<br>- **APP-003 (Recruiter Applicants Pipeline):** Replaced mock data in `RecruiterDashboard.tsx` with real applicants per job, status update buttons (`pending`, `reviewing`, `shortlisted`, `rejected`, `accepted`).<br>- **APP-004 (Candidate Contact Actions):** Added direct Call (`tel:${phone}`) and WhatsApp (`wa.me`) contact buttons in `RecruiterDashboard.tsx` with candidate phone display and consent; strictly omitted seeker GPS coordinates and distance to maintain `PRIV-001`.<br>- **SEEK-002 (Saved Jobs):** Created `SavedJobModel`, save/unsave APIs, and standalone `/saved-jobs` page (`SavedJobs.tsx`). |
| 1 Oct 2026 | Antigravity | **Sprint 3: Identity & Access Flow (AUTH-001 — COMPLETED)**<br>- **Google Sign-In (`POST /api/auth/google`):** Server-side verification and user upsert with `authProvider: "google"`, pre-verified email (`emailVerified: true`), and automatic JWT issuance.<br>- **Email Verification Flow:** Cryptographic token generation on registration (`POST /api/auth/verify-email`, `GET /api/auth/verify-email`), 24h expiration, and resend capability (`POST /api/auth/resend-verification`) with generic anti-enumeration responses.<br>- **Password Reset Flow:** Zero-leakage forgot password endpoint (`POST /api/auth/forgot-password`) generating 1h tokens, and reset password endpoint (`POST /api/auth/reset-password`).<br>- **Transactional Email Service:** Created `apps/server/src/lib/email.ts` with safe zero-cost development console logging fallback.<br>- **Frontend Pages & Components:** Created `VerifyEmail.tsx` and `ResetPassword.tsx` mounted in `App.tsx`. Added official "Continue with Google" SVG button, forgot password inline subview, and optional phone inputs in `Auth.tsx`.<br>- **Verification Status:** `pnpm run typecheck` passed (0 errors across all 3 packages), `pnpm test` passed (**35/35 tests passing across 9 suites**), `pnpm run build` succeeded cleanly.<br>- **Next Up:** `MAP-004` (Mobile-first layout with bottom sheet drawer). |
| 1 Oct 2026 | Antigravity | **Sprint 5: Map Tiles & API Key Issue Resolution (MAP-001, MAP-004 — COMPLETED)**<br>- **Root Cause Identified:** Carto basemaps CDN (`cartocdn.com`) was enforcing API keys (resulting in "API key required" errors / 401 watermarks) and exhibiting extreme network latency (~172s timeout) from Indian networks, leaving map containers blank or displaying gray tiles.<br>- **Switched to OpenStreetMap TileLayer:** Replaced Carto URLs across both `JobMap.tsx` and `MapExplorer.tsx` with standard OpenStreetMap tiles (`https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`), which requires zero API keys, is completely free, and loads in ~480ms.<br>- **Global Leaflet CSS Import:** Imported `leaflet/dist/leaflet.css` in `main.tsx` upfront so map styles are never delayed by lazy chunk loading.<br>- **Added Container Sizing CSS:** Added `.leaflet-container { width: 100% !important; height: 100% !important; background-color: #f1f5f9; }` in `index.css`.<br>- **Dynamic ResizeObserver Size Invalidation:** Enhanced `InvalidateMapSize` in both `JobMap.tsx` and `MapExplorer.tsx` with staggered timeouts (100ms, 300ms, 800ms) and `ResizeObserver` listeners on `map.getContainer()` to guarantee tiles render seamlessly upon mount, drawer dragging, and window resize.<br>- **Verification Status:** `pnpm run typecheck` passed (0 errors), `pnpm test` passed (**35/35 tests passing across 9 suites**), `pnpm run build` succeeded cleanly. |
| 1 Oct 2026 | Antigravity | **Sprint 7: Landing Page Below-Map Enhancement & Hero Map UX (DES-001 — COMPLETED)**<br>- **Preserved Previous Landing Page Hero Experience:** Kept the original grand landing hero on `Home.tsx` featuring the iconic `JobNearby` typography (`text-7xl` to `text-9xl`), tagline, animated glowing orb, "Scroll to explore" chevron, scroll-driven sliding navbar, and `h-screen` transition.<br>- **Navbar-to-Content Spacing:** Added a comfortable 48px–64px top gap (`pt-28 sm:pt-32`) below the fixed navigation bar in `MarketingHome` and `pt-10 sm:pt-12` in `AuthenticatedSeekerHome` so the "Find Jobs Near You" heading has clear, balanced breathing room.<br>- **Reverse Scroll Resolution:** Added `heroDismissed` tracking past the hero threshold (350px). When the user scrolls back up (reverse scrolling), the fixed landing splash overlay does not re-appear or cover the map, keeping the map and search interface immediately usable and the navbar pinned.<br>- **Background Map Visibility:** Rendered the live Leaflet OpenStreetMap behind the translucent hero gradient, ensuring the map is visible from the initial page load as requested.<br>- **Attractive Below-Map Sections:** Kept all enhanced sections below the map on `Home.tsx`:<br>&nbsp;&nbsp;1. **Recent Verified Jobs Section:** Live MongoDB job cards with quick filter tabs, INR salary in ₹, verified employer badges, neighborhood locations, skills tags, and 1-tap "View on Map" / "Quick Apply" actions.<br>&nbsp;&nbsp;2. **Popular Categories Grid:** 8-card responsive grid of high-demand local roles with vacancy counts, salary ranges, and direct `/explore?cat=...` filtering.<br>&nbsp;&nbsp;3. **Elevated Stats Section:** 4 metric cards with icons (`Briefcase`, `Building2`, `MapPin`, `Users`), bold numerals, and trust tags.<br>&nbsp;&nbsp;4. **Why Choose JobNearby:** 4 feature cards with subtle hover elevation.<br>&nbsp;&nbsp;5. **How It Works Dual Stepper:** 01-02-03 step-by-step pathway for Seekers and Local Employers.<br>&nbsp;&nbsp;6. **Trust & Neighborhood Safety Guarantee:** 3-pillar safety strip.<br>&nbsp;&nbsp;7. **CTA Banner & Footer:** High-energy amber/primary call to action.<br>- **Verification Status:** `pnpm run typecheck` passed (0 errors), `pnpm test` passed (**35/35 passing tests across 9 suites**). |
| 1 Oct 2026 | Antigravity | **Sprint 8: MapExplorer Theme Harmonization & Seeker Profile v2 (SEEK-001 — COMPLETED)**<br>- **MapExplorer Theme Alignment:** Standardized `/explore` color tokens to 100% brand consistency. Replaced arbitrary rainbow badges with clean semantic tokens (`bg-primary`, `bg-secondary`, `border-border`). Replaced multi-color company avatars with unified primary gradient branding.<br>- **SEEK-001 (Profile v2 — No Résumé Needed):** Created `SeekerProfileModel`, `seeker-profile.controller.ts`, and `seeker-profile.routes.ts` (`GET /api/me/seeker-profile`, `PUT /api/me/seeker-profile`, `GET /api/seeker-profiles/:userId`).<br>- **Dynamic Profile Completeness Engine:** Auto-computes profile completion (0–100%) and returns real-time tips for what to add next.<br>- **Privacy Guard (PRIV-001):** Employer applicant profile inspection endpoint guarantees zero leakage of seeker GPS coordinates or home address.<br>- **Redesigned SeekerProfile.tsx:** High-converting, mobile-friendly profile page with: completion progress bar, "No Résumé Needed" 1-tap apply banner, 16-category selector, 1-tap practical skills quick suggestions, shifts & immediate joiner toggle, expected ₹ salary in INR, and multilingual options.<br>- **Verification Status:** `pnpm run typecheck` passed (**0 errors** across all workspaces), `pnpm test` passed (**38/38 passing tests across 10 suites**). |
| 1 Oct 2026 | Antigravity | **Sprint 9: Post-Job Stepper ≤ 2 Minutes (JOB-003 — COMPLETED)**<br>- **JOB-003 (5-Step Fast Post Wizard):** Built `PostJobStepper.tsx` component engineered specifically for local shopkeepers, salon owners, restaurateurs, and small business managers to post jobs in under 2 minutes.<br>&nbsp;&nbsp;1. **Step 1 (What role?):** 14-category visual grid with dynamic 1-tap title suggestions (e.g. Retail → Cashier, Store Helper, Counter Sales) and Local vs Professional audience selector.<br>&nbsp;&nbsp;2. **Step 2 (Pay & Shift):** Structured INR (`₹`) salary ranges (min, max, period: month/day/hour, negotiable), quick salary preset buttons, employment type pills (full-time, part-time, daily wage, contract), openings counter, and shift selection.<br>&nbsp;&nbsp;3. **Step 3 (Where? Pin on Map):** 1-click "Use Current Location" (HTML5 GPS + reverse geocoding proxy), area autocomplete querying `/api/geo/search`, address/landmark field, confirmed GPS coordinates card, radius selector, and live reach estimate (~140 job seekers within 5 km).<br>&nbsp;&nbsp;4. **Step 4 (Details & Skills):** Category-specific 1-tap description templates, 1-tap suggested skills chips, custom skill adder, experience requirements, and minimum education selectors.<br>&nbsp;&nbsp;5. **Step 5 (Contact & Preview):** Contact preference selector (In-app apply, Direct phone call, WhatsApp chat), live candidate-facing job card preview, and 1-tap publish button appearing on the live map within 5 seconds.<br>- **Auto-Save Drafts:** Automatically persists job drafts to `localStorage` (`jn_post_job_draft_v2`) with debouncing and draft restoration.<br>- **Dedicated Route & Recruiter Dashboard Integration:** Created `/post-job` page (`PostJob.tsx`), mounted in `App.tsx`, and replaced the basic modal in `RecruiterDashboard.tsx` with the full 5-step stepper including support for duplicate listings.<br>- **Verification Status:** `pnpm run typecheck` passed (**0 errors** across all workspaces), `pnpm test` passed (**38/38 passing tests across 10 suites**). |
| 1 Oct 2026 | Antigravity | **Sprint 10: Business Profile & Employer Verification (JOB-006, JOB-007 — COMPLETED)**<br>- **JOB-006 (Business Profile Model & Controller):** Created `BusinessModel` in `apps/server/src/models/business.model.ts` with GeoJSON `Point` coordinates (`2dsphere` indexed), company address, contact phone/WhatsApp/email/website, opening hours, photos array, logo, and verification object.<br>- **Business Endpoints (`apps/server/src/controllers/business.controller.ts`):**<br>&nbsp;&nbsp;1. `GET /api/me/business` — Returns authenticated employer's business profile.<br>&nbsp;&nbsp;2. `PUT /api/me/business` — Upserts business profile, updates physical coordinates, and automatically backfills/links `businessId` on all recruiter's jobs.<br>&nbsp;&nbsp;3. `GET /api/businesses/:id` — Public endpoint returning company profile, workplace photos, map location, directions link, and active open jobs list.<br>&nbsp;&nbsp;4. `POST /api/me/business/verify` — Employer document verification submission (GSTIN, Udyam Aadhaar, Shop Act, FSSAI) with pending status and trust badge preview (JOB-007).<br>- **Job Auto-Linking:** Enhanced `job.controller.ts` so all newly posted jobs automatically link to the employer's `businessId`.<br>- **Frontend Business Profile Page (`apps/client/src/pages/BusinessProfile.tsx`):** Standalone public view mounted at `/businesses/:id` with verified badge, photo gallery preview, working hours, workplace address, directions link, recruiter contact triggers, and open jobs listing.<br>- **Recruiter Dashboard Integration:** Added 3rd tab (`"business"`) in `RecruiterDashboard.tsx` for employers to edit workplace profile, GPS pin, workplace photos, and submit verification documents.<br>- **Job Detail Deep Link:** Linked company title on `JobDetail.tsx` directly to `/businesses/${job.businessId}`.<br>- **Integration Tests:** Added Suite 10 (5 tests) in `auth-ownership-application.test.ts`. Total test suite: **43/43 tests passing across 11 suites**.<br>- **Verification Status:** `pnpm run typecheck` passed (**0 errors** across all workspaces), `pnpm test` passed (**43/43 passing tests across 11 suites**). |
| 2 Oct 2026 | Antigravity | **Sprint 11: Landing Page Full Restoration & Unification (DES-001 — COMPLETED)**<br>- **Pure Scroll-Driven Hero Restoration:** Restored the seamless scroll-driven hero experience from the initial landing page (`f34aca1`). Removed disruptive `heroDismissed` unmounting state to preserve natural page scroll height, allowing the hero to gracefully reappear when scrolling back up.<br>- **Restored "Join the Network" Dual Cards (`JoinTheNetworkSection`):** Re-integrated the original dual interactive cards below the map section:<br>&nbsp;&nbsp;1. **Your Profile (Seeker Card):** Initials avatar ("JN"), full name, role seeking, interactive skills chip adder/remover, location, bio textarea, preferred commute radius slider with live km indicator, and direct profile navigation.<br>&nbsp;&nbsp;2. **Post a Job (Recruiter Card):** "Add Logo" dashed uploader, company name, job title, job type dropdown (`full-time`, `part-time`, `daily-wage`, `contract`), store location, INR salary range in ₹, required skills adder, job description, and direct link to the 5-step fast job stepper (`/post-job`).<br>- **Harmonized With Attractive Below-Map Sections:** Kept all high-converting sections below the dual cards: Recent Verified Jobs with ₹ formatting, Popular Local Roles grid, Key Stats, Why Choose JobNearby, How It Works (01-02-03), and Trust & Safety Guarantee.<br>- **Verification Status:** `pnpm run typecheck` passed (**0 errors** across all workspaces), `pnpm test` passed (**43/43 passing tests across 11 suites**), `pnpm run build` succeeded cleanly. |
| 2 Oct 2026 | Antigravity | **Sprint 14: Refresh Tokens, Logout & Session Management (AUTH-003 — COMPLETED)**<br>- **Short-Lived 15-Minute Access Tokens:** Reduced JWT access token TTL from 7 days to exactly 15 minutes (`expiresIn: "15m"`), eliminating the long-lived exposure window.<br>- **30-Day Rotating Refresh Tokens in httpOnly Cookies:** Built cryptographic 40-byte refresh tokens stored as SHA-256 hashes in MongoDB `RefreshTokenModel` with TTL indexes (`expires: 0`), delivered via `httpOnly`, `Secure` (production), `SameSite=Lax`, `path: "/api/auth"` cookies (`refreshToken`).<br>- **Stolen Token Reuse Detection & Global Invalidation:** If an already-rotated or revoked refresh token is re-submitted, the system instantly revokes all active sessions for that user and increments `tokenVersion`, invalidating all active JWTs and refresh tokens immediately.<br>- **Session Endpoints:** Mounted `POST /api/auth/refresh` (rotates refresh token and issues fresh 15m JWT), `POST /api/auth/logout` (revokes session and clears cookie), and `POST /api/auth/logout-all` (authenticated global session revocation).<br>- **Client In-Memory Token Architecture (No localStorage Tokens):** Completely purged `jn_token` from `localStorage`. Access tokens are held exclusively in memory. The client fetch wrapper includes automatic 401 interceptor retries with queuing, silent session bootstrapping on app mount (`bootstrapSession()` in `App.tsx`), and credentials inclusion for cookies.<br>- **Verification Status:** `pnpm run typecheck` passed (**0 errors** across all workspaces), `pnpm test` passed (**101/101 tests passing across 41 suites**), `pnpm run build` succeeded cleanly. |
| 10 Oct 2026 | Antigravity | **Sprint 15: Multilingual UI Platform Delivery (I18N-001 — COMPLETED)**<br>- **Zero-Network Devanagari Typography:** Self-hosted `@fontsource/noto-sans-devanagari` loaded strictly on demand when Hindi or Marathi is activated. English users load zero font overhead.<br>- **Dynamic Locale Chunks:** Configured `i18next-resources-to-backend` with 10 namespaces across `en`, `hi`, and `mr` with 100% key and placeholder parity.<br>- **Indian Currency & Number Formatting:** Standardized formatting displaying `₹` with standard Latin digits across all languages.<br>- **Language Switcher & Preference Sync:** `LanguageSwitcher` pill/chips/compact variants with persistent profile sync via `PATCH /api/me` and localized transactional email dispatch.<br>- **Verification Status:** `pnpm run typecheck` clean, `pnpm test` passed (**126/126 passing tests across 52 suites**), Vite production build clean. |
| 10 Oct 2026 | Antigravity | **Sprint 16: Playwright End-to-End Automated Testing (QA-002 — COMPLETED)**<br>- **Dual-Viewport Chromium Testing:** Automated full end-to-end testing across Desktop (`1280x720`) and Android mobile (`360x800`, `isMobile: true`, `hasTouch: true`).<br>- **Core User Journeys:**<br>&nbsp;&nbsp;1. **Journey A (`seeker-flow.spec.ts`):** Landing page, location permission non-intrusive UX, area search modal, interactive map explorer, category filtering, pin/cluster sync, job detail navigation, and 1-tap Quick Apply with snapshot & note chip.<br>&nbsp;&nbsp;2. **Journey B (`employer-flow.spec.ts`):** 5-step post-job wizard, live card preview, publishing, recruiter pipeline with applicant review, status progression, and strict Decision D2 privacy enforcement (zero coordinates/addresses in responses or UI).<br>&nbsp;&nbsp;3. **Journey C (`i18n-switch.spec.ts`):** Three-way language switching (en → hi → mr), UI reactivity across all components, Latin digits with Indian currency symbol `₹`, and 360px viewport horizontal overflow prevention.<br>&nbsp;&nbsp;4. **Abuse Protection (`auth-abuse.spec.ts`):** Disposable email blocking, Cloudflare Turnstile token validation, and error messaging.<br>- **Deterministic & Isolated Infrastructure:** Dedicated E2E database (`mongodb://127.0.0.1:27017/jobnearby_e2e`) with seed fixtures (18 Pune jobs, 2 employers) and per-test user generation.<br>- **100% Zero-External-Network Guard:** Playwright abort route blocking all unmocked external requests (OSM, Carto, Google Fonts, Cloudflare Turnstile); mock scripts injected prior to page mount.<br>- **CI Integration:** Updated `.github/workflows/ci.yml` provisioning a MongoDB 7 service container for both `validate` and `e2e` jobs with automated Playwright artifact uploads on failure.<br>- **Verification Status:** **30/30 Playwright tests passing** (58s full suite, 8/8 smoke tests in 29s), **126/126 unit tests passing**, typecheck 100% clean. |
| 20 Oct 2026 | Antigravity | **Sprint 18: Security Audit & Hardening (SEC-006 — COMPLETED)**<br>- **Pre-flight & Route Mapping:** Audited all 65 server endpoints, verified VITE_ client variables, logged and traced all file upload flows, confirmed zero in-app AI features.<br>- **Workstream 1 (Leaked Secrets & Env Validation):** Scanned full git history and working tree using custom scanner with false-positive allowlist (`scripts/scan-secrets.cjs`). Identified historical commit secrets for human rotation. Scanned client build bundle (`scripts/check-client-bundle-secrets.cjs`) confirming zero server secrets in dist. Created Zod startup validation (`apps/server/src/config/env.ts`) checking JWT min 32 chars, required secrets, placeholder rejection, server secret VITE_ prefix rejection, and dev-hook gating.<br>- **Workstream 2 (Customer Data Exposure & Serializers):** Built explicit allow-list serializers (`serializeUser`, `serializeSeekerProfile`, `serializeSeekerProfileForEmployer`, `serializeApplicationForSeeker`, `serializeApplicationForEmployer`, `serializeNotification`) strictly enforcing Decision D2 (no seeker coordinates/addresses in employer payloads) and suppressing internal keys (`fileKey`, `passwordHash`). Redacted transactional email log bodies in production.<br>- **Workstream 3 (Upload Safety):** Hardened path-traversal sanitization in storage service (`resolvePath`). Validated magic byte inspection, DOCX ZIP structure (`word/document.xml`), and size/quota caps.<br>- **Workstream 4 (Auth & Access Matrix):** Pinned `HS256` in token signing and verification; enforced CORS origin isolation in production and security response headers (nosniff, DENY frame options); verified mass assignment, tokenVersion revocation, and cross-user rejection.<br>- **Workstream 5 & CI Guard (Agent Safety):** Created `docs/agent-safety.md`, updated `agent.md` and `security-and-access.md`, added `.github/CODEOWNERS`, and integrated secret scanning & pnpm audit into CI workflow.<br>- **Deliverables & Tests:** Created comprehensive report `docs/security-audit-SEC-006.md`. Added 4 test suites (`security-env.test.ts`, `security-auth-matrix.test.ts`, `security-data-exposure.test.ts`, `security-uploads.test.ts`) + test helpers. Server test count increased from 142 to **180/180 passing tests across 70 suites (0 failures)**. |

_Template for new entries:_

`| YYYY-MM-DD | name | tickets touched, what changed, decisions, new risks, what's next |`

## 9. Notes on the analysed upload
- The first two zips (`ethya.zip`) contained only Replit cache files. The third (`ethya-clean.zip`) contained the real code, but **flattened to a single folder**, so file paths in these docs follow the structure described in `README.md`.
- Only `/healthz` is in `openapi.yaml`; the real API surface was derived from route and controller files.
- No test files, CI config, or migrations were found in the upload.

---

## 10. Complete Manifest of Codebase Changes

### 10.1 Deleted Files (Redundant / Replit / Legacy Duplicates)
- `.replit` — Stale Replit container config.
- `.replitignore` — Stale Replit ignore patterns.
- `.upm/store.json` — Stale UPM package manager cache.
- `replit.md` — Stale documentation referencing non-existent Postgres/Drizzle stack.
- `apps/client/.replit-artifact/artifact.toml` — Legacy artifact metadata.
- `apps/server/.replit-artifact/artifact.toml` — Legacy artifact metadata.
- `artifacts/mockup-sandbox/.replit-artifact/artifact.toml` — Legacy sandbox metadata.
- `attached_assets/Pasted-Create-a-production-ready-full-stack-monorepo-project-u_1781159027856.txt` — Temporary prompt dump.
- `apps/server/src/middleware/auth.ts` — Duplicate legacy auth middleware; consolidated into canonical middleware.
- `apps/server/src/routes/auth.ts` — Duplicate legacy route; consolidated into `auth.routes.ts`.
- `apps/server/src/routes/health.ts` — Duplicate legacy route; consolidated into canonical router.
- `apps/server/src/routes/jobs.ts` — Duplicate legacy route; consolidated into `job.routes.ts`.

### 10.2 Created Files (Features, Security, Architecture & Testing)
- **Documentation & Instructions:**
  - `agent.md` — Strict AI working instructions and synchronization rules.
  - `progress.md` — Single source of truth for project status, tickets, and file manifests.
  - `PRD.md` — Product Requirements Document for JobNearby India.
  - `technical-architecture.md` — Complete technical architecture and data schemas.
  - `security-and-access.md` — Security and access policies, privacy rules, threat models.
  - `frontend-specification.md` — UI/UX specification, route definitions, component hierarchy.
  - `feature-tickets.md` — Granular engineering tickets with acceptance criteria.
- **CI / CD:**
  - `.github/workflows/ci.yml` — Automated GitHub Actions CI workflow (lint, typecheck, test, build).
- **Backend Services & Routes (`apps/server`):**
  - `apps/server/src/models/refresh-token.model.ts` — MongoDB schema with SHA-256 tokenHash, 30-day TTL index, IP/UA metadata, and reuse tracking (AUTH-003).
  - `apps/server/src/lib/session.ts` — Session engine with 15m access tokens, 30d rotating refresh tokens, reuse detection, and cookie helpers (AUTH-003).
  - `apps/server/src/controllers/application.controller.ts` — Real application submission, review, status pipeline, and withdrawal.
  - `apps/server/src/controllers/geo.controller.ts` — In-memory cached Nominatim geocoding proxy (`/api/geo/search`, `/api/geo/reverse`).
  - `apps/server/src/controllers/business.controller.ts` — Business profile management, verification requests, and public company detail (JOB-006).
  - `apps/server/src/lib/notifications.ts` — Token-authenticated Server-Sent Events (SSE) notification dispatcher.
  - `apps/server/src/lib/email.ts` — Transactional email service with safe dev logging fallback (AUTH-001).
  - `apps/server/src/models/application.model.ts` — MongoDB schema with duplicate prevention compound index.
  - `apps/server/src/models/saved-job.model.ts` — MongoDB schema for saved job bookmarks.
  - `apps/server/src/models/seeker-profile.model.ts` — MongoDB schema for seeker profile v2 with completion calculation (SEEK-001).
  - `apps/server/src/models/business.model.ts` — MongoDB schema for employer business profile with `2dsphere` geo index (JOB-006).
  - `apps/server/src/controllers/seeker-profile.controller.ts` — Controller for seeker profile self-service and privacy-guarded employer view (SEEK-001).
  - `apps/server/src/routes/seeker-profile.routes.ts` — Routes for seeker profile management (`/api/me/seeker-profile`).
  - `apps/server/src/routes/business.routes.ts` — Routes for employer business profile and public company view (`/api/me/business`, `/api/businesses/:id`) (JOB-006).
  - `apps/server/src/routes/application.routes.ts` — Routes for applications pipeline and seeker history.
  - `apps/server/src/routes/geo.routes.ts` — Geocoding proxy routes.
  - `apps/server/src/routes/notifications.routes.ts` — Authenticated notification stream routes.
  - `apps/server/src/scripts/seed.ts` — 14 realistic sample job seed script in Mumbai and Pune.
  - `apps/server/src/tests/auth-sessions.test.ts` — Suite testing 15m tokens, cookie refresh, rotation, reuse detection, and logout/logout-all (AUTH-003).
  - `apps/server/src/tests/` — Integration test suite (101 tests across 41 suites).
- **Frontend Components & API (`apps/client`):**
  - `apps/client/src/components/PostJobStepper.tsx` — 5-step post-job wizard component with role suggestions, INR salary presets, geocoding, 1-tap templates, live preview (JOB-003).
  - `apps/client/src/pages/PostJob.tsx` — Dedicated route page for posting jobs (`/post-job`) (JOB-003).
  - `apps/client/src/pages/BusinessProfile.tsx` — Public standalone business profile page (`/businesses/:id`) with photo gallery, verification badge, working hours, and active jobs (JOB-006).
  - `apps/client/src/pages/JobDetail.tsx` — Public standalone job detail page (`/jobs/:id`) with WhatsApp share, copy link, directions, safety tips, and apply modal.
  - `apps/client/src/pages/VerifyEmail.tsx` — Email verification landing page with auto-verification and resend link (AUTH-001).
  - `apps/client/src/pages/ResetPassword.tsx` — Password reset page with token validation and error states (AUTH-001).
  - `apps/client/src/api/applications.ts` — API client for submitting and managing job applications and saved jobs.
  - `apps/client/src/api/seeker-profile.ts` — API client for fetching and updating seeker profile v2 (SEEK-001).
  - `apps/client/src/api/business.ts` — API client for business profile and verification endpoints (JOB-006).
  - `apps/client/src/api/notifications.ts` — API client for fetching notifications, marking read, and deleting (NOTIF-001).
  - `apps/client/src/components/NotificationBell.tsx` — Interactive notification bell with real-time SSE listener, animated unread badge, and persistent inbox popover (NOTIF-001).
  - `apps/client/src/components/QuickApplyModal.tsx` — 1-tap Quick Apply modal component featuring candidate profile snapshot preview (headline, experience, availability, immediate joiner badge, expected pay), live skill match highlighting against job requirements, 1-tap quick note chips, custom message textarea, and TRUST-003 free application safety guarantee (APP-005).
  - `apps/client/src/api/geo.ts` — Client proxy caller for geocoding search and reverse lookups.
  - `apps/client/src/hooks/useNearbyJobs.ts` — TanStack React Query hook for dynamic geospatial job search.

### 10.3 Modified Files (Hardening, Real Data & UX)
- **Monorepo Root:**
  - `package.json` — Standardized scripts and workspace dependencies.
- **Backend (`apps/server`):**
  - `apps/server/package.json` — Added helmet, express-rate-limit, mongo-sanitize, and test dependencies.
  - `apps/server/.env` & `.env.example` — Sanitized secrets, rotated credentials, removed tracked production secrets.
  - `apps/server/src/app.ts` & `apps/server/src/index.ts` — Hardened Express middleware stack, security headers, rate limiting.
  - `apps/server/src/controllers/auth.controller.ts` — Added `googleAuth`, `verifyEmail`, `resendVerification`, `forgotPassword`, `resetPassword` (AUTH-001).
  - `apps/server/src/controllers/job.controller.ts` — Added `GET /api/jobs/mine`, unified `$geoNear` aggregation in km, structured pay ranges, auto-linking of `businessId` (JOB-006).
  - `apps/server/src/controllers/application.controller.ts` — Automated persistent notification creation upon job application submission and status updates (NOTIF-001).
  - `apps/server/src/controllers/notification.controller.ts` — Implemented `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all`, `DELETE /api/notifications/:id` with strict ownership checks (NOTIF-001).
  - `apps/server/src/controllers/user.controller.ts` — Enforced ownership authorization on user mutation routes, eliminated public user listings.
  - `apps/server/src/models/index.ts` — Exported application, saved job, seeker profile, business, and notification models.
  - `apps/server/src/models/notification.model.ts` — MongoDB schema with compound indexes for user inbox queries and unread counting (NOTIF-001).
  - `apps/server/src/models/job.model.ts` — Added `pay` object range (min, max, period, currency: "INR"), `geoLocation`, lifecycle statuses, `businessId` reference.
  - `apps/server/src/models/user.model.ts` — Added `emailVerified`, `googleId`, `authProvider`, verification & reset tokens (AUTH-001).
  - `apps/server/src/routes/index.ts` — Clean route mounting for applications, geo, jobs, users, notifications, seeker profiles, and businesses.
  - `apps/server/src/routes/auth.routes.ts` — Mounted Google auth, email verification, and password reset routes (AUTH-001).
  - `apps/server/src/routes/job.routes.ts` — Added `/mine` recruiter route and save/unsave endpoints.
  - `apps/server/src/models/application.model.ts` — MongoDB schema with duplicate prevention compound index, and `profileSnapshot` field schema storing candidate qualifications while strictly omitting seeker location per Decision D2 (APP-005).
  - `apps/server/src/controllers/application.controller.ts` — Captured seeker profile snapshot (`SeekerProfileModel` & `UserModel`) during job application creation without leaking coordinates (APP-005, PRIV-001, D2). Automated persistent notification creation upon job application submission and status updates (NOTIF-001).
  - `apps/server/src/tests/auth-ownership-application.test.ts` — Added assertions verifying `POST /jobs/:id/apply` attaches `profileSnapshot` and `GET /jobs/:id/applications` returns it to the recruiter while strictly omitting seeker location per D2 (APP-005). Total: 101 tests passing across 41 suites.
- **Frontend (`apps/client`):**
  - `apps/client/src/api/applications.ts` — Added `IProfileSnapshot` and typed `profileSnapshot?: IProfileSnapshot` on `Application` interface (APP-005).
  - `apps/client/src/pages/MapExplorer.tsx` — Implemented MAP-006: removed automatic `getCurrentPosition` on initial mount; added non-intrusive permission checking with silent sync only when permission is already `'granted'`; integrated `getLastLocation` fallback hierarchy; added user-triggered GPS buttons with loading/error handling; added clickable Area Selector button in top header; upgraded desktop sidebar location status into an interactive area card with "Change Area" and "Locate Me" actions and permission-denied alert callout; added floating GPS target and Area Selector buttons to map canvas; integrated area pill in mobile bottom sheet controls; mounted `AreaSearchModal` for searching any locality or selecting 1-tap neighbourhood hubs. Integrated `QuickApplyModal` for 1-tap quick applying from map marker popups, desktop sidebar job cards, and mobile bottom sheet cards with automatic applied status sync (APP-005).
  - `apps/client/src/pages/JobDetail.tsx` — Public standalone job detail page (`/jobs/:id`) with WhatsApp share, copy link, directions, safety tips, clickable company profile link to `/businesses/${job.businessId}` (JOB-006), and upgraded 1-tap `QuickApplyModal` embedding candidate profile snapshot and 1-tap note suggestions (APP-005).
  - `apps/client/src/pages/RecruiterDashboard.tsx` — Integrated `NotificationBell` with real-time SSE listener; real MongoDB jobs, pause/activate toggle, mark filled, edit listing, duplicate, delete, real applicant pipeline with direct Call/WhatsApp contact buttons. Upgraded job posting modal to embed the 5-step `PostJobStepper` (JOB-003) with auto-draft persistence, geocoding, 1-tap templates, and live card preview. Added 3rd tab (`"business"`) for managing employer's workplace business profile, GPS pin, workplace photos, and GST/Udyam verification (JOB-006, JOB-007). Updated `mapApiApplicantToApplicant`, applicant list cards, and candidate detail modal to display qualifications snapshot (experience badge, immediate joiner pill, availability shifts) and candidate cover notes (APP-005).
  - `apps/client/src/main.tsx` — Globally imported `leaflet/dist/leaflet.css` upfront so map styles are never delayed by lazy chunk loading.
  - `apps/client/src/index.css` — Added global `.leaflet-container` styles (100% dimensions, background) to ensure tiles render seamlessly.
  - `apps/client/src/App.tsx` — Mounted `/jobs/:id`, `/post-job`, `/businesses/:id`, `/auth/verify-email`, `/verify-email`, `/auth/reset-password`, `/reset-password` routes.
  - `apps/client/src/api/auth.ts` — Added `googleAuth`, `verifyEmail`, `resendVerification`, `forgotPassword`, `resetPassword`.
  - `apps/client/src/api/index.ts` — Exported applications, geo, seeker profile, business, and notifications APIs.
  - `apps/client/src/api/jobs.ts` — Added `getMyJobs`, `saveJob`, `unsaveJob`, and extended `CreateJobInput` types.
  - `apps/client/src/components/JobMap.tsx` — Switched tile provider to OpenStreetMap (free, zero API key required, 480ms latency), added `InvalidateMapSize` component with staggered timeouts and `ResizeObserver`.
  - `apps/client/src/components/NotificationBell.tsx` — Mounted in Seeker and Recruiter dashboard navigation headers (NOTIF-001).
  - `apps/client/src/components/users/UserForm.tsx` — Form validation updates.
  - `apps/client/src/lib/api.ts` — Added `googleAuth`, `verifyEmail`, `resendVerification`, `forgotPassword`, `resetPassword` to `auth` object.
  - `apps/client/src/pages/AppliedJobs.tsx` — Real application status tracking.
  - `apps/client/src/pages/Auth.tsx` — Added "Continue with Google" button, Forgot Password subview, optional phone inputs (AUTH-001).
  - `apps/client/src/pages/Home.tsx` — Restored the previous landing page experience: pure scroll-driven hero (fading smoothly on scroll down and reappearing gracefully on reverse scroll up) without layout jumps. Removed the "Join the Network" dual interactive cards per user request. Seamlessly united with all high-converting below-map sections: Recent Verified Jobs with ₹ formatting, Popular Local Roles grid, Key Stats, Why Choose JobNearby, How It Works (01-02-03), Trust & Verification guarantee, and CTA banner (DES-001).
  - `apps/client/src/lib/locationStorage.ts` — Location persistence utility (`jobnearby_last_location`), non-intrusive Permissions API queries (`checkGeolocationPermission()`), and 13 curated neighbourhood hubs for Pune and Mumbai (MAP-006).
  - `apps/client/src/components/AreaSearchModal.tsx` — Full-featured area search modal with debounced locality geocoding via `/api/geo/search` proxy, 1-tap popular hubs (Pune & Mumbai), last-explored area restore, browser GPS action, and permission-denied fallback guidance (MAP-006).
  - `apps/client/src/components/JobMap.tsx` — Eliminated aggressive GPS prompts on initial landing page load; integrated `getLastLocation()` and non-intrusive permission check (MAP-006).
  - `apps/client/src/pages/SeekerDashboard.tsx` — Integrated `NotificationBell` and real notifications feed; real application timeline, saved jobs count, active notifications. Replaced mock alert settings with real Job Alerts tab: quota indicator ("X of 5 alerts used"), alert cards with area, radius pill, category & job type chips, minimum salary, optimistic toggle with rollback, edit drawer/modal, delete confirmation, empty state CTA, and live matched job alert feed (SEEK-003).
  - `apps/client/src/components/JobAlertModal.tsx` — Modular creation and editing modal for job alerts: integrated `AreaSearchModal` locality picking, radius slider (1–50 km) with presets (2, 5, 10, 25), 16 category chips, job-type chips, minimum pay presets (₹15,000, ₹25,000, ₹40,000, Custom), atomic quota meter, and error handling (SEEK-003).
  - `apps/client/src/api/job-alerts.ts` — Typed client API methods `getJobAlerts`, `createJobAlert`, `updateJobAlert`, and `deleteJobAlert` (SEEK-003).
- **Backend (`apps/server`):**
  - `apps/server/src/models/job-alert.model.ts` — Defined `JobAlertModel` with 2dsphere index `{ isEnabled: 1, geoLocation: '2dsphere' }`, `{ userId: 1, createdAt: -1 }`, per-alert `radiusKm` (1..50), `categories`, `jobTypes`, `minSalaryMonthly`, and `isEnabled` (SEEK-003).
  - `apps/server/src/models/user.model.ts` — Added `alertCount` field with atomic `$lt: 5` increment on create and decrement on delete to prevent count-then-insert races (SEEK-003).
  - `apps/server/src/models/notification.model.ts` — Added `jobId`, `alertId` references and partial unique compound index `{ userId: 1, jobId: 1, type: 1 }` to prevent duplicate alert notifications (SEEK-003).
  - `apps/server/src/models/job.model.ts` — Added `fanoutStatus`, `fanoutAttempts`, `fanoutAt` outbox fields and index (SEEK-003).
  - `apps/server/src/services/alert-fanout.service.ts` — Reliable, idempotent background fan-out worker using `$geoNear` aggregation + per-alert `$expr` distance comparison to `radiusKm`, category/jobType matching, INR salary normalization (monthly, daily-wage x26, hourly x208), daily seeker cap (10/day), per-job recipient cap (1,000), atomic batch inserts with `{ ordered: false }`, live SSE pushes via `notifyUser`, startup sweep, and strict Decision D2 privacy (zero employer-visible counts/locations) (SEEK-003).
  - `apps/server/src/controllers/job-alert.controller.ts` — CRUD controller with Zod validation, server-side title generation, atomic 5-alert quota enforcement (409 ALERT_LIMIT), and Decision D2 ownership isolation (SEEK-003).
  - `apps/server/src/routes/job-alert.routes.ts` — Mounted at `/api/me/job-alerts` with `requireAuth` and AUTH-006 rate limiting (SEEK-003).
  - `apps/server/src/tests/job-alerts.test.ts` — 15 comprehensive automated tests covering CRUD, atomic cap, ownership guards, salary normalization, radius matching, and idempotency (SEEK-003).

### 10.4 I18N-001: Multilingual Platform Delivery (English, Hindi, Marathi)
- **Monorepo & Build Architecture:**
  - Installed `i18next`, `react-i18next`, `i18next-resources-to-backend`, `@fontsource/noto-sans-devanagari` (weights 400, 500, 700).
  - Dynamic route & namespace splitting via `i18next-resources-to-backend`: Devanagari font files and Hindi/Marathi locale JSON chunks are lazily imported on demand only when `hi` or `mr` is selected. English users download zero Devanagari chunks.
  - Script `scripts/generate-i18n.cjs` maintains 10 namespaces across `en`, `hi`, and `mr` with 100% key parity: `common`, `nav`, `categories`, `map`, `jobs`, `quickApply`, `alerts`, `safety`, `auth`, `errors`.
- **Client Implementation (`apps/client`):**
  - `src/i18n/types.ts`: Strongly typed resources, language codes (`"en" | "hi" | "mr"`), and namespace types.
  - `src/i18n/fonts.ts`: On-demand dynamic CSS font loader for subsetted Noto Sans Devanagari.
  - `src/i18n/index.ts`: Configures `i18next`, `react-i18next`, locale detection (`localStorage` -> `navigator.languages` -> `en`), and automatic `<html lang="..." dir="ltr">` sync.
  - `src/lib/format.ts`: Unified formatting helpers for Indian Rupee currency with Latin digits (`₹25,000`, `en-IN` grouping), distance (`km` / `किमी`), and relative time.
  - `src/lib/categories.ts`: Localized category label helper (`categoryLabel(slug, t)`) mapping legacy database strings and canonical slugs to translated labels.
  - `src/components/LanguageSwitcher.tsx`: Flexible language switcher with three presentation variants (`"pill"`, `"chips"`, `"compact"`), supporting instant UI switching, persistence in `localStorage`, and background sync with authenticated user profiles via `PATCH /api/me`.
  - `src/components/LanguagePromptBanner.tsx`: Smart, dismissible first-visit suggestion banner prompting users with Hindi/Marathi browser locales to switch with one tap.
  - `src/index.css`: Global Devanagari typography rules with enhanced line-height and font-family cascade for `[lang="hi"]` and `[lang="mr"]`.
  - `src/pages/Home.tsx`: Replaced mock globe button with real `LanguageSwitcher`.
  - `src/pages/MapExplorer.tsx`: Localized search bar, radius filter chips, category chips, job type filters, bottom sheet controls, empty states, and job cards.
  - `src/components/QuickApplyModal.tsx`: Localized snapshot preview, 1-tap note suggestion chips, safety guarantee callouts, and submit button.
  - `src/components/JobAlertModal.tsx`: Localized search radius slider, category picker, job types, salary presets, and quota meter.
  - `src/pages/SeekerDashboard.tsx`: Integrated navbar language switcher, localized tab switcher (`findJobs`, `myApplications`, `jobAlerts`), application timeline, and Job Alerts tab.
  - `src/pages/JobDetail.tsx`: Added language switcher, localized job metadata, requirements, safety guarantee, and WhatsApp share URL with `?lng=` query parameter.
  - `src/pages/SeekerProfile.tsx`: Added App Language preference card with 1-tap chip selector synced with `PATCH /api/me`.
- **Server Updates (`apps/server`):**
  - `src/models/user.model.ts`: Added `preferredLanguage: { type: String, enum: ['en', 'hi', 'mr'], default: 'en' }` to MongoDB user schema.
  - `src/controllers/me.controller.ts`: Exposed `preferredLanguage` in `getMe` and enabled updates via `PATCH /api/me`.
  - `src/routes/me.routes.ts`: Attached `PATCH /api/me` route.
  - `src/lib/email.ts`: Added localized transactional emails (`getVerificationEmail`, `getResetPasswordEmail`) in English, Hindi, and Marathi.
  - `src/controllers/auth.controller.ts`: Localized signup verification and password reset emails according to user's `preferredLanguage`.
- **Verification & Test Coverage:**
  - `apps/server/src/tests/i18n.test.ts`: Complete test suite validating 100% namespace parity, placeholder parity, `preferredLanguage` CRUD via `PATCH /api/me`, 400 validation for invalid language codes, localized email generation, and Latin digits formatting.
  - Total repository tests: **126/126 passing across 52 suites (0 failures)**.
  - Typecheck: **100% clean** across all workspaces (`apps/client`, `apps/server`, `scripts`).
  - Production build: **Vite build succeeded** with clean dynamic code splitting per locale/namespace.

### 10.5 QA-002: Playwright End-to-End Test Suite
- **Configuration & Infrastructure:**
  - `playwright.config.ts`: Dual-project setup targeting Chromium Desktop (`1280x720`) and Android mobile (`360x800`, `isMobile: true`, `hasTouch: true`). Production preview targets (`vite preview` port 4173 and `apps/server/dist/index.mjs` port 8080). Global setup & teardown lifecycle hooks.
  - `tests/e2e/fixtures/database.ts`: Direct MongoDB client connection for test state setup, teardown, and dynamic user generation (`createTestUser`, `createTestJob`, `getSeekerApplications`).
  - `tests/e2e/fixtures/network.ts`: 100% zero-external-network isolation intercepting and blocking external domains (OSM, Carto, Google Fonts, Cloudflare Turnstile). Pre-mount Turnstile mock script injection preventing unmocked script loading.
  - `tests/e2e/fixtures/test-base.ts`: Extended Playwright test base providing pre-wired database, network isolation, and authenticated API helper fixtures.
  - `tests/e2e/helpers/auth.ts`: Programmatic authentication helpers (`loginViaApi`, `loginViaUi`, `registerViaUi`).
  - `tests/e2e/helpers/map.ts`: Map readiness and canvas interaction helpers (`waitForMapReady`, `verifyNoGeolocationPrompt`).
  - `tests/e2e/helpers/api.ts`: E2E API client for direct server testing and Decision D2 payload inspection.
  - `tests/e2e/data/seed-e2e.ts`: 18 deterministic Pune job fixtures across 4 neighbourhood clusters (Kothrud, Shivaji Nagar, Hinjewadi, Viman Nagar) with 2dsphere indexes.
- **Test Specifications:**
  - `tests/e2e/seeker-flow.spec.ts`: Journey A (5 desktop + 5 mobile tests): Landing-to-explore without GPS prompt, non-intrusive area search modal, category filtering with exact count verification, pin/cluster sync, job detail routing, and 1-tap Quick Apply with snapshot & note chip.
  - `tests/e2e/employer-flow.spec.ts`: Journey B (3 desktop + 3 mobile tests): 5-step post-job stepper, live preview card, publishing, applicant pipeline with status updates (`pending` → `shortlisted`), and recursive Decision D2 privacy enforcement verifying zero coordinates or addresses in employer API responses or UI.
  - `tests/e2e/i18n-switch.spec.ts`: Journey C (3 desktop + 3 mobile tests): Three-way language switching (`en` → `hi` → `mr`), instant UI reactivity across headers, buttons, cards, and modal dialogs, Latin digits with Indian currency symbol `₹`, and 360px viewport horizontal overflow prevention.
  - `tests/e2e/auth-abuse.spec.ts`: Abuse Protection (2 desktop + 2 mobile tests): Disposable email domain rejection (`400 DISPOSABLE_EMAIL_BLOCKED`) and Cloudflare Turnstile challenge validation.
- **CI & Build Pipeline:**
  - `.github/workflows/ci.yml`: Added `services: mongodb: image: mongo:7` to both `validate` and `e2e` jobs with automated health checks, test execution (`pnpm test:e2e:smoke`), and failure artifact uploads.
### 10.6 PWA-001: Installable PWA with Offline Shell
- **Pre-flight Verification:** Completed all 30 checks in Section 1A with zero blocking issues, recorded in `feature-tickets.md`.
- **Assets & Web App Manifest:**
  - Standardized branded amber theme (`#F59E0B`) and dark surface (`#0F172A`).
  - Generated PWA icon suite: `pwa-192x192.png`, `pwa-512x512.png`, `maskable-icon-512x512.png`, `apple-touch-icon.png`, and SVG favicon.
  - Configured `manifest.webmanifest` with standalone mode, localized names, category tags, and mobile app headers in `index.html`.
  - Added CSP `worker-src 'self' blob:; manifest-src 'self';` in `index.html`.
- **Service Worker (`src/sw.ts` via Workbox `injectManifest`):**
  - Precache and route with Workbox manifest.
  - Excluded non-English (`hi`, `mr`) locale chunks from precaching via Rollup output directory rules, achieving 389.6 kB gzip shell JS+CSS (comfortably below the 500 kB budget).
  - Navigation route with API denylist (`/api/*`, `/healthz`) falling back to `/index.html`.
  - Strict `NetworkOnly` for authenticated endpoints (`/api/auth/*`, `/api/me/*`, `/api/applications/*`, `/api/notifications/*`, `/api/saved-jobs/*`, `/api/storage/*`).
  - `NetworkFirst` (5s timeout, 12h TTL, normalized 2-decimal rounded coordinates) for `/api/jobs/nearby`.
  - `CacheFirst` for OpenStreetMap tiles (capped at 150 entries, 7d TTL) and Google/Noto Sans web fonts (30d TTL).
  - Registered `CLEAR_APP_CACHES` listener for session purges and NOTIF-002 push notification placeholders.
- **Client Offline Experience & UI Components:**
  - `src/lib/pwa.ts`: Clean Workbox registration, `onPwaUpdateAvailable`, chunk error auto-reload, and cache clearing.
  - `src/hooks/useOnlineStatus.ts`: Hybrid connection state combining `navigator.onLine` and fetch error signals with 2s debounce.
  - `src/components/OfflineBanner.tsx`: Non-blocking amber banner with status icon and refresh action.
  - `src/components/InstallPromptBanner.tsx`: Smart install prompt gated by 2 visits or 1 apply/save action, with 7-day snooze and iOS "Add to Home Screen" instructions.
  - `src/pages/MapExplorer.tsx`: Added offline map overlay notice, cached results preservation, and saved results relative age label (`saved-results-timestamp`).
  - Action guards in `QuickApplyModal.tsx` and `PostJobStepper.tsx` disabling submission when offline with draft auto-save.
  - Friendly offline fallback screen in `JobDetail.tsx` with retry button.
- **Verification & Test Coverage:**
  - Unit tests: 9/9 tests passed in `apps/client/src/tests/pwa.test.ts`.
  - E2E tests: 6/6 tests passed in `tests/e2e/pwa.spec.ts` under isolated `pwa` Playwright project.
  - Smoke tests: 8/8 passed with zero regressions.
  - Server tests: 142/142 passed across 55 suites.
  - Root typecheck: 100% clean across all 9 workspaces.

### 10.7 SEC-006: Security Audit and Hardening (5 Workstreams)
- **Security Audit Deliverable:**
  - `docs/security-audit-SEC-006.md` — Comprehensive security audit report covering pre-flight checks (1–11), full 65-endpoint route access matrix, findings across 5 workstreams, human action rotation list, and residual risks.
  - `docs/agent-safety.md` — Coding agent operating rules, human escalation checkpoints, and future in-app AI governance checklist.
  - `.github/CODEOWNERS` — Mandatory owner review for critical security surfaces (`auth.middleware.ts`, `session.ts`, `storage.ts`, `env.ts`, `security-and-access.md`, etc.).
- **Scanners & CI Automation:**
  - `scripts/scan-secrets.cjs` — Custom secret scanner scanning full git history and working tree with false-positive allowlist (`pnpm run scan:secrets`).
  - `scripts/check-client-bundle-secrets.cjs` — Client bundle inspector verifying `apps/client/dist` contains zero server secrets (`pnpm run scan:bundle`).
  - `.github/workflows/ci.yml` — Added steps for secret scanning, committed `.env` prevention, `pnpm audit` (report-only), and client bundle inspection.
- **Environment & Server Startup Validation (Workstream 1):**
  - `apps/server/src/config/env.ts` — Zod schema validating presence and length of `JWT_SECRET` (≥32 chars), rejecting placeholders (`"changeme"`, `"placeholder"`, etc.), blocking server secrets prefixed with `VITE_`, and prohibiting `E2E_MODE=true` in production.
  - `apps/server/src/index.ts` — Wired `validateEnv()` on process bootstrap before DB connection.
- **Customer Data Exposure & Decision D2 (Workstream 2):**
  - `apps/server/src/utils/serializers.ts` — Explicit allow-list serializers (`serializeUser`, `serializeSeekerProfile`, `serializeSeekerProfileForEmployer`, `serializeApplicationForSeeker`, `serializeApplicationForEmployer`, `serializeNotification`) strictly omitting seeker coordinates/addresses from employer payloads and hiding internal storage keys.
  - `apps/server/src/controllers/user.controller.ts` — Integrated `serializeUser`.
  - `apps/server/src/controllers/seeker-profile.controller.ts` — Integrated `serializeSeekerProfile` and `serializeSeekerProfileForEmployer`.
  - `apps/server/src/controllers/application.controller.ts` — Integrated `serializeApplicationForSeeker` and `serializeApplicationForEmployer`.
  - `apps/server/src/controllers/notification.controller.ts` — Integrated `serializeNotification`.
  - `apps/server/src/lib/email.ts` — Redacted transactional email log bodies and tokens in production console output.
- **Storage & Upload Hardening (Workstream 3):**
  - `apps/server/src/lib/storage.ts` — Hardened `LocalStorageService.resolvePath` with strict directory traversal prevention rejecting `..` and paths escaping `baseDir`.
- **Authentication & Authorization Baseline (Workstream 4):**
  - `apps/server/src/lib/session.ts` — Pinned `HS256` algorithm in `jwt.sign`.
  - `apps/server/src/middlewares/auth.middleware.ts` — Pinned `algorithms: ["HS256"]` in `jwt.verify`.
  - `apps/server/src/routes/notifications.routes.ts` — Pinned `algorithms: ["HS256"]` in SSE `jwt.verify`.
  - `apps/server/src/app.ts` — Added origin isolation for production CORS; added standard security response headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-XSS-Protection: 0`, `Cross-Origin-Opener-Policy: same-origin`).
- **Automated Security Test Suites (38 new tests):**
  - `apps/server/src/tests/helpers/security-helpers.ts` — Reusable security testing utilities: `expectNoSensitiveKeys`, `createMockDocxBuffer`, `createMockPdfBuffer`, `createMockDocBuffer`, `createMockExeBuffer`.
  - `apps/server/src/tests/security-env.test.ts` — Unit tests for Zod env validation (valid env, missing secrets, short secret, placeholder values, VITE_ prefix rejection, production dev-hook prevention).
  - `apps/server/src/tests/security-auth-matrix.test.ts` — Alg:none rejection, signature tampering, tokenVersion revocation, mass-assignment protection, cross-user write rejection.
  - `apps/server/src/tests/security-data-exposure.test.ts` — Recursive `expectNoSensitiveKeys` on user/seeker/application/notification responses, strict Decision D2 employer coordinate masking, production error redaction.
  - `apps/server/src/tests/security-uploads.test.ts` — Content validation (magic bytes, DOCX `word/document.xml`, legacy .doc rejection), quota enforcement, path traversal protection, attachment/nosniff headers.
- **Verification & Test Coverage:**
  - Server tests: **180/180 passed across 70 suites (0 failures)**.
  - Workspace typecheck: **100% clean across all packages**.
  - Client bundle scan: **100% clean (0 secrets in dist)**.



