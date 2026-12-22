import test, { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createServer, type Server } from "node:http";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/database.js";
import {
  CATEGORY_SLUGS,
  BUSINESS_TYPE_SLUGS,
  BUSINESS_TYPE_METADATA,
} from "@workspace/shared";
import {
  HealthCheckResponse,
  ReadinessCheckResponse,
  GetAppConfigResponse,
  z,
} from "@workspace/api-zod";
import {
  serializeSeekerProfileForEmployer,
  serializeApplicationForEmployer,
  serializeUser,
} from "../utils/serializers.js";

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, "../../../..");

// Load yaml parser from .pnpm
const pnpmDir = path.join(root, "node_modules/.pnpm");
const yamlPkgDir = fs.readdirSync(pnpmDir).find((d) => d.startsWith("yaml@"));
const yaml = require(path.join(pnpmDir, yamlPkgDir!, "node_modules/yaml"));

function loadPublicSpec(): any {
  const content = fs.readFileSync(path.join(root, "packages/api-spec/openapi.yaml"), "utf8");
  return yaml.parse(content);
}

function loadAdminSpec(): any {
  const content = fs.readFileSync(path.join(root, "packages/api-spec/openapi.admin.yaml"), "utf8");
  return yaml.parse(content);
}

interface RouteItem {
  method: string;
  path: string;
}

describe("OPS-003: API Contract, Inventory, Privacy & Enum Parity Tests", () => {
  let server: Server;
  let baseUrl: string;
  let publicSpec: any;
  let adminSpec: any;
  let extractRoutes: () => RouteItem[];
  let compareSpecs: (oldSpec: any, newSpec: any, specName?: string) => any[];

  before(async () => {
    publicSpec = loadPublicSpec();
    adminSpec = loadAdminSpec();

    const inventoryUrl = pathToFileURL(path.resolve(root, "scripts/api-inventory.js")).href;
    const inventoryMod: any = await import(inventoryUrl);
    extractRoutes = inventoryMod.extractRoutes;

    const breakingUrl = pathToFileURL(path.resolve(root, "scripts/check-api-breaking-changes.js")).href;
    const breakingMod: any = await import(breakingUrl);
    compareSpecs = breakingMod.compareSpecs;

    await connectDB();

    server = createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        if (typeof addr === "object" && addr) {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await disconnectDB();
  });

  // =========================================================================
  // 1. Route Inventory & Completeness
  // =========================================================================
  describe("1. Route Inventory Completeness & Spec Parity", () => {
    it("every public Express route exists in openapi.yaml", () => {
      const allRoutes = extractRoutes();
      const publicRoutes = allRoutes.filter((r) => !r.path.startsWith("/api/admin"));

      const specOps = new Set<string>();
      for (const p in publicSpec.paths) {
        for (const m in publicSpec.paths[p]) {
          if (["get", "post", "patch", "put", "delete"].includes(m)) {
            const normPath = ("/api" + p).replace(/\{([^}]+)\}/g, ":$1");
            specOps.add(`${m.toUpperCase()} ${normPath}`);
          }
        }
      }

      const missingInSpec = publicRoutes.filter((r) => !specOps.has(`${r.method} ${r.path}`));
      assert.deepEqual(
        missingInSpec,
        [],
        `Express routes missing from public openapi.yaml: ${JSON.stringify(missingInSpec)}`
      );
    });

    it("every admin Express route exists in openapi.admin.yaml", () => {
      const allRoutes = extractRoutes();
      const adminRoutes = allRoutes.filter((r) => r.path.startsWith("/api/admin"));

      const adminSpecOps = new Set<string>();
      for (const p in adminSpec.paths) {
        for (const m in adminSpec.paths[p]) {
          if (["get", "post", "patch", "put", "delete"].includes(m)) {
            const normPath = ("/api" + p).replace(/\{([^}]+)\}/g, ":$1");
            adminSpecOps.add(`${m.toUpperCase()} ${normPath}`);
          }
        }
      }

      const missingInAdminSpec = adminRoutes.filter((r) => !adminSpecOps.has(`${r.method} ${r.path}`));
      assert.deepEqual(
        missingInAdminSpec,
        [],
        `Express routes missing from openapi.admin.yaml: ${JSON.stringify(missingInAdminSpec)}`
      );
    });

    it("internal dev and test routes are excluded from both specs", () => {
      const forbiddenPaths = ["/api/dev/seed", "/api/test/outbox", "/api/test/reset-outbox"];
      for (const forbidden of forbiddenPaths) {
        const rel = forbidden.replace(/^\/api/, "");
        assert.equal(publicSpec.paths?.[rel], undefined, `Forbidden path ${forbidden} found in public spec`);
        assert.equal(adminSpec.paths?.[rel], undefined, `Forbidden path ${forbidden} found in admin spec`);
      }
    });

    it("no unknown routes in openapi.yaml that do not exist in Express", () => {
      const allRoutes = extractRoutes();
      const publicRoutes = allRoutes.filter((r) => !r.path.startsWith("/api/admin"));
      const expressSet = new Set(publicRoutes.map((r) => `${r.method} ${r.path}`));

      for (const p in publicSpec.paths) {
        for (const m in publicSpec.paths[p]) {
          if (["get", "post", "patch", "put", "delete"].includes(m)) {
            const normPath = ("/api" + p).replace(/\{([^}]+)\}/g, ":$1");
            const op = `${m.toUpperCase()} ${normPath}`;
            assert.ok(expressSet.has(op), `Spec defines ${op} which does not exist in Express`);
          }
        }
      }
    });

    it("no unknown routes in openapi.admin.yaml that do not exist in Express", () => {
      const allRoutes = extractRoutes();
      const adminRoutes = allRoutes.filter((r) => r.path.startsWith("/api/admin"));
      const expressSet = new Set(adminRoutes.map((r) => `${r.method} ${r.path}`));

      for (const p in adminSpec.paths) {
        for (const m in adminSpec.paths[p]) {
          if (["get", "post", "patch", "put", "delete"].includes(m)) {
            const normPath = ("/api" + p).replace(/\{([^}]+)\}/g, ":$1");
            const op = `${m.toUpperCase()} ${normPath}`;
            assert.ok(expressSet.has(op), `Admin spec defines ${op} which does not exist in Express`);
          }
        }
      }
    });
  });

  // =========================================================================
  // 2. Privacy Guarantees (Decision D2 & SEC-006)
  // =========================================================================
  describe("2. Seeker Location & Credential Privacy Guarantees", () => {
    const FORBIDDEN_PRIVACY_KEYS = [
      "geolocation",
      "coordinates",
      "latitude",
      "longitude",
      "lat",
      "lng",
      "distance",
      "address",
      "passwordhash",
      "filekey",
      "tokenhash",
      "totpsecret",
    ];

    it("schema walker: ApplicationEmployer schema strictly omits seeker coordinates, address, and storage fileKey", () => {
      const schema = publicSpec.components?.schemas?.ApplicationEmployer;
      assert.ok(schema, "ApplicationEmployer schema must exist");

      function walkProperties(obj: any, pathStr = ""): string[] {
        const violations: string[] = [];
        if (!obj || typeof obj !== "object") return violations;

        if (obj.properties) {
          for (const key of Object.keys(obj.properties)) {
            const lowerKey = key.toLowerCase();
            if (FORBIDDEN_PRIVACY_KEYS.includes(lowerKey)) {
              violations.push(`${pathStr}.${key}`);
            }
            violations.push(...walkProperties(obj.properties[key], `${pathStr}.${key}`));
          }
        }
        return violations;
      }

      const violations = walkProperties(schema, "ApplicationEmployer");
      assert.deepEqual(
        violations,
        [],
        `Privacy violation: ApplicationEmployer exposes forbidden fields: ${violations.join(", ")}`
      );
    });

    it("schema walker: SeekerProfileEmployer schema strictly omits seeker coordinates, address, and storage fileKey", () => {
      const schema = publicSpec.components?.schemas?.SeekerProfileEmployer;
      assert.ok(schema, "SeekerProfileEmployer schema must exist");

      function walkProperties(obj: any, pathStr = ""): string[] {
        const violations: string[] = [];
        if (!obj || typeof obj !== "object") return violations;

        if (obj.properties) {
          for (const key of Object.keys(obj.properties)) {
            const lowerKey = key.toLowerCase();
            if (FORBIDDEN_PRIVACY_KEYS.includes(lowerKey)) {
              violations.push(`${pathStr}.${key}`);
            }
            violations.push(...walkProperties(obj.properties[key], `${pathStr}.${key}`));
          }
        }
        return violations;
      }

      const violations = walkProperties(schema, "SeekerProfileEmployer");
      assert.deepEqual(
        violations,
        [],
        `Privacy violation: SeekerProfileEmployer exposes forbidden fields: ${violations.join(", ")}`
      );
    });

    it("runtime serializer parity: serializeSeekerProfileForEmployer never leaks coordinates or fileKey", () => {
      const mockFullProfile = {
        _id: "660f1b2c4f1a2b3c4d5e6f7a",
        userId: "660f1b2c4f1a2b3c4d5e6f7b",
        headline: "Experienced Retail Clerk",
        bio: "5 years working locally",
        categories: ["retail_shop"],
        skills: ["Cash handling", "Inventory"],
        experienceYears: 5,
        education: "High School",
        availability: { type: "full_time", shifts: ["morning"], immediateJoin: true },
        expectedPay: { min: 20000, max: 25000, period: "month", currency: "INR" },
        languages: ["en", "hi"],
        completionPercentage: 85,
        location: {
          type: "Point",
          coordinates: [72.8777, 19.076],
        },
        address: "Flat 402, Shanti Nagar, Mumbai",
        resume: {
          fileName: "Paras_Resume.pdf",
          fileSizeBytes: 204800,
          fileKey: "resumes/user-123/paras-resume.pdf",
          mimeType: "application/pdf",
        },
      };

      const serialized = serializeSeekerProfileForEmployer(mockFullProfile);
      assert.ok(serialized);
      assert.equal((serialized as any).location, undefined, "Seeker location must be stripped");
      assert.equal((serialized as any).coordinates, undefined, "Seeker coordinates must be stripped");
      assert.equal((serialized as any).address, undefined, "Seeker home address must be stripped");
      assert.equal((serialized as any).fileKey, undefined, "Storage fileKey must be stripped");
      assert.equal((serialized as any).hasResume, true, "Boolean hasResume should be preserved");
    });

    it("runtime serializer parity: serializeApplicationForEmployer never leaks seeker coordinates or fileKey", () => {
      const mockApplication = {
        _id: "660f1b2c4f1a2b3c4d5e6f8a",
        jobId: "660f1b2c4f1a2b3c4d5e6f9a",
        seekerId: "660f1b2c4f1a2b3c4d5e6f7b",
        employerId: "660f1b2c4f1a2b3c4d5e6f0a",
        status: "applied",
        appliedAt: new Date(),
        seekerLocation: { type: "Point", coordinates: [72.87, 19.07] },
        distanceMeters: 1250,
        resumeAttachment: {
          fileName: "Resume.pdf",
          fileKey: "private-s3-key-should-never-leak.pdf",
          fileSizeBytes: 10240,
        },
        profileSnapshot: {
          headline: "Clerk",
          address: "Secret Seeker Home Address",
          coordinates: [72.87, 19.07],
        },
      };

      const serialized = serializeApplicationForEmployer(mockApplication);
      assert.ok(serialized);
      assert.equal((serialized as any).seekerLocation, undefined);
      assert.equal((serialized as any).distanceMeters, undefined);
      assert.equal((serialized as any).coordinates, undefined);
      assert.equal((serialized as any).resumeAttachment?.fileKey, undefined);
      assert.equal((serialized as any).profileSnapshot?.address, undefined);
      assert.equal((serialized as any).profileSnapshot?.coordinates, undefined);
    });
  });

  // =========================================================================
  // 3. Enum Parity
  // =========================================================================
  describe("3. Shared Enum Parity", () => {
    it("CategorySlug in openapi.yaml exactly matches CATEGORY_SLUGS (16 categories)", () => {
      const specCategoryEnum = publicSpec.components?.schemas?.CategorySlug?.enum;
      assert.ok(Array.isArray(specCategoryEnum), "CategorySlug enum array required");
      assert.equal(specCategoryEnum.length, 16, "Exactly 16 category slugs expected");
      assert.deepEqual(
        specCategoryEnum.slice().sort(),
        CATEGORY_SLUGS.slice().sort(),
        "OpenAPI CategorySlug enum must match shared CATEGORY_SLUGS"
      );
    });

    it("BusinessTypeSlug in openapi.yaml exactly matches BUSINESS_TYPE_SLUGS (13 types) with icons and en/hi/mr labels", () => {
      const specBusinessTypeEnum = publicSpec.components?.schemas?.BusinessTypeSlug?.enum;
      assert.ok(Array.isArray(specBusinessTypeEnum), "BusinessTypeSlug enum array required");
      assert.equal(specBusinessTypeEnum.length, 13, "Exactly 13 business type slugs expected");
      assert.deepEqual(
        specBusinessTypeEnum.slice().sort(),
        BUSINESS_TYPE_SLUGS.slice().sort(),
        "OpenAPI BusinessTypeSlug enum must match shared BUSINESS_TYPE_SLUGS"
      );
      assert.equal(BUSINESS_TYPE_METADATA.length, 13);
      for (const item of BUSINESS_TYPE_METADATA) {
        assert.ok(item.icon, `Icon missing for ${item.slug}`);
        assert.ok(item.labels.en && item.labels.hi && item.labels.mr, `Labels missing for ${item.slug}`);
      }
    });

    it("JobType in openapi.yaml matches standard platform job types", () => {
      const specJobType = publicSpec.components?.schemas?.JobType?.enum;
      const expected = ["full_time", "part_time", "daily_wage", "contract", "internship"];
      assert.deepEqual(specJobType?.slice().sort(), expected.slice().sort());
    });

    it("PayPeriod in openapi.yaml matches standard platform pay periods", () => {
      const specPayPeriod = publicSpec.components?.schemas?.PayPeriod?.enum;
      const expected = ["hour", "day", "week", "month", "year"];
      assert.deepEqual(specPayPeriod?.slice().sort(), expected.slice().sort());
    });

    it("ApplicationStatus in openapi.yaml matches application lifecycle statuses", () => {
      const specAppStatus = publicSpec.components?.schemas?.ApplicationStatus?.enum;
      const expected = ["applied", "shortlisted", "rejected", "hired", "withdrawn"];
      assert.deepEqual(specAppStatus?.slice().sort(), expected.slice().sort());
    });

    it("ModerationStatus in openapi.yaml matches TRUST statuses", () => {
      const specModStatus = publicSpec.components?.schemas?.ModerationStatus?.enum;
      const expected = ["clean", "flagged", "under_review", "actioned"];
      assert.deepEqual(specModStatus?.slice().sort(), expected.slice().sort());
    });

    it("Public roles enum matches seeker and recruiter", () => {
      const specRole = publicSpec.components?.schemas?.Role?.enum;
      const expected = ["seeker", "recruiter"];
      assert.deepEqual(specRole?.slice().sort(), expected.slice().sort());
    });
  });

  // =========================================================================
  // 4. Standard Error Contract (AUTH-006)
  // =========================================================================
  describe("4. Standard Error Response Contract", () => {
    const ErrorContractSchema = z.object({
      status: z.literal("error"),
      message: z.string(),
      error: z
        .object({
          code: z.string().optional(),
          message: z.string().optional(),
          retryAfterSeconds: z.number().optional(),
          missingFields: z.array(z.string()).optional(),
        })
        .optional(),
    });

    it("unauthenticated request to /api/me returns 401 conforming to ErrorResponse schema", async () => {
      const res = await fetch(`${baseUrl}/api/me`);
      assert.equal(res.status, 401);

      const json: any = await res.json();
      const parsed = ErrorContractSchema.safeParse(json);
      assert.ok(parsed.success, `401 response must conform to ErrorResponse: ${JSON.stringify(parsed)}`);
      assert.equal(json.status, "error");
      assert.ok(json.message);
    });

    it("invalid JSON / validation failure returns 400 conforming to ErrorResponse schema", async () => {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}), // Missing required email and password
      });
      assert.equal(res.status, 400);

      const json: any = await res.json();
      const parsed = ErrorContractSchema.safeParse(json);
      assert.ok(parsed.success, `400 response must conform to ErrorResponse: ${JSON.stringify(parsed)}`);
      assert.equal(json.status, "error");
    });

    it("unmatched route returns 404 conforming to ErrorResponse schema", async () => {
      const res = await fetch(`${baseUrl}/api/non-existent-route-for-testing`);
      assert.equal(res.status, 404);

      const json: any = await res.json();
      const parsed = ErrorContractSchema.safeParse(json);
      assert.ok(parsed.success, `404 response must conform to ErrorResponse: ${JSON.stringify(parsed)}`);
      assert.equal(json.status, "error");
    });
  });

  // =========================================================================
  // 5. Real Response Validation against Generated Zod Schemas
  // =========================================================================
  describe("5. Live Response Schema Validation", () => {
    it("GET /api/healthz response validates against HealthCheckResponse Zod schema", async () => {
      const res = await fetch(`${baseUrl}/api/healthz`);
      assert.equal(res.status, 200);

      const data = await res.json();
      const validated = HealthCheckResponse.parse(data);
      assert.equal(validated.status, "ok");
      assert.equal(typeof validated.uptime, "number");
    });

    it("GET /api/readyz response validates against ReadinessCheckResponse Zod schema", async () => {
      const res = await fetch(`${baseUrl}/api/readyz`);
      assert.equal(res.status, 200);

      const data = await res.json();
      const validated = ReadinessCheckResponse.parse(data);
      assert.equal(validated.status, "ok");
      assert.equal(validated.ready, true);
      assert.ok(validated.buildId);
    });

    it("GET /api/app-config response validates against GetAppConfigResponse Zod schema", async () => {
      const res = await fetch(`${baseUrl}/api/app-config`);
      assert.equal(res.status, 200);

      const data: any = await res.json();
      const validated = GetAppConfigResponse.parse(data);
      assert.ok(validated.minSupportedVersion);
      assert.ok(validated.latestVersion);
      assert.equal(typeof (validated as any).maintenance, "boolean");
      assert.ok(validated.features);
    });
  });

  describe("6. Breaking-Change Guard Validation", () => {
    it("flags removed paths as breaking", () => {
      const oldSpec = {
        paths: {
          "/api/jobs": { get: {} },
          "/api/deprecated": { get: {} },
        },
      };
      const newSpec = {
        paths: {
          "/api/jobs": { get: {} },
        },
      };
      const breaking = compareSpecs(oldSpec, newSpec);
      assert.equal(breaking.length, 1);
      assert.equal(breaking[0].type, "PATH_REMOVED");
      assert.ok(breaking[0].message.includes("/api/deprecated"));
    });

    it("flags removed HTTP methods as breaking", () => {
      const oldSpec = {
        paths: {
          "/api/jobs": { get: {}, post: {} },
        },
      };
      const newSpec = {
        paths: {
          "/api/jobs": { get: {} },
        },
      };
      const breaking = compareSpecs(oldSpec, newSpec);
      assert.equal(breaking.length, 1);
      assert.equal(breaking[0].type, "METHOD_REMOVED");
      assert.ok(breaking[0].message.includes("POST"));
    });

    it("flags removed properties on schemas as breaking", () => {
      const oldSpec = {
        paths: {},
        components: {
          schemas: {
            JobDetail: {
              type: "object",
              properties: {
                id: { type: "string" },
                title: { type: "string" },
                salary: { type: "string" },
              },
            },
          },
        },
      };
      const newSpec = {
        paths: {},
        components: {
          schemas: {
            JobDetail: {
              type: "object",
              properties: {
                id: { type: "string" },
                title: { type: "string" },
              },
            },
          },
        },
      };
      const breaking = compareSpecs(oldSpec, newSpec);
      assert.equal(breaking.length, 1);
      assert.equal(breaking[0].type, "PROPERTY_REMOVED");
      assert.ok(breaking[0].message.includes("salary"));
    });

    it("flags narrowed enums as breaking", () => {
      const oldSpec = {
        paths: {},
        components: {
          schemas: {
            ApplicationStatus: {
              type: "string",
              enum: ["pending", "reviewed", "accepted", "rejected"],
            },
          },
        },
      };
      const newSpec = {
        paths: {},
        components: {
          schemas: {
            ApplicationStatus: {
              type: "string",
              enum: ["pending", "reviewed", "accepted"], // rejected removed!
            },
          },
        },
      };
      const breaking = compareSpecs(oldSpec, newSpec);
      assert.equal(breaking.length, 1);
      assert.equal(breaking[0].type, "ENUM_VALUE_REMOVED");
      assert.ok(breaking[0].message.includes("rejected"));
    });

    it("flags newly required properties as breaking", () => {
      const oldSpec = {
        paths: {},
        components: {
          schemas: {
            ApplyBody: {
              type: "object",
              properties: {
                jobId: { type: "string" },
                note: { type: "string" },
              },
              required: ["jobId"],
            },
          },
        },
      };
      const newSpec = {
        paths: {},
        components: {
          schemas: {
            ApplyBody: {
              type: "object",
              properties: {
                jobId: { type: "string" },
                note: { type: "string" },
              },
              required: ["jobId", "note"], // note is newly required!
            },
          },
        },
      };
      const breaking = compareSpecs(oldSpec, newSpec);
      assert.equal(breaking.length, 1);
      assert.equal(breaking[0].type, "PROPERTY_MADE_REQUIRED");
      assert.ok(breaking[0].message.includes("note"));
    });
  });
});
