# agent.md — Instructions for AI Coding Agents (Claude Code, Replit Agent, Cursor, etc.)

> **MANDATORY INSTRUCTION:** Every AI agent working on this codebase MUST strictly follow both `agent.md` and `progress.md`. 
> Every change made to the project—including all files created, modified, or deleted, tickets completed, and architecture adjustments—MUST be explicitly documented and kept up-to-date in `progress.md`. Never declare a turn or task done without updating `progress.md`.

Read this file **first** in every session. Then read `progress.md` to see what is done and what is next.

## 1. Project in one paragraph
**JobNearby** is a map-first local job platform for India. Shop owners, salons, small businesses and startups post jobs; less-educated workers, students, part-timers and corporate professionals find jobs near them on a map and apply. The map (jobs within a radius of the user) is the core feature. Full context: `PRD.md`.

## 2. Source-of-truth documents
| Need | Read |
|---|---|
| What and why | `PRD.md` |
| How it is built / target data model / APIs | `technical-architecture.md` |
| Auth, roles, permissions, privacy, known holes | `security-and-access.md` |
| UI/UX, routes, components, i18n | `frontend-specification.md` |
| What to build, with acceptance criteria | `feature-tickets.md` |
| Current status and history | `progress.md` |

If documents conflict with the code, **the code is the current reality, the docs are the target**. Do not silently change the target; note the discrepancy in `progress.md`.

## 3. Tech stack (current)
- Monorepo: pnpm workspaces (`apps/client`, `apps/server`, `packages/*`, `artifacts/*`, `scripts`). Node 20.
- Frontend: React 19, Vite 7, TypeScript, Tailwind v4, shadcn/ui, Wouter, TanStack Query, Leaflet/react-leaflet.
- Backend: Express 5, TypeScript, Mongoose 8, MongoDB (Atlas; in-memory fallback in dev), pino.
- Auth today: email + password, bcrypt, JWT. Target: Google sign-in + email verification (see AUTH-001). **No paid SMS/OTP** until the owner approves a budget.
- Do **not** introduce Postgres/Drizzle, Next.js, or another framework without asking the owner. (`replit.md` mentions Postgres/Drizzle — it is stale.)

## 4. Commands
```bash
pnpm install
pnpm dev                                   # client :25351 + API :8080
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
