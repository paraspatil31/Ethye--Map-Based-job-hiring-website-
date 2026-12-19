# 📍 Ethya (JobNearby) — Hyperlocal Map-Based Job Hiring Platform

[![CI](https://github.com/paraspatil31/Ethye--Map-Based-job-hiring-website-/actions/workflows/ci.yml/badge.svg)](https://github.com/paraspatil31/Ethye--Map-Based-job-hiring-website-/actions)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61dafb.svg)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-5.0-lightgrey.svg)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%208-green.svg)](https://www.mongodb.com/)
[![Playwright](https://img.shields.io/badge/Playwright-E2E%20Tested-45ba4b.svg)](https://playwright.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> **Ethya (JobNearby)** is a full-stack, location-aware job hiring and discovery platform engineered specifically for local businesses, shops, restaurants, logistics, salons, and blue/grey-collar hiring. Built with an interactive map-first experience, real-time geolocation filtering, multilingual support (English, Hindi, Marathi), and privacy guarantees.

> **Direction update (13 Dec 2026):** the product is becoming a local business hub. Businesses of every size promote themselves on the map with photos, details and offers, and hiring is a secondary feature. After zooming in, the map shows a banner per business; clicking it opens a profile card with the offer; each business type has its own icon. Website first, then the app. See `docs/business-hub-strategy.md`. The sections below describe what is built today.

---

## 🌟 Key Highlights & Features

### 🗺️ 1. Interactive Map Discovery Engine
* **Full-screen Leaflet & OpenStreetMap**: Responsive map canvas with custom categorized job pins, cluster markers, and dynamic radius circles (1 km to 50 km).
* **Mobile 3-Snap Bottom Sheet**: Optimized 360px+ mobile layout with peek, half-screen, and full-screen swipeable bottom sheets for uninterrupted map exploration.
* **Non-Intrusive Geolocation & Area Search**: No intrusive browser prompts on page load. Fallback area search modal with pre-cached locality choices (e.g. Kothrud, Baner, Andheri West).
* **Viewport Bounding Box Search**: Drag-and-pan discovery with automatic debounced querying and a *"Search this area"* trigger.

### ⚡ 2. 1-Tap Quick Apply with D2 Privacy Guarantee
* **Profile Snapshot Application**: Seekers apply in 1-tap with their saved profile, skill badges, and optional 1-tap note chips (*"Immediate joiner"*, *"Live nearby"*, etc.).
* **D2 Privacy Enforcement**: Employers **never** receive the job seeker's exact GPS location, home coordinates, or distance. Only verified qualifications and contact details are shared.
* **Instant Application Tracking**: Seeker dashboard with real-time status timelines (`pending` → `reviewed` → `shortlisted` → `contacted` / `rejected`).

### 📄 3. Per-Job Résumé Policy (SEEK-004)
* **Flexible Employer Policies**: Jobs configure résumé requirements as `none` (default for quick hiring), `optional`, or `required`.
* **Private Direct-to-Storage Upload**: Presigned POST uploads directly to object storage with 5 MB limits.
* **Magic-Byte Content Validation**: Server strictly validates binary headers (`%PDF-` for PDF, `PK\x03\x04` for DOCX) preventing malicious disguised file uploads.
* **Time-Limited Signed Downloads**: Employers access applicant CVs via expiring 15-minute signed URLs with comprehensive audit logging.

### 🌐 4. Multilingual Localization (I18N-001)
* **Languages**: Full UI localization in **English**, **Hindi (हिंदी)**, and **Marathi (मराठी)**.
* **Indian Currency Formatting**: Consistent Indian number grouping (`₹15,000 – ₹25,000 / mo`) with Latin digits across all languages.
* **On-Demand Font Loading**: Automatic dynamic loading of `@fontsource/noto-sans-devanagari` only when Hindi or Marathi is active.

### 🏢 5. Recruiter & Employer Suite
* **2-Minute Post-Job Stepper**: 5-step wizard with 1-tap role presets, salary suggestions, geocoded address lookup, and live seeker card preview.
* **Direct Candidate Actions**: 1-click **Direct Call** (`tel:`) and **WhatsApp Chat** (`https://wa.me/`) with applicant consent.
* **Business Profile Verification**: Public showcase pages (`/businesses/:id`) with GST/Udyam verification badges, photos, and live job pins.
* **Dual-Role Switching**: Seamlessly toggle between *"Job Seeker"* and *"Employer"* modes from a unified user account.

### 🔔 6. Real-Time Job Alerts & SSE Notifications
* **Geospatial Outbox Fan-out**: Seeker alert radius and category matching using MongoDB `$geoNear`.
* **Authenticated Server-Sent Events (SSE)**: Instant live push delivery for new matching jobs and application status changes.

### 🛡️ 7. Enterprise Security Hardening
* **Signup & Abuse Protection**: Cloudflare Turnstile integration, disposable email domain blocking, and IP/email rate limits.
* **Daily Caps**: Atomic MongoDB counters capping daily job creations and applications per account.
* **Rotating Refresh Tokens (AUTH-003)**: 15-minute memory-only access tokens, 30-day httpOnly rotating refresh cookies, SHA-256 hashed DB sessions, and automatic token reuse detection with global invalidation.
* **Security Audit (SEC-006)**: Full route access matrix, allow-list response serializers, startup environment validation, upload hardening, secret and client-bundle scanners in CI, and AI-agent safety rules. See `docs/security-audit-SEC-006.md` and `docs/agent-safety.md`.

---

## 📱 Mobile App (Prototype, MOB-001)

A native Android app prototype built with React Native (Expo SDK 52) exists on the same API. It does not yet have a real map, push notifications or native Google sign-in, and further app work waits for the website (D10). It opens with the same hero as the website, then a map-first home with a bottom sheet. The website is not changed by this work (decision D5). Plan: [`docs/MOB-001-react-native-app-plan.md`](docs/MOB-001-react-native-app-plan.md) (paused). Design: [`docs/mobile-app-specification.md`](docs/mobile-app-specification.md). Status: prototype, see `docs/progress.md` section 10.25.

---

## 🛠️ Tech Stack & Architecture

```
Ethya Monorepo
├── apps/
│   ├── client/                  # React 19 + Vite 7 Single Page App
│   │   ├── src/
│   │   │   ├── components/      # UI components (shadcn/ui, Leaflet Map, Dialogs, Steppers)
│   │   │   ├── pages/           # MapExplorer, JobDetail, Dashboards, Auth, Profiles
│   │   │   ├── hooks/           # useNearbyJobs, useViewportSearch
│   │   │   ├── i18n/            # en/hi/mr locales & dynamic font loader
│   │   │   └── lib/             # API client, session management, Indian formatters
│   │   └── vite.config.ts       # Vite config with preview proxy & Tailwind CSS v4
│   │
│   └── server/                  # Express 5 + Node.js 22 REST API
│       └── src/
│           ├── controllers/     # Auth, Jobs, Applications, Seeker Profile, Business, Alerts
│           ├── models/          # Mongoose 8 models with 2dsphere indexes
│           ├── middlewares/     # JWT Auth, Role checking, Rate limiting, Error handler
│           ├── lib/             # Storage, Turnstile, Daily caps, Magic-byte validator
│           └── services/        # Alert fan-out, SSE dispatcher
│
├── packages/
│   └── api-zod/                 # Shared Zod schemas & type contracts
│
└── tests/
    └── e2e/                     # Playwright E2E automated test suite
        ├── fixtures/            # Test user factory, network stubs, privacy assertions
        └── *.spec.ts            # Seeker flow, Employer flow, Auth abuse, i18n
```

### Core Technologies
* **Frontend**: React 19, TypeScript 5.9, Vite 7, Tailwind CSS v4, Leaflet & React-Leaflet, Wouter, Radix UI, Framer Motion, react-i18next, TanStack Query.
* **Backend**: Node.js 22, Express 5, Mongoose 8, MongoDB (`2dsphere` geospatial indexing), Pino Logger, JWT, Bcrypt.js, Zod.
* **Testing**: Node test runner / Supertest for the server, a small client unit suite, mobile unit tests, and Playwright end-to-end tests. Counts are not quoted here; run the suites or see CI (a static scan is in `docs/progress.md` section 10.25).

---

## 🚀 Getting Started

### Prerequisites
* **Node.js**: `v22.x` (used by CI and the mobile README; there is no `engines` field yet)
* **pnpm**: `v9.x` or `v10.x` (`corepack enable && corepack prepare pnpm@latest --activate`)
* **MongoDB**: Local MongoDB instance (`mongodb://127.0.0.1:27017`) or MongoDB Atlas URI

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/paraspatil31/Ethye--Map-Based-job-hiring-website-.git
cd Ethye--Map-Based-job-hiring-website-
pnpm install
```

### 2. Configure Environment Variables
Copy `.env.example` in `apps/server/` to `.env`:
```bash
cp apps/server/.env.example apps/server/.env
```

Edit `apps/server/.env` with your settings:
```env
PORT=8080
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/jobnearby
JWT_SECRET=your-secure-random-jwt-secret-minimum-32-chars
STORAGE_DRIVER=local
```

### 3. Run Development Servers
Start both the client and server concurrently:
```bash
pnpm dev
```
* **Frontend Client**: [http://localhost:5173](http://localhost:5173)
* **Backend API**: [http://localhost:8080/api](http://localhost:8080/api)

> **Auto-Seeding**: On first boot, if fewer than 20 jobs exist, the backend automatically seeds 90 realistic local jobs across Pune (Kothrud, Viman Nagar, Hinjewadi, Baner) and Mumbai (Andheri, Bandra, Dadar).

---

## 🧪 Testing & Validation

The codebase maintains strict quality gates with comprehensive test coverage:

```bash
# 1. Typecheck across entire workspace (libs, client, server, scripts)
pnpm run typecheck

# 2. Run unit and integration test suite
pnpm test

# 3. Run Playwright End-to-End tests (desktop and mobile profiles)
pnpm run test:e2e

# 4. Run Playwright Smoke tests only
pnpm run test:e2e:smoke

# 5. Build production bundles
pnpm run build
```

---

## 📡 API Overview

| Group | Method | Endpoint | Description |
|---|---|---|---|
| **Health** | `GET` | `/api/healthz` | Health check probe |
| **Auth** | `POST` | `/api/auth/register` | Register seeker or recruiter with Turnstile & abuse guard |
| | `POST` | `/api/auth/login` | Login and receive JWT access token + refresh cookie |
| | `POST` | `/api/auth/refresh` | Rotate refresh token and issue new access token |
| | `POST` | `/api/auth/logout` | Revoke session and clear cookies |
| | `POST` | `/api/auth/verify-email` | Verify email token |
| **Jobs** | `GET` | `/api/jobs/nearby` | Unified geospatial query (`lat`, `lng`, `radiusKm`, `bounds`, facets) |
| | `GET` | `/api/jobs/:id` | Public job detail page with company and salary info |
| | `POST` | `/api/jobs` | Post new job (Recruiter ownership required) |
| | `PUT` | `/api/jobs/:id` | Update job listing |
| | `DELETE`| `/api/jobs/:id` | Remove job listing |
| **Applications** | `POST` | `/api/jobs/:id/apply` | 1-tap quick apply with profile snapshot & optional CV |
| | `GET` | `/api/applications/my` | Seeker application history & timelines |
| | `GET` | `/api/jobs/:id/applications`| Recruiter candidate pipeline |
| | `PATCH` | `/api/applications/:id/status`| Update status (`reviewed`, `shortlisted`, `rejected`) |
| **Profile** | `GET` | `/api/me` | Current authenticated user profile & active role |
| | `POST` | `/api/me/switch-role` | Switch between Seeker and Recruiter modes |
| | `POST` | `/api/me/seeker-profile/resume/upload-url` | Generate presigned upload URL for CV |
| | `POST` | `/api/me/seeker-profile/resume/confirm` | Confirm upload & validate magic bytes |
| | `GET` | `/api/me/seeker-profile/resume/download-url` | Expiring download URL for owned CV |
| **Geocoding** | `GET` | `/api/geo/search` | Locality search proxy with 24h caching |
| | `GET` | `/api/geo/reverse` | Reverse lat/lng lookup proxy |
| **Alerts & SSE** | `POST` | `/api/job-alerts` | Create geofenced job alert |
| | `GET` | `/api/notifications/stream` | Authenticated SSE stream for live updates |

---

## 🔒 Privacy & Security Commitments

1. **Seeker Location Privacy (D2 Guarantee)**: Seeker home coordinates and live GPS are strictly private and never returned in employer-facing APIs or responses.
2. **Safe Résumé Handling**: Resumes are stored privately in non-public prefixes and only accessible to authorized hiring recruiters through temporary signed tokens.
3. **Defense Against Scraping & Abuse**: Rate limiting, disposable email blocking, and daily velocity limits ensure legitimate usage without spam.

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).
