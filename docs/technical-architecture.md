# JobNearby — Technical Architecture

> Based on analysis of the uploaded `ethya-clean.zip`. The zip was **flattened** (all files at root, no folder structure), so paths below follow the layout documented in `README.md` (`apps/client`, `apps/server`, `artifacts/`). Verify against your real repo.

## 1. Current architecture (as-is)

```
Browser (React 19 + Vite 7 + Tailwind v4 + shadcn/ui + Wouter + TanStack Query)
   │  fetch /api/*   (Bearer JWT from localStorage "jn_token")
   │  EventSource /api/events?role=...   (SSE)
   │  Nominatim geocoding (direct from browser)
   │  CARTO/OSM tiles via Leaflet
   ▼
Express 5 + TypeScript (pino logging, cors(), express.json)
   routes → controllers → Mongoose models
   ▼
MongoDB (Atlas)  — or mongodb-memory-server fallback in dev
```

- **Monorepo:** pnpm workspaces (`apps/*`, `packages/*`, `artifacts/*`, `scripts`).
- **API contract (OPS-003):** Complete OpenAPI 3.1.0 specifications for public API (`packages/api-spec/openapi.yaml`, 79 endpoints) and admin backoffice (`packages/api-spec/openapi.admin.yaml`, 19 endpoints). Orval generates `@workspace/api-zod` (Zod schemas & types), `@workspace/api-client` (framework-agnostic typed client with injected `customFetch` mutator for mobile and external clients), `@workspace/api-client-admin`, and `@workspace/api-client-react`. Continuous contract tests, route inventory parity, and breaking change detection are enforced in CI. Hand-written fetcher migration for `apps/client` is deferred (OPS-003B) per website freeze (D5).

### 1.1 Backend modules
| Area | Files | Notes |
|---|---|---|
| App bootstrap | `app.ts`, `index.ts`, `build.mjs` | esbuild bundle → `dist/index.mjs` |
| DB | `config/database.ts` | Atlas connect; falls back to in-memory Mongo when not in production |
| Models | `user.model.ts`, `job.model.ts` | `2dsphere` index on `geoLocation`; text index on `location`,`title` |
| Auth | `auth.controller.ts`, `auth.middleware.ts` | bcrypt(12), JWT 7d, `requireAuth`, `requireRole` |
| Jobs | `job.controller.ts` | list, nearby (`$geoNear` + `$facet` category counts), CRUD with owner check |
| Users | `user.controller.ts` | list/get/create/update/delete, `nearby-seekers` (**to be deleted** — employers must never see seeker location) |
| Realtime | `notifications.ts`, `notifications.routes.ts` | In-memory SSE subscribers list; `/events`, `/notify/apply` |
| Errors/logs | `error.middleware.ts`, `logger.ts` | AppError class; pino with header redaction |

### 1.2 Known architectural issues
1. **Duplicate backend implementations.** A legacy API (`artifacts/api-server`: `auth.ts`, `jobs.ts`, `users.ts`, models `job.ts`, `user.ts`, imports `@workspace/db`) sits next to the newer `apps/server` (controllers/models). Two Job schemas exist (the legacy one has no `category` and no `geoLocation`). Pick one and delete the other.
2. **No Application, SavedJob, Notification, Alert models.** These features are UI-only (mock data, `useState`).
3. **SSE broadcast is in-memory and process-local** — breaks with autoscale/multiple instances, and is unauthenticated.
4. **Stale docs:** `replit.md` describes Postgres + Drizzle + Node 24; the code is MongoDB + Mongoose on Node 20.
5. **Client-side geocoding and server-side geocoding both call the public Nominatim endpoint** — violates its usage policy at any real scale.
7. **OpenAPI spec was empty** — [RESOLVED in OPS-003]: Full OpenAPI 3.1.0 specifications for public (79 endpoints) and admin (19 endpoints) APIs are complete, generated into `@workspace/api-client`, `@workspace/api-client-admin`, and `@workspace/api-zod`, and verified continuously by contract tests. Hand-written fetcher replacement for `apps/client` is deferred to OPS-003B.

## 2. Target architecture (to-be)

**Recommendation: keep MongoDB + Node/TypeScript.** Mongo's `2dsphere` covers all geo needs (radius, bounding box, sort by distance). Migrating to Postgres/PostGIS is not justified by the current code. Revisit only if reporting/joins become heavy.

```
                 ┌─────────────────────────────┐
                 │  PWA (React + Vite)         │  i18n en/hi/mr, offline shell,
                 │  Leaflet + vector/raster    │  install prompt, push
                 └──────────────┬──────────────┘
                                │ HTTPS (cookie or short-lived JWT)
                     ┌──────────▼───────────┐
                     │  CDN / WAF (Cloudflare)│
                     └──────────┬───────────┘
                     ┌──────────▼───────────┐
                     │  API (Express 5, TS) │  zod validation, security headers, rate limit
                     │  modules: auth, jobs,│
                     │  applications, users,│
                     │  notifications, admin│
                     └───┬──────┬──────┬────┘
        ┌────────────────┘      │      └───────────────┐
┌───────▼───────┐      ┌────────▼───────┐     ┌────────▼────────┐
│ MongoDB Atlas │      │ Redis          │     │ Object storage  │
│ (primary DB)  │      │ rate limit,    │     │ (S3/R2) résumés,│
│               │      │ cache, pub/sub,│     │ shop photos     │
│               │      │ BullMQ queues  │     └─────────────────┘
└───────────────┘      └────────┬───────┘
                       ┌────────▼────────┐
                       │ Worker (BullMQ) │→ transactional email,
                       │ alerts, emails  │  in-app, FCM push (SMS later)
                       └─────────────────┘
        External: Geocoder/Places (Photon/Pelias/Mapbox/Google), map tiles
```

### 2.1 Technology choices
| Concern | Choice | Reason |
|---|---|---|
| Frontend | Keep React 19, Vite, Tailwind, shadcn, Wouter, TanStack Query | Already in place |
| Maps | Leaflet + react-leaflet now; consider MapLibre GL + vector tiles later | Free; MapLibre improves performance and clustering |
| Marker clustering | `leaflet.markercluster` or Supercluster | Required once > 200 pins |
| Backend | Keep Express 5 + TS | Already in place |
| Validation | **Zod** (already in workspace catalog) on every route | Currently absent |
| API contract | Write the full `openapi.yaml`, generate client via Orval (already configured) | Removes hand-written fetch drift |
| Auth | Google sign-in + email/password with email verification + JWT access (15 min) + refresh token (httpOnly cookie, rotating) | Free to run; no paid SMS; safer than 7-day token in localStorage |
| Realtime | Authenticated SSE backed by Redis pub/sub; later push notifications | Works across instances |
| Files | S3-compatible bucket with signed upload URLs | No files on app server |
| Jobs/queues | BullMQ + Redis | Alerts, notifications, expiry |
| Observability | pino (exists) + Sentry + uptime checks | |
| CI | GitHub Actions: typecheck, lint, tests, `pnpm audit` | |
| Hosting | Replit fine for prototype; move to Render/Fly/AWS (Mumbai region) before launch | Latency and control |

### 2.2 Mobile client (React Native, MOB-001)

A second client on the same API. Full plan: `docs/MOB-001-react-native-app-plan.md`.

- **Repo:** new `apps/mobile`; new `packages/shared` (types, category slugs, formatters, error codes, cluster tiers). `apps/client` is not changed by this track (decision D5).
- **Auth:** the website keeps its httpOnly refresh cookie. The app uses `/api/auth/mobile/*`, where the refresh token travels in the response and request body and is kept in the platform secure store. Rotation, reuse detection and `tokenVersion` revocation are the same logic as AUTH-003. The app refreshes with a single in-flight request so parallel calls cannot trigger reuse-revocation.
- **Device tokens:** `POST /api/me/devices` and `DELETE /api/me/devices/:id` store one row per device (token, platform, app version, locale), capped per user.
- **Push:** FCM. The SEEK-003 fan-out and application status updates send a push after the in-app notification is saved. The payload holds only `notificationId`, `type`, `jobId`, `forRole` and short localized text. No coordinates or personal data.
- **App config:** public `GET /api/app-config` returns `minSupportedVersion`, `latestVersion`, `maintenance` and feature flags (force-update screen and kill switch).
- **Deep links:** HTTPS App Links for `/jobs/:id`, `/businesses/:id`, `/auth/verify-email`, `/auth/reset-password`, plus a custom scheme. Needs `/.well-known/assetlinks.json` on the production domain (a static file; a human action).
- **Compatibility:** shipped apps cannot be updated instantly. API changes must stay backward compatible until `minSupportedVersion` moves past the old app versions.

## 3. Data model (MongoDB, target)

All geo fields are GeoJSON `Point` as `[longitude, latitude]`.

### users
```
_id, email (unique, verified), authProvider ("password"|"google"), googleId?, emailVerifiedAt, passwordHash? (password provider only), phone? (contact detail, unverified at launch),
roles: ["seeker"|"employer"|"admin"],
fullName, language ("en"|"hi"|"mr"),
homeLocation { type:"Point", coordinates } /* PRIVATE: used only for the owner's own search and alerts; never returned to any other user */, homeArea (text), preferredRadiusKm (default 10),
status ("active"|"suspended"|"deleted"), lastLoginAt, createdAt, updatedAt
```
### seekerProfiles
```
userId (unique), headline?, skills[], experienceYears, education (enum),
availability { type: "full-time"|"part-time"|"weekend"|"any", shifts[] },
expectedPay { min, max, period },
resume? { fileKey, uploadedAt }, photoKey?
```
### businesses (employer side)
```
_id, ownerUserId, name, category, description?, phone, whatsapp?,
address, location Point, photos[],
verification { status: "none"|"pending"|"verified"|"rejected", docs[], verifiedAt },
createdAt
```
### jobs
```
_id, businessId, postedBy, title, category (enum, see §3.1), subcategory?,
audience ("local"|"professional"),
type ("full-time"|"part-time"|"contract"|"freelance"|"internship"|"daily-wage"),
description, skillsRequired[], openings (int),
pay { min, max, period: "hour"|"day"|"month"|"year", currency:"INR", negotiable },
shift?, experienceRequired?, educationRequired? ("none" allowed),
address, location Point (required), applyRadiusKm?,
contactPreference ("in-app"|"call"|"whatsapp"),
status ("draft"|"active"|"paused"|"filled"|"expired"|"removed"),
expiresAt, viewsCount, applicationsCount, featuredUntil?, createdAt, updatedAt
```
Indexes: `{location:"2dsphere"}`, `{status:1, category:1, createdAt:-1}`, `{businessId:1}`, text index on `title, description`, TTL/cron job to flip `expired`.

### applications
```
_id, jobId, seekerId, businessId, status ("new"|"viewed"|"shortlisted"|"contacted"|"hired"|"rejected"|"withdrawn"),
note?, statusHistory[{status, at, by}], createdAt
```
Unique index `{jobId:1, seekerId:1}` (prevents duplicate applications).

### savedJobs `{userId, jobId, createdAt}` (unique pair)
### alerts `{userId, categories[], types[], center Point, radiusKm, keywords[], channels[], enabled}`
### notifications `{userId, type, title, body, data, readAt?, createdAt}`
### reports `{reporterId, targetType, targetId, reason, details, status, createdAt}`
### refreshTokens / loginAttempts / emailVerificationTokens (Redis preferred)

### 3.1 Job categories (initial)
Retail & Shop Assistant · Salon & Beauty · Restaurant & Café · Delivery & Driving · Security Guard · Housekeeping & Cleaning · Warehouse & Packing · Construction Helper · Electrician / Plumber / Technician · Sales & Tele-calling · Office & Data Entry · Teaching & Tutoring · Healthcare Support · Hospitality · **Professional: IT, Marketing, Finance, HR, Design, Operations, Management** · Other.

## 4. API design (target)

Base `/api/v1`. JSON. Errors: `{ status:"error", code, message, details? }`.

| Area | Endpoint | Auth | Notes |
|---|---|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/google`, `POST /auth/verify-email`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/refresh`, `POST /auth/logout` | public / cookie | Rate-limited per IP + email; CAPTCHA on register |
| Me | `GET/PATCH /me`, `DELETE /me` | user | DPDP delete request |
| Profile | `GET/PUT /me/seeker-profile`, `POST /me/resume-upload-url` | seeker | |
| Business | `POST /businesses`, `GET/PATCH /businesses/:id`, `POST /businesses/:id/verify` | employer | |
| Jobs | `GET /jobs` (filters + pagination), `GET /jobs/nearby?lat&lng&radiusKm&category&type&payMin`, `GET /jobs/:id` | public | Return only public fields |
| Jobs | `POST /jobs`, `PATCH /jobs/:id`, `POST /jobs/:id/close`, `DELETE /jobs/:id` | employer (owner) | |
| Apply | `POST /jobs/:id/apply`, `GET /me/applications`, `POST /applications/:id/withdraw` | seeker | |
| Applicants | `GET /jobs/:id/applications`, `PATCH /applications/:id/status` | employer (owner) | |
| Saved | `GET/POST/DELETE /me/saved-jobs` | seeker | |
| Alerts | `GET/PUT /me/alerts` | seeker | |
| Notifications | `GET /me/notifications`, `POST /me/notifications/read`, `GET /me/events` (SSE, authenticated) | user | |
| Geocode | `GET /geo/search?q=`, `GET /geo/reverse?lat&lng` | public, rate-limited | Server proxy; cache results |
| Reports | `POST /reports` | user | |
| Admin | `GET /admin/jobs?status=pending`, `PATCH /admin/jobs/:id`, `PATCH /admin/businesses/:id`, `PATCH /admin/users/:id` | admin | |

**Remove/replace:** public `GET /users`, public `POST /users`, public `GET /users/:id`, `GET /users/nearby-seekers` (delete entirely, no replacement), unauthenticated `POST /notify/apply` and `GET /events`.

**Mobile additions (MOB-003):**

| Area | Endpoint | Auth | Notes |
|---|---|---|---|
| Mobile auth | `POST /api/auth/mobile/login`, `/register`, `/google`, `/refresh`, `/logout`, `/logout-all` | public / refresh token in body | Same logic as web auth; no cookie; sessions tagged `platform` |
| Devices | `POST /api/me/devices`, `DELETE /api/me/devices/:id` | user | Push token registry; removed on logout and when FCM reports it invalid |
| App config | `GET /api/app-config` | public | Min and latest app version, maintenance flag, feature flags |

**Base path note:** the target above says `/api/v1`, but the implemented API is served under `/api` (see the README API overview). Mobile clients read the base path from config. If `/v1` is introduced later, the old paths must keep working until `minSupportedVersion` passes the old app versions.

## 5. Geo/search design
- Store `location` as GeoJSON; query with `$geoNear` (sorted by distance) or `$geoWithin: $centerSphere` for radius filtering.
- Map viewport search (MAP-005): `bounds=swLat,swLng,neLat,neLng`, queried with `$geoWithin` and a `$geometry` Polygon in GeoJSON `[lng, lat]` order, which uses the `2dsphere` index (`$box` is a legacy flat-grid operator and does not). Clustering is client-side. Check `job.controller.ts` for the current result cap and response fields; distance in metres where a centre point exists.
- Add filters (category, type, pay, posted-within) into the `query` clause of `$geoNear`.
- Do not require an exact address on a seeker's profile. Store a rounded (≈ 500 m) home point for alerts; never expose it to other users.
- Debounce map-move requests (400 ms), cancel in-flight requests, use TanStack Query keys with rounded center + zoom.

## 6. Notifications
1. In-app notifications stored in DB; delivered via authenticated SSE.
2. Job-alert fan-out worker: on job create, find alerts whose `center` is within `radiusKm` (using `$geoNear` on alerts collection with a per-alert radius check) and category match; enqueue notifications.
3. Channels later: FCM web push, SMS and WhatsApp only after budget is approved (deferred).
4. Mobile push (MOB-009): after the in-app notification is saved, send an FCM message to the user's registered devices. Payload is minimal (ids, type, short localized text, `forRole`); respect per-seeker daily caps; prune invalid tokens; delete tokens on logout. The persisted notification stays the source of truth.

## 7. Environments and deployment
- `development` (in-memory Mongo ok), `staging` (own Atlas cluster), `production`.
- Config via env vars, validated at startup with Zod (fail fast). Required: `MONGODB_URI`, `JWT_SECRET` (+ `JWT_REFRESH_SECRET`), `REDIS_URL`, `GOOGLE_CLIENT_ID`, `EMAIL_*` (transactional email), `TURNSTILE_SECRET`, `S3_*`, `GEOCODER_*`, `CORS_ORIGINS`, `SENTRY_DSN`.
- CI/CD: on PR → typecheck, lint, unit + API tests, `pnpm audit`; on main → deploy staging; manual promote to production.
- Backups: Atlas continuous backup; test restore quarterly.

## 8. Testing strategy
| Level | Tool | Focus |
|---|---|---|
| Unit | Vitest | validators, geo helpers, status transitions |
| API | Vitest + Supertest + mongodb-memory-server | auth, ownership, apply flow |
| E2E | Playwright | signup → post job → apply → shortlist |
| Load | k6 | `/jobs/nearby` at 100k jobs |
| Security | `pnpm audit`, ZAP baseline | |

## 9. Migration plan from current code
1. Delete legacy `artifacts/api-server` duplicates; make `apps/server` the only API.
2. Add Zod validation + security headers + rate limiting + CORS allow-list (implemented as hand-written headers and a custom rate limiter, not the `helmet` or `express-rate-limit` packages).
3. Introduce new models (`applications`, `savedJobs`, `notifications`, `alerts`, `businesses`, `seekerProfiles`) alongside existing `users`/`jobs`; write a one-off migration that maps `recruiter` → `employer` role, creates a `business` from `companyName`, parses `salary` strings into `pay`.
4. Replace mock data in dashboards with real API calls (React Query hooks).
5. Add Google sign-in, email verification and CAPTCHA; keep email/password. Phone OTP is deferred until there is budget.
6. Fill `openapi.yaml`, regenerate the client, and delete hand-written `api/*.ts` fetchers.

## 10. Authentication without paid SMS (decision D1)

**Why:** OTP by SMS in India costs money per message and needs sender/template registration (DLT). There is no budget now.

**Launch approach (all free to run at small scale):**
1. **Continue with Google** — one tap on most Android phones, no password to remember. Best option for low-effort sign-up.
2. **Email + password** with a verification link sent by a transactional email service. Choose a provider with a free tier (for example Brevo or Resend) and **check its current free limits before relying on it**.
3. **Phone number** is asked for as a contact detail ("employers may call you after you apply"). It is **not verified** at launch. Validate the format only.

**Abuse controls to compensate for no OTP:** Cloudflare Turnstile (free CAPTCHA) on register and login, rate limits per IP and per email, block disposable-email domains, email verification required before applying or posting, caps on jobs and applications per account per day, user reporting, manual review of an employer's first job.

**Later options (when budget exists):** phone OTP via Firebase Phone Auth or an Indian SMS provider (check current pricing and free quotas), WhatsApp OTP, or a "verified phone" badge sold or earned as a trust signal.

**Risk to accept:** unverified phone numbers mean some contact details will be wrong or fake. Mitigation: employers contact applicants through the app first, and wrong-number reports reduce an account's trust score.

### 10.1 Mobile sign-in (MOB-003, MOB-005)
- Same methods as the web: email + password (with verification) and Google. For Google on Android the server accepts the Android OAuth client ID as an additional audience (configuration, not hard-coded).
- Refresh token is returned in the JSON body and kept in the platform secure store; the access token lives in memory only. Cookies are not used.
- Turnstile is browser-oriented. The mobile option (WebView-hosted widget, or rate limits plus email verification until a native attestation such as Play Integrity is added) is decided in pre-flight check 8.
- Logout and logout-all revoke the session and delete the device push token.

## 11. Administrative Backoffice & Moderation Architecture (ADMIN-001)

### 11.1 Separate Web Application (`apps/admin`)
- **Technology Stack:** React 19, Vite 7, TypeScript, Tailwind CSS v4, Lucide icons, TanStack Query.
- **Strict Isolation:** Isolated Vite project on port 5175; completely separate deployment domain/subdomain with `X-Robots-Tag: noindex, nofollow` and `robots.txt` disallow all.
- **Zero Cross-Imports:** Shares only `packages/api-zod` and `packages/shared`. Never imports from `apps/client` or `apps/mobile`. Website freeze (D5) is strictly respected.
- **Client Security:** Access token stored in memory only. Refresh token scoped to `/api/admin/auth` httpOnly cookie. Automatic session expiration and modal re-auth dialogs for destructive actions.

### 11.2 Authentication & Privilege Architecture
```
Admin Client (apps/admin)                     Server (apps/server)
       │                                              │
       │── POST /api/admin/auth/login ───────────────>│ Verify email & password
       │<── 200 { tempToken, requiresTotp: true } ────│ Return short-lived temp token
       │                                              │
       │── POST /api/admin/auth/verify-totp ─────────>│ Verify 6-digit TOTP code
       │<── 200 { accessToken, user } + cookie ───────│ Set __Host-admin_rt httpOnly cookie
       │                                              │
       │── Destructive action (ban, remove job) ─────>│ Check requireRecentReauth
       │<── 401 REAUTH_REQUIRED ──────────────────────│ If elevation token missing/expired
       │                                              │
       │── POST /api/admin/auth/reauth ──────────────>│ Verify password + TOTP code
       │<── 200 { reauthToken } ──────────────────────│ Return 15-minute elevation token
       │                                              │
       │── Execute with X-Admin-Reauth header ───────>│ requireRecentReauth validates token
       │<── 200 { success: true } ────────────────────│ Execute action & write audit log
```

### 11.3 Moderation State Machine & Lockout
The job lifecycle integrates trust and moderation statuses:
```
           ┌───────────┐
           │   clean   │◀──────────────────────────┐
           └─────┬─────┘                           │
                 │                                 │
                 │ User report (TRUST-001)         │
                 │ or Scam trigger (TRUST-002)     │
                 ▼                                 │
           ┌───────────┐                           │
           │  flagged  │                           │
           └─────┬─────┘                           │
                 │                                 │
                 │ Admin claims                    │ Admin clear
                 ▼                                 │
        ┌──────────────────┐                       │
        │   under_review   │───────────────────────┤
        └────────┬─────────┘                       │
                 │                                 │
                 │ Admin suspend / remove          │
                 ▼                                 │
        ┌──────────────────┐                       │
        │     actioned     │───────────────────────┘
        └──────────────────┘  Admin restore
```
- **Owner Lockout:** When a job is in `under_review` or `actioned` status, owner edits, resumes, duplicates, or status updates return `403 MODERATION_LOCKED`.
- **Public Visibility Cutoff:** Centralized query filter `publicJobFilter()` excludes all `under_review` and `actioned` listings across search, nearby, detail, saved jobs, and notifications.

### 11.4 Append-Only Audit Trail
- Model: `AdminAuditLogModel` (`admin_audit_log` collection).
- Properties: `{ actorId, action, targetType, targetId, before, after, reasonCode, note, ip, userAgent, createdAt }`.
- Append-only guarantee: Only `create` operations are permitted; no update or delete routes exist.
- Privacy guarantee: Snapshots (`before`/`after`) record allow-listed DTOs with safe status and moderation fields only. Passwords, secrets, session tokens, and seeker location coordinates are strictly prohibited from audit storage.

---

## 12. Operational Architecture, Observability & Deployment (OPS-002)

### 12.1 Health & Readiness Probes
- **Liveness Probe (`GET /api/healthz`):** Verifies the HTTP process is responsive. Returns `{ status: "ok", uptime: number }`.
- **Deep Readiness Probe (`GET /api/readyz`):** Evaluates critical service dependencies before admitting user traffic:
  - Database ping (`admin().ping()`). Returns HTTP 503 if MongoDB is disconnected.
  - Background alert fanout worker health (`getWorkerHealth()`).
  - Active build metadata (`buildId`).

### 12.2 Observability & Privacy-Preserving Logging
- **Correlation ID Middleware:** Inspects incoming `X-Request-Id` header; forwards or generates a cryptographically random UUID. Injects `reqId` into Pino structured logger and returns `X-Request-Id` on all HTTP responses.
- **Privacy Redactions:** Automatic scrubbing of authorization tokens, cookies, session hashes, passwords, and seeker GPS coordinates (`*.coordinates`, `*.homeLocation`, `*.geoLocation.coordinates`) prevents PII leakage to cloud log collectors.
- **Reverse Proxy Handling:** Configurable `TRUST_PROXY` allows accurate client IP extraction behind CDNs and load balancers.

### 12.3 Environment Matrix & Startup Guardrails
- **Environment Matrix:** `APP_ENV` accepts `local`, `ci`, `staging`, and `production`.
- **Live Guardrails (Staging & Production):**
  - Forbids in-memory database fallback (`mongodb-memory-server`).
  - Rejects placeholder JWT secrets and default `BLOCK_PEPPER`.
  - Rejects Cloudflare test dummy keys.
  - Strictly forbids `E2E_MODE=true` and dev-bypass headers.
  - Requires explicit `MONGODB_URI` connection strings.

### 12.4 Background Worker Single-Runner Lease Locking
- **Worker Concurrency Guard:** Background alert fanout worker uses atomic MongoDB lease locking via `findOneAndUpdate` on `fanoutStatus: "pending" | "processing"` with a 5-minute lease expiry window.
- **Lifecycle Management:** Controlled startup (`startAlertWorker`), graceful stop (`stopAlertWorker`), and health reporting (`getWorkerHealth`).

### 12.5 Database Schema Migrations & Index Verification
- **Migration Runner (`apps/server/src/scripts/migrate.ts`):** Idempotent migration runner tracking applied migrations in `schema_migrations` with cryptographic checksums. Supports `status` and `up` (with `--dry-run`).
- **Index Verification (`apps/server/src/scripts/check-indexes.ts`):** Validates geospatial `2dsphere` indexes, text search indexes, and unique constraints against MongoDB. Supports `--apply` for background synchronization.

### 12.6 Containerization & Graceful Shutdown
- **Multi-Stage Dockerfile:** Node 22 Alpine builder stage compiles and prunes dependencies; minimal unprivileged `nodejs` runtime stage runs `node --enable-source-maps ./dist/index.mjs` on port 8080 with container healthcheck.
- **Graceful Shutdown:** `SIGTERM` and `SIGINT` handlers stop accepting new requests, stop the background worker, finish in-flight requests, and cleanly disconnect MongoDB within a 10-second deadline.

### 12.7 Disaster Recovery & RPO/RTO Baselines
- **Availability Target:** 99.5% (~3.6 hours max downtime per month).
- **RPO (Recovery Point Objective):** $\le 1$ hour via automated MongoDB Atlas daily snapshots and weekly cold backups.
- **RTO (Recovery Time Objective):** $\le 2$ hours via fast container rollback and pre-tested snapshot restoration runbooks.
- **Quarterly Restore Drills:** Mandatory simulated recovery drills to a sandbox cluster to verify backup integrity and validate recovery timings.

## 13. Local business hub (proposed, not built)

Direction: D7 to D11. Build order: website first. All new endpoints follow the spec-first rule (OpenAPI first, contract tests, breaking-change guard) and must not change existing job responses.

### 13.1 Data model additions
- **Business** (extend the existing `businesses` collection): `businessType` (from the new taxonomy), optional `size` (small, medium, large), `brandId`, public contact fields, hours, photo list. Keeps its GeoJSON point and `2dsphere` index.
- **Brand** (BIZ-013): `{ name, logo, ownerIds }`; a brand has many branches (each branch is a business).
- **Offer**: `{ businessId, title, text, imageId?, startsAt, endsAt, status, moderationStatus, createdAt }`; indexes by business and by end time; offers expire automatically in IST.
- **Campaign**: `{ businessId, offerId?, pack, startsAt, endsAt, status, paymentRef? }` (after the pack is decided).
- **Media**: `{ businessId, key, width, height, order, moderationStatus }`; files in object storage, never public listing of keys.
- **Daily counters**: `{ businessId, day, views, calls, directions, whatsapp, qrScans }`. Totals only: no user id, no IP, no location. Unique index on business and day.

### 13.2 API (additive, proposed)
| Endpoint | Purpose |
|---|---|
| `GET /api/map/businesses` | Businesses and active offers by `bounds`, `zoom`, `types`, `openNow`, `hasOffer`; slim projection; capped with `total` and `truncated` |
| `GET /api/businesses/:id` | Extended public profile with gallery, hours, active offer or campaign, jobs |
| `POST /api/businesses/:id/events` | Record a counter event (view, call, directions, WhatsApp, QR scan); rate-limited, dedupe without storing identity |
| `/api/me/offers` (CRUD), `/api/me/media` | Owner management with ownership checks |
| `GET /api/businesses/:id/qr` | QR image and short link (owner) |

A shared `publicBusinessFilter` and `publicOfferFilter` (like `publicJobFilter`) exclude removed, unverified-if-required, expired and moderated items on every public surface.

### 13.3 Map rendering and queries
- At far zoom, return clusters or a capped sample; at close zoom the viewport is small, so a bounds query with a type filter is cheap. Use the `2dsphere` index with a compound filter; benchmark with realistic data before fixing thresholds.
- Rendering many DOM markers is slow. Keep the current Leaflet approach for the first version with a banner cap, and move to a WebGL map (MapLibre; the Android app does not use it yet, its map is a placeholder canvas) if measurements on a low-end phone fail. Decide from measurements, not preference.
- Tile provider: public OpenStreetMap tiles are not meant for heavy production use; choose a provider or self-hosting before launch (to verify terms and cost).

### 13.4 Images
Upload with a restricted presigned form, validate by content, resize, convert to modern formats, strip location metadata, serve through a CDN. Moderate images (reports plus admin review).

### 13.5 Shareable pages and previews
Shop pages shared on WhatsApp need server-rendered title, image and description tags. The single-page app alone will not provide them. Plan a small server route that injects tags for `/businesses/:id` without adding a new framework (BIZ-008).

### 13.6 Payments (later)
Manual UPI recording first; a gateway only after the pilot (BIZ-012). Webhooks must be signature-verified and idempotent; no card data touches our servers.

### 13.7 Current business model in the code (verified, 13 Dec 2026)
`apps/server/src/models/business.model.ts` already has: owner, name, `category` (free text, default "Retail & Shop Assistant", which is a job-style label), description, phone, WhatsApp, email, website, address, GeoJSON `location`, `photos` (list of strings), logo, `openingHours` (a single free-text string) and `verification`. For the business hub this means: add a separate `businessType` (not the job-style `category`), structured opening hours (so "open now" can be computed), a media model with sizes and moderation instead of a plain list of strings, and a brand-with-branches link. Existing public business and job endpoints must keep their current response shapes.

### 13.8 Optional 3D view and later items (proposed, 13 Dec 2026)
- **3D rendering:** MapLibre GL supports extruded polygons (a `fill-extrusion` layer) with height, base height, colour and opacity read from tile data, plus pitch and bearing on the map. It needs a vector tile source with building shapes and, ideally, heights. Tile provider and terms are chosen in BIZ-017; the 3D view itself is BIZ-018.
- **Impact:** moving the website map from Leaflet to MapLibre means rebuilding markers, clusters and banners as MapLibre layers or markers. Do this only after the benchmark.
- **Fallback:** keep a flat 2D style for devices without WebGL or with low performance.
- **Later, not planned now:** Redis (caching, shared rate limits, Pub/Sub), BullMQ queues, OpenSearch, vector-tile generation for business points, self-hosted routing, AI features.
- **Offer expiry:** use an end-time filter at query time; no queue needed.
