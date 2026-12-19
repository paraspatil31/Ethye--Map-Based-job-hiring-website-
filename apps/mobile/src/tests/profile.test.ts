import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { ProfileService, type SeekerProfile } from "../services/profile.service.js";
import { setAccessToken } from "../services/api.js";

describe("MOB-010: Profile & Settings Unit Tests", () => {
  beforeEach(() => {
    setAccessToken("test_auth_token_seeker");
  });

  /* ─────────────────────────────────────────────────────────────
   * 1. Profile Service CRUD
   * ───────────────────────────────────────────────────────────── */
  describe("1. ProfileService Get & Update", () => {
    it("fetches seeker profile", async () => {
      const mockProfile: SeekerProfile = {
        id: "prof_123",
        preferredCategories: ["Retail & Shop Assistant"],
        skills: ["Cashier", "Customer Service"],
        immediateJoiner: true,
        expectedSalaryMonthly: 25000,
        completenessPercent: 80,
      };

      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any) => {
        if (String(url).includes("/me/seeker-profile")) {
          return new Response(JSON.stringify({ profile: mockProfile }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        throw new Error(`Unexpected fetch: ${url}`);
      };

      try {
        const result = await ProfileService.getProfile();
        assert.ok(result);
        assert.equal(result.id, "prof_123");
        assert.equal(result.immediateJoiner, true);
        assert.deepEqual(result.skills, ["Cashier", "Customer Service"]);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it("updates seeker profile with PUT payload", async () => {
      let putPayload: any = null;

      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any, options: any) => {
        if (String(url).includes("/me/seeker-profile")) {
          putPayload = JSON.parse(options.body);
          assert.equal(options.method, "PUT");
          return new Response(
            JSON.stringify({
              profile: {
                id: "prof_123",
                skills: putPayload.skills,
                immediateJoiner: putPayload.immediateJoiner,
                completenessPercent: 90,
              },
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            }
          );
        }
        return originalFetch(url, options);
      };

      try {
        const updated = await ProfileService.updateProfile({
          skills: ["Cashier", "Inventory", "Tally"],
          immediateJoiner: true,
        });

        assert.equal(updated.id, "prof_123");
        assert.deepEqual(putPayload.skills, ["Cashier", "Inventory", "Tally"]);
        assert.equal(putPayload.immediateJoiner, true);

        // Decision D2 Check: no coordinates in payload
        assert.equal(putPayload.coords, undefined);
        assert.equal(putPayload.latitude, undefined);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 2. Dynamic Completeness Scoring Engine
   * ───────────────────────────────────────────────────────────── */
  describe("2. Profile Completeness Calculation", () => {
    it("assigns 20% baseline to empty profile", () => {
      const score = ProfileService.computeCompleteness(null);
      assert.equal(score, 20);
    });

    it("increases completeness as fields are populated", () => {
      const partial: Partial<SeekerProfile> = {
        preferredCategories: ["Retail & Shop Assistant"],
      };
      const score1 = ProfileService.computeCompleteness(partial as SeekerProfile);
      assert.equal(score1, 45); // 20 + 25

      partial.skills = ["Cashier"];
      const score2 = ProfileService.computeCompleteness(partial as SeekerProfile);
      assert.equal(score2, 70); // 45 + 25

      partial.immediateJoiner = true;
      const score3 = ProfileService.computeCompleteness(partial as SeekerProfile);
      assert.equal(score3, 80); // 70 + 10

      partial.expectedSalaryMonthly = 30000;
      const score4 = ProfileService.computeCompleteness(partial as SeekerProfile);
      assert.equal(score4, 90); // 80 + 10

      partial.bio = "Experienced retail assistant with 3 years in local electronics shops.";
      const score5 = ProfileService.computeCompleteness(partial as SeekerProfile);
      assert.equal(score5, 100); // 90 + 10
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 3. DPDP Act Compliance: Data Portability & Erasure
   * ───────────────────────────────────────────────────────────── */
  describe("3. DPDP Act Data Portability & Erasure", () => {
    it("fetches complete data export package from /api/me/export", async () => {
      const mockExport = {
        meta: {
          exportedAt: "2026-10-25T14:00:00.000Z",
          format: "DPDP_PORTABILITY_JSON",
        },
        user: { fullName: "Rohan Sharma", email: "rohan@example.com" },
        savedJobs: [{ id: "sj_1" }],
        jobAlerts: [{ id: "ja_1" }],
        applications: [{ id: "app_1" }],
      };

      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any) => {
        if (String(url).includes("/me/export")) {
          return new Response(JSON.stringify(mockExport), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        throw new Error(`Unexpected fetch: ${url}`);
      };

      try {
        const exported = await ProfileService.exportAccountData();
        assert.ok(exported);
        assert.equal((exported.meta as any).format, "DPDP_PORTABILITY_JSON");
        assert.equal((exported.user as any).email, "rohan@example.com");
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it("executes account deletion via DELETE /api/me", async () => {
      let deleteMethod: string | null = null;
      let deletePayload: any = null;

      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any, options: any) => {
        if (String(url).includes("/me") && options?.method === "DELETE") {
          deleteMethod = options.method;
          deletePayload = JSON.parse(options.body);
          return new Response(
            JSON.stringify({
              success: true,
              message: "Account and associated personal data successfully deleted",
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            }
          );
        }
        return originalFetch(url, options);
      };

      try {
        const res = await ProfileService.deleteAccount({
          confirmation: "DELETE_MY_ACCOUNT",
        });

        assert.equal(deleteMethod, "DELETE");
        assert.equal(deletePayload.confirmation, "DELETE_MY_ACCOUNT");
        assert.equal(res.success, true);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });
});
