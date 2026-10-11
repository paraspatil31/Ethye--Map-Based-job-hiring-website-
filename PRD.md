# JobNearby — Product Requirements Document (PRD)

| | |
|---|---|
| **Product** | JobNearby (repo also referred to as "ethya") |
| **Version** | 0.1 draft |
| **Date** | 30 Sep 2026 |
| **Status** | Prototype exists (map + auth + job posting). Core hiring loop (apply → shortlist → hire) is NOT yet real. See `progress.md`. |

---

## Decisions locked on 1 Oct 2026

| # | Decision | Effect |
|---|---|---|
| D1 | **No paid SMS/OTP at launch.** Sign-in uses Google or email + password with email verification. Phone number is collected as a contact detail but not verified. Phone OTP is deferred until budget exists. | Replaces the earlier "phone-first" plan |
| D2 | **Employers can never see a job seeker's location** (not exact, not approximate, not distance). Seeker location is used only on the seeker's own screen to find jobs and set alerts. | The "nearby seekers" map layer and API are deleted. No employer-side seeker search by area |
| D3 | **Charges and pricing are decided later.** The product launches free. Payment features are deferred. | Monetisation and payment tickets are parked |

---

## 1. Vision

A **map-first job platform for local hiring**. Anyone can open the map, see jobs within walking or commuting distance, and apply in a few taps. Shop owners, salons, cafés, small businesses and startups can post a vacancy in under 2 minutes and reach nearby people, without paying an agency or learning a complex portal.

**One line:** *"Naukri/LinkedIn for the neighbourhood: find work near you, hire people near you."*

## 2. Problem

**Employers (small shops, salons, startups)**
- Hire through word of mouth, paper notices, WhatsApp groups or paid agents, which is slow and unreliable.
- Big portals (LinkedIn, Naukri) are built for white-collar profiles, are expensive, and flood them with irrelevant applicants.
- They need workers who live **nearby** (shift reliability, low attrition), and there is no way to filter by distance today.

**Job seekers**
- Less-educated workers, students and part-timers cannot use résumé-centric portals. Many do not have a résumé or an email address.
- Vacancies near them are invisible online.
- Corporate professionals want proximity or commute filters that mainstream portals barely offer.

## 3. Goals and non-goals

### Goals (first 12 months)
1. Make "jobs near me on a map" the fastest way for a local seeker to find work.
2. Let a small business post a job and receive a first applicant the same day (in launch areas).
3. Serve two audiences in one product without confusing either: **Local & Quick jobs** and **Professional jobs**.
4. Build trust: verified businesses, reporting, no fake or scam listings.

### Non-goals (for now)
- Full ATS, assessments, video interviews.
- Payroll, background checks, gig payments/escrow.
- Native apps (start with a mobile-first PWA).
- Résumé parsing and AI matching (later phase).

## 4. Target users and personas

| Persona | Who | Needs | Constraints |
|---|---|---|---|
| **Ravi — Local seeker** | 19–35, 8th–12th pass, looking for retail/salon/delivery/helper work | See jobs on a map, call/WhatsApp employer, know the salary up front | Low-end Android, patchy data, prefers Hindi/Marathi, no résumé, may not use email |
| **Neha — Student / part-timer** | College student | Part-time, shift-based jobs near campus or home | Time-limited, wants flexible hours |
| **Amit — Shop owner** | Runs a retail shop or salon | Post a job fast, get nearby applicants, contact them directly | Not tech-savvy, mobile only, hates forms |
| **Priya — Startup founder / HR** | Small startup | Hire skilled people, manage applicants with stages | Wants a light pipeline, not a heavy ATS |
| **Karan — Corporate professional** | 2–10 yrs experience | Skilled roles near a preferred location or remote, better search | Expects LinkedIn/Naukri-grade profile and filters |

## 5. Product principles
1. **Map first.** The map is the home screen, not a side feature.
2. **Free, simple sign-in.** Google sign-in or email + password at launch (no paid SMS). Phone number is a contact detail; OTP verification comes later when budget allows.
3. **Zero-résumé friendly.** A profile can be built from taps (skills, experience, availability, expected pay).
4. **Vernacular.** English, Hindi, Marathi at launch (i18n from day one).
5. **Speed to post, speed to apply.** Post ≤ 2 min; apply ≤ 2 taps once logged in.
6. **Trust by default.** Verification badges, reporting, no phone-number scraping.
7. **Seeker location is private.** Employers never see where a seeker is or lives. Only the seeker's own screen uses their location.

## 6. Current state (from code analysis)

Implemented (prototype level):
- Landing page with live map preview; full-screen **Map Explorer** (Leaflet + OpenStreetMap, GPS location, radius filter, job pins, category legend; a "nearby seekers" layer for recruiters also exists and **will be removed** per decision D2).
- Email + password registration/login with two roles: `seeker`, `recruiter`.
- Recruiter can create jobs (with lat/lng → GeoJSON) and toggle active state.
- Geo query (`$geoNear`) for nearby jobs (a nearby-seekers query also exists and will be deleted, decision D2).
- SSE-based notification channel (in-memory, unauthenticated).
- Seeker profile page (loads/saves profile via `/api/users/:id`).

Not implemented or only mocked (UI shows fake data): applications, saved jobs, applicants list, job views/analytics, alerts, status timeline. Details in `progress.md`.

## 7. Scope by release

### Release 0 — Stabilise and secure (must precede any public launch)
Fix critical security holes, remove committed secrets, consolidate duplicate backend code, remove mock data. (Tickets **SEC-**, **TECH-**)

### Release 1 — MVP: "Post, find, apply, contact"
- Google sign-in + email/password with email verification (no paid SMS); phone number captured as an unverified contact detail; role selection.
- Job taxonomy for local work (retail, salon, restaurant, delivery, security, housekeeping, warehouse, construction helper, tutor, tele-calling, admin, etc.) + Professional category.
- Simplified job posting (title, category, pay, shift/type, location pin, contact preference).
- Map + list search with radius (km), category, job type, pay filters.
- **Real** apply flow (Application model), employer applicants list, status changes (New → Shortlisted → Contacted → Hired / Rejected).
- Click-to-call / WhatsApp for jobs where the employer allows it.
- Saved jobs, job alerts by area and category.
- Basic seeker profile (no résumé required); optional résumé upload.
- English + Hindi + Marathi.

### Release 2 — Trust and growth
- Business verification (GST/Udyam/shop photo, manual review), "Verified" badge.
- Reporting/moderation, admin panel.
- Push / WhatsApp / SMS notifications for new jobs nearby and application updates.
- Free search traffic: public server-rendered job pages with Google for Jobs data, sitemap, and city/category landing pages (only for real, current jobs). See Epic 11 in `feature-tickets.md`.
- Employer dashboard analytics (views, applies).
- Pricing and paid features: **to be decided later** (decision D3). Launch is free.

### Release 3 — Professional and scale
- Rich profiles, résumé builder/upload and parsing, skill matching, recommended jobs.
- Company pages, multi-recruiter teams.
- Commute-time search, saved searches.
- Native app wrappers.

## 8. Functional requirements (summary)

| ID | Requirement | Release |
|---|---|---|
| FR-1 | Users sign up/login with Google or email + password (verified email); phone number stored as contact detail | R1 |
| FR-2 | Three roles: Seeker, Employer, Admin | R1 |
| FR-3 | Employer creates/edits/pauses/closes jobs with map pin | R1 |
| FR-4 | Seeker searches jobs by map area, radius, category, type, pay | R1 |
| FR-5 | Seeker applies to a job; duplicates prevented; status tracked | R1 |
| FR-6 | Employer views applicants per job and moves them through stages | R1 |
| FR-7 | Seeker saves jobs and sets alerts | R1 |
| FR-8 | Notifications (in-app first; push/SMS/WhatsApp later) | R1/R2 |
| FR-9 | Contact via call/WhatsApp with privacy controls | R1 |
| FR-10 | Multi-language UI (en/hi/mr) | R1 |
| FR-11 | Business verification and job moderation | R2 |
| FR-12 | Reporting and blocking | R2 |
| FR-13 | Analytics for employers | R2 |
| FR-14 | Résumé upload/parsing, recommendations | R3 |
| FR-15 | Seeker location is never exposed to employers or other users in any API or UI | R0/R1 |

## 9. Non-functional requirements
- **Performance:** map first paint < 3 s on 4G mid-range Android; nearby query p95 < 400 ms at 100k jobs.
- **Availability:** 99.5% at launch.
- **Accessibility:** WCAG 2.1 AA basics, large tap targets (≥ 44 px), icon + text labels for low-literacy users.
- **Low bandwidth:** bundle budget < 250 KB gz for first route; map tiles cached.
- **Privacy:** compliance with India's DPDP Act 2023 (consent, purpose limitation, deletion on request). See `security-and-access.md`.
- **Localisation:** INR, km, Indian phone formats, IST dates.

## 10. Success metrics

| Area | Metric | Target (6 months post-launch, launch city) |
|---|---|---|
| Supply | Active employers posting/month | 500 |
| Demand | Seekers with completed profile | 10,000 |
| Liquidity | Jobs with ≥ 1 application in 48 h | ≥ 60% |
| Conversion | Map view → apply | ≥ 8% |
| Speed | Median time to first applicant | < 24 h |
| Quality | Reported/fake listings | < 1% |
| Retention | 30-day seeker return rate | ≥ 30% |

## 11. Monetisation (DEFERRED — decide later)

> Decision D3: launch free; no payment features are built yet. The list below is only a set of ideas to revisit.

1. Free posting for first N jobs (acquire supply).
2. Paid "Urgent / Featured" placement on the map.
3. Employer subscription for unlimited posts, applicant contact export, verified badge.
4. Paid access to nearby candidate search (Professional tier).
5. Not charging seekers.

## 12. Risks

| Risk | Mitigation |
|---|---|
| Chicken-and-egg (no jobs → no seekers) | Launch hyperlocal (one city/area), seed via field team and shop-to-shop onboarding |
| Fake/scam jobs, especially advance-fee frauds | Verification, reporting, keyword rules, manual review of first post |
| Low digital literacy | Icons, vernacular, voice/WhatsApp assist, agent-assisted posting |
| Privacy of seeker location and phone | Seeker location is never shown to employers; phone/contact shared only when the seeker applies |
| Fake or spam accounts (no OTP) | Google sign-in, email verification, CAPTCHA (Cloudflare Turnstile), rate limits, per-account caps, reporting, manual review of first job post |
| Map costs at scale | OpenStreetMap tiles + own/paid tile provider; cache; avoid Google Maps until revenue |
| Geocoding limits (Nominatim public usage policy) | Move to a paid/self-hosted geocoder before launch |

## 13. Open questions
1. Launch city / first neighbourhoods?
2. ~~SMS OTP budget~~ **Resolved (D1):** no paid SMS at launch; revisit OTP when there is budget.
3. ~~Should employers see seekers on the map?~~ **Resolved (D2):** No.
4. ~~Free vs paid at launch?~~ **Deferred (D3):** discuss charges later.
5. Do we allow calling directly, or route via in-app chat/WhatsApp first?
6. Keep MongoDB, or migrate? (Recommendation in `technical-architecture.md`: keep MongoDB.)