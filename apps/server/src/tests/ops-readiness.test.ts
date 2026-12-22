import test, { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import mongoose from "mongoose";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/database.js";
import { validateEnv } from "../config/env.js";
import { UserModel, SchemaMigrationModel } from "../models/index.js";
import { getMigrationStatus, runMigrationsUp } from "../scripts/migrate.js";
import { checkAndVerifyIndexes } from "../scripts/check-indexes.js";
import { startAlertWorker, stopAlertWorker, getWorkerHealth } from "../services/alert-fanout.service.js";

describe("OPS-002: Operational Readiness, Observability & Migrations", () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    await connectDB();
    startAlertWorker();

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
    stopAlertWorker();
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await disconnectDB();
  });

  describe("1. Health & Deep Readiness Probes", () => {
    it("GET /api/healthz returns 200 with uptime and status ok", async () => {
      const res = await fetch(`${baseUrl}/api/healthz`);
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.equal(data.status, "ok");
      assert.equal(typeof data.uptime, "number");
      assert.ok(data.uptime >= 0);
      assert.ok(res.headers.has("x-request-id"), "Should include correlation ID header");
    });

    it("GET /api/readyz returns 200 with database and worker health status", async () => {
      const res = await fetch(`${baseUrl}/api/readyz`);
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.equal(data.status, "ok");
      assert.equal(data.ready, true);
      assert.equal(data.worker?.running, true);
      assert.ok(data.buildId);
    });

    it("worker lifecycle functions reflect in getWorkerHealth", () => {
      const health = getWorkerHealth();
      assert.equal(health.running, true);
      assert.equal(health.mode, "single-runner-polling");
    });
  });

  describe("2. Request ID Correlation Middleware", () => {
    it("preserves incoming X-Request-Id header in response", async () => {
      const customId = "trace-test-custom-id-998877";
      const res = await fetch(`${baseUrl}/api/healthz`, {
        headers: { "X-Request-Id": customId },
      });
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("x-request-id"), customId);
    });

    it("generates a new unique X-Request-Id header when none is provided", async () => {
      const res1 = await fetch(`${baseUrl}/api/healthz`);
      const res2 = await fetch(`${baseUrl}/api/healthz`);
      const id1 = res1.headers.get("x-request-id");
      const id2 = res2.headers.get("x-request-id");

      assert.ok(id1 && id1.length > 5);
      assert.ok(id2 && id2.length > 5);
      assert.notEqual(id1, id2, "Each request should receive a distinct correlation ID");
    });
  });

  describe("3. Environment Validation Matrix", () => {
    it("rejects staging environment if E2E_MODE=true", () => {
      const stagingEnv = {
        APP_ENV: "staging",
        NODE_ENV: "production",
        JWT_SECRET: "a-valid-production-quality-secret-with-more-than-32-characters!",
        MONGODB_URI: "mongodb://mongo:27017/staging",
        E2E_MODE: "true",
      };
      assert.throws(
        () => validateEnv(stagingEnv),
        /E2E_MODE must NOT be enabled in staging/
      );
    });

    it("rejects production environment if JWT_SECRET is an insecure placeholder", () => {
      const prodEnv = {
        APP_ENV: "production",
        NODE_ENV: "production",
        JWT_SECRET: "changeme-placeholder-secret-needs-to-be-32-chars",
        MONGODB_URI: "mongodb://mongo:27017/prod",
      };
      assert.throws(
        () => validateEnv(prodEnv),
        /placeholder/
      );
    });

    it("rejects production environment if MONGODB_URI is missing", () => {
      const prodEnv = {
        APP_ENV: "production",
        NODE_ENV: "production",
        JWT_SECRET: "a-valid-production-quality-secret-with-more-than-32-characters!",
      };
      assert.throws(
        () => validateEnv(prodEnv),
        /MONGODB_URI is strictly required/
      );
    });

    it("allows valid local environment with defaults", () => {
      const localEnv = {
        NODE_ENV: "test",
        JWT_SECRET: "test-jwt-secret-key-32chars-minimum-auth!",
      };
      const parsed = validateEnv(localEnv);
      assert.equal(parsed.APP_ENV, "local");
      assert.equal(parsed.TRUST_PROXY, "0");
      assert.equal(parsed.BUILD_ID, "development");
    });
  });

  describe("4. Database Schema Migration Runner", () => {
    before(async () => {
      // Clear schema_migrations collection before test
      await SchemaMigrationModel.deleteMany({});
    });

    it("reports pending migrations initially", async () => {
      const statuses = await getMigrationStatus();
      assert.ok(statuses.length > 0);
      const m001 = statuses.find((s) => s.name === "001_backfill_user_status_and_roles");
      assert.ok(m001);
      assert.equal(m001?.status, "pending");
    });

    it("executes dry-run without writing to schema_migrations", async () => {
      const result = await runMigrationsUp({ dryRun: true });
      assert.equal(result.dryRun, true);
      assert.ok(result.appliedCount > 0);

      const afterDry = await SchemaMigrationModel.countDocuments();
      assert.equal(afterDry, 0, "Dry run must not create records in schema_migrations");
    });

    it("applies migrations idempotently and records batch in schema_migrations", async () => {
      // Create a test user with missing status and roles
      const rawCollection = mongoose.connection.collection("users");
      const insertRes = await rawCollection.insertOne({
        email: `migration-test-${Date.now()}@example.com`,
        fullName: "Migration Target User",
      });

      const result = await runMigrationsUp({ dryRun: false });
      assert.equal(result.dryRun, false);
      assert.ok(result.appliedCount > 0);
      assert.ok(result.batch >= 1);

      // Verify schema_migrations has recorded it
      const record = await SchemaMigrationModel.findOne({ name: "001_backfill_user_status_and_roles" });
      assert.ok(record);
      assert.equal(record.batch, result.batch);

      // Verify the target user document was backfilled
      const updatedUser = await rawCollection.findOne({ _id: insertRes.insertedId });
      assert.equal(updatedUser?.status, "active");
      assert.deepEqual(updatedUser?.roles, ["seeker"]);
      assert.equal(updatedUser?.tokenVersion, 0);

      // Check migration status is now applied
      const statuses = await getMigrationStatus();
      const m001 = statuses.find((s) => s.name === "001_backfill_user_status_and_roles");
      assert.equal(m001?.status, "applied");

      // Running migrations again is a no-op
      const secondRun = await runMigrationsUp({ dryRun: false });
      assert.equal(secondRun.appliedCount, 0, "Subsequent migration run should do nothing");
    });
  });

  describe("5. Index Verification & Synchronization", () => {
    it("checkAndVerifyIndexes verifies and synchronizes model indexes", async () => {
      const result = await checkAndVerifyIndexes({ apply: true });
      assert.equal(result.applied, true);
      assert.ok(result.reports.length >= 10);

      const jobReport = result.reports.find((r) => r.modelName === "Job");
      assert.ok(jobReport);
      assert.equal(jobReport?.status, "synced");

      const userReport = result.reports.find((r) => r.modelName === "User");
      assert.ok(userReport);
      assert.equal(userReport?.status, "synced");
    });
  });
});
