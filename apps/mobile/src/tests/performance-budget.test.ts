import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { clusterJobs } from "../services/cluster.service.js";
import { parseDeepLink, shouldBypassHeroOnLaunch } from "../services/linking.js";
import { refreshAccessTokenSingleFlight, setAccessToken } from "../services/api.js";
import { StorageService } from "../services/storage.js";
import type { JobListItem } from "@workspace/shared";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe("MOB-011: Performance Budgets & Release Readiness Assertions", () => {
  /* ─────────────────────────────────────────────────────────────
   * 1. App Entry & Deep-Link Resolution Latency (< 10ms)
   * ───────────────────────────────────────────────────────────── */
  describe("1. Deep-Link & Launch Decision Latency", () => {
    it("evaluates deep-link parsing in under 5ms", () => {
      const start = performance.now();
      for (let i = 0; i < 100; i++) {
        const parsed = parseDeepLink("https://jobnearby.in/jobs/65f42c12d3b4e5a6f7890123");
        assert.equal(parsed.isDeepLink, true);
        assert.equal(parsed.route, "/jobs/65f42c12d3b4e5a6f7890123");
        assert.equal(parsed.params.id, "65f42c12d3b4e5a6f7890123");
      }
      const elapsed = performance.now() - start;
      const avg = elapsed / 100;
      assert.ok(avg < 5, `Expected avg parse latency < 5ms, got ${avg.toFixed(2)}ms`);
    });

    it("evaluates Decision D6 launch rule in under 2ms", () => {
      const start = performance.now();
      for (let i = 0; i < 100; i++) {
        const bypass = shouldBypassHeroOnLaunch("jobnearby://jobs/test-id-123");
        assert.equal(bypass, true);
      }
      const elapsed = performance.now() - start;
      const avg = elapsed / 100;
      assert.ok(avg < 2, `Expected avg D6 bypass latency < 2ms, got ${avg.toFixed(2)}ms`);
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 2. Clustering Performance Budget (< 50ms for 500 jobs)
   * ───────────────────────────────────────────────────────────── */
  describe("2. Map Clustering Computational Budget", () => {
    it("clusters 500 jobs across Pune in under 50ms", () => {
      // Generate 500 synthetic jobs in a 10 km bounding box
      const baseLat = 18.5204;
      const baseLng = 73.8567;
      const syntheticJobs: JobListItem[] = Array.from({ length: 500 }, (_, i) => ({
        id: `synth_job_${i}`,
        title: `Job ${i}`,
        company: `Company ${i}`,
        category: "Retail & Shop Assistant",
        location: "Pune",
        geoLocation: {
          type: "Point",
          coordinates: [
            baseLng + (Math.sin(i) * 0.05),
            baseLat + (Math.cos(i) * 0.05),
          ],
        },
      }));

      const start = performance.now();
      const clusters = clusterJobs(syntheticJobs, 12, 2.0);
      const duration = performance.now() - start;

      assert.ok(clusters.length > 0, "Clusters should be generated");
      assert.ok(
        duration < 50,
        `Expected 500-job cluster duration < 50ms, took ${duration.toFixed(2)}ms`
      );
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 3. Single-Flight Concurrency Latency (< 100ms for 20 calls)
   * ───────────────────────────────────────────────────────────── */
  describe("3. Auth Mutex Concurrency Latency", () => {
    it("coalesces 20 concurrent refresh attempts seamlessly", async () => {
      StorageService._resetMemoryStore();
      await StorageService.saveRefreshToken("rt_perf_test_token");
      setAccessToken(null);

      // Warm up Web Fetch Response internals outside the timed window so we
      // measure refresh coordination rather than Node's one-time lazy init.
      new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });

      let networkCalls = 0;
      let simulatedDelayMs = 0;
      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any) => {
        if (String(url).includes("/auth/mobile/refresh")) {
          networkCalls++;
          const delayStart = performance.now();
          await new Promise((res) => setTimeout(res, 20)); // 20ms simulated server latency
          simulatedDelayMs = performance.now() - delayStart;
          return new Response(
            JSON.stringify({
              accessToken: "at_perf_rotated_123",
              refreshToken: "rt_perf_rotated_456",
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            }
          );
        }
        return originalFetch(url);
      };

      try {
        const start = performance.now();
        const promises = Array.from({ length: 20 }, () =>
          refreshAccessTokenSingleFlight()
        );
        const dispatchMs = performance.now() - start;
        const tokens = await Promise.all(promises);
        const totalDuration = performance.now() - start;
        const overheadMs = totalDuration - simulatedDelayMs;

        assert.equal(networkCalls, 1, "Exactly 1 network request must be made");
        for (const t of tokens) {
          assert.equal(t, "at_perf_rotated_123");
        }
        assert.ok(
          dispatchMs < 20,
          `Expected 20-call synchronous coalesce dispatch < 20ms, took ${dispatchMs.toFixed(2)}ms`
        );
        assert.ok(
          overheadMs < 50,
          `Expected refresh coordination overhead < 50ms (total ${totalDuration.toFixed(2)}ms, mock delay ${simulatedDelayMs.toFixed(2)}ms), got ${overheadMs.toFixed(2)}ms`
        );
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 4. Google Play Store Permission & Manifest Audits
   * ───────────────────────────────────────────────────────────── */
  describe("4. Google Play Policy & Permission Minimization", () => {
    it("verifies app.json contains strictly minimal permissions", () => {
      const appJsonPath = path.resolve(__dirname, "../../app.json");
      const appJsonRaw = fs.readFileSync(appJsonPath, "utf-8");
      const appJson = JSON.parse(appJsonRaw);

      const androidPerms: string[] = appJson.expo?.android?.permissions || [];
      const blockedPerms: string[] = appJson.expo?.android?.blockedPermissions || [];

      // Required for location search & FCM push
      assert.ok(androidPerms.includes("ACCESS_COARSE_LOCATION"));
      assert.ok(androidPerms.includes("ACCESS_FINE_LOCATION"));
      assert.ok(androidPerms.includes("POST_NOTIFICATIONS"));

      // Forbidden dangerous permissions for privacy
      const forbiddenPermissions = [
        "READ_PHONE_STATE",
        "READ_CONTACTS",
        "ACCESS_BACKGROUND_LOCATION",
        "CAMERA",
        "RECORD_AUDIO",
      ];

      for (const forbidden of forbiddenPermissions) {
        assert.equal(
          androidPerms.includes(forbidden),
          false,
          `Forbidden permission ${forbidden} found in android permissions`
        );
      }

      // Storage permissions explicitly blocked
      assert.ok(blockedPerms.includes("READ_EXTERNAL_STORAGE"));
      assert.ok(blockedPerms.includes("WRITE_EXTERNAL_STORAGE"));

      // Security hardening flags
      assert.equal(appJson.expo?.android?.package, "com.jobnearby.app");
      assert.equal(appJson.expo?.android?.versionCode, 1);
      assert.equal(appJson.expo?.android?.allowBackup, false);
    });

    it("verifies eas.json has production and preview configurations", () => {
      const easJsonPath = path.resolve(__dirname, "../../eas.json");
      const easJsonRaw = fs.readFileSync(easJsonPath, "utf-8");
      const easJson = JSON.parse(easJsonRaw);

      assert.ok(easJson.build?.preview, "Preview profile must exist");
      assert.equal(easJson.build?.preview?.android?.buildType, "apk");

      assert.ok(easJson.build?.production, "Production profile must exist");
      assert.equal(easJson.build?.production?.android?.buildType, "app-bundle");

      assert.ok(easJson.submit?.production?.android?.track === "internal");
    });
  });
});
