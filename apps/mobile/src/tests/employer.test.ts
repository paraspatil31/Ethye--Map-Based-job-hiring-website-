import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { EmployerService, type CreateJobPayload } from "../services/employer.service.js";
import { setAccessToken } from "../services/api.js";

describe("MOB-012: Employer Screens & Candidate Pipeline Unit Tests", () => {
  beforeEach(() => {
    setAccessToken("test_recruiter_access_token");
  });

  /* ─────────────────────────────────────────────────────────────
   * 1. Employer Job Management CRUD
   * ───────────────────────────────────────────────────────────── */
  describe("1. EmployerService Job Management", () => {
    it("fetches recruiter's job listings from /jobs/mine", async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any) => {
        if (String(url).includes("/jobs/mine")) {
          return new Response(
            JSON.stringify({
              jobs: [
                {
                  id: "job_rec_1",
                  title: "Retail Counter Assistant",
                  company: "Metro Mart",
                  category: "Retail & Shop Assistant",
                  status: "active",
                },
                {
                  id: "job_rec_2",
                  title: "Delivery Driver",
                  company: "Metro Mart",
                  category: "Delivery Driver",
                  status: "paused",
                },
              ],
              total: 2,
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            }
          );
        }
        throw new Error(`Unexpected fetch: ${url}`);
      };

      try {
        const jobs = await EmployerService.getMyJobs();
        assert.equal(jobs.length, 2);
        assert.equal(jobs[0].title, "Retail Counter Assistant");
        assert.equal((jobs[1] as any).status, "paused");
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it("posts a new job listing with 5-step stepper payload", async () => {
      let postedBody: any = null;

      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any, options: any) => {
        if (String(url).includes("/jobs") && options.method === "POST") {
          postedBody = JSON.parse(options.body);
          return new Response(
            JSON.stringify({
              job: {
                id: "job_created_123",
                ...postedBody,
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
        const payload: CreateJobPayload = {
          title: "Warehouse Staff",
          company: "Pune Logistics Hub",
          category: "Warehouse & Logistics",
          type: "full-time",
          location: "Hinjawadi, Pune",
          pay: {
            min: 20000,
            max: 28000,
            period: "month",
            currency: "INR",
          },
          skills: ["Inventory", "Packaging"],
          resumePolicy: "not_needed",
        };

        const result = await EmployerService.postJob(payload);
        assert.equal(result.id, "job_created_123");
        assert.equal(postedBody.title, "Warehouse Staff");
        assert.equal(postedBody.resumePolicy, "not_needed");
        assert.deepEqual(postedBody.skills, ["Inventory", "Packaging"]);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it("updates job status to paused or active", async () => {
      let patchBody: any = null;

      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any, options: any) => {
        if (String(url).includes("/jobs/job_rec_1") && options.method === "PATCH") {
          patchBody = JSON.parse(options.body);
          return new Response(
            JSON.stringify({
              job: {
                id: "job_rec_1",
                title: "Retail Counter Assistant",
                status: patchBody.status,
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
        const updated = await EmployerService.updateJob("job_rec_1", {
          status: "paused",
        });
        assert.equal((updated as any).status, "paused");
        assert.equal(patchBody.status, "paused");
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it("deletes a job listing", async () => {
      let deleteCalled = false;

      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any, options: any) => {
        if (String(url).includes("/jobs/job_rec_1") && options.method === "DELETE") {
          deleteCalled = true;
          return new Response(
            JSON.stringify({ message: "Job deleted successfully" }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            }
          );
        }
        return originalFetch(url, options);
      };

      try {
        const success = await EmployerService.deleteJob("job_rec_1");
        assert.equal(success, true);
        assert.equal(deleteCalled, true);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 2. Candidate Applicants Pipeline & Decision D2 Privacy
   * ───────────────────────────────────────────────────────────── */
  describe("2. Candidate Applicants Pipeline & D2 Privacy", () => {
    it("retrieves applicants for a job listing", async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any) => {
        if (String(url).includes("/jobs/job_123/applications")) {
          return new Response(
            JSON.stringify({
              applications: [
                {
                  id: "app_991",
                  jobId: "job_123",
                  seekerId: "seeker_456",
                  fullName: "Rohit Deshmukh",
                  phone: "+919876543210",
                  status: "applied",
                  skills: ["Cashier", "Billing"],
                  immediateJoiner: true,
                  note: "Ready to join immediately.",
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
        throw new Error(`Unexpected fetch: ${url}`);
      };

      try {
        const applicants = await EmployerService.getJobApplicants("job_123");
        assert.equal(applicants.length, 1);
        assert.equal(applicants[0].fullName, "Rohit Deshmukh");
        assert.equal(applicants[0].immediateJoiner, true);

        // Decision D2 Privacy Verification:
        // Employer applicant payload MUST NOT reveal seeker's exact GPS coordinates
        const appPayload: any = applicants[0];
        assert.equal(appPayload.coords, undefined);
        assert.equal(appPayload.latitude, undefined);
        assert.equal(appPayload.longitude, undefined);
        assert.equal(appPayload.geoLocation, undefined);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it("updates candidate status in hiring pipeline", async () => {
      let patchBody: any = null;

      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any, options: any) => {
        if (
          String(url).includes("/applications/app_991/status") &&
          options.method === "PATCH"
        ) {
          patchBody = JSON.parse(options.body);
          return new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return originalFetch(url, options);
      };

      try {
        const success = await EmployerService.updateApplicantStatus(
          "app_991",
          "hired"
        );
        assert.equal(success, true);
        assert.equal(patchBody.status, "hired");
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });
});
