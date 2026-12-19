# agent.md — Instructions for AI Coding Agents (Claude Code, Replit Agent, Cursor, etc.)

> **MANDATORY INSTRUCTION:** Every AI agent working on this codebase MUST strictly follow both `agent.md` and `progress.md`. 
> Every change made to the project—including all files created, modified, or deleted, tickets completed, and architecture adjustments—MUST be explicitly documented and kept up-to-date in `progress.md`. Never declare a turn or task done without updating `progress.md`.

Read this file **first** in every session. Then read `progress.md` to see what is done and what is next.

## 1. Project in one paragraph
**JobNearby** (working name) is moving from a map-first local job platform to a **local business hub for India** (decisions D7 to D11). Businesses of every size, from small shops to large companies, put themselves on a map with photos, details and live offers and run paid campaigns; people find businesses, offers and jobs near them, in their area or in another city. Job hiring is a secondary feature. The map stays the core. Build order: **website first, then the app**. Full context: `PRD.md` and `docs/business-hub-strategy.md`.

## 2. Source-of-truth documents
| Need | Read |
|---|---|
| What and why | `PRD.md` |
| How it is built / target data model / APIs | `technical-architecture.md` |
| Auth, roles, permissions, privacy, known holes | `security-and-access.md` |
| UI/UX, routes, components, i18n | `frontend-specification.md` |
| What to build, with acceptance criteria | `feature-tickets.md` |
| Current status and history | `progress.md` |
| Mobile app plan and design | `docs/MOB-001-react-native-app-plan.md`, `docs/mobile-app-specification.md` |
| Business hub strategy, risks and technology | `docs/business-hub-strategy.md`, `docs/website-build-risks-and-tech.md` |
| Security audit and agent rules | `docs/security-audit-SEC-006.md`, `docs/agent-safety.md` |
| Operations runbooks | `docs/runbooks/` |
| API contract workflow | `docs/api.md`, `docs/api-changelog.md` |

If documents conflict with the code, **the code is the current reality, the docs are the target**. Do not silently change the target; note the discrepancy in `progress.md`.

## 3. Tech stack (current)
- Monorepo: pnpm workspaces (`apps/client`, `apps/server`, `packages/*`, `artifacts/*`, `scripts`). Node 22 (used by CI and the mobile README; there is no `engines` field yet). `apps/mobile` (React Native) is planned under MOB-001.
- Frontend: React 19, Vite 7, TypeScript, Tailwind v4, shadcn/ui, Wouter, TanStack Query, Leaflet/react-leaflet.
- Backend: Express 5, TypeScript, Mongoose 8, MongoDB (Atlas; in-memory fallback in dev), pino.
- Auth today: Google sign-in and email + password with email verification, 15-minute access token (memory only) and a rotating 30-day httpOnly refresh cookie (AUTH-001, AUTH-003). **No paid SMS/OTP** until the owner approves a budget.
- Do **not** introduce Postgres/Drizzle, Next.js, or another framework without asking the owner. (`replit.md` mentions Postgres/Drizzle — it is stale.)

## 4. Commands
```bash
pnpm install
pnpm dev                                   # client (default 5173, PORT env) + API (default 8080); E2E ports are set in playwright.config.ts
pnpm --filter @workspace/client run dev
pnpm --filter @workspace/server run dev
pnpm run typecheck                         # must pass before finishing a task
pnpm run build
```
Health check: `GET /api/healthz`.

## 5. Working rules
1. **Implementation Plan First.** Before writing code or modifying files for any ticket or non-trivial task, always present a clear, comprehensive Implementation Plan first. Detail the architectural decisions, data model, API endpoints, frontend UI/UX, security/privacy considerations, test strategy, and step-by-step breakdown. Obtain clarity and alignment before proceeding with execution.
2. **One ticket at a time.** Pick the top unfinished ticket in `progress.md` → "Next up". Read its acceptance criteria in `feature-tickets.md` before coding.
3. **Security tickets (SEC-*) come before features.** Do not build new features on top of open Critical findings.
4. **Small, reviewable changes.** Prefer several focused commits over one giant change.
5. **Run `pnpm run typecheck`** and relevant tests (`pnpm test`) before declaring done. If you cannot run something, say so explicitly.
6. **Mandatory `progress.md` Synchronization.** Every AI coding agent working on JobNearby MUST keep `progress.md` strictly synchronized with all changes made in the codebase. After completing any task, ticket, or batch of edits, you must:
   - Document all files created, modified, or deleted.
   - Update the Section 1 Snapshot table to reflect current implementation reality (no stale statuses).
   - Update the Section 4 Ticket Tracker table (moving resolved tickets to `✅ DONE`).
   - Add a comprehensive entry to Section 8 Session Log recording: date, agent, tickets touched, exact code/architecture changes, decisions made, test/build status, and what's next.
   - Never declare a task complete without documenting all changes in `progress.md`.
7. **Ask before** deleting data, changing the DB schema destructively, adding paid services, adding dependencies > 50 KB gz on the client, or changing auth flow semantics.
8. **Never invent** API keys, credentials, phone numbers or sample real people. Use placeholders.
9. **Spec-first API changes (OPS-003).** OpenAPI specs (`packages/api-spec/openapi.yaml` and `packages/api-spec/openapi.admin.yaml`) are the single source of truth for shapes. When adding or altering endpoints: (1) edit the spec first, (2) run `pnpm run lint:spec`, (3) run `pnpm run check:api:breaking`, (4) run `pnpm --filter @workspace/api-spec run codegen` to regenerate `@workspace/api-zod` and clients (`@workspace/api-client`, `@workspace/api-client-admin`), (5) implement server handler, (6) run contract test `pnpm --filter @workspace/server exec tsx --test src/tests/api-contract.test.ts`. Admin endpoints must never be added to the public spec.

## 6. Secrets and safety (non-negotiable)
- **Never** commit secrets. Never print secrets in logs, PRs, or chat. `.env` must stay untracked.
- The existing repo contains committed credentials (see SEC-001). Treat them as compromised; do not reuse them. Do not copy them into new files or documentation.
- Read secrets only from `process.env`; validate env at startup (Zod).
- Never log OTPs, passwords, tokens, full phone numbers or exact seeker coordinates.
- **Seeker location is private (decision D2).** Never add or keep any endpoint, query, field, log, notification or UI that shows a seeker's location, area or distance to an employer or any other user. The old `nearby-seekers` feature must be deleted (SEC-003).
- **No paid third-party services** (SMS, payments, paid APIs) without explicit owner approval. Charges are decided later (D3).

## 7. Backend conventions
- Layering: `routes → controllers → services (add when logic grows) → models`. Keep controllers thin.
- **Validate every input with Zod** (body, query, params). Reject unknown keys. Cap string lengths.
- **Deny by default:** every route has `requireAuth` + `requireRole`, or a comment `// public` explaining why.
- **Ownership in the query:** e.g. `Job.findOne({ _id, businessId: { $in: myBusinessIds } })`. Never trust client-sent `userId`, `role`, `businessId`.
- Whitelist updatable fields. Never allow clients to set `roles`, `status`, `verification`, `phone`.
- Return explicit DTO projections. Never return password hashes, tokens, or other users' contact details.
- Errors: throw `AppError(status, message)`; the error middleware formats the response. No stack traces or Mongo messages to clients in production.
- Geo: GeoJSON `Point` is `[longitude, latitude]` (lng first!). Distances in metres in the DB layer, **kilometres in the UI**.
- Add indexes for every new query pattern; check `2dsphere` exists before `$geoNear`.
- There are duplicate legacy backend files (`auth.ts`, `jobs.ts`, `users.ts`, `job.ts`, `user.ts`). Do not edit them; ticket TECH-001 removes them. Work in `*.controller.ts`, `*.routes.ts`, `*.model.ts`.

## 8. Frontend conventions
- Mobile-first (design at 360 px). Min tap target 44–48 px. Icon + text labels.
- No hard-coded user-facing strings in new code: use i18n keys (en/hi/mr) once I18N-001 lands; until then keep strings in one place per feature.
- Data fetching only through hooks (`useQuery`/`useMutation`); no `fetch` inside components; no mock data in production code paths.
- Pages stay thin (< 150 lines); put logic in `features/<name>/`.
- Use existing shadcn components in `components/ui`. Do not hand-roll replacements.
- Currency ₹ (`Intl.NumberFormat("en-IN")`), distances in km, dates in IST.
- Always implement loading, empty, error and offline states.
- Do not call Nominatim from the browser; use the server geocode proxy (MAP-007) once available.
- Accessibility: labels, focus states, `aria-live` for result counts; the list view must always be available alongside the map.

## 9. Testing expectations
- Backend: Vitest + Supertest. Every new endpoint needs tests for: unauthenticated (401), wrong role (403), non-owner (403/404), validation failure (400), happy path.
- Frontend: Vitest + Testing Library for components with logic; Playwright for critical flows (login → explore → apply; employer post → applicants).
- Bug fix = add a failing test first when practical.

## 10. Definition of Done (per ticket)
- [ ] Acceptance criteria in `feature-tickets.md` met
- [ ] Input validated, auth/ownership enforced, no PII leaks
- [ ] Tests added/updated and passing; `pnpm run typecheck` passes
- [ ] No mock/sample data left in the touched feature
- [ ] No new secrets or console noise; lint clean
- [ ] Docs updated if behaviour/API changed (`technical-architecture.md` / OpenAPI)
- [ ] `progress.md` updated

## 11. Commit and PR style
- Conventional commits: `feat(map): add marker clustering`, `fix(users): enforce self-only update`, `chore: remove legacy api-server`.
- Reference the ticket ID in the message body (e.g. `Refs SEC-002`).
- PR description: what changed, why, how tested, screenshots for UI, any follow-ups.

## 12. When unsure
Stop and ask the owner. Good questions are specific: *"For AUTH-001, which transactional email provider should I use for verification links, and should \"Continue with Google\" be the default button on mobile?"*

## 13. Known traps (quick list)

> Historical (1 Oct 2026): most of these were fixed. Check `progress.md` before relying on any of them.
- Lng/lat order in GeoJSON.
- `radius` is metres in the current nearby API; UI shows miles in places (to be fixed — MAP-003).
- `nearby-seekers` (API + map layer) violates decision D2 and must be removed, not fixed.
- `JobMap.tsx` and `MapExplorer.tsx` call the nearby API with different parameter names (MAP-001).
- SSE notifications are in-memory and unauthenticated (SEC-004).
- Dashboards show fake data: seeker applications, notifications, recruiter jobs/applicants (APP-*).
- The `.zip` export of this repo was flattened; real paths follow `README.md` project structure.

## 14. AI Agent Safety Rules & Operational Boundary (SEC-006)
- **Mandatory Reading:** Read `docs/agent-safety.md` for complete agent rules.
- **Development Only:** Never connect to production databases or cloud resources.
- **Approvals Required:** Human approval is strictly required before deleting files or data, rewriting history, force pushing, running migrations, or installing npm packages.
- **Branch Work:** Always work on a feature/audit branch (e.g. `sec-006-audit`). Never push directly to `main`.
- **Zero Raw Secrets:** Never output, print, or commit raw secret values.
- **Future AI Requirements:** If adding in-app LLM/AI features, adhere strictly to the governance checklist in `docs/agent-safety.md` (rate limits, tool allow-lists, prompt injection defense, and spend caps).

## 15. Mobile app rules (MOB-001)
- **Website freeze:** do not change anything under `apps/client` for MOB tickets (decision D5). If a change seems necessary there, stop and ask.
- **Backend changes are additive:** new files or clearly separated code paths, no change to existing response shapes. Run the website unit tests and the Playwright E2E suite after every backend change.
- Read `docs/MOB-001-react-native-app-plan.md` and `docs/mobile-app-specification.md` first. The app is a prototype and paused (D10). Its gaps are listed in `docs/progress.md` section 10.25; do not mark a MOB ticket done unless the code and a real device run confirm it.
- Never handle Android signing keystores, Play Console access, Firebase service accounts or production OAuth secrets (`docs/agent-safety.md` section 1.5).
- No hardcoded counts, statistics or claims in app screens. Show real data or an honest empty state.
- Seeker location never appears in any employer-facing screen, payload, push or log (D2).
- The `progress.md` synchronization rule (D4) applies to the mobile track too.

## 16. Business hub rules (D7 to D11)
- **Website first (D10).** BIZ tickets in Epic 13 may change `apps/client`. The earlier website freeze (D5) applies only to MOB tickets. Do not start new app work until the website business hub is done.
- **Do not start BIZ-001 to BIZ-016 until BIZ-000 records the owner's decisions** (first business type and neighbourhood, pack contents and price, free basic page, product name, pilot targets).
- **No payment code** until the pack is defined (D3, D8). Manual UPI recording comes before any gateway.
- Businesses never see a user's location, identity or distance (D2). Counters are totals only.
- No hardcoded counts or claims in screens; paid content is labelled "Sponsored".
- Spec-first API rule (rule 9) applies to every new endpoint.
- Parked tickets marked `[PARKED]` in `feature-tickets.md` are not built.
- **Tooling (D12):** Dependabot pull requests are not auto-merged; Swagger UI must never be enabled in production; axe findings of serious or critical level fail CI; do not start BIZ-018 (3D view) before BIZ-017 records a MapLibre decision; Redis, BullMQ, OpenSearch, vector tiles and routing are not to be added without a new owner decision.
- **Cleanup and claims (D13):** do not delete the leftover files listed in TECH-003 without human approval and a usage check; when a doc names a library or setting, check `package.json` or the code first (DOC-001); a real content security policy is proposed as SEC-007.
