import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { JobsService } from "../services/jobs.service.js";
import { setAccessToken } from "../services/api.js";

describe("TRUST-001 & TRUST-002: Mobile Job Reporting & Moderation Unit Tests", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setAccessToken("test_user_jwt_token");
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("submits job report with reason and optional details to /jobs/:id/report", async () => {
    let capturedUrl = "";
    let capturedMethod = "";
    let capturedHeaders: Record<string, string> = {};
    let capturedBody: any = null;

    globalThis.fetch = async (url: any, init: any) => {
      capturedUrl = String(url);
      capturedMethod = init?.method || "GET";
      capturedHeaders = init?.headers || {};
      capturedBody = init?.body ? JSON.parse(init.body) : null;

      return {
        ok: true,
        status: 201,
        headers: {
          get: (h: string) => (h === "content-type" ? "application/json" : null),
        },
        json: async () => ({
          success: true,
          message: "Thank you for reporting this job. It has been queued for moderation.",
          reportId: "rep_12345",
          moderationTriggered: true,
        }),
      } as any;
    };

    const res = await JobsService.reportJob(
      "job_test_999",
      "asking_for_money",
      "Demanded Rs 500 registration deposit via GPay."
    );

    assert.equal(res.success, true);
    assert.equal(res.message.includes("queued for moderation"), true);
    assert.equal(capturedUrl.includes("/jobs/job_test_999/report"), true);
    assert.equal(capturedMethod, "POST");
    assert.equal(capturedHeaders["Authorization"], "Bearer test_user_jwt_token");
    assert.equal(capturedBody.reason, "asking_for_money");
    assert.equal(capturedBody.details, "Demanded Rs 500 registration deposit via GPay.");
  });

  it("omits empty details when reporting a job", async () => {
    let capturedBody: any = null;

    globalThis.fetch = async (url: any, init: any) => {
      capturedBody = init?.body ? JSON.parse(init.body) : null;
      return {
        ok: true,
        status: 201,
        headers: {
          get: (h: string) => (h === "content-type" ? "application/json" : null),
        },
        json: async () => ({
          success: true,
          message: "Report received",
          reportId: "rep_999",
        }),
      } as any;
    };

    const res = await JobsService.reportJob("job_abc", "fake_job_or_employer", "   ");
    assert.equal(res.success, true);
    assert.equal(capturedBody.reason, "fake_job_or_employer");
    assert.equal(capturedBody.details, undefined);
  });

  it("gracefully returns error message when user has already reported the job (HTTP 409)", async () => {
    globalThis.fetch = async () => {
      return {
        ok: false,
        status: 409,
        statusText: "Conflict",
        headers: {
          get: (h: string) => (h === "content-type" ? "application/json" : null),
        },
        json: async () => ({
          error: "You have already reported this job. Our safety team is reviewing it.",
        }),
      } as any;
    };

    const res = await JobsService.reportJob("job_dup", "asking_for_money");
    assert.equal(res.success, false);
    assert.equal(res.message.toLowerCase().includes("already reported"), true);
  });

  it("handles unexpected network failure without crashing", async () => {
    globalThis.fetch = async () => {
      throw new Error("Network request timed out");
    };

    const res = await JobsService.reportJob("job_net_fail", "harassment_or_offensive");
    assert.equal(res.success, false);
    assert.equal(res.message.includes("Network request timed out"), true);
  });
});
