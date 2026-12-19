# Website Build: Technology and Potential Issues Until Deployment

Scope: the website business hub (Epic 13, website first). Technology names are recommendations. Prices, limits and terms **to verify** against current official sources before deciding.

## 1. Technology

### Keep (already in the project)
React 19, Vite, TypeScript, Tailwind v4, Radix-based components, Leaflet with clustering, TanStack Query, react-i18next, lucide icons; Express 5, Zod, pino; MongoDB with `2dsphere` indexes; the OpenAPI spec, generated clients and contract tests; Playwright and CI; Cloudflare Turnstile. No new framework is needed.

### Add or decide
| Need | Recommendation | Notes |
|---|---|---|
| Map rendering | Start with Leaflet, a banner cap and clustering; move to MapLibre (WebGL) if low-end phones fail the measurement | Decide from measurements |
| Map tiles | A hosted or self-hosted provider before launch | Public OpenStreetMap tiles are not meant for heavy production use (to verify) |
| Business-type icons | One icon set (lucide) with labels | Shape, not only colour |
| Image processing | `sharp` on the server: resize, modern formats, remove location metadata | Package approval rules apply |
| Image storage and delivery | S3-compatible object storage (S3 Mumbai or R2) behind a CDN | Cost and egress to verify |
| QR codes | A small QR library on the server | Links resolve only to our own pages |
| Link previews in WhatsApp | A small Express route that injects title, image and description tags into the page | The single-page app alone cannot do this |
| Search | MongoDB text index at first; Atlas Search or Meilisearch only if needed | BIZ-019; measure first; Hindi and Marathi behaviour to verify |
| Offer expiry | Filter by end time at query time, plus a cleanup job | Avoid relying on a scheduler for correctness |
| Caching | Short HTTP and CDN caching for map responses keyed by rounded area and zoom | Redis only when running several instances |
| Payments (later) | Manual UPI first; a gateway such as Razorpay, Cashfree or PayU later | Fees, onboarding and settlement time to verify |
| Email | Brevo or Resend with SPF, DKIM, DMARC | Free-tier limits to verify |
| Monitoring | Sentry with privacy scrubbing, uptime checks on readiness | OPS-007 |
| Hosting | Static site on a CDN host; API in a container (PaaS or AWS Mumbai); MongoDB Atlas in Mumbai; Cloudflare for DNS and WAF | Budget needs owner approval |
| Load testing | k6 against staging only | QA-004 |
| Accessibility checks | `@axe-core/playwright` in the existing Playwright tests | QA-003 |
| Dependency updates | Dependabot with a cooldown, `pnpm audit` report-only | OPS-005; PRs reviewed, never auto-merged |
| API docs UI | Swagger UI on staging only | OPS-006; never in production |
| 3D view | MapLibre fill-extrusion buildings, pitch, flat 2D fallback | BIZ-017 then BIZ-018; test on a real low-end phone; building height data may be missing in Indian cities (to verify) |

Not needed now (later): Next.js or another framework, microservices, Kubernetes, Redis, BullMQ, OpenSearch, vector tiles, self-hosted routing, a separate search engine. AI features wait much longer.

## 2. Potential issues, by stage

### Product and planning
- **Undefined pack and price.** Without a written pack (contents, duration, price) you cannot build billing or measure willingness to pay. Fix: BIZ-000.
- **Thin map at the start.** Only joined businesses appear, so the map looks empty. Fix: one neighbourhood, one business type, sign up by hand.
- **No weekly reason for users to return.** Fix: offers, open-now, QR codes at counters.
- **Scope creep.** Businesses of every size at once is too broad. Fix: one phase at a time.
- **Name.** "JobNearby" says jobs.

### Data and backend
- **Businesses of different sizes.** Chains need a brand with many branches and several users; the current model is one business per owner.
- **Duplicates and claiming.** Several people may add the same shop; define a claim and verification flow.
- **Images.** Storage cost, abuse, inappropriate images, and location data hidden in photos. Fix: validate, resize, strip metadata, moderate.
- **Counters.** Bots inflate views; storing identity to prevent that would break the privacy rule. Fix: dedupe without storing identity, rate limits, totals only.
- **Offers and time zones.** Expiry, start dates and "today" must use IST.
- **Map query performance.** Geo queries with type, offer and open-now filters need tested compound indexes; payloads must stay small and capped.
- **Changing the existing business model** needs a safe migration and the spec-first contract process.
- **Moderation workload** grows with businesses, offers and images.

### Frontend and map
- **Banner clutter.** Many businesses close together overlap. Fix: zoom thresholds, a banner cap, collision handling, fall back to icons.
- **Marker performance on low-end phones.** Many DOM markers are slow. Measure; switch to WebGL if needed.
- **Small screens.** Banner text, the profile card and the sheet compete for space at 360 px; Hindi and Marathi text is longer.
- **Icon meaning.** Icons must be clear without colour and have labels in three languages.
- **Slow networks.** Photo galleries must load lazily with small formats.
- **Stale cached app after a deploy.** The website is a PWA, so users can keep an old build; the update prompt must be tested with every release.
- **Link previews.** Shared pages look blank in WhatsApp unless the server supplies the tags.
- **Tile limits.** A tile provider decision is needed before real traffic.
- **Accessibility.** Keyboard and screen-reader access for banners and the card; always a list view next to the map.

### Security, privacy and legal
- **Fake businesses and offers, brand impersonation.** Verification, reports, offer moderation.
- **Advertising and consumer rules, prohibited categories.** Need legal review (to verify).
- **Payments, GST, invoices, refunds.** Need an accountant before charging.
- **Data protection.** Business owner data and any customer data follow the existing privacy rules; counters carry no personal data.
- **Image and logo rights.** Terms for uploads and a takedown route.

### Deployment
- **Domains, cookies and CORS** across the website, API and admin app need one agreed scheme; the existing docs disagree on the domain.
- **Environments and secrets.** Separate staging and production; no secrets in code; production never uses seed data or dev hooks.
- **Database.** Backups with a tested restore, correct IP access list, indexes created through a reviewed process.
- **Email deliverability.** SPF, DKIM and DMARC before verification emails matter.
- **Costs.** Image bandwidth and database tier can surprise; set budget alerts.
- **Free-tier limits** (sleeping servers, request caps) can break a launch.
- **Rate limits behind a proxy** must use the real client address.
- **Legal pages** (privacy policy, terms, grievance contact) before public launch.
- **Rollback** path for a bad deploy, and alerts that reach a person.

### Process
- **Documentation drift.** Several docs already disagree (domains, test counts, endpoint counts). Keep one source per fact.
- **Agent-written "decisions".** Confirm that decisions recorded as the owner's really are.
- **Website regressions.** The existing unit and E2E suites must stay green while the map and business pages change.

## 3. Suggested order to deployment
1. BIZ-000 decisions and a manual pilot.
2. Business types, icons and the business page.
3. Offers, the business map API and the map UI.
4. Images, QR and share previews, counters.
5. Business dashboard and moderation.
6. Environments, deployment, backups, monitoring and a load test on staging.
7. Legal pages, then a small public beta in one neighbourhood.
8. Campaign packs and payments only after the pilot shows demand.

## 4. Repo findings that affect the build (verified by inspecting the code, 13 Dec 2026)
- **Business model is thin for this idea:** free-text `category`, `photos` as strings, free-text `openingHours`. Needs the changes in `technical-architecture.md` section 13.7.
- **Leftover files:** `@replit/*` plugins in the website Vite config, an unrouted `Users.tsx` page, `packages/db` with two older models, `artifacts/mockup-sandbox`, `attached_assets` (still referenced by an alias). Clean up after checking usage.
- **Tests:** the website has a single unit-test file and the admin app has none. The map and profile-card work needs new tests and Playwright coverage.
- **Domain:** `ethye.com` and `jobnearby.app` both appear in code. Pick one before DNS, cookies, CORS, deep links and email links are set up.
- **Freeze guard:** the website freeze check only applies to branches starting with `mob-` or when `CHECK_WEBSITE_FREEZE=true`, so business-hub branches (for example `biz-*`) are not blocked. Keep that naming.
- **Mobile build risk:** React 19.1.0 with React Native 0.76.7 on Expo SDK 52 needs checking before any release build.

## 5. 3D view risks
- Leaflet cannot do 3D, so it depends on moving the map to MapLibre.
- Extruded buildings and tilted views cost graphics power, memory, data and battery on cheap phones.
- Building shapes and heights may be incomplete in the launch neighbourhood.
- The tilt gesture can confuse some users and is hard with screen readers, so there must be a clear 2D button.
- Tile and building-data terms and attribution must be checked.
Decision rule: keep 2D as the default and drop 3D if the low-end phone test fails.

## 6. Cleanup and claim fixes
- TECH-003 lists leftover files to review before removal (website Vite plugins, an unrouted page, old models, prompt dumps).
- DOC-001: the docs no longer claim Helmet, express-rate-limit or mongo-sanitize; the code has hand-written equivalents.
- SEC-007 (proposed): the content security policy in `apps/client/index.html` is permissive and should be replaced.
