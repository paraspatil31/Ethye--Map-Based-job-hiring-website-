import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { StorageService } from "../services/storage.js";
import { SavedJobsService } from "../services/saved-jobs.service.js";
import { ApplicationService } from "../services/application.service.js";
import { setAccessToken } from "../services/api.js";

describe("MOB-008: Saved Jobs & Quick Apply Unit Tests", () => {
  beforeEach(() => {
    StorageService._resetMemoryStore();
    setAccessToken("test_access_token");
  });

  /* ─────────────────────────────────────────────────────────────
   * 1. SavedJobsService Offline & Storage Tests
   * ───────────────────────────────────────────────────────────── */
  describe("1. SavedJobsService Local Storage & Sync", () => {
    it("returns empty array when no jobs are saved", async () => {
      const saved = await SavedJobsService.getLocalSavedJobIds();
      assert.deepEqual(saved, []);
    });

    it("saves job locally and confirms isJobSaved", async () => {
      await SavedJobsService.saveJob("job_001");
      const saved = await SavedJobsService.getLocalSavedJobIds();
      assert.deepEqual(saved, ["job_001"]);

      const isSaved = await SavedJobsService.isJobSaved("job_001");
      assert.equal(isSaved, true);

      const isOtherSaved = await SavedJobsService.isJobSaved("job_999");
      assert.equal(isOtherSaved, false);
    });

    it("deduplicates multiple saves of the same job ID", async () => {
      await SavedJobsService.saveJob("job_001");
      await SavedJobsService.saveJob("job_001");
      await SavedJobsService.saveJob("job_002");

      const saved = await SavedJobsService.getLocalSavedJobIds();
      assert.deepEqual(saved, ["job_001", "job_002"]);
    });

    it("unsaves job ID cleanly", async () => {
      await SavedJobsService.saveJob("job_001");
      await SavedJobsService.saveJob("job_002");
      await SavedJobsService.unsaveJob("job_001");

      const saved = await SavedJobsService.getLocalSavedJobIds();
      assert.deepEqual(saved, ["job_002"]);
      assert.equal(await SavedJobsService.isJobSaved("job_001"), false);
      assert.equal(await SavedJobsService.isJobSaved("job_002"), true);
    });

    it("syncs save with backend when authenticated", async () => {
      let networkCalled = false;
      let requestedUrl = "";
      let methodUsed = "";

      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any, options: any) => {
        networkCalled = true;
        requestedUrl = String(url);
        methodUsed = options?.method || "GET";
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      };

      try {
        await SavedJobsService.saveJob("job_sync_123", true);
        assert.equal(networkCalled, true);
        assert.ok(requestedUrl.includes("/jobs/job_sync_123/save"));
        assert.equal(methodUsed, "POST");
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it("syncs unsave with backend when authenticated", async () => {
      let networkCalled = false;
      let requestedUrl = "";
      let methodUsed = "";

      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any, options: any) => {
        networkCalled = true;
        requestedUrl = String(url);
        methodUsed = options?.method || "GET";
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      };

      try {
        await SavedJobsService.saveJob("job_sync_456", false);
        await SavedJobsService.unsaveJob("job_sync_456", true);
        assert.equal(networkCalled, true);
        assert.ok(requestedUrl.includes("/jobs/job_sync_456/save"));
        assert.equal(methodUsed, "DELETE");
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 2. ApplicationService & Decision D2 Privacy
   * ───────────────────────────────────────────────────────────── */
  describe("2. ApplicationService & D2 Seeker Privacy", () => {
    it("submits 1-tap quick application with note", async () => {
      let postedBody: any = null;

      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any, options: any) => {
        if (String(url).includes("/jobs/job_test_777/apply")) {
          postedBody = JSON.parse(options.body);
          return new Response(
            JSON.stringify({
              success: true,
              application: {
                id: "app_123",
                jobId: "job_test_777",
                status: "applied",
                createdAt: new Date().toISOString(),
              },
            }),
            {
              status: 201,
              headers: { "Content-Type": "application/json" },
            }
          );
        }
        return originalFetch(url, options);
      };

      try {
        const result = await ApplicationService.applyToJob("job_test_777", {
          note: "Available to start immediately with 2 years experience.",
        });

        assert.equal(result.success, true);
        assert.equal(result.application.id, "app_123");
        assert.equal(postedBody.note, "Available to start immediately with 2 years experience.");

        // Decision D2 Seeker Privacy Check: Ensure NO exact GPS coordinates are posted
        assert.equal(postedBody.latitude, undefined);
        assert.equal(postedBody.longitude, undefined);
        assert.equal(postedBody.coords, undefined);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it("retrieves seeker applications list", async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any) => {
        if (String(url).includes("/me/applications")) {
          return new Response(
            JSON.stringify({
              applications: [
                {
                  id: "app_001",
                  jobId: "job_111",
                  status: "applied",
                  createdAt: new Date().toISOString(),
                },
                {
                  id: "app_002",
                  jobId: "job_222",
                  status: "contacted",
                  createdAt: new Date().toISOString(),
                },
              ],
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            }
          );
        }
        throw new Error(`Unexpected fetch ${url}`);
      };

      try {
        const apps = await ApplicationService.getMyApplications();
        assert.equal(apps.length, 2);
        assert.equal(apps[0].id, "app_001");
        assert.equal(apps[1].status, "contacted");
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it("withdraws an existing application", async () => {
      let withdrawCalled = false;
      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any, options: any) => {
        if (String(url).includes("/applications/app_001/withdraw")) {
          withdrawCalled = true;
          return new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return originalFetch(url, options);
      };

      try {
        const success = await ApplicationService.withdrawApplication("app_001");
        assert.equal(success, true);
        assert.equal(withdrawCalled, true);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });
});
