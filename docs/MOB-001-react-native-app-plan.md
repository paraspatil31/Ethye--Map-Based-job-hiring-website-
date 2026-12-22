# MOB-001: JobNearby React Native App (Implementation Plan)

> **Status (13 Dec 2026): paused (D10, website first).** A prototype exists in `apps/mobile`. Still to build from this plan: a real map with native clustering, push notifications (FCM), native Google sign-in, résumé file picking, network detection, real-device testing and the Play internal-track release. The separate pre-flight evidence file was removed; verified facts are in `docs/progress.md` section 10.25.

**Tickets:** umbrella MOB-001; child tickets MOB-002 to MOB-013 are listed in `feature-tickets.md` Epic 12. Design details: `docs/mobile-app-specification.md`. Also read `docs/agent-safety.md` section 1.5 (store and signing credentials are never given to agents).

**For the coding agent (Antigravity). Follow the Agent Rules in SEC-006 section 0 for the whole task: development credentials only, no secrets in output, branch `mob-001-*`, ask before installing packages or running destructive commands, verify instead of assuming.**

## 1. Goal and Scope

Build a new React Native app for JobNearby (Android first) that uses the existing backend. It opens with the same hero as the website, then lands on a map-first home with a bottom sheet (Rapido-style layout), tab navigation, quick apply, saved jobs, alerts, push notifications, and Hindi/Marathi/English.

**Website freeze (hard rule):** nothing in `apps/client` changes behavior or appearance. Backend changes must be additive and backward compatible with the website. The PWA work (PWA-001) is paused and is out of scope here.

**Out of scope for v1:** iOS release (unless confirmed in check 2), offline mutations, in-app chat, payments, résumé parsing, tablet layouts, web push.

## 2. Pre-flight Verification (do before any code)

Nothing below is assumed. Record each result (pass / fail / not verified, with evidence) in `docs/progress.md` (the separate pre-flight file was removed). Where a check fails, update the matching decision in section 3 first.

### A. Product and team (human answers, recorded)

| # | Check | Affects |
|---|---|---|
| 1 | Team experience with React Native and Expo | Expo vs bare, scope |
| 2 | v1 platforms: Android only, or iOS too (needs Apple developer account) | Build pipeline, native modules |
| 3 | Production domain, and whether `/.well-known/assetlinks.json` can be hosted on it; chosen Android package name | Deep links, Google Sign-In |
| 4 | Target Android versions and device RAM range (from analytics or a sample of real users) | `minSdk`, budgets |
| 5 | Status of SEEK-003, I18N-001, SEEK-004, AUTH-002/003/006, SEC-006 (done, merged, or pending) | Features available to the app |

### B. Backend and API

| # | Check | How | Affects |
|---|---|---|---|
| 6 | How refresh tokens work today (httpOnly cookie, path `/api/auth`) and whether the body can carry one | Read `lib/session.ts`, auth routes | Mobile auth |
| 7 | What `POST /auth/google` expects (ID token, access token, or code) | Read controller | Native Google sign-in |
| 8 | How Turnstile is verified and what a native client can send | Read `lib/turnstile.ts` | Register, forgot password |
| 9 | OpenAPI coverage (OPS-003), Orval output, contents of `@workspace/api-zod` | Read specs, packages | API client strategy |
| 10 | Route table from SEC-006 (public vs private, role rules) | Read `docs/security-audit-SEC-006.md` | Client calls |
| 11 | Nearby endpoint: `bounds` param, `truncated`, facets, posted-within filter, slim projection | Call it; read controller | Map, tiles, carousel |
| 12 | Notification model, `forRole`, params-based text, SSE path | Read models and `notifications.ts` | Push, in-app inbox |
| 13 | Rate limits vs mobile carrier IP sharing | Read AUTH-006 config | Limits for app traffic |
| 14 | Email templates: which web URLs verification and reset links use | Read `lib/email.ts` | Deep links |
| 15 | API is reachable over HTTPS from a phone; staging environment exists | Deployment config | Testing |

### C. Frontend, design and repo

| # | Check | How | Affects |
|---|---|---|---|
| 16 | Real brand tokens (colors, radius), fonts in use, logo SVG source | Read Tailwind/CSS, `public/` | Theme, icon |
| 17 | Website i18n structure (`locales/{lng}/{ns}.json`) and glossary | Read `apps/client/src/i18n` | String sharing |
| 18 | Hero assets and exact copy | Read `Home.tsx` | Hero screen |
| 19 | pnpm workspace config, Node and pnpm versions, `minimumReleaseAge` setting, Metro support for pnpm symlinks | Read root config; try a spike | Install, monorepo |
| 20 | CI runner options for Android builds (EAS Build, or GitHub Actions with Android SDK) | Read `ci.yml`; check quotas | Release |

### D. External rules and costs (verify against current official docs)

| # | Check | Affects |
|---|---|---|
| 21 | Google Play: developer account requirements and fee, current target API level rule, Data Safety form, testing requirements for new accounts before production | Release plan, timeline |
| 22 | Map provider terms: OpenStreetMap tile policy for apps, hosted vector tile options and pricing, Google Maps SDK pricing and key restriction | Map choice |
| 23 | Push: FCM setup; Expo push service vs direct FCM (data passes through a third party); Android 13+ notification permission behavior | Push design |
| 24 | Expo SDK and React Native versions vs required libraries (Reanimated, Gesture Handler, bottom-sheet, MapLibre RN, SecureStore, notifications) | Dependency set |
| 25 | Google Sign-In native setup (OAuth client per build, SHA-1 fingerprints, Play App Signing) | Auth |
| 26 | DPDP Act obligations for the app (privacy policy, consent, data deletion via AUTH-004) | Legal, store listing |

### E. Baselines to measure now

- Website load and interaction on a real low-end Android phone (the app must be clearly better).
- Current API response times for `nearby` from a phone on 4G.
- Size of website fonts and hero assets.

## 3. Key Decisions (provisional until section 2 passes)

| Topic | Recommended decision |
|---|---|
| Framework | Expo (development builds + EAS) with TypeScript and Hermes, unless check 1 or 24 says bare React Native. |
| Navigation | Expo Router (file-based, deep-link friendly); alternative is React Navigation. |
| Repo | New `apps/mobile` in the existing pnpm workspace. New `packages/shared` (types, zod schemas, category slugs, formatters, error codes, cluster thresholds). `apps/client` is not edited to use it in this ticket. |
| Data layer | TanStack Query + typed API client from the OpenAPI spec (Orval) if check 9 allows, else a hand-written typed client using the existing zod schemas. |
| Auth storage | Access token in memory only; refresh token in `expo-secure-store` (Android Keystore). Single-flight refresh. |
| Map | Native map with GeoJSON clustering (MapLibre React Native is the leading option; `react-native-maps` + supercluster is the alternative). Final choice after check 22. |
| Bottom sheet | `@gorhom/bottom-sheet` (needs Reanimated and Gesture Handler; check 24). |
| Lists | `FlashList` for job lists. |
| Push | FCM. Direct FCM from the server is preferred over a relay if check 23 shows privacy concerns. |
| i18n | `react-i18next` + `expo-localization`; same keys and glossary as the website; bundled Devanagari font subset. |
| Hero rule | Fresh process launch shows the hero; deep links skip it (section 6). |
| Release | Internal testing track first; Android App Bundle via EAS or Gradle. |

## 4. Website Freeze and Regression Guards

- CI check: fail the MOB PRs if any file under `apps/client/` changed (path filter), unless a human approves.
- Backend changes live in new files or new, clearly separated code paths; no response shape changes for existing endpoints.
- Run the existing unit tests and the QA-002 website E2E suite on every backend change; they must stay green.
- Mobile-only behavior is selected explicitly (header `X-Client-Platform: android` plus app version), never inferred.

## 5. Backend Changes (additive only)

### 5.1 Mobile auth

- `POST /api/auth/mobile/login`, `/register`, `/google`, `/refresh`, `/logout`, `/logout-all`: same logic as the web endpoints, but the refresh token is returned in the JSON body and accepted in the body, never as a cookie. Rotation and reuse detection (AUTH-003) apply unchanged, with sessions tagged `platform: 'android'` and a device label.
- Native Google sign-in verifies the ID token with the Android client ID as an accepted audience (config, not hard-coded).
- Turnstile for native: decide in check 8; options are a WebView-hosted widget, or rate limits plus email verification for the app until a native attestation (Play Integrity) is added.

### 5.2 Device tokens and push

- `POST /api/me/devices` `{ token, platform, appVersion, locale }`; `DELETE /api/me/devices/:id`; one row per device, max N devices per user, upsert by token.
- Delete the token on logout and when FCM reports it invalid.
- Extend the SEEK-003 fan-out to send push after the in-app notification is saved. Push payload carries only `notificationId`, `type`, `jobId`, `forRole` and a short localized title/body (from `preferredLanguage`). No coordinates, no personal data. Respect per-seeker daily caps.
- Same for application status updates (seeker) and new applicants (employer).

### 5.3 App config endpoint

`GET /api/app-config` (public): `{ minSupportedVersion, latestVersion, maintenance, features }`. Drives a force-update screen and a kill switch for risky features.

### 5.4 Links and hosting (human actions)

- Host `/.well-known/assetlinks.json` on the production domain (needs the release signing SHA-256). This is a static file, not a website change; a human must do it and record it.
- Ensure email links use HTTPS paths the app will claim: `/jobs/:id`, `/businesses/:id`, `/auth/verify-email`, `/auth/reset-password`.

## 6. App Structure and Navigation

### 6.1 Launch and hero rule

- State: an in-memory `heroDismissed` flag (not persisted). A new process starts with it false, so every fresh launch shows the hero; an app still alive in memory keeps its state and shows no hero. This matches the agreed rule.
- The hero is an overlay above the app root, not a route, so it is not in the back stack. Dismiss: tap anywhere, tap "Scroll to explore", swipe up, or an accessible "Continue" button for screen readers. Slides up in about 400 ms; with reduced motion on, it fades.
- Back from Home exits the app. Hero never returns during the session.
- Do not load the map, nearby jobs or tiles before dismissal. Allowed in the background: silent session refresh and app-config fetch.
- Native splash screen is short and uses the same background color as the hero to avoid a flash.

### 6.2 Deep links skip the hero

Applies to: shared job links, verification and reset emails, and notification taps (cold start or warm).

- Cold start: read the initial URL or the notification response; set `heroDismissed = true` before first render; navigate directly.
- Back stack is synthesized as `[Home, Target]`, so Back goes to Home, not out of the app and not to the hero.
- Warm start: navigate to the target; hero state is unchanged.
- Allow-list of routes: `jobs/:id`, `businesses/:id`, `auth/verify-email`, `auth/reset-password`, `notifications/:id`. Anything else opens Home. Treat every parameter as untrusted (validate ids; tokens are only sent to the API, never logged or stored).
- Login-required targets (applicants, applications): go to login, then return to the target.
- Notifications carry `forRole`: if the user has that role, switch the active mode, then open the target; otherwise show a clear message.
- Custom scheme `jobnearby://` plus HTTPS App Links; the app verifies the host.

### 6.3 Tabs

Seeker: Home, Explore, Saved, Profile. Employer mode: Home, Jobs, People, Business, with a prominent "Post a job" action. Mode switching follows AUTH-002 (roles from the server, capability-based).

## 7. Screens (seeker, Phase 1)

### 7.1 Hero
Same look as the website: pin icon tile, "Job" navy + "Nearby" yellow wordmark, tagline, "Scroll to explore" with chevron, soft yellow glow (SVG radial gradient). No tab bar, no buttons competing.

### 7.2 Home (map strip + sheet)
- Top: map strip with the area pill ("Kothrud, Pune · 5 km", opens the area selector). Sheet below with three snap points (rest, half, full).
- Large search pill with the yellow underline: "What work are you looking for?" Tapping opens the search screen with the keyboard open.
- Recent searches (device-local; hidden if none; cleared on logout) with the heart to save a search.
- "Jobs in your neighbourhood" tiles: New today, Daily wage, Part-time, More. Each opens Explore with that filter.
- Pulled up: carousel of nearby jobs (real data only, hidden if none) and the navy employer banner "Hiring in your area? Post a job. It's free."
- No hardcoded numbers or claims anywhere. Empty states say "No jobs within 5 km yet. Try a wider area."

### 7.3 Explore
Full map with clustering (green under 10, yellow 10 to 50, slate over 50, from the shared constant), chips row for categories, filter sheet (radius, type, pay, posted, verified), "Search this area" button, viewport bounds search with 300 ms debounce, abort of stale requests, and no search on programmatic moves (MAP-005 rules). Job list in the bottom sheet; marker and card selection stay in sync.

### 7.4 Search
Full-screen: keyword and area, recent items, category suggestions, geocoding through the existing proxy, 1-tap neighbourhood hubs.

### 7.5 Job detail
Header actions (share, save), company with verified badge only if truly verified, pay, chips, description, skills, résumé policy line (SEEK-004), safety note, directions, and a fixed bottom bar: Call, WhatsApp, Quick apply. Share uses the HTTPS job link.

### 7.6 Quick apply
Profile snapshot, 1-tap note chips, trust note. Résumé behavior follows the job's `resumePolicy` (Not needed / Optional / Required) with inline upload when required. Offline: submit disabled with a clear message.

### 7.7 Saved, Alerts, Profile
- Saved: saved jobs, saved searches, alerts list (SEEK-003, max 5, enable switch, create/edit sheet with radius presets).
- Profile: seeker profile v2 (skills, shifts, expected pay, completeness), résumé card, language selector, notification settings, role switch, logout and logout-all, account deletion entry (AUTH-004 when available).

### 7.8 Notifications inbox
Persisted notifications rendered client-side from `type` and params, unread badge, tap opens the target with the deep-link rules.

## 8. Employer Screens (Phase 2)

Employer home (counts and "needs a reply" list), post-job stepper (5 steps from JOB-003, including résumé policy), my jobs (pause, fill, edit, duplicate), applicants pipeline with status updates, Call and WhatsApp actions (privacy rule D2: no seeker location anywhere), business profile and verification submission, résumé download via the authorized signed URL.

## 9. Cross-Cutting

### 9.1 Auth and session
- Silent refresh at launch; single-flight refresh so parallel requests never reuse a rotated token (reuse triggers global revocation).
- Refresh on app resume if the access token is near expiry; on refresh failure go to login and clear secure storage.
- Logout clears secure storage, query cache, recents, and unregisters the device token.

### 9.2 Location and privacy
- Foreground location only, requested in context after the user taps the locate action; never on launch (MAP-006). Denied state shows the area selector.
- Location is used for search only and never sent to employers (D2). Alert locations are stored privately (SEEK-003).

### 9.3 Network and errors
- NetInfo-based offline banner; failed requests show retry states; no silent resubmits of applications.
- Optional: keep the last nearby result in memory with a timestamp ("Saved results from 2 hours ago"); not persisted unless decided in review, and cleared on logout.

### 9.4 i18n and fonts
- Reuse the website's namespaces and glossary; parity tests for keys and placeholders; plural keys for hi and mr; Latin digits and Indian grouping for ₹; km everywhere.
- Bundle a subset of Noto Sans Devanagari plus the brand Latin font; check line-height for Devanagari; support Android font scaling without clipping.

### 9.5 Security
- Anything in the bundle is public: no secrets; the Maps/tiles key (if any) restricted by package name and SHA-1.
- HTTPS only (cleartext off); `allowBackup=false`; R8 enabled; no tokens or personal data in logs or crash reports (scrub Sentry events).
- WebView (Turnstile, if used) restricted to the Cloudflare origin, no JS bridge to app internals.
- Deep link parameters validated; no open redirects.
- Certificate pinning: not in v1 (operational risk); revisit later.

### 9.6 Accessibility
TalkBack labels for every control and map action, 48 dp touch targets, contrast checks (navy text on yellow, never white on yellow), reduce-motion support, logical focus order in sheets, dynamic text scaling.

### 9.7 Performance budgets (set from section 2 baselines, then enforce)
Cold start to hero, hero to interactive home, JS bundle size, AAB and install size, memory on a 2 to 3 GB phone, map frame rate with 1,000+ clustered jobs, list scroll jank. Record measurements on a real low-end device.

## 10. Testing

- Unit (Jest): hero flag logic; deep-link router (hero skip, synthesized back stack, allow-list, malformed URLs, role switch); single-flight refresh and reuse safety; token storage and logout cleanup; cluster tier boundaries (shared constant); formatters (₹1,25,000, km); i18n key and placeholder parity; search debounce and stale-response handling.
- Components (React Native Testing Library): hero dismissal (tap, swipe, accessible button, reduced motion); home sheet states; quick apply policy states; offline guard.
- API contract: mobile endpoints against the test DB; web endpoints unchanged (existing suites plus QA-002 stay green).
- Privacy: recursive response check for seeker location in employer payloads (reuse the QA-002 helper); push payload contains no location or personal data.
- E2E (Maestro or Detox, on an emulator in CI): launch shows hero, dismissal lands on home, back exits; deep link skips hero and Back goes to Home; apply flow; language switch; push tap (simulated).
- Manual matrix on a real low-end Android phone and one current phone: install from the internal track, GPS denied and granted, poor network, TalkBack, font scaling, notification tap from cold start.

## 11. Release and Operations

- Play Console setup, app signing, internal then closed testing (observe current new-account requirements), store listing, privacy policy URL, Data Safety form (check 21 and 26).
- Versioning with force-update through `/api/app-config`; crash and error monitoring (privacy-scrubbed); analytics only with consent.
- Over-the-air JS updates only if allowed by current policy and added after v1.
- Docs: `apps/mobile/README.md` (setup, env, build, release), and updates to `agent.md`, `progress.md` (D4), `security-and-access.md`.

## 12. Implementation Order

0. Section 2 checks and baselines; record decisions
1. Backend: mobile auth, device tokens, app-config + tests; website suites stay green
2. `apps/mobile` skeleton, theme, i18n, fonts, shared package, CI path guard
3. Auth, secure session, single-flight refresh
4. Hero, launch logic, deep-link router and tabs (with tests)
5. Map, clustering and Explore, then Home sheet and Search
6. Job detail, quick apply, résumé policy, Saved
7. Alerts, push (FCM), notifications inbox
8. Profile, language, settings, logout and account links
9. Internal-track release, device testing, performance pass
10. Phase 2 employer screens, then release hardening
11. `pnpm test`, typecheck, mobile builds, E2E; update `progress.md`

## 13. Acceptance Criteria

- Section 2 results recorded; no decision depends on an unchecked assumption.
- `apps/client` is unchanged; website unit and E2E suites pass with no regressions.
- A fresh launch shows the hero; after dismissal the hero does not return in that session; Back from Home exits; a full close and reopen shows the hero again.
- Shared job links, verification and reset emails, and notification taps open their target directly with no hero, and Back goes to Home.
- Home matches the approved design (area pill, sheet with three snaps, search pill, recents, tiles, carousel, employer banner) using real data only.
- Explore clusters and filters match MAP-005 behavior; Search this area and debounce work; no search on programmatic moves.
- Auth survives restarts, rotation causes no unintended revocation, and logout clears all local data and the device token.
- Push notifications arrive for alerts and status changes, contain no personal or location data, and open the right screen.
- The app works in English, Hindi and Marathi with correct fonts, ₹ and km formatting, and no clipped text at large font scales.
- Seeker location never reaches employer-facing payloads (D2).
- Performance budgets are met on the recorded low-end device; accessibility checks pass.
- Phase 1 is released to the internal testing track; Phase 2 follows in a separate release.
- All tests and typechecks pass; `progress.md` updated per D4.
