# Business Hub Direction (Modified Idea)

Status: owner direction recorded on 13 Dec 2026. Decisions D7 to D11 are the owner's. Items marked **proposed** are recommendations that need an owner decision. Items marked **to verify** have not been checked.

## 1. The idea in one paragraph
A local hub where **businesses of every size, from small shops to large companies, promote themselves on a map**. A business gets a verified page with photos, address and details, shows its current offer, and can run paid campaigns such as festival offers. People open the map, zoom in, see a banner for each business, tap it to open a profile card, and also find jobs nearby or in other cities. Hiring is a secondary feature on the same platform. Build order: **website first, then the app**.

## 2. What changed
| | Before | Now |
|---|---|---|
| Primary product | Map-first job platform | Local business hub on a map |
| Hiring | Main feature | Secondary feature |
| Target | Employers who hire | Businesses of every size that want to be seen |
| Map content | Jobs | Businesses that join, with offers; jobs as a layer |
| Money | Deferred (D3) | Small paid visibility packs and festival campaigns (price open) |
| Build order | Website frozen, app in progress | Website first (D10), app after |

## 3. Owner decisions (recorded)
- **D7** Positioning: promotion is primary, jobs secondary, all business sizes.
- **D8** Monetisation direction: small paid packs and festival campaigns; about ₹100 is a hypothesis; price, contents and free basic page undecided. D3 still blocks payment code.
- **D9** One map, only businesses that join, offers and jobs as layers or filters.
- **D10** Website first, then the app. The website freeze (D5) no longer applies to business-hub tickets.
- **D11** Map UI: banners per business when zoomed in; click opens a profile card with photos, address, info and any offer or campaign; one icon per business type.
- Privacy: businesses never see user location (D2). Further advertising and analytics rules are to be discussed later.
- Rollout is step by step.

## 4. How it works
| Piece | What it is |
|---|---|
| Business page | Photos, address, hours, contacts, about, verified badge, current offer or campaign |
| Offers | Title, text, start and end dates, optional image, moderation |
| Campaigns | Paid pack for a period: highlighted pin, banner, results report |
| Map | Clusters far out, type-icon pins at medium zoom, banners when zoomed in |
| Profile card | Opens on banner click; photos, address, all info, offer or campaign, jobs from this business |
| QR code | Counter code that opens the business page, with a link preview that works in WhatsApp |
| Counters | Views, calls, directions, WhatsApp taps, QR scans as totals |
| Brands | Larger businesses with several branches (later) |
| 3D view (optional) | A tilted map with extruded buildings, only after the map benchmark and only at high zoom, with a flat 2D fallback |
| Hiring | Existing job tools; cross-city browsing later |

## 5. What exists and what does not
Reusable, verified in the code on 13 Dec 2026: the map and clustering on the website, business profiles (photos as strings, free-text hours, verification), notifications, the admin backoffice with TOTP and moderation, abuse protection, three languages, the website PWA, account deletion and export, the OpenAPI contract (79 public and 19 admin operations), operations scripts and runbooks. The Android app is a prototype with gaps (no real map, no push, no native Google sign-in).
Not built: business types and icons, business page v2, offers, banner map UI, profile card, layers, QR, counters, image pipeline, campaigns, payments, offer moderation, multi-branch brands.

## 6. Impacts
1. **Website work resumes.** The freeze in D5 is replaced by D10 for BIZ tickets. The Android app waits.
2. **Name:** "JobNearby" points at jobs; a name decision is needed (BIZ-015).
3. **D3** stays in force for code until the pack is defined.
4. **Milestones:** M3 was job-based; M6 (business hub web beta) is proposed.
5. **Parked tickets** (marked, not deleted): JOB-008, PAY-001, NOTIF-003, AUTH-007, APP-006, MAP-009, MAP-010, SEEK-005, MOB-013.

## 7. Phased plan (proposed)
| Phase | Scope | Proof |
|---|---|---|
| 0 Pilot (BIZ-000) | About 30 businesses in one neighbourhood, set up by hand using the existing pages, QR links, one festival offer, manual UPI payment of a small pack | Targets agreed first: businesses accept, update offers weekly, customers return, some pay and pay again |
| 1 Website core | BIZ-001 to BIZ-010 | Map shows banners, cards and offers for one neighbourhood |
| 2 Growth | Campaign packs, gateway, branches, more business types, second neighbourhood | Repeat payments |
| 3 Expansion | Cross-city jobs, app screens | Revenue and sponsored results |
If the pilot fails its targets, the fallback is the built job-first product.

## 8. Open questions
1. Which business type and neighbourhood first?
2. What does the first pack include, for how long, at what price, and is the basic page free?
3. What is the new name?
4. What are the pilot targets, budget, and who visits businesses?
5. Which advertising and privacy rules apply, and who advises on law and accounting?
6. How are larger businesses and branches verified?
7. Should the parked tickets be deleted instead of parked?

## 9. Not verified
Map-app coverage of small businesses in the launch area; competitor offers and prices; payment gateway fees, GST and invoice rules for small packs; how many businesses would pay; running costs; how many businesses make a neighbourhood map feel useful.

## 10. Owner technology priorities (13 Dec 2026, D12)
Add: axe accessibility checks, Dependabot with a cooldown, Swagger UI on staging only, the map benchmark (BIZ-017), an optional 3D view (BIZ-018), error tracking and uptime checks (OPS-007), a k6 load test (QA-004), business search (BIZ-019), claim fixes (DOC-001) and leftover cleanup (TECH-003). Later: Redis, BullMQ, OpenSearch, vector tiles, routing. Much later: AI features.
