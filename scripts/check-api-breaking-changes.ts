/**
 * scripts/check-api-breaking-changes.ts
 *
 * Compares current OpenAPI specifications against a base git reference (default: HEAD)
 * to detect breaking API changes that would impact shipped mobile or client versions:
 *  1. Removed paths or HTTP methods
 *  2. Removed properties from response DTO schemas
 *  3. Narrowed enum values (removing an enum value clients might rely on)
 *  4. Newly required fields on request bodies / parameters
 *  5. Incompatible schema type mutations
 *
 * Can be overridden with ALLOW_BREAKING_CHANGE=true if explicitly approved by owner.
 */

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, "..");

const pnpmDir = path.join(root, "node_modules/.pnpm");
const yamlPkgDir = fs.readdirSync(pnpmDir).find((d) => d.startsWith("yaml@"));
if (!yamlPkgDir) {
  console.error("Could not find yaml package in node_modules/.pnpm");
  process.exit(1);
}
const yaml = require(path.join(pnpmDir, yamlPkgDir, "node_modules/yaml"));

interface BreakingChange {
  location: string;
  type: string;
  message: string;
}

export function compareSpecs(oldSpec: any, newSpec: any, specName = "openapi.yaml"): BreakingChange[] {
  const breaking: BreakingChange[] = [];

  if (!oldSpec || !oldSpec.paths) return breaking;

  // 1. Check removed paths
  const oldPaths = oldSpec.paths || {};
  const newPaths = newSpec.paths || {};

  for (const p of Object.keys(oldPaths)) {
    if (!newPaths[p]) {
      breaking.push({
        location: `${specName}: /paths${p}`,
        type: "PATH_REMOVED",
        message: `Endpoint path '${p}' was completely removed.`,
      });
      continue;
    }

    // 2. Check removed operations (methods)
    const methods = ["get", "post", "put", "patch", "delete", "head", "options"];
    for (const m of methods) {
      if (oldPaths[p][m] && !newPaths[p][m]) {
        breaking.push({
          location: `${specName}: /paths${p}/${m}`,
          type: "METHOD_REMOVED",
          message: `HTTP method '${m.toUpperCase()}' was removed from path '${p}'.`,
        });
      }
    }
  }

  // 3. Check schema components
  const oldSchemas = oldSpec.components?.schemas || {};
  const newSchemas = newSpec.components?.schemas || {};

  for (const [schemaName, oldSchema] of Object.entries<any>(oldSchemas)) {
    const newSchema = newSchemas[schemaName];
    if (!newSchema) {
      breaking.push({
        location: `${specName}: /components/schemas/${schemaName}`,
        type: "SCHEMA_REMOVED",
        message: `Schema component '${schemaName}' was removed.`,
      });
      continue;
    }

    // Check enums: narrowed enums
    if (Array.isArray(oldSchema.enum)) {
      if (!Array.isArray(newSchema.enum)) {
        breaking.push({
          location: `${specName}: /components/schemas/${schemaName}`,
          type: "ENUM_REMOVED",
          message: `Enum '${schemaName}' is no longer an enum in new spec.`,
        });
      } else {
        const newEnumSet = new Set(newSchema.enum);
        for (const val of oldSchema.enum) {
          if (!newEnumSet.has(val)) {
            breaking.push({
              location: `${specName}: /components/schemas/${schemaName}/enum`,
              type: "ENUM_VALUE_REMOVED",
              message: `Enum '${schemaName}' removed existing value '${val}'.`,
            });
          }
        }
      }
    }

    // Check properties
    const oldProps = oldSchema.properties || {};
    const newProps = newSchema.properties || {};

    // Removed properties in response DTOs
    for (const propName of Object.keys(oldProps)) {
      if (!newProps[propName]) {
        breaking.push({
          location: `${specName}: /components/schemas/${schemaName}/properties/${propName}`,
          type: "PROPERTY_REMOVED",
          message: `Property '${propName}' was removed from schema '${schemaName}'.`,
        });
      } else {
        const oldType = oldProps[propName].type;
        const newType = newProps[propName].type;
        if (oldType && newType && oldType !== newType) {
          breaking.push({
            location: `${specName}: /components/schemas/${schemaName}/properties/${propName}`,
            type: "TYPE_CHANGED",
            message: `Property '${propName}' type changed from '${oldType}' to '${newType}'.`,
          });
        }
      }
    }

    // Newly required properties in request/general schemas
    const oldRequired = new Set<string>(oldSchema.required || []);
    const newRequired: string[] = newSchema.required || [];
    for (const reqProp of newRequired) {
      if (!oldRequired.has(reqProp) && oldProps[reqProp]) {
        // Only flag if this was previously optional in old spec
        breaking.push({
          location: `${specName}: /components/schemas/${schemaName}/required`,
          type: "PROPERTY_MADE_REQUIRED",
          message: `Property '${reqProp}' in schema '${schemaName}' is now required but was previously optional.`,
        });
      }
    }
  }

  return breaking;
}

function runCheck() {
  const baseRef = process.env.BASE_REF || "HEAD";
  const allowBreaking = process.env.ALLOW_BREAKING_CHANGE === "true";

  console.log(`🛡️  Checking OpenAPI breaking changes against '${baseRef}'...`);

  const specFiles = [
    { name: "openapi.yaml", relPath: "packages/api-spec/openapi.yaml" },
    { name: "openapi.admin.yaml", relPath: "packages/api-spec/openapi.admin.yaml" },
  ];

  const allBreaking: BreakingChange[] = [];

  for (const { name, relPath } of specFiles) {
    const newPath = path.join(root, relPath);
    if (!fs.existsSync(newPath)) continue;

    const newRaw = fs.readFileSync(newPath, "utf8");
    const newSpec = yaml.parse(newRaw);

    let oldSpec: any = null;
    try {
      const oldRaw = execSync(`git show ${baseRef}:${relPath}`, {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      });
      oldSpec = yaml.parse(oldRaw);
    } catch {
      console.log(`ℹ️  No previous version found for ${relPath} in ${baseRef} (new spec).`);
      continue;
    }

    const breaking = compareSpecs(oldSpec, newSpec, name);
    allBreaking.push(...breaking);
  }

  if (allBreaking.length > 0) {
    console.log(`\n❌ Found ${allBreaking.length} BREAKING API CHANGE(S):`);
    for (const b of allBreaking) {
      console.log(` 🛑 [${b.type}] at ${b.location}: ${b.message}`);
    }

    if (allowBreaking) {
      console.log("\n⚠️  ALLOW_BREAKING_CHANGE=true is set. Bypassing failure per recorded exception.");
      process.exit(0);
    } else {
      console.log("\n🛑 Breaking changes are prohibited because shipped mobile apps rely on existing contracts.");
      console.log("If this breaking change is intended and approved by the owner, set ALLOW_BREAKING_CHANGE=true with recorded justification in docs/api-changelog.md.");
      process.exit(1);
    }
  }

  console.log("✅ Zero breaking changes detected. OpenAPI backwards compatibility preserved.");
}

// Execute when invoked directly
if (process.argv[1] && process.argv[1].endsWith("check-api-breaking-changes.ts")) {
  runCheck();
}
