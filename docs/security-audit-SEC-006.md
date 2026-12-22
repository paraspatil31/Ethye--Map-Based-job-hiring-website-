# Security Audit & Hardening Report (SEC-006)

**Target Repository:** JobNearby (Ethya)  
**Branch:** `sec-006-audit`  
**Auditor:** Antigravity Coding Agent  
**Date:** October 20, 2026  
**Status:** Audit Completed & Core Remediations Implemented  

---

## 1. Pre-flight Verification Table

| # | Check | Verification Method / Command | Result | Evidence |
|---|---|---|---|---|
| 1 | Baseline toolchain, typecheck & test suite | `pnpm run typecheck` & `pnpm test` | **PASS** | 0 typecheck errors; baseline 142/142 server tests passed across 55 suites; 9/9 client tests passed. |
| 2 | Tracked vs Untracked `.env` files | `git ls-files \| grep "\.env"` | **PASS** | Only `apps/server/.env.example` is tracked. Local `apps/server/.env` is untracked and in `.gitignore`. |
| 3 | Complete API route catalog | Analyzed `apps/server/src/routes/*.ts` and `app.ts` | **PASS** | Cataloged all 65 endpoints with method, path, role gates, rate limits, and ownership rules (see Section 2). |
| 4 | File upload & presigned storage paths | Inspected `seeker-profile.routes.ts`, `storage.routes.ts`, and `storage.ts` | **PASS** | Found `POST /api/me/seeker-profile/resume/upload-url`, `POST /api/storage/upload` (dev only), and `POST /api/me/seeker-profile/resume/confirm`. Global body parser limit is `100kb`. |
| 5 | Client `VITE_` environment variables | Inspected `apps/client` for `import.meta.env` | **PASS** | Found `VITE_SW_KILL`, `VITE_PWA_DEV`, `VITE_TURNSTILE_SITE_KEY`. All 3 are public-safe. Zero server-only secrets in client code. |
| 6 | Logging & redaction inspection | Inspected Pino logger (`lib/logger.ts`, `app.ts`) and console usage | **PASS** | Pino redacts `authorization` and `cookie` headers; `app.ts` strips query tokens from URLs (`req.url.split("?")[0]`). Dev email token logging guarded to non-production. |
| 7 | JWT library & verification options | Inspected `lib/session.ts`, `auth.middleware.ts`, `notifications.routes.ts` | **PASS** (Remediated) | Previously lacked algorithm pinning; pinned to `algorithm: "HS256"` in `jwt.sign` and `algorithms: ["HS256"]` in `jwt.verify`. |
| 8 | CORS & security headers | Inspected `apps/server/src/app.ts` | **PASS** (Remediated) | Fixed wildcard origin bypass in production; added standard HTTP security response headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, etc.). |
| 9 | Dev / test hooks gating | Inspected `routes/index.ts` (`/dev/seed`, `/test/*`) | **PASS** | Gated behind `NODE_ENV !== "production"` and verified via `config/env.ts` startup validation which strictly prohibits `E2E_MODE=true` in production. |
| 10 | In-app AI features & LLM integrations | Grepped codebase for `openai`, `anthropic`, `gemini`, `llm`, `agent` | **PASS** | "No in-app AI features found". Zero LLM dependencies currently in codebase. |
| 11 | Scanning tools availability | Checked local host binaries | **PASS** (Remediated) | Built zero-dependency custom secret scanner (`scripts/scan-secrets.cjs`) and bundle scanner (`scripts/check-client-bundle-secrets.cjs`) integrated into npm scripts and CI. |

---

## 2. API Route & Access Control Matrix

| Method | Path | Auth Required | Role Gate | Ownership Check | Rate Limit | Serializer / DTO |
|---|---|---|---|---|---|---|
| `GET` | `/api/healthz` | No | Any | None | Standard | Raw status |
| `POST` | `/api/auth/register` | No | Any | None | Abuse / Turnstile | DTO (`user`) |
| `POST` | `/api/auth/login` | No | Any | None | Turnstile on failure | DTO (`user` + cookie) |
| `POST` | `/api/auth/google` | No | Any | None | None | DTO (`user` + cookie) |
| `POST` | `/api/auth/refresh` | No (Cookie) | Any | Refresh Token Hash | Strict limiter | DTO (`token` + cookie) |
| `POST` | `/api/auth/logout` | No (Cookie) | Any | Session Hash | None | Generic message |
| `POST` | `/api/auth/logout-all` | Yes | Any | Self (`userId`) | None | Generic message |
| `POST` | `/api/auth/verify-email` | No | Any | Verification Token | None | Generic message |
| `POST` | `/api/auth/resend-verification` | No | Any | None | Enumeration-safe | Generic message |
| `POST` | `/api/auth/forgot-password` | No | Any | None | Turnstile / Enum-safe | Generic message |
| `POST` | `/api/auth/reset-password` | No | Any | Reset Token Hash | Strict limiter | Generic message |
| `GET` | `/api/me` | Yes | Any | Self (`userId`) | None | `serializeUser` |
| `PATCH` | `/api/me` | Yes | Any | Self (`userId`) | None | `serializeUser` |
| `PUT` | `/api/me/role` | Yes | Any | Self (`userId`) | None | `serializeUser` |
| `POST` | `/api/me/switch-role` | Yes | Any | Self (`userId`) | None | `serializeUser` |
| `GET` | `/api/me/profile` | Yes | Any | Self (`userId`) | None | `serializeUser` |
| `PUT` | `/api/me/profile` | Yes | Any | Self (`userId`) | None | `serializeUser` |
| `GET` | `/api/me/saved-jobs` | Yes | Seeker | Self (`userId`) | None | List of saved jobs |
| `GET` | `/api/me/applications` | Yes | Seeker | Self (`userId`) | None | `serializeApplicationForSeeker` |
| `GET` | `/api/me/seeker-profile` | Yes | Seeker | Self (`userId`) | None | `serializeSeekerProfile` |
| `PUT` | `/api/me/seeker-profile` | Yes | Seeker | Self (`userId`) | None | `serializeSeekerProfile` |
| `POST` | `/api/me/seeker-profile/resume/upload-url` | Yes | Seeker | Self (`userId`) | 10/hr | Presigned POST DTO |
| `POST` | `/api/me/seeker-profile/resume/confirm` | Yes | Seeker | Self (`userId`) | Magic bytes validated | `serializeSeekerProfile` |
| `GET` | `/api/me/seeker-profile/resume/download-url` | Yes | Seeker | Self (`userId`) | Presigned URL (15 min) | Presigned download DTO |
| `DELETE` | `/api/me/seeker-profile/resume` | Yes | Seeker | Self (`userId`) | None | Generic message |
| `GET` | `/api/seeker-profiles/:userId` | Yes | Recruiter | Public/Seeker profile | None | `serializeSeekerProfileForEmployer` (D2: no location) |
| `GET` | `/api/me/business` | Yes | Recruiter | Self (`userId`) | None | Business DTO |
| `PUT` | `/api/me/business` | Yes | Recruiter | Self (`userId`) | None | Business DTO |
| `POST` | `/api/me/business/verify-document` | Yes | Recruiter | Self (`userId`) | None | Business DTO |
| `GET` | `/api/me/job-alerts` | Yes | Seeker | Self (`userId`) | None | Job alerts list |
| `POST` | `/api/me/job-alerts` | Yes | Seeker | Self (`userId`) | Atomic 5-alert cap | Job alert DTO |
| `PATCH` | `/api/me/job-alerts/:id` | Yes | Seeker | Self (`userId`) | None | Job alert DTO |
| `DELETE` | `/api/me/job-alerts/:id` | Yes | Seeker | Self (`userId`) | None | Generic message |
| `GET` | `/api/users/me` | Yes | Any | Self (`userId`) | None | `serializeUser` |
| `GET` | `/api/users/:id` | Yes | Any | Self (`targetId === userId`) | None | `serializeUser` (403 on non-owner) |
| `PUT` | `/api/users/:id` | Yes | Any | Self (`targetId === userId`) | None | `serializeUser` (403 on non-owner) |
| `DELETE` | `/api/users/:id` | Yes | Any | Self (`targetId === userId`) | None | Generic message (403 on non-owner) |
| `GET` | `/api/jobs/nearby` | No | Any | None | Viewport limiter | Sanitized job list |
| `GET` | `/api/jobs/search` | No | Any | None | Search limiter | Sanitized job list |
| `GET` | `/api/jobs/popular-searches` | No | Any | None | Cacheable | Search terms list |
| `GET` | `/api/jobs/:id` | No | Any | None | None | Job summary DTO |
| `POST` | `/api/jobs` | Yes | Recruiter | Verified + Employer Profile | Daily posting cap | Job DTO |
| `PUT` | `/api/jobs/:id` | Yes | Recruiter | Job Owner (`recruiter === userId`) | None | Job DTO |
| `DELETE` | `/api/jobs/:id` | Yes | Recruiter | Job Owner (`recruiter === userId`) | None | Generic message |
| `POST` | `/api/jobs/:id/save` | Yes | Seeker | Self (`userId`) | None | Saved job DTO |
| `DELETE` | `/api/jobs/:id/save` | Yes | Seeker | Self (`userId`) | None | Generic message |
| `POST` | `/api/jobs/:id/apply` | Yes | Seeker | Self (Verified Seeker) | Daily application cap | `serializeApplicationForSeeker` |
| `GET` | `/api/jobs/:id/applications` | Yes | Recruiter | Job Owner (`recruiter === userId`) | None | `serializeApplicationForEmployer` (D2: no seeker location) |
| `PATCH` | `/api/applications/:id/status` | Yes | Recruiter | Job Owner (`recruiter === userId`) | None | `serializeApplicationForEmployer` |
| `DELETE` | `/api/applications/:id` | Yes | Seeker | Self (`seekerId === userId`) | None | `serializeApplicationForSeeker` |
| `GET` | `/api/applications/:id/resume/download-url`| Yes | Recruiter | Job Owner (`recruiter === userId`) | Presigned URL (15 min) | Presigned download DTO |
| `GET` | `/api/notifications` | Yes | Any | Self (`userId`) | None | `serializeNotification` |
| `PATCH` | `/api/notifications/:id/read` | Yes | Any | Self (`userId`) | None | `serializeNotification` (403 on non-owner) |
| `POST` | `/api/notifications/read-all` | Yes | Any | Self (`userId`) | None | Generic count message |
| `DELETE` | `/api/notifications/:id` | Yes | Any | Self (`userId`) | None | Generic message (403 on non-owner) |
| `GET` | `/api/events` (SSE) | Yes | Any | Token / Query Token | Validated JWT | Stream (keep-alive) |
| `GET` | `/api/geo/geocode` | Yes | Any | None | Rate-limited proxy | Coordinates DTO |
| `GET` | `/api/geo/reverse` | Yes | Any | None | Rate-limited proxy | Address DTO |
| `POST` | `/api/storage/upload` | Dev only | Local | HMAC Signature + Expiry | 404 in production | Storage write |
| `GET` | `/api/storage/download` | Dev only | Local | HMAC Signature + Expiry | 404 in production | Storage read (`attachment; nosniff`) |
| `POST` | `/api/dev/seed` | Dev only | None | Disabled in production | 404 in production | Seed summary |
| `GET` | `/api/test/outbox` | E2E only | None | Disabled in production | 404 in production | Email test outbox |
| `POST` | `/api/test/reset-outbox` | E2E only | None | Disabled in production | 404 in production | Outbox reset |

---

## 3. Findings by Severity

### 3.1 Critical Findings (Historical & Remediated)

#### SEC-FIND-01: Hard-coded Secrets in Git History
- **Severity:** Critical (Revocation Required by Human)
- **Locations & Types:**
  - `Commit c7803ef` (`.env.example` line 7): MongoDB Atlas Password (starts with `para****`)
  - `Commit c7803ef` (`.env.example` line 10): JWT Secret (starts with `chan****`)
  - `Commit c7803ef` (`.replit` line 52): JWT Secret (starts with `8468****`)
  - `Commit 7746bdb` (`apps/server/.env.example` line 10): JWT Secret (starts with `9e36****`)
  - `Commit 7746bdb` (`apps/server/.env.example` line 7): MongoDB Atlas Password (starts with `para****`)
- **Status:** Remediated in working tree (`.env` untracked, `.env.example` strictly uses placeholders). Automated scanner (`scripts/scan-secrets.cjs`) added to CI.
- **Action Required:** Provider password rotation is assigned to human administrator (see Section 4).

#### SEC-FIND-02: Missing CORS Origin Restriction in Production
- **Severity:** Critical (Remediated)
- **Location:** `apps/server/src/app.ts` (lines 43-56)
- **Evidence:** The previous CORS callback unconditionally returned `callback(null, true)` for any origin with `credentials: true`.
- **Status:** **FIXED**. Production environment now strictly validates against `allowedOrigins` and calls `callback(new Error("CORS origin not allowed"), false)`.

### 3.2 High Severity Findings (Remediated)

#### SEC-FIND-03: Unpinned JWT Verification Algorithm
- **Severity:** High (Remediated)
- **Location:** `apps/server/src/middlewares/auth.middleware.ts`, `apps/server/src/routes/notifications.routes.ts`, `apps/server/src/lib/session.ts`
- **Evidence:** `jwt.verify` calls lacked explicit algorithm restriction, allowing potential algorithm confusion attacks (e.g., `alg: none` or asymmetric public key spoofing).
- **Status:** **FIXED**. Pinned `algorithm: "HS256"` in `jwt.sign` and `algorithms: ["HS256"]` in `jwt.verify`. Automated tests in `security-auth-matrix.test.ts` prove forged `alg: none` tokens are rejected with 401.

#### SEC-FIND-04: Raw Document Serialization & Potential PII Exposure
- **Severity:** High (Remediated)
- **Location:** `apps/server/src/controllers/user.controller.ts`, `application.controller.ts`, `seeker-profile.controller.ts`, `notification.controller.ts`
- **Evidence:** Endpoints returned raw `.toJSON()` or `.toObject()` without allow-list field filtering, exposing internal keys or seeker coordinates.
- **Status:** **FIXED**. Created explicit allow-list serializers in `apps/server/src/utils/serializers.ts` (`serializeUser`, `serializeSeekerProfile`, `serializeSeekerProfileForEmployer`, `serializeApplicationForSeeker`, `serializeApplicationForEmployer`, `serializeNotification`). Verified via `expectNoSensitiveKeys` automated test helper.

### 3.3 Medium Severity Findings (Remediated)

#### SEC-FIND-05: Missing Security Response Headers
- **Severity:** Medium (Remediated)
- **Location:** `apps/server/src/app.ts`
- **Evidence:** Server did not send defensive headers like `X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Referrer-Policy`, or `Cross-Origin-Opener-Policy`.
- **Status:** **FIXED**. Implemented zero-dependency standard security response headers middleware in `app.ts`.

#### SEC-FIND-06: Potential Storage Key Path Traversal in Local Storage Driver
- **Severity:** Medium (Remediated)
- **Location:** `apps/server/src/lib/storage.ts`
- **Evidence:** `LocalStorageService.resolvePath` replaced `..` after normalization but did not explicitly verify that the resolved absolute path starts with `baseDir`.
- **Status:** **FIXED**. Added strict `if (key.includes("..")) throw new Error("Path traversal attempted")` and verified that resolved path is bounded by `baseDir`.

#### SEC-FIND-07: Potential Email Token Logging in Production
- **Severity:** Medium (Remediated)
- **Location:** `apps/server/src/lib/email.ts`
- **Evidence:** When SMTP was unconfigured, fallback console logger printed the full body text including verification and reset tokens.
- **Status:** **FIXED**. Guarded fallback so that in `NODE_ENV === "production"`, email bodies are never printed to console logs.

---

## 4. Human Actions List

The following tasks cannot or must not be performed autonomously by an agent and require human administrator execution:

1. **Secret Revocation & Rotation at Provider:**
   - **MongoDB Atlas:** Log in to MongoDB Atlas cloud console, rotate the database user password (compromised prefix `para****`), and update deployment secrets.
   - **JWT Secret:** Ensure the production `JWT_SECRET` configured in deployment environment is a freshly generated 64-character random string, completely distinct from any value that appeared in historical commits.
   - **Cloudflare Turnstile:** Ensure production `TURNSTILE_SECRET_KEY` is provisioned and the test secret `1x0000000000000000000000000000000AA` is never used in production.
2. **MongoDB Atlas Network Allow-list:**
   - Ensure the IP access list on MongoDB Atlas is restricted to production server static IP addresses or VPC peering, and NOT set to `0.0.0.0/0` (open to all).
3. **GitHub Branch Protection Rules:**
   - On GitHub repository settings (`paraspatil31/Ethye--Map-Based-job-hiring-website-`), configure branch protection for `main`:
     - Require pull request reviews before merging.
     - Require status checks to pass (`Typecheck, Test & Build`, `Scan repository for secrets`, `Verify client bundle`).
     - Enforce CODEOWNERS review for security-sensitive paths.
4. **Git History Rewriting Decision:**
   - Historical commits `c7803ef` and `7746bdb` contain leaked credentials. Because rewriting git history (`git filter-repo` / `bfg`) alters commit hashes and requires force-pushing, human authorization is required to decide whether to rewrite remote history or rely on credential revocation.

---

## 5. Residual Risks

1. **SSE Query Token in URL Access Logs:**
   - EventSource browser API does not support custom headers, requiring the query parameter `?token=`. Although Pino access logging strips query parameters (`url: req.url?.split("?")[0]`), third-party reverse proxies or CDN edge servers (e.g., Cloudflare, AWS CloudFront) could record query strings if access log query stripping is not configured at the edge.
   - *Mitigation recommendation:* Transition to short-lived (60-second) single-use SSE stream tickets in a future milestone.
2. **Third-party Nominatim Rate-Limiting:**
   - In production, server-side Nominatim proxy must be swapped to a commercial provider (e.g., Google Maps Geocoding or Mapbox) with dedicated API keys to prevent IP rate-limiting at scale.

---

## 6. Verification & Automated Test Suites Summary

Four dedicated test suites were implemented to verify and permanently lock down these security guarantees:

1. `apps/server/src/tests/security-env.test.ts`: Validates that startup fails in production if secrets are missing, too short (< 32 chars), contain placeholder strings, prefix server secrets with `VITE_`, or attempt to run with `E2E_MODE=true`.
2. `apps/server/src/tests/security-auth-matrix.test.ts`: Proves rejection of `alg: none`, tampered signatures, expired tokens, stale `tokenVersion` sessions, mass-assignment attempts, and unauthenticated access.
3. `apps/server/src/tests/security-data-exposure.test.ts`: Verifies allow-list serializers, enforces recursive inspection via `expectNoSensitiveKeys`, proves Decision D2 seeker location privacy from employers, and confirms no stack traces leak.
4. `apps/server/src/tests/security-uploads.test.ts`: Tests file upload hardening, magic-byte validation, rejection of spoofed extensions, path-traversal sanitization, and security headers on downloads.

**Full Test Suite Execution Result:**
- **Total Tests:** 180 passed, 0 failed.
- **Total Test Suites:** 70 passed, 0 failed.
- **Typecheck:** 0 errors across scripts, client, and server.
- **Secret Scanner:** Clean working tree.
- **Client Bundle Scanner:** 0 server-only secrets in `apps/client/dist`.
