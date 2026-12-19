# AI Agent Safety & Governance Guidelines (SEC-006 / Workstream 5)

This document establishes the binding safety rules and operational boundaries for all AI coding agents working on the JobNearby repository, as well as architectural constraints for any future in-app AI features.

---

## 1. Coding Agent Operational Rules (This Repository)

All automated or semi-automated coding agents (Antigravity, Claude Code, Cursor, Copilot, Replit Agent, etc.) MUST strictly observe the following rules:

### 1.1 Credential & Data Isolation
- **Development & Test Resources Only:** Agents may only run against local development resources, local test databases, and in-memory mock services.
- **Never Access Production Keys:** Production database strings (`MONGODB_URI`), payment gateway keys, cloud production credentials, or DNS management secrets must NEVER be provided to or accessed by an agent. If only production credentials are present, the agent must immediately stop and request human assistance.
- **Zero Raw Secret Output:** Agents must never print, log, commit, or copy raw secret values. If an existing secret is discovered in code or history, report only the file path, line number, secret type, and first 4 characters.

### 1.2 Actions Requiring Explicit Human Approval
An agent must never autonomously execute the following operations; it must propose the command and wait for human confirmation:
1. **Destructive Operations:** Deleting production databases, dropping collections, truncating tables, or running non-test data migrations.
2. **Git History Rewrites:** Force pushing (`git push -f`), rebasing shared branches, or deleting branches.
3. **Pushing to `main`:** All work must be conducted on dedicated feature or audit branches (e.g., `sec-006-audit`). Merges to `main` must occur via PR after human review.
4. **Supply Chain Additions:** Installing new npm/pnpm packages without listing their name, exact version, justification, weekly download volume, and release date, respecting the supply-chain security guard.
5. **Infrastructure & CI Changes:** Modifying root deployment scripts or production infrastructure without explicit human review.

### 1.3 Technical Safeguards in the Codebase
- **Branch Protection:** `main` branch must enforce:
  - Require pull request reviews before merging.
  - Require status checks to pass (`Typecheck, Test & Build`, `Playwright E2E Tests`, `Scan repository for secrets`).
  - Do not allow bypass for administrators.
- **CODEOWNERS:** Key security files (`lib/session.ts`, `middlewares/auth.middleware.ts`, `lib/storage.ts`, `config/env.ts`, `docs/security-and-access.md`, `docs/agent-safety.md`) require repository owner approval.
- **Automated CI Secret Guard:** CI automatically executes `pnpm run scan:secrets` and fails if any untracked or committed `.env` files are added.
- **Client Bundle Scanner:** CI validates that `pnpm run scan:bundle` detects 0 server-only secrets in `apps/client/dist`.

### 1.4 Accountability & Rollback
- Maintain continuous tracking in `progress.md` (Decision D4): record session log, touched tickets, created/modified/deleted file manifest, and decisions made.
- Every change set must be granular, cleanly revertible, and covered by automated test suites.

### 1.5 Mobile App Credentials and Store Actions (MOB-001)
- **Never provided to an agent:** Android release keystore and its passwords, Play Console credentials or API service account, Firebase service account and FCM server credentials for production, Apple certificates and keys, production Google OAuth client secrets, and production-scoped build tokens (for example EAS).
- **Agents use only:** the debug keystore, a separate development Firebase project, development OAuth clients and the staging or local API.
- **Human approval required for:** store submissions, any change to app signing, publishing `assetlinks.json`, publishing over-the-air updates, and sending push notifications to real users.
- **Website freeze:** MOB pull requests must not change `apps/client`; CI enforces this with a path check.

---

## 2. In-App AI Features Governance (Future Implementations)

### 2.1 Current Audit Status
> **Audit Finding (Pre-flight Check 10):**  
> **No in-app AI features found.** The codebase currently has zero dependencies on OpenAI, Anthropic, Gemini, LangChain, or LLM agent frameworks.

### 2.2 Mandatory Requirements for Future In-App AI Tickets
When any feature ticket (e.g., AI resume parsing, automated job matching, or candidate scoring) introduces LLMs or AI agents into JobNearby, the implementation MUST adhere to the following checklist:

1. **Request & Spend Limits:**
   - Hard rate-limits per request, per authenticated user, and per day (max tokens, max LLM steps, max cost).
   - Hard execution timeout (maximum 15 seconds per call).
   - Global circuit breaker and kill switch (`AI_FEATURES_ENABLED=false`) in environment configuration.
2. **Strict Tool Allow-Listing:**
   - Tool execution is read-only by default.
   - Any state-mutating action (e.g., submitting application, changing user profile, sending message) requires explicit interactive user confirmation before execution.
3. **Prompt Injection Defense & Untrusted Input Boundary:**
   - User-supplied texts (job descriptions, resumes, cover letters, messages, profile headlines) must be treated as untrusted data.
   - Never inject untrusted user input directly into system prompts without delimiter escaping.
   - Never allow user-controlled text to hijack agent decision trees or trigger privileged tool invocations.
4. **Context Isolation & Zero Secret Exposure:**
   - Agent prompts must never be given access to environment variables, system secrets, or data belonging to other users.
   - Tenant isolation: queries executed by the AI must be hard-scoped to the authenticated user's ID at the database query layer, never relying on prompt instructions alone.
5. **Audit Logging & Telemetry:**
   - Log all AI transactions with user ID, timestamp, token usage, latency, and estimated cost.
   - Trigger alerts on sudden anomalies or cost spikes.
