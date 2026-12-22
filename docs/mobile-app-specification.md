# JobNearby Mobile App Specification (React Native)

Status: design agreed on 23 Oct 2026, not yet built. Plan: `docs/MOB-001-react-native-app-plan.md`. Decisions: D5 (new app, website frozen) and D6 (launch rule). The website (`apps/client`) is not changed by this track.

Values marked **verify** must be checked against the real code before use.

> **Implementation status (verified by inspecting the code, 13 Dec 2026)**: the app in `apps/mobile` is a prototype. Built: auth screens and service, tabs, job detail, quick apply, alerts UI and service, employer screens, i18n in three languages, unit tests. Not built or not found: a real map (the map is a custom canvas with no tiles and no map library), push notifications, native Google sign-in, résumé file picking, network-status detection, device testing, Play upload. Expo SDK 52 with React 19.1.0 and React Native 0.76.7 is a pairing to check. Further app work waits for the website (D10).

## 1. Principles

1. Map first. Home is a map strip with a bottom sheet; Explore is the full map.
2. One main action per screen, in yellow. Everything else is outline or text.
3. Real data only. No hardcoded counts, statistics or claims. Empty states are honest.
4. Seeker location is private (D2). It never appears in employer-facing screens, payloads, pushes or logs.
5. Low-end Android first: small bundle, lazy screens, virtualized lists, no heavy work before the hero is dismissed.
6. Vernacular: English, Hindi, Marathi, with the same keys and glossary as the website.

## 2. Design tokens (from the website; verify)

| Token | Value | Source and note |
|---|---|---|
| Primary (yellow) | `hsl(45 96% 53%)`, about `#FAC114` | CSS token `--primary` in `apps/client/src/index.css`. The PWA results table says `#f59e0b`, which is a different color; check which one the PWA manifest uses |
| Ink (navy) | `#0f172a` | Text on light surfaces, and text on yellow |
| Muted text | slate-500 `#64748b` | Secondary text |
| Border | slate-200 `#e2e8f0` | Cards, pills, dividers |
| Soft surface | slate-50 `#F8FAFC` | Employer home and tile backgrounds |
| Success | green-600 `#16a34a` | Verified tick, safety note |
| Cluster tiers | under 10 green, 10 to 50 yellow, over 50 slate | One shared constant (`packages/shared`), also used by tests; hex values from the website map CSS (verify) |

Rules: navy text on yellow, never white on yellow (low contrast). Radius: pills 999, cards 12 to 14, sheets 20. Touch targets at least 48 dp.

Typography: the website's Latin brand font (verify in pre-flight check 16) and a bundled Noto Sans Devanagari subset. Weights 400 and 500 only. Leave extra line height for Devanagari and support Android font scaling.

## 3. Launch rule (D6)

- A fresh launch (new process) shows the hero. The hero is an overlay, not a route, so it is not in the back stack.
- Dismiss by tap anywhere, tap "Scroll to explore", swipe up, or an accessible "Continue" button for screen readers. Slides up in about 400 ms; with reduced motion it fades.
- After dismissal the hero never returns in that session. Back from Home exits the app.
- A full close and reopen (process killed) shows the hero again.
- Before dismissal: no map, no tiles, no nearby-jobs request. Allowed: silent session refresh and app-config fetch.
- Deep links skip the hero (section 6).

## 4. Hero

Same look as the website hero: pin icon in a soft yellow rounded tile, wordmark with "Job" in navy and "Nearby" in yellow, tagline, soft yellow glow, "Scroll to explore" with a chevron at the bottom. No tab bar, no navbar, no competing buttons. The native splash screen uses the hero background color so there is no flash.

## 5. Navigation and screens

### 5.1 Tabs

Seeker: Home, Explore, Saved, Profile. Employer mode: Home, Jobs, People, Business, plus a prominent "Post a job" action. Mode switching follows AUTH-002 (roles from the server; capability-based). Active tab uses a filled icon and medium weight label.

### 5.2 Home (seeker)

Top: a small map strip with the area pill ("Kothrud, Pune · 5 km", green dot, opens the area selector). Below it a bottom sheet with three snap points: at rest (map visible), half, full.

- Search pill: large, white, yellow underline accent, "What work are you looking for?" Opens the Search screen with the keyboard up.
- Recent searches: history icon, title, subtitle, heart. Device-local, hidden when empty, cleared on logout. Heart saves the search (what else it does is an open question, see `progress.md` question 12).
- "Jobs in your neighbourhood" tiles: New today, Daily wage, Part-time, More. Each opens Explore with that filter applied.
- Pulled up: carousel of nearby jobs with a pager bar (real data, hidden if none) and the navy employer banner "Hiring in your area? Post a job in 2 minutes. It's free." with a yellow "Post a job" button.
- Empty state: "No jobs within 5 km yet. Try a wider area."
- Signed-out and signed-in variants differ only in the greeting and personal tiles (saved, applications, alerts).

The layout pattern (search pill, sheet over a map strip, recents, tile grid, banner card) is inspired by common ride-hailing home screens. Do not copy any other app's artwork, wording or branding.

### 5.3 Explore

Full map; search pill with filter icon; horizontally scrollable category chips; filter sheet (radius, type, pay, posted, verified); "Search this area" pill; locate button; list in the bottom sheet. MAP-005 behavior: clusters by shared tiers, viewport search with 300 ms debounce, aborted stale requests, no search on programmatic moves, marker and card selection in sync.

### 5.4 Search

Full screen: keyword and area, recent items, category suggestions, geocoding through the existing proxy, 1-tap neighbourhood hubs.

### 5.5 Job detail

Back, share, save; company with verified badge only if truly verified; title; pay; chips (type, distance, joining); description; skills; résumé policy line ("Résumé not needed" / optional / required); safety note ("Free to apply. Never pay for an interview or uniform."); directions. Fixed bottom bar: Call, WhatsApp, Quick apply.

### 5.6 Quick apply

Profile snapshot, 1-tap note chips, trust note. Résumé behavior follows the job's `resumePolicy`, with an inline upload when required. Offline: submit disabled with a clear message. Never resubmit automatically.

### 5.7 Saved, Alerts, Profile, Notifications

- Saved: jobs, saved searches, alerts (max 5, enable switch, create and edit sheet with radius presets).
- Profile: seeker profile v2, résumé card, language selector, notification settings, role switch, logout and logout-all, account deletion entry when AUTH-004 exists.
- Notifications inbox: rendered from `type` and params, unread badge, tap opens the target.

### 5.8 Employer (Phase 2)

Employer home (two small numbers and a "needs a reply" list), "Post a job" wide button above the tab bar, 5-step post-job stepper, my jobs, applicants pipeline with Call and WhatsApp (no seeker location, ever), business profile and verification, résumé download via the authorized signed URL.

### 5.9 System components

- Offline banner (amber): "You're offline. Showing saved jobs."
- Update prompt from `app-config`: soft prompt for a newer version, full-screen block below `minSupportedVersion`, maintenance screen when flagged.
- Standard states for every list and screen: skeleton, empty, error with retry, offline.

## 6. Deep links (all skip the hero)

| Link | Opens | Notes |
|---|---|---|
| `https://<domain>/jobs/:id` and `jobnearby://jobs/:id` | Job detail | Public |
| `https://<domain>/businesses/:id` | Business profile | Public |
| `https://<domain>/auth/verify-email?token=...` | Verify email screen | Token goes only to the API, never logged |
| `https://<domain>/auth/reset-password?token=...` | Reset password screen | Same |
| Notification tap | The notification's target | Switches mode first if `forRole` differs and the user has that role |

Rules: allow-list only; validate ids; unknown routes open Home; login-required targets go to login then return. Cold start sets the hero as dismissed before the first render and builds the back stack `[Home, Target]`, so Back goes to Home. Warm start navigates and leaves the hero state alone. `assetlinks.json` is hosted by a human (plan section 5.4).

## 7. Push payload

Fields: `notificationId`, `type`, `jobId` (when relevant), `forRole`, localized `title` and `body` (from `preferredLanguage`). Forbidden: coordinates, phone numbers, emails, résumé or application content, other users' data. Android channels: Job alerts, Application updates.

## 8. Copy and data rules

- No hardcoded numbers, "thousands of users", "% verified", openings counts or growth tags. Counts appear only if they come from the API.
- "Verified" labels only for businesses that passed verification.
- "Free for job seekers. No fees." is allowed because it is policy (D3).
- Money as ₹ with Indian grouping (₹1,25,000) and Latin digits in all languages; distances in km.
- Employer-written text (titles, descriptions, company names) is shown as written, not translated.

## 9. Accessibility

TalkBack labels on every control and map action; 48 dp targets; contrast checks (navy on yellow); reduce-motion support (hero fades, no sliding); logical focus order in sheets; dynamic text scaling without clipping in Hindi and Marathi.

## 10. Analytics (consent first, privacy-respecting)

Events: `app_launch`, `hero_dismissed`, `search_performed{radius,category}`, `job_viewed`, `apply_started`, `apply_submitted`, `job_saved`, `alert_created`, `push_opened`, `language_changed`. No exact coordinates, no personal data. Off until consent is given.

## 11. Out of scope for v1

iOS (unless pre-flight check 2 changes this), offline mutations, in-app chat, payments, résumé parsing, tablet layouts, web push, certificate pinning.

## 12. Business hub impact (proposed, D10)

The app follows the website (D10). No further app work is planned until the website business hub is done. When it starts (BIZ-016), the Home sheet tiles and the employer banner change from job-centred to business-centred (for example Offers today, Open now, nearby businesses by type), the map gets the same zoom behaviour and type icons as the website (`frontend-specification.md` section 15), and the profile card replaces the job-only detail as the main card. Hero, deep-link and launch rules (D6) stay as they are. Jobs remain a layer and a secondary tab.
