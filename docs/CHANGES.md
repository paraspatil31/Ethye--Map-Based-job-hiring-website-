# Docs update: what changed (13 Dec 2026)

This file is a note for you. It is not meant to go into the repo.

Method: the project zip was unpacked and the docs were compared with the code (files, dependencies, scripts, specs). Nothing was run, so test results are not verified.

## Layout
- `README.md` goes in the repo root. In the zip it was inside `docs/`, and its `docs/...` links only work from the root.
- Everything else stays in `docs/`.

## Removed (4 files, still in git history)
| File | Why |
|---|---|
| `docs/mob-001-preflight.md` | One-off evidence record; says the brand yellow is `#F59E0B` (it is about `#FAC114`); lists decisions the agent wrote as "confirmed" |
| `docs/admin-001-preflight.md` | One-off record; uses the domain `jobnearby.app` while the server uses `ethye.com` |
| `docs/ops-002-preflight.md` | One-off record; budget, domains, on-call and recovery targets look agent-written, not yours |
| `docs/ops-003-preflight.md` | One-off record; wrong endpoint counts (44 and 18 instead of 79 and 19) and a wrong résumé enum |

## Restored
- `docs/security-audit-SEC-006.md` was referenced by several docs but missing from the zip. It is copied back from your earlier upload.

## Kept and corrected
- `docs/progress.md`: stage line and snapshot rows corrected; mobile tickets MOB-001, 005, 007, 008, 009, 011 downgraded to match the code; new section 10.25 lists what was confirmed and what was contradicted; open questions 20 and 21 added. The old session log and manifest are untouched (historical).
- `README.md`: test counts removed, Node version, mobile marked as a prototype.
- `docs/agent.md`: Node version, ports, removed pre-flight reference, two new source-of-truth rows.
- `docs/feature-tickets.md`, `docs/PRD.md`, `docs/mobile-app-specification.md`, `docs/MOB-001-react-native-app-plan.md` (marked paused): corrected status statements.

## Added for the business hub (from the earlier discussion)
- `docs/business-hub-strategy.md`, `docs/website-build-risks-and-tech.md`.
- New sections in `PRD.md`, `feature-tickets.md` (Epic 13), `frontend-specification.md` (section 15), `technical-architecture.md` (section 13), `security-and-access.md` (section 10), `agent.md` (section 16), `progress.md` (decisions D7 to D11).
- Parked (not deleted) tickets are marked `[PARKED]` in `feature-tickets.md`.

## Untouched
`docs/agent-safety.md`, `docs/api.md`, `docs/api-changelog.md`, `docs/runbooks/*`, `apps/client/src/i18n/glossary.md`, `apps/mobile/README.md`.

## Still open (not fixed, need you or a code change)
1. The mobile app has no real map, push, native Google sign-in, résumé picker or network detection. `apps/mobile/README.md` still describes it as built.
2. Domain: `ethye.com` or `jobnearby.app`.
3. The freeze check script and the mobile README still say the website is frozen. The script only blocks branches named `mob-*`, so use `biz-*` names for business-hub work.
4. Possible leftover files to review: `artifacts/mockup-sandbox`, `attached_assets`, `packages/db`, `.agents`, `scripts/src/hello.ts`, `scripts/post-merge.js`, `apps/client/src/pages/Users.tsx`, `@replit/*` plugins.
5. `progress.md` is about 135 KB. Consider moving the session log and manifest to a separate history file.

## Update 2: technology priorities and 3D view (13 Dec 2026)
Added to the docs (documentation only, no code changed):
- **New tickets:** BIZ-017 (map benchmark, tile provider, Leaflet-or-MapLibre decision), BIZ-018 (optional 3D map view, only if BIZ-017 passes), QA-003 (axe accessibility checks), OPS-005 (Dependabot with a cooldown), OPS-006 (Swagger UI on staging only).
- **Decision D12** in `PRD.md` and `progress.md`.
- **Later list** in `feature-tickets.md`: Redis, BullMQ, OpenSearch, vector tiles, routing, heatmaps, business push, reviews; AI features much later.
- **3D view spec:** `frontend-specification.md` section 15.7, `technical-architecture.md` section 13.8, risks in `docs/website-build-risks-and-tech.md` section 5.
- **Rules:** `agent.md` section 16 and `security-and-access.md` section 10 (Swagger UI never in production, Dependabot PRs never auto-merged).
- **Fixed:** the wrong claim that the Android app already uses MapLibre (it does not).
- **Added afterwards (see Update 3):** the five items below were first left out and are now included.

## Update 3: remaining items included (13 Dec 2026)
- **New tickets:** OPS-007 (error tracking and uptime checks), QA-004 (k6 load test on staging), BIZ-019 (business search), TECH-003 (leftover-file cleanup, human approval first), DOC-001 (claim fixes, done in docs).
- **Proposed by the code check, not requested:** SEC-007. The only content security policy is a permissive `<meta>` tag in `apps/client/index.html` (it allows `unsafe-inline`, `unsafe-eval` and wildcard sources).
- **Claims corrected:** `helmet`, `express-rate-limit` and `mongo-sanitize` are not installed. Headers, the CORS allow-list and the rate limiter are hand-written, and a 100 KB body limit exists. Corrected in `feature-tickets.md`, `progress.md`, `technical-architecture.md`, `security-and-access.md`.
- **Decision D13** recorded in `PRD.md` and `progress.md`.
- **Still unverified:** the PWA pre-flight row about Helmet CSP directives in `feature-tickets.md`.
