# JobNearby API Contract & Client Architecture (OPS-003)

This document describes the API contract workflow, specification structure, generated clients, and governance tooling for the JobNearby platform.

---

## 1. Architectural Principles

1. **Spec-First Single Source of Truth**:
   The OpenAPI specifications (`packages/api-spec/openapi.yaml` and `packages/api-spec/openapi.admin.yaml`) define all request/response schemas, parameter types, HTTP status codes, and error envelopes.

2. **Strict Separation of Specs**:
   - `packages/api-spec/openapi.yaml`: Contains public and authenticated user operations (79 endpoints: Auth, Jobs, Applications, Seeker Profile, Business, Alerts, Notifications, SavedJobs, Geo, Devices, AppConfig, Storage). Consumed by web, mobile, and external integrations.
   - `packages/api-spec/openapi.admin.yaml`: Contains administrative and moderation backoffice operations (19 endpoints: AdminAuth, AdminMetrics, AdminReports, AdminJobs, AdminUsers, AdminAuditLog). Consumed solely by `apps/admin`. Admin routes never leak into the public spec or mobile client bundle.

3. **Injected Transport Mutator**:
   Generated API clients contain **zero embedded token or storage logic**. Every client package calls an injected `customFetch` mutator:
   - Web client (`apps/client`): Uses browser `credentials: "include"` and cookie-based sessions.
   - Mobile client (`apps/mobile`): Injects Bearer token from secure storage, implements single-flight refresh on 401, and attaches platform headers (`X-Client-Platform`, `X-App-Version`).
   - Admin client (`apps/admin`): Uses admin session cookies/headers and triggers re-auth prompts on `ADMIN_REAUTH_REQUIRED`.

4. **Privacy Allow-List Enforcement (D2)**:
   Employer-facing and public schemas are strictly allow-listed. Location coordinates, GPS points, physical street addresses, and raw cloud storage keys (`fileKey`) of job seekers are prohibited from public/employer schemas. Automated test suites and linters enforce this.

---

## 2. Package Architecture

| Package | Purpose | Output / Exports |
|---|---|---|
| `packages/api-spec` | Root OpenAPI 3.1.0 specifications and Orval codegen configuration | `openapi.yaml`, `openapi.admin.yaml`, `orval.config.ts` |
| `packages/api-zod` | Generated runtime Zod schemas and TypeScript domain types | `@workspace/api-zod`, `@workspace/api-zod/types` |
| `packages/api-client` | Framework-agnostic typed API client for public and mobile apps | `@workspace/api-client` (split by tag, e.g. `jobs`, `auth`) |
| `packages/api-client-admin` | Framework-agnostic typed API client for backoffice ops | `@workspace/api-client-admin` (split by tag, e.g. `adminJobs`) |
| `packages/api-client-react` | Optional React Query hooks (for web/admin interfaces) | `@workspace/api-client-react` |

---

## 3. Developer Workflow: Adding or Modifying an Endpoint

When modifying or introducing an endpoint, follow this strict sequence:

### Step 1: Update the Spec
1. Open `packages/api-spec/openapi.yaml` (or `openapi.admin.yaml`).
2. Add the path under `paths:` with:
   - `operationId`: Unique camelCase identifier (e.g. `getJobDetail`, `applyToJob`).
   - `tags`: Descriptive category array (e.g. `[Jobs]`).
   - `summary` and `description`: Human-readable explanation.
   - `requestBody` / `parameters`: Typed with schemas referencing `components/schemas`.
   - `responses`: At least one 2xx response, plus standard error references (`400`, `401`, `403`, `404`, `429`).
3. If new domain DTOs are required, define them in `components/schemas` using allow-listed properties and `additionalProperties: false`.

### Step 2: Lint the Spec
Run the project specification linter:
```bash
pnpm run lint:spec
```
This validates schema structures, unresolved `$ref` links, missing operation metadata, and privacy rules.

### Step 3: Check Backwards Compatibility
Run the breaking-change guard:
```bash
pnpm run check:api:breaking
```
If your changes delete existing endpoints, remove enum variants, or make optional request fields required, the check will fail. Breaking changes require explicit owner approval and an entry in `docs/api-changelog.md`.

### Step 4: Regenerate Clients and Schemas
Run Orval codegen across all client libraries:
```bash
pnpm --filter @workspace/api-spec run codegen
```
This automatically updates `packages/api-zod`, `packages/api-client`, `packages/api-client-admin`, and `packages/api-client-react`, followed by full TypeScript typechecking (`tsc --build`).

### Step 5: Implement Server Route & Controller
Implement the route handler in `apps/server/src/controllers/` and mount it in `apps/server/src/routes/`.
- Validate incoming requests with Zod schemas matching the spec.
- Serialize outbound responses using allow-listed serializers (`apps/server/src/utils/serializers.ts`).

### Step 6: Verify Route Inventory & Contract Tests
Run contract verification:
```bash
pnpm --filter @workspace/server exec tsx --test src/tests/api-contract.test.ts
```
The test suite ensures:
- 1:1 route inventory parity (every Express route is documented in the spec; no orphan routes).
- Seeker privacy compliance.
- Enum parity between the server, spec, and `@workspace/shared`.
- Error envelope structure conforming to `{ status: "error", message: string, error: { code: string } }`.

---

## 4. Using the Generated Clients

### Client Setup (Framework-Agnostic)
Applications configure the base transport by calling `setCustomFetch`:

```typescript
import { setCustomFetch } from "@workspace/api-client";

setCustomFetch(async <T>(url: string, options: RequestInit): Promise<T> => {
  const fullUrl = `${process.env.API_BASE_URL || "http://localhost:5000"}${url}`;
  
  const headers = new Headers(options.headers || {});
  headers.set("Content-Type", "application/json");

  // In mobile app: attach bearer token
  const token = await secureStore.getAccessToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(fullUrl, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(errorBody.message || `Request failed with status ${response.status}`);
  }

  return response.json() as Promise<T>;
});
```

### Calling Operations
Import typed operations directly from the package:
```typescript
import { getJobsNearby, applyToJob } from "@workspace/api-client";

// Fully typed parameters and responses
const nearby = await getJobsNearby({
  longitude: 73.8567,
  latitude: 18.5204,
  radiusKm: 5,
});

await applyToJob("6adf123...", {
  resumeOption: "profile",
  note: "Interested in the position",
});
```

---

## 5. Security and Privacy Invariants

- **Zero Seeker GPS Invariant**: `ApplicantView` and `Application` schemas must never include `coordinates`, `geoLocation`, `latitude`, `longitude`, `lat`, `lng`, or `distance`.
- **Zero FileKey Leak Invariant**: Raw storage paths (e.g. `resumes/user123/uuid.pdf`) must never be returned in API responses. All file access must be mediated via signed temporary URLs (`GET /api/me/seeker-profile/resume/download-url` or `GET /api/applications/:id/resume/download-url`).
- **Standardized Error Envelope (AUTH-006)**:
  ```json
  {
    "status": "error",
    "message": "Human readable explanation",
    "error": {
      "code": "SPECIFIC_ERROR_CODE",
      "retryAfterSeconds": 30
    }
  }
  ```

---

## 6. Verification Commands Summary

```bash
# Lint OpenAPI specs
pnpm run lint:spec

# Check breaking changes against git HEAD
pnpm run check:api:breaking

# Inspect route inventory
pnpm run api:inventory

# Run API contract test suite
pnpm --filter @workspace/server exec tsx --test src/tests/api-contract.test.ts

# Regenerate all clients & schemas
pnpm --filter @workspace/api-spec run codegen
```
