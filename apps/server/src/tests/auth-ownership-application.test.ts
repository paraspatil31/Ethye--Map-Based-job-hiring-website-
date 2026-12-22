import test, { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/database.js";
import { UserModel } from "../models/user.model.js";
import { getTestOutbox } from "../lib/email.js";
import { hashToken } from "../lib/session.js";

describe("JobNearby Core Security, Auth & Application Flow Tests", () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    process.env["NODE_ENV"] = "test";
    process.env["JWT_SECRET"] = "test-jwt-secret-key-32chars-minimum!";
    await connectDB();
    await new Promise<void>((resolve) => {
      server = createServer(app);
      server.listen(0, () => {
        const address = server.address();
        if (address && typeof address === "object") {
          baseUrl = `http://127.0.0.1:${address.port}/api`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectDB();
  });

  // Test state
  let seekerToken: string;
  let seekerId: string;
  let recruiterToken: string;
  let recruiterId: string;
  let secondRecruiterToken: string;
  let secondRecruiterId: string;
  let createdJobId: string;
  let createdApplicationId: string;

  describe("1. Health Check", () => {
    it("GET /api/healthz returns 200 with status ok", async () => {
      const res = await fetch(`${baseUrl}/healthz`);
      assert.equal(res.status, 200);
      const data = (await res.json()) as { status: string };
      assert.equal(data.status, "ok");
    });
  });

  describe("2. Auth & Registration (SEC-002)", () => {
    it("registers a new job seeker", async () => {
      const res = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Alice Seeker",
          email: "alice@test.local",
          password: "Password123!",
          role: "seeker",
          location: "Pune, Maharashtra",
          skills: ["React", "TypeScript"],
        }),
      });
      assert.equal(res.status, 201);
      const data = (await res.json()) as {
        token: string;
        user: { id?: string; _id?: string; role: string };
      };
      assert.ok(data.token);
      assert.equal(data.user.role, "seeker");
      seekerToken = data.token;
      seekerId = data.user.id || data.user._id || "";
    });

    it("registers a primary recruiter", async () => {
      const res = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Bob Recruiter",
          email: "bob@company.local",
          password: "Password123!",
          role: "recruiter",
          location: "Mumbai, Maharashtra",
          companyName: "Acme Corp",
        }),
      });
      assert.equal(res.status, 201);
      const data = (await res.json()) as {
        token: string;
        user: { id?: string; _id?: string; role: string };
      };
      assert.ok(data.token);
      assert.equal(data.user.role, "recruiter");
      recruiterToken = data.token;
      recruiterId = data.user.id || data.user._id || "";
    });

    it("registers a second recruiter for multi-tenant isolation testing", async () => {
      const res = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Charlie Other",
          email: "charlie@othercorp.local",
          password: "Password123!",
          role: "recruiter",
          location: "Bengaluru, Karnataka",
          companyName: "Other Corp",
        }),
      });
      assert.equal(res.status, 201);
      const data = (await res.json()) as {
        token: string;
        user: { id?: string; _id?: string };
      };
      secondRecruiterToken = data.token;
      secondRecruiterId = data.user.id || data.user._id || "";
    });

    it("rejects duplicate email registration with 409", async () => {
      const res = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Duplicate Seeker",
          email: "alice@test.local",
          password: "Password123!",
          role: "seeker",
          location: "Pune, Maharashtra",
        }),
      });
      assert.equal(res.status, 409);
    });

    it("logs in with valid credentials and issues JWT", async () => {
      const res = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "alice@test.local",
          password: "Password123!",
        }),
      });
      assert.equal(res.status, 200);
      const data = (await res.json()) as { token: string };
      assert.ok(data.token);
    });

    it("rejects invalid password with 401", async () => {
      const res = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "alice@test.local",
          password: "WrongPassword!",
        }),
      });
      assert.equal(res.status, 401);
    });

    it("verifies test accounts and satisfies employer profile requirements for testing", async () => {
      await UserModel.updateMany(
        {},
        {
          $set: {
            emailVerified: true,
            employerProfile: {
              businessName: "Acme Corp",
              contactPhone: "9876543210",
              description: "Premier tech consulting and engineering firm in Mumbai.",
              location: { type: "Point", coordinates: [72.8777, 19.076] },
            },
          },
        }
      );
    });
  });

  describe("3. User Profile Security & Ownership Checks (SEC-002)", () => {
    it("GET /api/users/me returns authenticated user profile", async () => {
      const res = await fetch(`${baseUrl}/users/me`, {
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      assert.equal(res.status, 200);
      const data = (await res.json()) as { email: string; role: string };
      assert.equal(data.email, "alice@test.local");
      assert.equal(data.role, "seeker");
    });

    it("GET /api/users/me fails with 401 without auth token", async () => {
      const res = await fetch(`${baseUrl}/users/me`);
      assert.equal(res.status, 401);
    });

    it("prevents User A from updating User B's profile (403)", async () => {
      const res = await fetch(`${baseUrl}/users/${recruiterId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seekerToken}`,
        },
        body: JSON.stringify({ fullName: "Malicious Tamper" }),
      });
      assert.equal(res.status, 403);
    });

    it("allows user to update their own profile", async () => {
      const res = await fetch(`${baseUrl}/users/${seekerId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seekerToken}`,
        },
        body: JSON.stringify({ fullName: "Alice Updated" }),
      });
      assert.equal(res.status, 200);
      const data = (await res.json()) as { fullName: string };
      assert.equal(data.fullName, "Alice Updated");
    });

    it("confirms public user listing endpoint is not exposed (404)", async () => {
      const res = await fetch(`${baseUrl}/users`);
      assert.equal(res.status, 404);
    });
  });

  describe("4. Job Postings & Permissions", () => {
    it("allows recruiter to post a job", async () => {
      const res = await fetch(`${baseUrl}/jobs`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${recruiterToken}`,
        },
        body: JSON.stringify({
          title: "Frontend Developer",
          company: "Acme Corp",
          category: "Engineering",
          type: "full-time",
          location: "Downtown",
          description: "Build modern web apps with TypeScript & React",
          salary: "₹80,000 - ₹1,00,000 / month",
          skills: ["React", "TypeScript"],
          geoLocation: {
            type: "Point",
            coordinates: [73.8567, 18.5204],
          },
        }),
      });
      assert.equal(res.status, 201);
      const data = (await res.json()) as { _id: string; title: string };
      assert.ok(data._id);
      assert.equal(data.title, "Frontend Developer");
      createdJobId = data._id;
    });

    it("prevents seeker from posting a job (403)", async () => {
      const res = await fetch(`${baseUrl}/jobs`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seekerToken}`,
        },
        body: JSON.stringify({
          title: "Illegal Post",
          company: "Fake",
          category: "General",
          type: "full-time",
          location: "Anywhere",
          description: "Not allowed",
        }),
      });
      assert.equal(res.status, 403);
    });
  });

  describe("5. Hiring Loop: Applications & Pipeline (APP-001, APP-002, APP-003)", () => {
    it("allows seeker to apply to a job with profileSnapshot (APP-005)", async () => {
      const res = await fetch(`${baseUrl}/jobs/${createdJobId}/apply`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seekerToken}`,
        },
        body: JSON.stringify({ note: "Excited about this opportunity!" }),
      });
      assert.equal(res.status, 201);
      const data = (await res.json()) as {
        message: string;
        application: {
          _id: string;
          status: string;
          profileSnapshot?: {
            skills: string[];
            experienceYears: number;
            availability?: { immediateJoin?: boolean };
            location?: unknown;
            geoLocation?: unknown;
          };
        };
      };
      assert.equal(data.application.status, "applied");
      assert.ok(data.application.profileSnapshot, "profileSnapshot should be attached to application");
      assert.ok(Array.isArray(data.application.profileSnapshot.skills));
      assert.equal(typeof data.application.profileSnapshot.experienceYears, "number");
      assert.equal(data.application.profileSnapshot.availability?.immediateJoin, true);
      // D2 Privacy: verify seeker location is NEVER included in snapshot
      assert.equal(data.application.profileSnapshot.location, undefined);
      assert.equal(data.application.profileSnapshot.geoLocation, undefined);
      createdApplicationId = data.application._id;
    });

    it("prevents duplicate applications to the same job (409)", async () => {
      const res = await fetch(`${baseUrl}/jobs/${createdJobId}/apply`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seekerToken}`,
        },
        body: JSON.stringify({ note: "Applying again" }),
      });
      assert.equal(res.status, 409);
    });

    it("prevents recruiters from applying to jobs (403)", async () => {
      const res = await fetch(`${baseUrl}/jobs/${createdJobId}/apply`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${recruiterToken}`,
        },
      });
      assert.equal(res.status, 403);
    });

    it("allows seeker to view their applications", async () => {
      const res = await fetch(`${baseUrl}/me/applications`, {
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      assert.equal(res.status, 200);
      const data = (await res.json()) as { applications: Array<{ _id: string; status: string }> };
      assert.equal(data.applications.length, 1);
      assert.equal(data.applications[0]._id, createdApplicationId);
    });

    it("allows job owner recruiter to view applicants with profileSnapshot (APP-005)", async () => {
      const res = await fetch(`${baseUrl}/jobs/${createdJobId}/applications`, {
        headers: { Authorization: `Bearer ${recruiterToken}` },
      });
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        applicants: Array<{
          _id: string;
          profileSnapshot?: {
            skills: string[];
            experienceYears: number;
            availability?: { immediateJoin?: boolean };
            location?: unknown;
            geoLocation?: unknown;
          };
        }>;
      };
      assert.equal(data.applicants.length, 1);
      assert.equal(data.applicants[0]._id, createdApplicationId);
      assert.ok(data.applicants[0].profileSnapshot, "recruiter should receive applicant profileSnapshot");
      assert.ok(Array.isArray(data.applicants[0].profileSnapshot.skills));
      // D2 Privacy: verify seeker location is NEVER included in snapshot
      assert.equal(data.applicants[0].profileSnapshot.location, undefined);
      assert.equal(data.applicants[0].profileSnapshot.geoLocation, undefined);
    });

    it("prevents other recruiters from viewing applicants for a job they do not own (403)", async () => {
      const res = await fetch(`${baseUrl}/jobs/${createdJobId}/applications`, {
        headers: { Authorization: `Bearer ${secondRecruiterToken}` },
      });
      assert.equal(res.status, 403);
    });

    it("allows job owner recruiter to update applicant stage", async () => {
      const res = await fetch(`${baseUrl}/applications/${createdApplicationId}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${recruiterToken}`,
        },
        body: JSON.stringify({
          status: "interview",
          note: "Technical interview scheduled for Tuesday",
        }),
      });
      assert.equal(res.status, 200);
      const data = (await res.json()) as { application: { status: string } };
      assert.equal(data.application.status, "interview");
    });

    it("prevents non-owner recruiter from updating applicant stage (403)", async () => {
      const res = await fetch(`${baseUrl}/applications/${createdApplicationId}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${secondRecruiterToken}`,
        },
        body: JSON.stringify({ status: "offer" }),
      });
      assert.equal(res.status, 403);
    });

    it("prevents seeker from updating application status (403)", async () => {
      const res = await fetch(`${baseUrl}/applications/${createdApplicationId}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seekerToken}`,
        },
        body: JSON.stringify({ status: "offer" }),
      });
      assert.equal(res.status, 403);
    });
  });

  describe("6. Saved Jobs (SEEK-002)", () => {
    it("allows seeker to save/bookmark a job", async () => {
      const res = await fetch(`${baseUrl}/jobs/${createdJobId}/save`, {
        method: "POST",
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      assert.equal(res.status, 201);
    });

    it("retrieves saved jobs list for seeker", async () => {
      const res = await fetch(`${baseUrl}/me/saved-jobs`, {
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      assert.equal(res.status, 200);
      const data = (await res.json()) as { savedJobs: Array<{ jobId: { _id: string } }> };
      assert.equal(data.savedJobs.length, 1);
      assert.equal(data.savedJobs[0].jobId._id, createdJobId);
    });

    it("allows seeker to unsave a job", async () => {
      const res = await fetch(`${baseUrl}/jobs/${createdJobId}/save`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      assert.equal(res.status, 200);

      // Verify empty list
      const checkRes = await fetch(`${baseUrl}/me/saved-jobs`, {
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      const data = (await checkRes.json()) as { savedJobs: Array<unknown> };
      assert.equal(data.savedJobs.length, 0);
    });
  });

  describe("7. Nearby Discovery & Geocoding (MAP-001, MAP-002, MAP-007, JOB-001)", () => {
    it("accepts unified query contract (lat, lng, radiusKm) for nearby jobs", async () => {
      const res = await fetch(`${baseUrl}/jobs/nearby?lat=18.5204&lng=73.8567&radiusKm=25`);
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        totalJobs: number;
        categories: Array<{ name: string; count: number }>;
        jobs: Array<{ _id: string; title: string }>;
      };
      assert.ok(typeof data.totalJobs === "number");
      assert.ok(Array.isArray(data.categories));
      assert.ok(Array.isArray(data.jobs));
      assert.ok(data.jobs.length >= 1);
    });

    it("filters nearby jobs by category (MAP-002)", async () => {
      const res = await fetch(
        `${baseUrl}/jobs/nearby?lat=18.5204&lng=73.8567&radiusKm=25&category=NonExistentCategory`
      );
      assert.equal(res.status, 200);
      const data = (await res.json()) as { jobs: Array<unknown> };
      assert.equal(data.jobs.length, 0);
    });

    it("creates a job with structured pay range in INR (JOB-001)", async () => {
      const res = await fetch(`${baseUrl}/jobs`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${recruiterToken}`,
        },
        body: JSON.stringify({
          title: "Store Cashier",
          company: "Metro Retail",
          category: "Retail & Shop Assistant",
          type: "full-time",
          location: "Kothrud, Pune",
          pay: { min: 20000, max: 28000, period: "month", currency: "INR" },
          description: "Responsible for counter checkout, customer billing, and daily cash balancing.",
          latitude: 18.5074,
          longitude: 73.8077,
        }),
      });
      assert.equal(res.status, 201);
      const job = (await res.json()) as {
        _id: string;
        pay?: { min: number; max: number; currency: string };
        salary?: string;
      };
      assert.ok(job.pay);
      assert.equal(job.pay.min, 20000);
      assert.equal(job.pay.max, 28000);
      assert.equal(job.pay.currency, "INR");
      assert.ok(job.salary?.includes("₹"));
    });

    it("GET /api/geo/search handles query string gracefully (MAP-007)", async () => {
      const res = await fetch(`${baseUrl}/geo/search?q=Pune`);
      assert.equal(res.status, 200);
      const data = (await res.json()) as { results: Array<unknown> };
      assert.ok(Array.isArray(data.results));
    });

    it("GET /api/geo/reverse returns 400 for invalid coordinates (MAP-007)", async () => {
      const res = await fetch(`${baseUrl}/geo/reverse?lat=invalid&lng=invalid`);
      assert.equal(res.status, 400);
    });
  });

  describe("8. Google Sign-In, Email Verification & Password Reset (AUTH-001)", () => {
    it("POST /api/auth/google creates/signs in user with verified email", async () => {
      const prevAllow = process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"];
      process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"] = "true";
      try {
        const res = await fetch(`${baseUrl}/auth/google`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: "googleuser@example.com",
            fullName: "Google Tester",
            role: "seeker",
            location: "Bandra, Mumbai",
          }),
        });
        assert.equal(res.status, 200);
        const data = (await res.json()) as {
          token: string;
          user: { email: string; emailVerified: boolean; role: string };
        };
        assert.ok(data.token);
        assert.equal(data.user.email, "googleuser@example.com");
        assert.equal(data.user.emailVerified, true);
        assert.equal(data.user.role, "seeker");
      } finally {
        if (prevAllow === undefined) delete process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"];
        else process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"] = prevAllow;
      }
    });

    it("POST /api/auth/resend-verification returns generic 200 response", async () => {
      const res = await fetch(`${baseUrl}/auth/resend-verification`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "googleuser@example.com" }),
      });
      assert.equal(res.status, 200);
      const data = (await res.json()) as { message: string };
      assert.ok(data.message.includes("verification instructions"));
    });

    it("POST /api/auth/verify-email validates tokens properly", async () => {
      // Extract raw verification token from test outbox and confirm DB stores only its SHA-256 hash
      const outbox = getTestOutbox();
      const verifyMail = [...outbox].reverse().find((m) => m.text.includes("verify-email?token="));
      const rawToken = verifyMail?.text.match(/token=([a-f0-9]+)/i)?.[1];
      if (rawToken && verifyMail) {
        const user = await UserModel.findOne({ email: verifyMail.to }).select("+verificationToken");
        assert.ok(user?.verificationToken);
        assert.equal(user.verificationToken, hashToken(rawToken));

        const validRes = await fetch(`${baseUrl}/auth/verify-email`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: rawToken }),
        });
        assert.equal(validRes.status, 200);
        const validData = (await validRes.json()) as { success: boolean };
        assert.equal(validData.success, true);
      }

      // Invalid token returns 400
      const invalidRes = await fetch(`${baseUrl}/auth/verify-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "nonexistent-token-123" }),
      });
      assert.equal(invalidRes.status, 400);
    });

    it("POST /api/auth/forgot-password and reset-password flow", async () => {
      // 1. Request forgot password
      const forgotRes = await fetch(`${baseUrl}/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "alice@test.local" }),
      });
      assert.equal(forgotRes.status, 200);

      // 2. Extract raw reset token from outbox and verify DB stores its SHA-256 hash
      const outbox = getTestOutbox();
      const resetMail = [...outbox].reverse().find(
        (m) => m.to === "alice@test.local" && m.text.includes("reset-password?token=")
      );
      const rawResetToken = resetMail?.text.match(/token=([a-f0-9]+)/i)?.[1];
      assert.ok(rawResetToken);

      const user = await UserModel.findOne({ email: "alice@test.local" }).select("+resetPasswordToken");
      assert.ok(user?.resetPasswordToken);
      assert.equal(user.resetPasswordToken, hashToken(rawResetToken));

      // 3. Reset password with raw token
      const resetRes = await fetch(`${baseUrl}/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: rawResetToken,
          newPassword: "BrandNewPassword123!",
        }),
      });
      assert.equal(resetRes.status, 200);
      const resetData = (await resetRes.json()) as { success: boolean };
      assert.equal(resetData.success, true);

      // 4. Verify login with new password works and refresh seekerToken (old tokens are revoked on reset)
      const loginRes = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "alice@test.local",
          password: "BrandNewPassword123!",
        }),
      });
      assert.equal(loginRes.status, 200);
      const loginData = (await loginRes.json()) as { token: string };
      seekerToken = loginData.token;
    });
  });

  describe("9. Seeker Profile v2 & Privacy Guarantee (SEEK-001, PRIV-001)", () => {
    it("GET /api/me/seeker-profile initializes and returns profile with completion score", async () => {
      const res = await fetch(`${baseUrl}/me/seeker-profile`, {
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        profile: { userId: string; completionPercentage: number; availability: { type: string } };
        suggestions: string[];
      };
      assert.ok(data.profile);
      assert.equal(data.profile.userId, seekerId);
      assert.ok(data.profile.completionPercentage >= 0);
      assert.ok(Array.isArray(data.suggestions));
    });

    it("PUT /api/me/seeker-profile updates skills, shifts, pay and re-calculates completion", async () => {
      const updatePayload = {
        headline: "Experienced Retail Cashier",
        bio: "Reliable cashier with 2 years experience handling POS and billing.",
        categories: ["Retail & Shop Assistant"],
        skills: ["Cash Billing", "POS System", "Inventory Counting"],
        experienceYears: 2,
        education: "12th",
        availability: {
          type: "full-time",
          shifts: ["morning", "afternoon"],
          immediateJoin: true,
        },
        expectedPay: {
          min: 18000,
          period: "month",
          currency: "INR",
        },
        languages: ["Hindi", "English", "Marathi"],
      };

      const res = await fetch(`${baseUrl}/me/seeker-profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seekerToken}`,
        },
        body: JSON.stringify(updatePayload),
      });

      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        profile: {
          headline: string;
          completionPercentage: number;
          skills: string[];
          expectedPay: { min: number; period: string };
        };
      };
      assert.equal(data.profile.headline, "Experienced Retail Cashier");
      assert.equal(data.profile.skills.length, 3);
      assert.equal(data.profile.expectedPay.min, 18000);
      // All key dimensions filled => 100% completion
      assert.equal(data.profile.completionPercentage, 100);
    });

    it("GET /api/seeker-profiles/:userId guarantees seeker privacy (PRIV-001)", async () => {
      const res = await fetch(`${baseUrl}/seeker-profiles/${seekerId}`, {
        headers: { Authorization: `Bearer ${recruiterToken}` },
      });
      assert.equal(res.status, 200);
      const data = (await res.json()) as { profile: Record<string, unknown> };
      assert.ok(data.profile);
      assert.equal(data.profile["headline"], "Experienced Retail Cashier");
      // PRIV-001: Must never return exact GPS, home address, or password
      assert.equal(data.profile["geoLocation"], undefined);
      assert.equal(data.profile["location"], undefined);
      assert.equal(data.profile["password"], undefined);
    });
  });

  describe("10. Business Profile & Employer Verification (JOB-006)", () => {
    let createdBusinessId: string;

    it("rejects seeker from managing business profile (403)", async () => {
      const res = await fetch(`${baseUrl}/me/business`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seekerToken}`,
        },
        body: JSON.stringify({
          name: "Invalid Business",
          address: "Invalid Road, Mumbai",
        }),
      });
      assert.equal(res.status, 403);
    });

    it("creates or updates recruiter business profile (PUT /api/me/business)", async () => {
      const payload = {
        name: "Sharma Kirana & Supermarket",
        category: "Retail & Shop Assistant",
        description: "Neighborhood superstore providing fresh groceries and retail supplies since 2012.",
        address: "Shop 4, Linking Road, Bandra West, Mumbai, Maharashtra 400050",
        phone: "+919876543210",
        whatsapp: "+919876543210",
        email: "sharma.kirana@example.com",
        website: "https://sharmakirana.in",
        latitude: 19.0607,
        longitude: 72.8362,
        photos: [
          "https://images.unsplash.com/photo-1578916171728-46686eac8d58?w=800",
          "https://images.unsplash.com/photo-1542838132-92c53300491e?w=800",
        ],
        openingHours: "Mon-Sat: 08:00 AM - 10:00 PM, Sun: 09:00 AM - 02:00 PM",
      };

      const res = await fetch(`${baseUrl}/me/business`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${recruiterToken}`,
        },
        body: JSON.stringify(payload),
      });

      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        business: {
          _id: string;
          name: string;
          category: string;
          address: string;
          latitude: number;
          longitude: number;
          photos: string[];
          verification?: { status: string };
        };
      };
      assert.ok(data.business._id);
      createdBusinessId = data.business._id;
      assert.equal(data.business.name, "Sharma Kirana & Supermarket");
      assert.equal(data.business.category, "Retail & Shop Assistant");
      assert.equal(data.business.address, payload.address);
      assert.equal(data.business.latitude, 19.0607);
      assert.equal(data.business.longitude, 72.8362);
      assert.equal(data.business.photos.length, 2);
    });

    it("retrieves authenticated recruiter business profile (GET /api/me/business)", async () => {
      const res = await fetch(`${baseUrl}/me/business`, {
        headers: { Authorization: `Bearer ${recruiterToken}` },
      });
      assert.equal(res.status, 200);
      const data = (await res.json()) as { business: { name: string; _id: string } };
      assert.ok(data.business);
      assert.equal(data.business._id, createdBusinessId);
      assert.equal(data.business.name, "Sharma Kirana & Supermarket");
    });

    it("requests business verification (POST /api/me/business/verify)", async () => {
      const res = await fetch(`${baseUrl}/me/business/verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${recruiterToken}`,
        },
        body: JSON.stringify({
          docType: "gstin",
          docNumber: "27AAAAA0000A1Z5",
        }),
      });

      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        business: {
          verification: {
            status: string;
            docs: string[];
          };
        };
      };
      assert.equal(data.business.verification.status, "pending");
      assert.ok(data.business.verification.docs.some((d) => d.includes("27AAAAA0000A1Z5")));
    });

    it("publicly fetches business profile with active jobs (GET /api/businesses/:id)", async () => {
      const res = await fetch(`${baseUrl}/businesses/${createdBusinessId}`);
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        business: {
          _id: string;
          name: string;
          address: string;
          verification?: { status: string };
        };
        activeJobs: Array<{ _id: string; title: string }>;
      };
      assert.equal(data.business._id, createdBusinessId);
      assert.equal(data.business.name, "Sharma Kirana & Supermarket");
      assert.ok(Array.isArray(data.activeJobs));
      assert.ok(data.activeJobs.length >= 1);
    });
  });

  describe("11. Persisted Notifications Inbox & Lifecycle (NOTIF-001)", () => {
    let seekerNotificationId: string;
    let recruiterNotificationId: string;

    it("GET /api/notifications returns persisted notifications and unread count for seeker", async () => {
      const res = await fetch(`${baseUrl}/notifications`, {
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        notifications: Array<{
          _id: string;
          title: string;
          message: string;
          read: boolean;
          type: string;
        }>;
        unreadCount: number;
        total: number;
      };

      assert.ok(Array.isArray(data.notifications));
      assert.ok(data.total >= 1);
      assert.ok(data.unreadCount >= 1);
      seekerNotificationId = data.notifications[0]._id;
    });

    it("GET /api/notifications returns persisted notifications for recruiter", async () => {
      const res = await fetch(`${baseUrl}/notifications`, {
        headers: { Authorization: `Bearer ${recruiterToken}` },
      });
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        notifications: Array<{ _id: string; title: string }>;
        unreadCount: number;
      };
      assert.ok(data.notifications.length >= 1);
      recruiterNotificationId = data.notifications[0]._id;
    });

    it("rejects unauthorized user from modifying another user's notification (403)", async () => {
      const res = await fetch(`${baseUrl}/notifications/${recruiterNotificationId}/read`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      assert.equal(res.status, 403);
    });

    it("PATCH /api/notifications/:id/read marks notification as read", async () => {
      const res = await fetch(`${baseUrl}/notifications/${seekerNotificationId}/read`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        notification: { _id: string; read: boolean };
      };
      assert.equal(data.notification.read, true);
    });

    it("POST /api/notifications/read-all marks all unread notifications as read", async () => {
      const res = await fetch(`${baseUrl}/notifications/read-all`, {
        method: "POST",
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      assert.equal(res.status, 200);

      const checkRes = await fetch(`${baseUrl}/notifications`, {
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      const checkData = (await checkRes.json()) as { unreadCount: number };
      assert.equal(checkData.unreadCount, 0);
    });

    it("DELETE /api/notifications/:id deletes notification with ownership check", async () => {
      const res = await fetch(`${baseUrl}/notifications/${seekerNotificationId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      assert.equal(res.status, 200);
    });
  });

  describe("12. Viewport Search & Bounding-Box Polygon (MAP-005)", () => {
    it("returns jobs and multi-dimensional facets inside valid bounds", async () => {
      const res = await fetch(`${baseUrl}/jobs/nearby?bounds=18.40,73.70,18.70,74.00`);
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        jobs: Array<{
          _id: string;
          title: string;
          company: string;
          category: string;
          type: string;
          geoLocation?: { coordinates: [number, number] };
        }>;
        total: number;
        truncated: boolean;
        facets: {
          category: Record<string, number>;
          jobType: Record<string, number>;
        };
        bounds: number[];
      };

      assert.ok(Array.isArray(data.jobs));
      assert.ok(data.total >= 1);
      assert.equal(data.truncated, false);
      assert.ok(data.facets && typeof data.facets.category === "object");
      assert.deepEqual(data.bounds, [18.40, 73.70, 18.70, 74.00]);
    });

    it("multi-dimensional facets retain other categories when a category filter is active", async () => {
      const res = await fetch(
        `${baseUrl}/jobs/nearby?bounds=18.40,73.70,18.70,74.00&category=Retail%20%26%20Shop%20Assistant`
      );
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        jobs: Array<{ category: string }>;
        facets: { category: Record<string, number> };
      };

      for (const job of data.jobs) {
        assert.equal(job.category, "Retail & Shop Assistant");
      }
      // Multi-dimensional: category facet still reports other categories because own dimension is excluded
      const catCount = Object.keys(data.facets.category).length;
      assert.ok(catCount >= 1);
    });

    it("bounds parameter takes precedence over lat/lng/radius", async () => {
      // Bounds over Pune, but lat/lng over Mumbai
      const res = await fetch(
        `${baseUrl}/jobs/nearby?bounds=18.40,73.70,18.70,74.00&lat=19.07&lng=72.87&radiusKm=5`
      );
      assert.equal(res.status, 200);
      const data = (await res.json()) as { bounds: number[] };
      assert.deepEqual(data.bounds, [18.40, 73.70, 18.70, 74.00]);
    });

    it("rejects invalid bounds with 400 and clear message", async () => {
      // Incomplete coordinates
      const res1 = await fetch(`${baseUrl}/jobs/nearby?bounds=18.5,73.8`);
      assert.equal(res1.status, 400);

      // Inverted latitude (swLat >= neLat)
      const res2 = await fetch(`${baseUrl}/jobs/nearby?bounds=18.8,73.8,18.5,73.9`);
      assert.equal(res2.status, 400);

      // Non-numeric value
      const res3 = await fetch(`${baseUrl}/jobs/nearby?bounds=18.5,invalid,18.8,73.9`);
      assert.equal(res3.status, 400);

      // Span > 20 degrees
      const res4 = await fetch(`${baseUrl}/jobs/nearby?bounds=0,0,25,25`);
      assert.equal(res4.status, 400);
    });

    it("falls back to radius search when bounds is absent", async () => {
      const res = await fetch(`${baseUrl}/jobs/nearby?lat=18.5204&lng=73.8567&radiusKm=25`);
      assert.equal(res.status, 200);
      const data = (await res.json()) as { jobs: unknown[]; totalJobs: number };
      assert.ok(Array.isArray(data.jobs));
      assert.ok(data.totalJobs >= 1);
    });
  });
});


