# JobNearby — Frontend Specification

> Status note (23 Oct 2026): section 1 ("Current frontend, as-is") describes the 1 Oct 2026 state and is historical. The mock data, miles, `localStorage` token and missing i18n listed there have since been fixed; see `progress.md`. The native mobile app has its own spec: `docs/mobile-app-specification.md`.

## 1. Current frontend (as-is)

**Stack:** React 19, Vite 7, TypeScript, Tailwind CSS v4, shadcn/ui (Radix) — full component set present, Framer Motion, Leaflet + react-leaflet (CARTO/OSM tiles), Wouter routing, TanStack Query (installed; barely used), Sonner/Toaster.

**Routes (`App.tsx`)**

| Route | Page | State today |
|---|---|---|
| `/` | `Home` (694 lines) | Landing + live map preview + browse jobs from API |
| `/auth` | `Auth` (603 lines) | Multi-step register/login, role select (seeker/recruiter), email + password |
| `/explore` | `MapExplorer` (873 lines) | Real: GPS, radius slider, category legend, pins, nearby seekers layer (**to be removed**, decision D2), geocode search |
| `/dashboard/seeker` | `SeekerDashboard` (823 lines) | Partly mock: `MOCK_JOBS`, `INITIAL_APPLICATIONS`, `INITIAL_NOTIFICATIONS`; applying only updates local state + calls `/api/notify/apply` |
| `/dashboard/recruiter` | `RecruiterDashboard` (626 lines) | Post-job form calls API; job list, applicants, views are mock (`INITIAL_JOBS`, `INITIAL_APPLICANTS`) |
| `/profile` | `SeekerProfile` | Real: loads/saves `/api/users/:id` |
| `/applied-jobs` | `AppliedJobs` | Empty array (`SAMPLE = []`) |
| `/saved-jobs` | `SavedJobs` | Empty array (`SAVED = []`) |
| `/users` | `Users`, `UserForm`, `UserList` | Demo CRUD admin page; **publicly reachable — remove or gate** |
| `*` | `NotFound` | |

**Data layer:** hand-written `api/client.ts` (`request()` with `jn_token` from `localStorage`), plus `auth.ts`, `jobs.ts`, `users.ts`. A generated Orval client exists in config but is not used. `JobMap.tsx` uses raw `fetch` with `lat/lng/radiusKm` query names, while `MapExplorer` uses `jobsApi.nearby` (`latitude/longitude`) — **inconsistent** with the backend, which reads `latitude`, `longitude`, `radius` (metres).

**Problems to fix**
1. Large page files (600–870 lines) mixing UI, data mapping and mock data. Split into feature folders and hooks.
2. Mock data with USD, San Francisco, tech jobs — wrong for the target audience. Remove.
3. Miles in UI vs km in API. Use km only.
4. Token in `localStorage`; auth guard is not centralised (each page checks itself).
5. No i18n, no error boundary, no loading skeleton standard, no offline/empty states.
6. Design targets desktop split-panel; the primary audience is mobile.

## 2. Design principles
1. **Mobile-first, thumb-friendly.** Design at 360 × 640 first. Bottom navigation on mobile, sidebar on desktop.
2. **Map is home.** First screen after landing = map + horizontal category chips + bottom-sheet job list.
3. **Icon + label everywhere** (low-literacy). Big, high-contrast buttons (min 48 px height).
4. **Vernacular.** All strings via i18n keys (en / hi / mr). Numbers/currency in INR (₹) with Indian grouping.
5. **Progressive disclosure.** Ask only what is needed: apply with just a name + phone-verified account.
6. **Lightweight.** Route-level code splitting; lazy-load Leaflet; images compressed; target < 250 KB gz initial JS.
7. **Trust cues.** Verified badge, "posted 2 h ago", distance, exact pay.

## 3. Information architecture

```
Guest:      Home · Explore (map) · Job detail · Login/Signup
Seeker:     Explore · Saved · Applications · Alerts · Profile · Notifications
Employer:   Dashboard · Post job · My jobs · Applicants (per job) · Business profile · Notifications
Admin:      Moderation queue · Businesses to verify · Reports · Users
```

### Route map (target)
| Route | Access | Purpose |
|---|---|---|
| `/` | public | Landing, search box ("job or area"), CTA buttons: "Find jobs" / "Hire staff" |
| `/explore` | public | Map + list (main experience) |
| `/jobs/:id` | public | Job detail (deep-linkable, shareable to WhatsApp) |
| `/login` | public | Continue with Google, or email + password → verify email → role/profile setup |
| `/me` | seeker | Profile |
| `/me/applications` | seeker | Applications + status timeline |
| `/me/saved` | seeker | Saved jobs |
| `/me/alerts` | seeker | Alert settings |
| `/employer` | employer | Dashboard |
| `/employer/jobs/new` | employer | Post job (stepper) |
| `/employer/jobs/:id` | employer | Job management + applicants pipeline |
| `/employer/business` | employer | Business profile and verification |
| `/notifications` | user | List |
| `/admin/*` | admin | Moderation tools |
| `/privacy`, `/terms`, `/help` | public | Legal and help |

## 4. Key screens (specification)

### 4.1 Explore (map) — most important screen
**Mobile layout**
- Full-screen map. Top: search field ("Search area or job") + "locate me" button + filter icon.
- Below search: horizontally scrollable **category chips** (icon + label): All · Retail · Salon · Food · Delivery · Security · Warehouse · Office · Professional …
- Bottom sheet with 3 snap points (peek: "24 jobs within 5 km", half: list, full: list only). Drag up to browse, tap a card to fly the map to the pin.
- Pins: coloured by category, clustered when dense; selected pin enlarges. Tap pin → mini card (title, business, pay, distance, Apply/Save).
- Radius control: chips 1 · 2 · 5 · 10 · 25 km (slider on desktop). Draw the radius circle.
- "Search this area" button appears after the user pans the map.

**Desktop layout:** left panel (filters + list, 400 px) and right map (as in current implementation).

**Filters (sheet):** job type, pay range (₹/month or ₹/day), posted within (24 h / 7 d / 30 d), experience (fresher OK), education ("no minimum"), shift, verified-only, distance.

**States:** locating, permission denied (offer manual area search), no jobs (suggest larger radius + create alert), offline (cached last results), error with retry.

**Behaviour**
- Debounce map move 400 ms; abort in-flight request; cache by rounded center/zoom.
- Never request GPS on page load without a visible reason; prompt after a user tap ("Use my location").
- Fallback location: last used → profile area → city picker.

### 4.2 Job detail
Title, business (verified badge), pay (bold), type/shift chips, distance + "Open in Maps" link, mini map, description, requirements ("No experience needed" tag), posted date, openings, safety tip banner, sticky bottom bar: **Apply** · **Call** · **WhatsApp** · **Save** · **Share** · **Report**.

### 4.3 Login / signup (no SMS OTP)
Step 1: language picker (English / हिन्दी / मराठी) → Step 2: large **"Continue with Google"** button, with "Use email instead" below → Step 3 (email path): email + password, CAPTCHA, "check your email to verify" screen with resend → Step 4 (new users): "I want to… Find a job / Hire someone" → name, optional phone number (label: "Employers may call you after you apply — not verified"), and for seekers a preferred area to search (stays private) → done. Job browsing on the map never requires login.

### 4.4 Seeker profile (no résumé needed)
Sections: basic info, area + preferred radius, **"What work do you want?"** (category chips), skills chips, experience (Fresher / 1–3 / 3+ yrs), availability (Full-time / Part-time / Weekends), expected pay, optional résumé upload. **Privacy note on screen:** "Employers never see where you are." Completion meter drives "profile 60% complete" nudges.

### 4.5 Applications (seeker)
List with status pills (Applied · Viewed · Shortlisted · Contacted · Hired · Rejected), timeline per application from `statusHistory`, withdraw action, empty state with "Find jobs near you".

### 4.6 Employer — Post a job (stepper, ≤ 2 min)
1. What role? (category tile → title suggestions)
2. Pay & type (₹ min–max, per day/month, full/part-time, shift)
3. Where? (drop pin on map or use current location; address autocomplete)
4. Details (openings, requirements, description with templates; optional photo)
5. How should people contact you? (In-app / Call / WhatsApp) → Preview → Publish.
Auto-save drafts. Show "Reach estimate: ~120 job seekers within 5 km" (later).

### 4.7 Employer — Applicants
Job selector → pipeline columns or tabs (New · Shortlisted · Contacted · Hired · Rejected). Card: name, experience, skills, applied time, quick actions (Shortlist, Call, WhatsApp, Reject). Bulk actions and filters (distance, experience). Realtime badge for new applicants. **Applicant cards never show location, area or distance.**

### 4.8 Notifications
Bell with unread count; grouped list (New job nearby, Application update, Applicant received). Deep-link to target screen. Preference toggles in Alerts.

### 4.9 Admin (R2)
Data tables (shadcn `table`) for moderation queue, verifications, reports, users; detail drawers with approve/reject and reason.

## 5. Component architecture

```
src/
  app/            router, providers (Query, i18n, Auth), error boundary, guards
  features/
    auth/         LoginForm, GoogleButton, VerifyEmail, RoleSetup, useAuth()
    jobs/         JobCard, JobPin, JobFilters, JobDetail, PostJobStepper, hooks/useNearbyJobs
    map/          MapView, ClusterLayer, RadiusCircle, LocateButton, BottomSheet
    applications/ ApplicationList, StatusTimeline, ApplicantPipeline
    profile/      ProfileForm, CompletionMeter
    notifications/ Bell, NotificationList, useEventStream()
    admin/
  components/ui/  shadcn primitives (keep)
  lib/            api client (generated), geo utils, format (₹, distance, date), i18n
  locales/        en.json, hi.json, mr.json
  pages/          thin route components composing features
```
Rules: pages < 150 lines; data fetching only in hooks (`useQuery`/`useMutation`); no mock data in production code (use MSW in tests/Storybook).

## 6. State and data fetching
- **Server state:** TanStack Query (query keys: `["jobs","nearby",{lat,lng,radius,filters}]`, `["me","applications"]`, …). Optimistic updates for save/unsave and status change.
- **Client state:** React state/context for map viewport, filters (mirror in URL query string so views are shareable), and UI toggles. Zustand only if needed.
- **Auth:** `AuthProvider` exposes `user`, `roles`, `login`, `logout`; `<RequireRole role="employer">` guard; token refresh handled in the API client interceptor (cookie-based).
- **API client:** generate from `openapi.yaml` with Orval; single `customFetch` mutator adds credentials, handles 401 → refresh → retry.
- **Realtime:** `useEventStream()` opens authenticated SSE, reconnects with backoff, invalidates relevant query keys.

## 7. Design system
- Keep Tailwind v4 + shadcn tokens in `index.css`. Define brand tokens: primary (trust blue or fresh green — decide with brand), success, warning, danger; category colours must pass 3:1 contrast on the map.
- Typography: Inter for Latin; Noto Sans Devanagari for Hindi/Marathi (load with `font-display: swap`, subset).
- Spacing 4-pt grid; radius `lg` cards; min tap target 44–48 px.
- Icons: lucide-react with visible text labels.
- Motion: Framer Motion only for sheets/transitions; respect `prefers-reduced-motion`.
- Dark mode optional (tokens exist); not a launch priority.

## 8. Internationalisation and localisation
- `react-i18next`; keys namespaced by feature; ICU plurals; language stored in profile + `localStorage` fallback.
- Job content (title, description) is written by employers in their own language — do not machine-translate silently; optionally add "Translate" button later.
- Formats: `Intl.NumberFormat("en-IN", {style:"currency", currency:"INR"})`, distances in km, dates `Intl.DateTimeFormat` with `Asia/Kolkata`.

## 9. Accessibility
- Keyboard-navigable map controls and list; visible focus rings.
- Map is not the only way to find jobs: always provide the list view.
- Colour is never the only signal (pin icon shape + label).
- Form labels, error messages linked with `aria-describedby`; password fields work with password managers (`autocomplete="current-password"` / `"new-password"`).
- Screen-reader announcement for result count changes (`aria-live="polite"`).

## 10. Performance budget and PWA
- Route-level `lazy()`; load Leaflet and map CSS only on map routes; marker clustering; virtualised long lists.
- Images: WebP/AVIF, lazy, explicit sizes. The current `opengraph.jpg` should be compressed.
- PWA: manifest, service worker (Workbox) caching app shell + recent job results + map tiles (respect tile provider terms), install prompt after 2nd visit, web push in R2. PWA-001 is done (see `progress.md`).
- Metrics: LCP < 2.5 s, INP < 200 ms, CLS < 0.1 on a mid-range Android over 4G.

## 11. Error, empty and loading states (standard)
Every list/page has: skeleton loader, empty state (illustration + primary action), error state (message + retry), offline banner. Use one shared `<StateView>` component.

## 12. Analytics events (privacy-respecting)
`map_viewed`, `location_permission_{granted,denied}`, `search_performed{radius,category}`, `job_viewed`, `apply_started`, `apply_submitted`, `job_saved`, `job_posted`, `applicant_status_changed`, `contact_clicked{call|whatsapp}`. No exact coordinates in analytics.

## 13. Testing
- Component tests: Vitest + Testing Library. Mock network with MSW.
- E2E: Playwright on a mobile viewport (Pixel 5) for the critical flows: login → explore → apply; employer post → applicants.
- Visual/regression: Storybook + Chromatic (optional).
- Lint/format: ESLint + Prettier; CI blocks on type errors.

## 14. Native mobile app (React Native)

The Android app is a separate client with its own spec: `docs/mobile-app-specification.md`. Rules for this track:
- `apps/client` is frozen: no behaviour or appearance change (decision D5).
- The app reuses the same API, brand tokens, category slugs, i18n keys and glossary, but not web components.
- Where this document and the mobile spec differ for the app, the mobile spec wins.

## 15. Business hub UI (website first, D10 and D11; proposed)

Owner-specified behaviour (D11): after zooming in, the map shows a banner for each business in the area; clicking a banner opens a profile card with photos, address and all business information, plus any running offer or campaign; each business type has its own icon. Numbers below are starting values to tune on real data.

### 15.1 Map behaviour by zoom
| Zoom | What the user sees |
|---|---|
| Far out | Clusters with a count (same tier colours as jobs); no individual businesses |
| Medium | One pin per business, shaped and coloured by business type, with the type icon; a small dot if an offer is running |
| Close (threshold to tune, for example street level) | A banner for each business: type icon, name on one line (truncated), a short offer tag when one is active, an open or closed dot, a small verified tick |
| Crowded | If too many banners overlap, show pins for the extra ones; cap banners per screen (for example 30); the selected banner is always on top |

Rules: banners never hide each other's text; sponsored items are labelled and never remove organic ones; the layer toggles (Businesses, Offers, Jobs) and the type filter apply at every zoom.

### 15.2 Profile card (opens on banner click)
- Desktop: side panel. Mobile web: bottom sheet with three snap points.
- Content, top to bottom: photo gallery (swipe), name, type icon and label, verified badge, "Sponsored" label if paid, address, open-now status and hours, action buttons (Directions, Call, WhatsApp, Share), the running offer or campaign (title, text, dates, terms), about text, jobs from this business as a secondary list, report link.
- Distance, if shown, is computed on the user's own screen and never sent to the business.
- States: loading, offline, business removed, no photos yet (clean placeholder).

### 15.3 Business-type icons (starter list, to be approved in BIZ-001)
| Type | Icon idea (verify in the icon library) |
|---|---|
| Food and café | utensils |
| Grocery and kirana | shopping-basket |
| Fashion and clothing | shirt |
| Salon and beauty | scissors |
| Pharmacy and clinic | heart-pulse |
| Electronics and mobile | smartphone |
| Home, hardware and furniture | hammer |
| Auto and repair | wrench |
| Education and coaching | graduation-cap |
| Fitness and wellness | dumbbell |
| Large stores and showrooms | store |
| Companies and offices | building-2 |
| Other | map-pin |

Rules: one icon set; the shape or glyph differs, so colour is never the only signal; every icon has a text label in en/hi/mr; a legend and a type filter list the same labels; contrast on map tiles is checked.

### 15.4 Business owner screens (website)
Business dashboard: edit page, upload photos, create and schedule offers, see counters (totals only), manage branches for larger businesses, switch role. Large businesses add a brand with branches later (BIZ-013).

### 15.5 Standard states
Loading skeletons, an honest empty state ("No businesses here yet" with an invitation to add one), offline notice, error with retry, and a non-blocking "Sponsored" label pattern. No hardcoded counts or claims.

### 15.6 Performance and accessibility
Avoid hundreds of heavy markers: limit banners per screen, cluster far out, cache by rounded area, abort stale requests. Keyboard access to the list view and card, screen-reader names for icons and banners, text scaling in Devanagari without clipping, and the list view always available next to the map.

### 15.7 Optional 3D view (proposed; depends on BIZ-017, then BIZ-018)
- **What:** a "3D view" button that tilts the map and shows buildings as extruded blocks. 2D is always the default. Requires the map to run on MapLibre (Leaflet cannot do 3D).
- **When available:** only at high zoom (start value 15, to tune) and only if the device passes a capability check (WebGL available, not marked low-end, no reduced-motion preference). Otherwise the button is hidden and the map stays flat.
- **Controls:** a clear button to return to 2D; tilting by touch gesture is off unless the user turns 3D on; keyboard-accessible controls; the list view stays beside the map.
- **Business highlight:** the building under a business with an offer or campaign can be coloured, if the building shape can be matched to the business point; otherwise a small raised marker is used. Decide in the BIZ-018 spike.
- **Banners in 3D:** banners and pins stay readable and face the viewer; the profile card works as in 2D; clutter rules from 15.1 still apply.
- **Data:** needs vector tiles that contain building shapes. Height data may be missing in Indian cities, so test the launch neighbourhood and use a default height where needed (to verify).
- **Budget:** frame rate, memory and data use are measured on a real low-end Android phone; if they fail, the feature is dropped.
- **Legal:** tile and building-data attribution must be visible; provider terms and cost are verified in BIZ-017.
