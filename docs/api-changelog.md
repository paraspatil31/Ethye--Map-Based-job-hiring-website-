# JobNearby API Changelog & Compatibility Policy

This document tracks all changes made to the JobNearby OpenAPI specifications (`packages/api-spec/openapi.yaml` and `packages/api-spec/openapi.admin.yaml`).

---

## Compatibility Policy

1. **Backwards Compatibility**:
   - Because native mobile apps (`apps/mobile`) and third-party clients cannot be forced to update immediately, all changes to the public OpenAPI specification MUST be backwards-compatible by default.
   - Prohibited without recorded owner approval:
     - Removing existing endpoint paths or HTTP methods.
     - Removing fields from response DTO schemas.
     - Changing the type of existing response fields.
     - Removing values from shared enums (e.g. `ApplicationStatus`, `CategorySlug`).
     - Making previously optional request parameters or body fields required.

2. **Breaking Change Protocol**:
   - If a breaking change is strictly necessary:
     1. It must receive written justification and sign-off from the project owner.
     2. An entry must be recorded in this changelog detailing:
        - Reason for the breaking change.
        - Owner approval identifier.
        - The `minSupportedVersion` bump required in `app-config`.
     3. CI breaking change guard (`scripts/check-api-breaking-changes.ts`) must be run with `ALLOW_BREAKING_CHANGE=true`.

---

## Changelog Entries

### [1.0.0] - 2026-10-26 (OPS-003 Baseline)

**Author:** Antigravity  
**Status:** Approved & Released  
**Summary:** Complete OpenAPI 3.1.0 specifications and generated client architecture covering 100% of platform endpoints.

#### Added
- **Public API Specification (`packages/api-spec/openapi.yaml`)**:
  - Full OpenAPI 3.1.0 specification defining all 79 public and authenticated user operations.
  - Tag domains: `Health`, `Auth`, `MobileAuth`, `Me`, `Devices`, `Jobs`, `Applications`, `SeekerProfile`, `Business`, `JobAlerts`, `Notifications`, `SavedJobs`, `Geo`, `AppConfig`, `Reports`, `Storage`, `Users`.
  - Standard error envelope (`ErrorResponse`) conforming to AUTH-006 contract (`error.code`, `message`, `retryAfterSeconds`).
  - Strict privacy protection schemas: `ApplicantView` and `Application` schemas strictly omit seeker coordinates, GPS points, physical addresses, and raw cloud storage file keys.
- **Admin API Specification (`packages/api-spec/openapi.admin.yaml`)**:
  - Full OpenAPI 3.1.0 specification defining all 19 administrative backoffice operations (`/api/admin/*`).
  - Isolated from public spec to prevent leakage into mobile or public client bundles.
  - Tag domains: `AdminAuth`, `AdminMetrics`, `AdminReports`, `AdminJobs`, `AdminUsers`, `AdminAuditLog`.
- **Generated Client Packages**:
  - `@workspace/api-zod`: Complete TypeScript types and runtime Zod validation schemas.
  - `@workspace/api-client`: Framework-agnostic typed API client for public/mobile apps using an injected `customFetch` mutator.
  - `@workspace/api-client-admin`: Framework-agnostic typed API client for administrative backoffice apps.
  - `@workspace/api-client-react`: React Query client hooks.
- **Contract & Governance Tooling**:
  - `scripts/api-inventory.ts`: Automated Express router inspection verifying 1:1 route coverage against OpenAPI specs.
  - `scripts/lint-api-spec.ts`: Specification linter enforcing required operation IDs, summaries, descriptions, responses, and privacy rules.
  - `scripts/check-api-breaking-changes.ts`: Backwards compatibility guard checking PR specs against git base refs.
  - `apps/server/src/tests/api-contract.test.ts`: Contract test suite validating route completeness, privacy guarantees, shared enum parity, standard error contracts, and live Zod response validation.
