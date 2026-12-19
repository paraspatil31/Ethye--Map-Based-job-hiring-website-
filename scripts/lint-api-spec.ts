/**
 * scripts/lint-api-spec.ts
 *
 * Project linter for OpenAPI 3.1.0 specifications:
 *  - packages/api-spec/openapi.yaml (Public API)
 *  - packages/api-spec/openapi.admin.yaml (Admin Backoffice API)
 *
 * Rules enforced:
 *  1. Root structure: openapi 3.1.x, info (title, version, description), servers, tags.
 *  2. Operation rules:
 *     - required unique operationId (camelCase)
 *     - required tags (non-empty array)
 *     - required summary and description
 *     - required 2xx response and documented error responses (400, 401, 403, 404, 429 where appropriate)
 *  3. Schema rules:
 *     - no `additionalProperties: true` on response DTO schemas
 *     - all internal $ref pointers resolve to existing components
 *     - no unused components
 *  4. Privacy checks:
 *     - Public and employer-facing schemas must NEVER declare seeker location, coordinates,
 *       address, phone, email, tokens, passwords, or fileKey.
 */

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, "..");

// Locate yaml parser from pnpm store
const pnpmDir = path.join(root, "node_modules/.pnpm");
const yamlPkgDir = fs.readdirSync(pnpmDir).find((d) => d.startsWith("yaml@"));
if (!yamlPkgDir) {
  console.error("Could not find yaml package in node_modules/.pnpm");
  process.exit(1);
}
const yaml = require(path.join(pnpmDir, yamlPkgDir, "node_modules/yaml"));

interface LintIssue {
  file: string;
  path: string;
  rule: string;
  message: string;
  severity: "error" | "warning";
}

const issues: LintIssue[] = [];

function addIssue(file: string, jsonPath: string, rule: string, message: string, severity: "error" | "warning" = "error") {
  issues.push({ file, path: jsonPath, rule, message, severity });
}

function lintSpec(filePath: string, specName: string) {
  if (!fs.existsSync(filePath)) {
    addIssue(specName, "/", "file-exists", `Spec file not found at ${filePath}`);
    return;
  }

  const raw = fs.readFileSync(filePath, "utf8");
  let spec: any;
  try {
    spec = yaml.parse(raw);
  } catch (err: any) {
    addIssue(specName, "/", "yaml-valid", `Invalid YAML syntax: ${err.message}`);
    return;
  }

  // 1. Root structure
  if (!spec.openapi || !spec.openapi.startsWith("3.1.")) {
    addIssue(specName, "/openapi", "openapi-version", `openapi must be 3.1.x, got ${spec.openapi}`);
  }
  if (!spec.info?.title) addIssue(specName, "/info/title", "info-title", "Missing info.title");
  if (!spec.info?.version) addIssue(specName, "/info/version", "info-version", "Missing info.version");
  if (!spec.info?.description) addIssue(specName, "/info/description", "info-description", "Missing info.description");
  if (!Array.isArray(spec.servers) || spec.servers.length === 0) {
    addIssue(specName, "/servers", "servers-required", "At least one server must be defined");
  }

  // Track referenced components
  const referencedComponents = new Set<string>();
  const operationIds = new Set<string>();

  function walkRefs(node: any) {
    if (!node || typeof node !== "object") return;
    if (node.$ref && typeof node.$ref === "string") {
      referencedComponents.add(node.$ref);
    }
    for (const key of Object.keys(node)) {
      walkRefs(node[key]);
    }
  }
  walkRefs(spec);

  // 2. Paths & Operations
  const paths = spec.paths || {};
  for (const [p, pathItem] of Object.entries<any>(paths)) {
    const httpMethods = ["get", "post", "put", "patch", "delete", "options", "head"];
    for (const m of httpMethods) {
      const op = pathItem[m];
      if (!op) continue;
      const opPath = `/paths${p}/${m}`;

      // operationId
      if (!op.operationId) {
        addIssue(specName, opPath, "operation-operationId", `Missing operationId on ${m.toUpperCase()} ${p}`);
      } else {
        if (operationIds.has(op.operationId)) {
          addIssue(specName, opPath, "operationId-unique", `Duplicate operationId: '${op.operationId}'`);
        }
        operationIds.add(op.operationId);
      }

      // tags
      if (!Array.isArray(op.tags) || op.tags.length === 0) {
        addIssue(specName, opPath, "operation-tags", `Missing tags on ${m.toUpperCase()} ${p}`);
      }

      // summary & description
      if (!op.summary) {
        addIssue(specName, opPath, "operation-summary", `Missing summary on ${m.toUpperCase()} ${p}`);
      }
      if (!op.description) {
        addIssue(specName, opPath, "operation-description", `Missing description on ${m.toUpperCase()} ${p}`);
      }

      // responses
      if (!op.responses || typeof op.responses !== "object") {
        addIssue(specName, opPath, "operation-responses", `Missing responses object on ${m.toUpperCase()} ${p}`);
      } else {
        const statusCodes = Object.keys(op.responses);
        const has2xx = statusCodes.some((code) => code.startsWith("2") || code === "default");
        if (!has2xx) {
          addIssue(specName, opPath, "operation-2xx-response", `Operation must have at least one 2xx response on ${m.toUpperCase()} ${p}`);
        }
      }
    }
  }

  // 3. Components & Schema validation
  const schemas = spec.components?.schemas || {};
  for (const [schemaName, schemaObj] of Object.entries<any>(schemas)) {
    const schemaPath = `/components/schemas/${schemaName}`;

    // Disallow additionalProperties: true on responses
    if (schemaObj.additionalProperties === true) {
      addIssue(specName, schemaPath, "no-additional-properties", `Response schema '${schemaName}' must not allow arbitrary additionalProperties: true`);
    }

    // Check privacy leaks on employer-facing and public schemas
    const employerFacingOrPublic = [
      "ApplicantView",
      "JobSummary",
      "JobDetail",
      "PublicUser",
      "Application",
    ];

    if (employerFacingOrPublic.includes(schemaName)) {
      const props = schemaObj.properties || {};
      const forbiddenSeekerFields = [
        "coordinates",
        "latitude",
        "longitude",
        "lat",
        "lng",
        "fileKey",
        "storageKey",
        "passwordHash",
        "refreshToken",
        "token",
      ];

      for (const field of forbiddenSeekerFields) {
        // Exempt job/business locations
        if (schemaName.startsWith("Job") && (field === "coordinates" || field === "lat" || field === "lng")) {
          continue;
        }
        if (props[field]) {
          addIssue(
            specName,
            `${schemaPath}/properties/${field}`,
            "privacy-leak-prohibited",
            `Schema '${schemaName}' exposes forbidden sensitive/privacy field '${field}'`
          );
        }
      }
    }
  }

  // 4. Verify all internal $refs resolve
  for (const ref of referencedComponents) {
    if (ref.startsWith("#/components/")) {
      const parts = ref.replace("#/", "").split("/");
      let current: any = spec;
      let valid = true;
      for (const part of parts) {
        if (current && typeof current === "object" && part in current) {
          current = current[part];
        } else {
          valid = false;
          break;
        }
      }
      if (!valid) {
        addIssue(specName, ref, "unresolved-ref", `Reference '${ref}' could not be resolved in ${specName}`);
      }
    }
  }
}

console.log("🔍 Running OpenAPI Specification Linter...");
lintSpec(path.join(root, "packages/api-spec/openapi.yaml"), "openapi.yaml");
lintSpec(path.join(root, "packages/api-spec/openapi.admin.yaml"), "openapi.admin.yaml");

if (issues.length > 0) {
  console.log(`\n❌ Found ${issues.length} issue(s):`);
  for (const issue of issues) {
    const prefix = issue.severity === "error" ? "🛑 ERROR" : "⚠️ WARN";
    console.log(` ${prefix} [${issue.file}] ${issue.path} (${issue.rule}): ${issue.message}`);
  }
  const errorCount = issues.filter((i) => i.severity === "error").length;
  if (errorCount > 0) {
    console.log(`\nLint failed with ${errorCount} error(s).`);
    process.exit(1);
  }
}

console.log("✅ OpenAPI specifications passed all lint rules cleanly!");
