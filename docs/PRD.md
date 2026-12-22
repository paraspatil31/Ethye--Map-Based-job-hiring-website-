# JobNearby — Product Requirements Document (PRD)

| | |
|---|---|
| **Product** | JobNearby (repo also referred to as "ethya") |
| **Version** | 0.1 draft |
| **Date** | 30 Sep 2026 (status and decisions updated 13 Dec 2026) |
| **Status** | Direction update 13 Dec 2026: the product becomes a local business hub where businesses of every size promote themselves on a map, and job hiring is a secondary feature (D7 to D11, `docs/business-hub-strategy.md`). The job platform and admin backoffice exist; an Android app prototype exists with gaps (see `progress.md` section 10.25). Business-hub features are proposed, not built. Build order: website first, then app. |

---

## Decisions locked on 1 Oct 2026

| # | Decision | Effect |
|---|---|---|
| D1 | **No paid SMS/OTP at launch.** Sign-in uses Google or email + password with email verification. Phone number is collected as a contact detail but not verified. Phone OTP is deferred until budget exists. | Replaces the earlier "phone-first" plan |
| D2 | **Employers can never see a job seeker's location** (not exact, not approximate, not distance). Seeker location is used only on the seeker's own screen to find jobs and set alerts. | The "nearby seekers" map layer and API are deleted. No employer-side seeker search by area |
| D3 | **Charges and pricing are decided later.** The product launches free. Payment features are deferred. | Monetisation and payment tickets are parked |
| D5 | **A new React Native app is built on the existing API (Android first).** The website was frozen for that track. | **Superseded for the business hub by D10:** the website is now the first focus. The Android app work already done stays; further app work waits for the website |
| D6 | **App launch rule:** the hero shows on every fresh launch; deep links (shared job links, verification and reset emails, notification taps) skip it. | Defined in `docs/mobile-app-specification.md` |
| D7 | **Positioning:** shop and business promotion (visibility, offers, campaigns on a map) is the primary product. It is for all kinds of businesses, from small shops to large companies. Job hiring is secondary. Users are attracted with jobs and local exploration, including jobs in other cities. | Vision, personas, scope and metrics change. See `docs/business-hub-strategy.md` |
| D8 | **Monetisation direction:** small paid visibility packs and festival campaigns (about ₹100 is the owner's hypothesis). Price, pack contents and whether the basic page stays free are not decided. | D3 still applies to code: no payment features until the pack is defined |
| D9 | **Map content:** one map showing only businesses that join, with location and current offer; jobs and offers are separate layers or filters. The product does not map every business. | Businesses never see user location (D2 unchanged) |
| D10 | **Build order:** website first, then the app. | Website work resumes; the freeze in D5 no longer applies to business-hub tickets |
| D11 | **Map UI:** after zooming in, the map shows a banner for each business in the area. Clicking a banner opens a profile card with images, address and all business information, plus any running offer or campaign. Each business type has its own icon. | Specified in `frontend-specification.md` section 15 |
| D12 | **Technology priorities:** add accessibility checks (axe), Dependabot with a cooldown and Swagger UI on staging only; add an optional 3D map view after a MapLibre benchmark. Redis, job queues, OpenSearch, vector tiles and routing wait; AI features wait much longer. | Tickets QA-003, OPS-005, OPS-006, BIZ-017, BIZ-018 in `feature-tickets.md` |
| D13 | **Also included in the plans:** error tracking and uptime checks, a k6 load test, business search, correction of documentation claims and cleanup of leftover files. | OPS-007, QA-004, BIZ-019, DOC-001, TECH-003 in `feature-tickets.md` |

---

## 0. Direction update (13 Dec 2026)

The product is moving from a job portal to a **local business hub**. Businesses of every size, from a tea stall to a large company, put themselves on a map with a verified page and a live offer, and can run paid campaigns such as festival offers. People find businesses, offers and jobs near them. Hiring stays on the same platform as a secondary feature. Sections 1 to 13 were written for the job-first product and are updated where the new direction changes them; unchanged parts still describe the existing job platform. Strategy and open questions: `docs/business-hub-strategy.md`. Tickets: Epic 13 in `feature-tickets.md`. Build risks and technology: `docs/website-build-risks-and-tech.md`.

## 1. Vision

A **map-first local business hub**. Businesses of every size, from small shops, cafés and salons to chains and large companies, get a verified place on the map, a profile with photos and details, and a live offer, and can run paid campaigns such as festival offers. People open the map, zoom in, and see each business as a banner with its offer, tap it for the full profile, and find jobs nearby or in other cities. Hiring is a second feature on the same platform.

**One line:** *"Put your business on the map and show today's offer. Hire people on the same app."* (Earlier line: "Naukri/LinkedIn for the neighbourhood".)

## 2. Problem

**Businesses that want to be seen (primary), mostly small**
- Small shops, cafés and salons have almost no affordable way to advertise online. Online ads need budget and skill they do not have.
- Their options are word of mouth, printed notices and social posts. Reach is small and results are not measurable.
- Festival seasons are when they most want to be seen, and there is no simple tool for it.
- Larger businesses and chains want local visibility per branch.
- Information on large map apps may be missing or out of date for small businesses (to verify in the launch area).

**Customers and job seekers**
- It is hard to find a business's exact location, hours, photos and current offer in one place.
- People looking for work near home, or in another city, have few trustworthy options.


**Employers (small shops, salons, startups) — secondary**
- Hire through word of mouth, paper notices, WhatsApp groups or paid agents, which is slow and unreliable.
- Big portals (LinkedIn, Naukri) are built for white-collar profiles, are expensive, and flood them with irrelevant applicants.
- They need workers who live **nearby** (shift reliability, low attrition), and there is no way to filter by distance today.

**Job seekers**
- Less-educated workers, students and part-timers cannot use résumé-centric portals. Many do not have a résumé or an email address.
- Vacancies near them are invisible online.
- Corporate professionals want proximity or commute filters that mainstream portals barely offer.

## 3. Goals and non-goals

### Goals (first 12 months)
0. **(D7)** Let any business get a verified map page with photos and a live offer in minutes, and prove that businesses keep offers updated and customers use them. Prove that a small paid pack (D8) is something businesses will pay for and pay for again.
1. Make "jobs near me on a map" the fastest way for a local seeker to find work.
2. Let a small business post a job and receive a first applicant the same day (in launch areas).
3. Serve two audiences in one product without confusing either: **Local & Quick jobs** and **Professional jobs**.
4. Build trust: verified businesses, reporting, no fake or scam listings.

### Non-goals (for now)
- Full ATS, assessments, video interviews.
- Payroll, background checks, gig payments/escrow.
- Native apps at launch were out of scope (a mobile-first PWA shipped first). A React Native Android app is now planned, see D5 and MOB-001.
- Résumé parsing and AI matching (later phase).
- Mapping every business in an area (D9): only businesses that join appear.
- Payment features before the pack is defined (D3, D8); a manual UPI pilot comes first.
- Not now (technology): Redis and job queues, OpenSearch, vector tiles, self-hosted routing, AI search and recommendations.

## 4. Target users and personas

| Persona | Who | Needs | Constraints |
|---|---|---|---|
| **Ravi — Local seeker** | 19–35, 8th–12th pass, looking for retail/salon/delivery/helper work | See jobs on a map, call/WhatsApp employer, know the salary up front | Low-end Android, patchy data, prefers Hindi/Marathi, no résumé, may not use email |
| **Neha — Student / part-timer** | College student | Part-time, shift-based jobs near campus or home | Time-limited, wants flexible hours |
| **Amit — Shop owner** | Runs a retail shop or salon | Post a job fast, get nearby applicants, contact them directly | Not tech-savvy, mobile only, hates forms |
| **Priya — Startup founder / HR** | Small startup | Hire skilled people, manage applicants with stages | Wants a light pipeline, not a heavy ATS |
| **Karan — Corporate professional** | 2–10 yrs experience | Skilled roles near a preferred location or remote, better search | Expects LinkedIn/Naukri-grade profile and filters |
| **Meera — Business owner (advertiser)** | Runs a shop, café, salon, chain or company, any size | Be seen on the map, show photos and today's offer, run a festival campaign, see simple results | Small budget (for small shops), phone or laptop, little time |
| **Sanjay — Local customer** | Lives or works nearby | See what is around, what is open, and what is on offer, with photos | Wants fresh, trustworthy information |

## 5. Product principles
1. **Map first.** The map is the home screen, not a side feature.
2. **Free, simple sign-in.** Google sign-in or email + password at launch (no paid SMS). Phone number is a contact detail; OTP verification comes later when budget allows.
3. **Zero-résumé friendly.** A profile can be built from taps (skills, experience, availability, expected pay).
4. **Vernacular.** English, Hindi, Marathi at launch (i18n from day one).
5. **Speed to post, speed to apply.** Post ≤ 2 min; apply ≤ 2 taps once logged in.
6. **Trust by default.** Verification badges, reporting, no phone-number scraping.
7. **Seeker location is private.** Employers never see where a seeker is or lives. Only the seeker's own screen uses their location.
8. **Honest visibility (D7).** Offers carry real dates; paid placements are labelled "Sponsored"; counts shown to businesses are real totals; businesses never see who viewed them or where they were.

## 6. Current state (from code analysis, 30 Sep 2026, historical; see `progress.md` for today's status)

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

### Release 1B — Business hub, website first (proposed, after the BIZ-000 pilot)
- Business types (separate from job categories) with one icon per type; business page v2 with photo gallery, address, hours, contacts and one current offer.
- Map behaviour (D11): clusters when zoomed out, type-icon pins at medium zoom, banners at high zoom, and a profile card on click that includes any offer or campaign.
- Map layers: Businesses, Offers, Jobs, with a "Sponsored" label.
- QR codes and short links for the counter, with link previews that work in WhatsApp; counters (views, calls, direction taps, WhatsApp taps, QR scans) as totals only.
- Offer and sponsored-content moderation in the admin backoffice.
- Paid packs and festival campaigns: first with manual UPI recording, then a gateway (D8; price and contents to be decided).
- Brands with several branches for larger businesses.
- Cross-city job browsing later, limited to verified employers.
- The Android app follows after the website (D10).
- Optional 3D map view (tilted view with extruded buildings), only after the map benchmark chooses MapLibre and shows it works on a low-end phone (BIZ-017, BIZ-018).
- Business search by name and type (BIZ-019).
Details: Epic 13 in `feature-tickets.md`.

### Release 2 — Trust and growth
- Business verification (GST/Udyam/shop photo, manual review), "Verified" badge.
- Reporting/moderation, admin panel.
- Push / WhatsApp / SMS notifications for new jobs nearby and application updates.
- Free search traffic: public server-rendered job pages with Google for Jobs data, sitemap, and city/category landing pages (only for real, current jobs). See Epic 11 in `feature-tickets.md` (not yet written).
- Employer dashboard analytics (views, applies).
- Pricing and paid features: **to be decided later** (decision D3). Launch is free.

### Release 3 — Professional and scale
- Rich profiles, résumé builder/upload and parsing, skill matching, recommended jobs.
- Company pages, multi-recruiter teams.
- Commute-time search, saved searches.
- Native app: React Native, Android first, started earlier than planned (D5, MOB-001). iOS and store growth follow later.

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
| FR-16 | A business creates a verified page with photos, location, hours, contacts and a current offer | R1B |
| FR-17 | Map shows business banners when zoomed in, type icons, and a profile card on click | R1B |
| FR-18 | Map layers for Businesses, Offers and Jobs with labelled sponsored placements | R1B |
| FR-19 | Counters shown to businesses as totals only; no person or location detail | R1B |
| FR-20 | Paid visibility packs and festival campaigns (price to be decided) | R1B/R2 |
| FR-21 | Moderation of offers, images and sponsored content | R1B |
| FR-22 | A brand can have several branches (larger businesses) | R2 |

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
| Business hub (proposed) | Businesses with a page and an offer updated in the last 7 days | To be agreed in BIZ-000 |
| Business hub (proposed) | Businesses that pay for a pack, and share that pay again | To be agreed in BIZ-000 |
| Business hub (proposed) | Weekly returning customers per neighbourhood | To be agreed in BIZ-000 |

## 11. Monetisation (DEFERRED — decide later)

> Decisions D3 and D8: launch free; no payment features are built yet. The owner's direction is small paid visibility packs and festival campaigns (about ₹100 is a hypothesis; price, contents and free-versus-paid basic page are undecided). A manual UPI pilot comes before any gateway. Ideas below are still only ideas.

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
| The map is thin at first because only joined businesses appear | One neighbourhood and one business type first; sign up businesses by hand; define "enough" in BIZ-000 |
| Users have no weekly reason to return (jobs are a one-time visit) | Offers and "open now" up front; QR codes at counters |
| Banners clutter the map when many businesses are close together | Zoom thresholds, banner limits, collision handling, fall back to icons (section 15 of the frontend spec) |
| ₹100 packs may not cover payment fees, GST and support | Manual UPI pilot first; accountant review (to verify) |
| Fake offers, fake businesses, misleading discounts, brand impersonation | Verified addresses, offer and image moderation, reports, admin tools |
| Advertising, consumer and privacy rules | Counters are totals only; labels on paid content; legal review before charging |
| Focus split across businesses, seekers and customers | One phase at a time; fall back to the job-first product if the pilot fails |

## 13. Open questions
1. Launch city / first neighbourhoods?
2. ~~SMS OTP budget~~ **Resolved (D1):** no paid SMS at launch; revisit OTP when there is budget.
3. ~~Should employers see seekers on the map?~~ **Resolved (D2):** No.
4. ~~Free vs paid at launch?~~ **Deferred (D3):** discuss charges later.
5. Do we allow calling directly, or route via in-app chat/WhatsApp first?
6. Keep MongoDB, or migrate? (Recommendation in `technical-architecture.md`: keep MongoDB.)
7. **(D7 to D11)** Which business type and neighbourhood first?
8. What does the first pack include, how long does it last, what does it cost, and is the basic page free?
9. What is the new product name?
10. What are the pilot targets and budget (BIZ-000)?
11. Which advertising and privacy rules apply to business analytics (to be discussed), and who advises on law and accounting?
12. How do larger businesses with several branches get verified?