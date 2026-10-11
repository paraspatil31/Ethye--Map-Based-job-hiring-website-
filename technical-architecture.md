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
- **Hosting:** Replit (autoscale deployment). API on port 8080, client dev on 25351.
- **API contract:** an `openapi.yaml` exists but only defines `/healthz`. Orval config generates React Query hooks and Zod schemas (`packages/api-client-react`, `packages/api-zod`), but the app mostly uses hand-written `fetch` wrappers instead.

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
6. **Units mismatch:** UI radius in miles, API in km/metres; currency/sample data in USD/San Francisco.
7. **OpenAPI spec is nearly empty**, so the typed-client codegen is unused.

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
                     │  API (Express 5, TS) │  zod validation, helmet, rate limit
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

## 5. Geo/search design
- Store `location` as GeoJSON; query with `$geoNear` (sorted by distance) or `$geoWithin: $centerSphere` for radius filtering.
- Map viewport search: use bounding box (`$geoWithin: $box`) from the map bounds, cap at 200 results, and cluster on the client. Return `distance` in metres.
- Add filters (category, type, pay, posted-within) into the `query` clause of `$geoNear`.
- Do not require an exact address on a seeker's profile. Store a rounded (≈ 500 m) home point for alerts; never expose it to other users.
- Debounce map-move requests (400 ms), cancel in-flight requests, use TanStack Query keys with rounded center + zoom.

## 6. Notifications
1. In-app notifications stored in DB; delivered via authenticated SSE.
2. Job-alert fan-out worker: on job create, find alerts whose `center` is within `radiusKm` (using `$geoNear` on alerts collection with a per-alert radius check) and category match; enqueue notifications.
3. Channels later: FCM web push, SMS and WhatsApp only after budget is approved (deferred).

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
2. Add Zod validation + `helmet` + rate limiting + CORS allow-list.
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
