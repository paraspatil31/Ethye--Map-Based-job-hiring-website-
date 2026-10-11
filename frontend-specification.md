# JobNearby — Frontend Specification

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
- PWA: manifest, service worker (Workbox) caching app shell + recent job results + map tiles (respect tile provider terms), install prompt after 2nd visit, web push in R2.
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
