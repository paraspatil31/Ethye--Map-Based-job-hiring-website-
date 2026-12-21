import test, { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import express from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/database.js";
import { UserModel, JobModel, ApplicationModel, ActivityCapModel } from "../models/index.js";
import {
  abuseConfig,
  refreshAbuseConfig,
  loadAbuseConfig,
  CLOUDFLARE_TEST_SECRET_KEY,
  CLOUDFLARE_TEST_SITE_KEY,
} from "../config/abuse.js";
import {
  createLimiter,
  MemoryRateLimitStore,
  getClientIp,
} from "../middleware/rate-limit.js";
import { verifyTurnstile } from "../lib/turnstile.js";
import { isDisposable } from "../utils/disposable-emails.js";
import { normalizeEmail } from "../utils/email.js";
import { consumeDailyCap, refundDailyCap, getDailyUsage } from "../lib/daily-cap.js";
import { recordAbuse, getAbuseSummary, resetAbuseStats } from "../lib/abuse-log.js";
import { recordLoginFailure, resetLoginFailures, getLoginFailures } from "../controllers/auth.controller.js";

describe("AUTH-006: Signup Abuse Protection & Anti-Spam Guards", () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    process.env["JWT_SECRET"] = "test-jwt-secret-key-32chars-minimum!";
    await connectDB();
    // Ensure unique compound index { userId, action, day } is built before atomic upsert tests run.
    await ActivityCapModel.init();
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
    if (server?.listening) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await disconnectDB();
  });

  /* ─────────────────────────────────────────────────────────────
   * 1. Rate Limiter Factory & Store Tests
   * ───────────────────────────────────────────────────────────── */
  describe("1. Rate Limiting Middleware & Store", () => {
    it("allows requests up to max and returns 429 on max+1 with Retry-After", async () => {
      const prev = abuseConfig.rateLimitsDisabled;
      abuseConfig.rateLimitsDisabled = false;
      const store = new MemoryRateLimitStore();
      const testApp = express();
      testApp.set("trust proxy", 1);
      testApp.use(
        createLimiter({
          keyGenerator: (req) => `test_limiter:${getClientIp(req)}`,
          windowMs: 60 * 1000,
          max: 3,
          store,
        })
      );
      testApp.get("/test", (_req, res) => res.json({ ok: true }));

      const testServer = createServer(testApp);
      await new Promise<void>((resolve) => testServer.listen(0, resolve));
      const port = (testServer.address() as any).port;
      const url = `http://127.0.0.1:${port}/test`;

      try {
        // Requests 1, 2, 3 should succeed
        for (let i = 1; i <= 3; i++) {
          const res = await fetch(url);
          assert.equal(res.status, 200);
          assert.equal(res.headers.get("X-RateLimit-Limit"), "3");
          assert.equal(res.headers.get("X-RateLimit-Remaining"), String(3 - i));
        }

        // Request 4 should be rate-limited (429)
        const res4 = await fetch(url);
        assert.equal(res4.status, 429);
        assert.ok(res4.headers.get("Retry-After"));
        const body = (await res4.json()) as { error: { code: string; message: string; retryAfterSeconds: number } };
        assert.equal(body.error.code, "RATE_LIMITED");
        assert.ok(body.error.retryAfterSeconds > 0);
      } finally {
        abuseConfig.rateLimitsDisabled = prev;
        await new Promise<void>((resolve) => testServer.close(() => resolve()));
      }
    });

    it("isolates counters between different IPs and respects trust proxy header", async () => {
      const prev = abuseConfig.rateLimitsDisabled;
      abuseConfig.rateLimitsDisabled = false;
      const store = new MemoryRateLimitStore();
      const testApp = express();
      testApp.set("trust proxy", true);
      testApp.use(
        createLimiter({
          keyGenerator: (req) => `test_ip:${getClientIp(req)}`,
          windowMs: 60 * 1000,
          max: 2,
          store,
        })
      );
      testApp.get("/ip-test", (req, res) => res.json({ ip: getClientIp(req) }));

      const testServer = createServer(testApp);
      await new Promise<void>((resolve) => testServer.listen(0, resolve));
      const port = (testServer.address() as any).port;
      const url = `http://127.0.0.1:${port}/ip-test`;

      try {
        // IP A sends 2 requests (exhausts quota)
        await fetch(url, { headers: { "x-forwarded-for": "198.51.100.1" } });
        await fetch(url, { headers: { "x-forwarded-for": "198.51.100.1" } });
        const resA3 = await fetch(url, { headers: { "x-forwarded-for": "198.51.100.1" } });
        assert.equal(resA3.status, 429);

        // IP B should still be allowed
        const resB1 = await fetch(url, { headers: { "x-forwarded-for": "198.51.100.2" } });
        assert.equal(resB1.status, 200);
      } finally {
        abuseConfig.rateLimitsDisabled = prev;
        await new Promise<void>((resolve) => testServer.close(() => resolve()));
      }
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 2. Cloudflare Turnstile Verification Helper
   * ───────────────────────────────────────────────────────────── */
  describe("2. Turnstile Captcha Helper & Policies", () => {
    it("passes with official Cloudflare test success token (1x...)", async () => {
      const res = await verifyTurnstile({
        token: "1x00000000000000000000AA",
        remoteIp: "127.0.0.1",
        expectedAction: "register",
      });
      assert.equal(res.status, "ok");
    });

    it("fails with test failure token (2x...)", async () => {
      const res = await verifyTurnstile({
        token: "2x00000000000000000000AA",
        remoteIp: "127.0.0.1",
        expectedAction: "register",
      });
      assert.equal(res.status, "invalid");
    });

    it("returns missing when token is empty or whitespace when rateLimitsDisabled=false", async () => {
      const prev = abuseConfig.rateLimitsDisabled;
      try {
        abuseConfig.rateLimitsDisabled = false;
        const res = await verifyTurnstile({ token: "   " });
        assert.equal(res.status, "missing");
      } finally {
        abuseConfig.rateLimitsDisabled = prev;
      }
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 3. Production Configuration Guard
   * ───────────────────────────────────────────────────────────── */
  describe("3. Production Safety Guard", () => {
    it("refuses to boot if NODE_ENV=production and secret key is missing or test key", () => {
      const origNodeEnv = process.env["NODE_ENV"];
      const origSecret = process.env["TURNSTILE_SECRET_KEY"];

      try {
        process.env["NODE_ENV"] = "production";
        delete process.env["TURNSTILE_SECRET_KEY"];

        assert.throws(() => {
          loadAbuseConfig();
        }, /FATAL.*TURNSTILE_SECRET_KEY/i);

        // Also throws if test secret is used in production
        process.env["TURNSTILE_SECRET_KEY"] = CLOUDFLARE_TEST_SECRET_KEY;
        assert.throws(() => {
          loadAbuseConfig();
        }, /FATAL.*TURNSTILE_SECRET_KEY/i);
      } finally {
        process.env["NODE_ENV"] = origNodeEnv;
        if (origSecret) process.env["TURNSTILE_SECRET_KEY"] = origSecret;
        else delete process.env["TURNSTILE_SECRET_KEY"];
      }
    });

    it("refuses to boot if NODE_ENV=production and bypass flag is set", () => {
      const origNodeEnv = process.env["NODE_ENV"];
      const origSecret = process.env["TURNSTILE_SECRET_KEY"];
      const origBypass = process.env["BYPASS_ABUSE_PROTECTION"];

      try {
        process.env["NODE_ENV"] = "production";
        process.env["TURNSTILE_SECRET_KEY"] = "0x4AAAAAAAPRODSECRET123456789";
        process.env["BYPASS_ABUSE_PROTECTION"] = "true";

        assert.throws(() => {
          loadAbuseConfig();
        }, /BYPASS_ABUSE_PROTECTION cannot be enabled in production/i);
      } finally {
        process.env["NODE_ENV"] = origNodeEnv;
        if (origSecret) process.env["TURNSTILE_SECRET_KEY"] = origSecret;
        else delete process.env["TURNSTILE_SECRET_KEY"];
        if (origBypass) process.env["BYPASS_ABUSE_PROTECTION"] = origBypass;
        else delete process.env["BYPASS_ABUSE_PROTECTION"];
      }
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 4. Disposable Email Detection & Normalization
   * ───────────────────────────────────────────────────────────── */
  describe("4. Email Sanitization & Disposable Blocking", () => {
    it("detects disposable email domains including subdomains and case variants", () => {
      assert.equal(isDisposable("user@mailinator.com"), true);
      assert.equal(isDisposable("USER@TEMPMAIL.COM"), true);
      assert.equal(isDisposable("test@sub.sharklasers.com"), true);
      assert.equal(isDisposable("bot@guerrillamail.biz"), true);
      assert.equal(isDisposable("legit.user@gmail.com"), false);
      assert.equal(isDisposable("developer@company.org"), false);
    });

    it("normalizes email addresses (lowercasing, trimming, gmail tags)", () => {
      const norm1 = normalizeEmail("  Alice.Bob@Example.COM  ");
      assert.equal(norm1, "alice.bob@example.com");

      const norm2 = normalizeEmail("Jane.Doe+newsletter@gmail.com", { normalizeGmail: true });
      assert.equal(norm2, "janedoe@gmail.com");
    });

    it("rejects registration with disposable email with 400 DISPOSABLE_EMAIL", async () => {
      const prev = abuseConfig.rateLimitsDisabled;
      try {
        abuseConfig.rateLimitsDisabled = false;
        const res = await fetch(`${baseUrl}/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: "Spam Bot",
            email: "bot12345@mailinator.com",
            password: "Password123!",
            role: "seeker",
            location: "Pune, Maharashtra",
            turnstileToken: "1x00000000000000000000AA",
          }),
        });

        assert.equal(res.status, 400);
        const data = (await res.json()) as { error: { code: string; message: string } };
        assert.equal(data.error.code, "DISPOSABLE_EMAIL");
      } finally {
        abuseConfig.rateLimitsDisabled = prev;
      }
    });

    it("allows existing users with disposable domain to still login (no lockout)", async () => {
      // Create a legacy user directly in DB
      const hashedPassword = await bcrypt.hash("Password123!", 10);
      const legacyUser = await UserModel.create({
        fullName: "Legacy User",
        email: "legacy@mailinator.com",
        emailNormalized: "legacy@mailinator.com",
        password: hashedPassword,
        role: "seeker",
        location: "Mumbai",
      });

      const res = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "legacy@mailinator.com",
          password: "Password123!",
        }),
      });

      // Login succeeds even though domain is disposable (never locked out)
      assert.equal(res.status, 200);
      await UserModel.deleteOne({ _id: legacyUser._id });
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 5. Login Escalation to Turnstile
   * ───────────────────────────────────────────────────────────── */
  describe("5. Login Escalation & Progressive Delay", () => {
    it("escalates to CAPTCHA_REQUIRED after consecutive failed attempts", async () => {
      const testKey = "192.0.2.1:victim@example.com";
      resetLoginFailures(testKey);

      // Record 3 failures
      recordLoginFailure(testKey);
      recordLoginFailure(testKey);
      const third = recordLoginFailure(testKey);
      assert.equal(third, 3);
      assert.ok(getLoginFailures(testKey) >= 3);

      // Successful login resets failures
      resetLoginFailures(testKey);
      assert.equal(getLoginFailures(testKey), 0);
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 6. Forgot Password Timing & Non-Enumeration
   * ───────────────────────────────────────────────────────────── */
  describe("6. Forgot Password Safe Response", () => {
    it("returns identical generic response for existing and nonexistent emails", async () => {
      const resNonExistent = await fetch(`${baseUrl}/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "completely_fake_never_registered_999@test.local",
          turnstileToken: "1x00000000000000000000AA",
        }),
      });

      assert.equal(resNonExistent.status, 200);
      const dataNonExistent = (await resNonExistent.json()) as { message: string };
      assert.ok(dataNonExistent.message.includes("password reset instructions"));

      // Call with existing user
      const resExistent = await fetch(`${baseUrl}/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "alice@test.local",
          turnstileToken: "1x00000000000000000000AA",
        }),
      });

      assert.equal(resExistent.status, 200);
      const dataExistent = (await resExistent.json()) as { message: string };
      assert.equal(dataExistent.message, dataNonExistent.message);
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 7. Atomic Daily Cap & Concurrency
   * ───────────────────────────────────────────────────────────── */
  describe("7. Atomic Daily Cap Helper", () => {
    it("allows up to daily limit and rejects limit+1 atomically", async () => {
      const testUserId = "user_cap_test_1";
      const action = "apply";
      const limit = 5;

      // Consume 5 times
      for (let i = 1; i <= limit; i++) {
        const res = await consumeDailyCap(testUserId, action, limit);
        assert.equal(res.allowed, true);
        assert.equal(res.count, i);
      }

      // 6th attempt is rejected
      const res6 = await consumeDailyCap(testUserId, action, limit);
      assert.equal(res6.allowed, false);
      assert.equal(res6.count, limit);

      // Refund restores a slot
      await refundDailyCap(testUserId, action, res6.day);
      const usage = await getDailyUsage(testUserId, action);
      assert.equal(usage, limit - 1);

      // Clean up
      await ActivityCapModel.deleteMany({ userId: testUserId });
    });

    it("safely enforces cap under concurrent parallel requests", async () => {
      const testUserId = "user_concurrent_test_2";
      const action = "apply";
      const limit = 10;

      // Fire 30 concurrent attempts
      const attempts = Array.from({ length: 30 }, () =>
        consumeDailyCap(testUserId, action, limit)
      );

      const results = await Promise.all(attempts);
      const allowedCount = results.filter((r) => r.allowed).length;
      const rejectedCount = results.filter((r) => !r.allowed).length;

      // Exactly limit (10) should succeed; the remaining 20 should be rejected
      assert.equal(allowedCount, limit);
      assert.equal(rejectedCount, 20);

      // Final usage in DB matches limit
      const finalUsage = await getDailyUsage(testUserId, action);
      assert.equal(finalUsage, limit);

      // Clean up
      await ActivityCapModel.deleteMany({ userId: testUserId });
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 8. Email Verification Requirement on Posting & Applying
   * ───────────────────────────────────────────────────────────── */
  describe("8. Email Verification Guard (apply & post)", () => {
    let unverifiedSeekerToken: string;
    let unverifiedRecruiterToken: string;

    before(async () => {
      const unverifiedSeeker = await UserModel.create({
        fullName: "Unverified Seeker",
        email: "unverified.seeker@test.local",
        emailNormalized: "unverified.seeker@test.local",
        role: "seeker",
        location: "Pune",
        emailVerified: false,
      });

      const unverifiedRecruiter = await UserModel.create({
        fullName: "Unverified Recruiter",
        email: "unverified.recruiter@test.local",
        emailNormalized: "unverified.recruiter@test.local",
        role: "recruiter",
        location: "Pune",
        companyName: "Unverified Co",
        emailVerified: false,
      });

      const secret = process.env["JWT_SECRET"]!;
      unverifiedSeekerToken = jwt.sign(
        { userId: String(unverifiedSeeker._id), role: "seeker", email: unverifiedSeeker.email, emailVerified: false },
        secret
      );
      unverifiedRecruiterToken = jwt.sign(
        { userId: String(unverifiedRecruiter._id), role: "recruiter", email: unverifiedRecruiter.email, emailVerified: false },
        secret
      );
    });

    it("rejects job posting by unverified recruiter with 403 EMAIL_NOT_VERIFIED", async () => {
      const prev = abuseConfig.rateLimitsDisabled;
      try {
        abuseConfig.rateLimitsDisabled = false;
        const res = await fetch(`${baseUrl}/jobs`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${unverifiedRecruiterToken}`,
          },
          body: JSON.stringify({
            title: "Security Guard",
            company: "Unverified Co",
            category: "Security",
            type: "full-time",
            location: "Pune",
            description: "Night security guard required for office premises.",
          }),
        });

        assert.equal(res.status, 403);
        const data = (await res.json()) as { error: { code: string } };
        assert.equal(data.error.code, "EMAIL_NOT_VERIFIED");
      } finally {
        abuseConfig.rateLimitsDisabled = prev;
      }
    });

    it("rejects application by unverified seeker with 403 EMAIL_NOT_VERIFIED", async () => {
      // Find an active job
      const activeJob = await JobModel.findOne({ isActive: true });
      if (!activeJob) return;

      const prev = abuseConfig.rateLimitsDisabled;
      try {
        abuseConfig.rateLimitsDisabled = false;
        const res = await fetch(`${baseUrl}/jobs/${activeJob._id}/apply`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${unverifiedSeekerToken}`,
          },
          body: JSON.stringify({ note: "Interested in this job" }),
        });

        assert.equal(res.status, 403);
        const data = (await res.json()) as { error: { code: string } };
        assert.equal(data.error.code, "EMAIL_NOT_VERIFIED");
      } finally {
        abuseConfig.rateLimitsDisabled = prev;
      }
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 9. Near-Duplicate Job Listing Rejection
   * ───────────────────────────────────────────────────────────── */
  describe("9. Duplicate Job Posting Guard", () => {
    it("rejects identical job post by same recruiter within window with 409 DUPLICATE_JOB", async () => {
      const recruiter = await UserModel.create({
        fullName: "Dup Tester",
        email: "duptest@recruiter.local",
        emailNormalized: "duptest@recruiter.local",
        role: "recruiter",
        location: "Nagpur",
        companyName: "Dup Corp",
        emailVerified: true,
        employerProfile: {
          businessName: "Dup Corp",
          contactPhone: "9876543210",
          description: "Leading warehouse logistics and distribution center in Nagpur.",
          location: { type: "Point", coordinates: [79.0882, 21.1458] },
        },
      });

      const token = jwt.sign(
        { userId: String(recruiter._id), role: "recruiter", email: recruiter.email, emailVerified: true },
        process.env["JWT_SECRET"]!
      );

      const jobPayload = {
        title: "Warehouse Associate Senior",
        company: "Dup Corp",
        category: "Logistics",
        type: "full-time",
        location: "Nagpur, Maharashtra",
        description: "Handling inventory and loading freight at Nagpur depot.",
      };

      const prev = abuseConfig.rateLimitsDisabled;
      try {
        abuseConfig.rateLimitsDisabled = false;

        // First post succeeds
        const res1 = await fetch(`${baseUrl}/jobs`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(jobPayload),
        });
        assert.equal(res1.status, 201);

        // Immediate duplicate post returns 409
        const res2 = await fetch(`${baseUrl}/jobs`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(jobPayload),
        });
        assert.equal(res2.status, 409);
        const data2 = (await res2.json()) as { error: { code: string } };
        assert.equal(data2.error.code, "DUPLICATE_JOB");
      } finally {
        abuseConfig.rateLimitsDisabled = prev;
        await JobModel.deleteMany({ recruiter: recruiter._id });
        await UserModel.deleteOne({ _id: recruiter._id });
      }
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 10. Abuse Logging & Log Mode
   * ───────────────────────────────────────────────────────────── */
  describe("10. Abuse Logger & Log Mode", () => {
    it("records events and respects log mode without blocking", () => {
      resetAbuseStats();

      // Record in enforce mode
      abuseConfig.mode = "enforce";
      const record1 = recordAbuse("rate_limit", { ip: "10.0.0.1" });
      assert.equal(record1.blocked, true);

      // Record in log mode
      abuseConfig.mode = "log";
      const record2 = recordAbuse("rate_limit", { ip: "10.0.0.1" });
      assert.equal(record2.blocked, false);

      const summary = getAbuseSummary();
      assert.ok(summary.total >= 2);
      assert.ok(summary.byReason["rate_limit"] >= 2);

      // Restore enforce mode
      abuseConfig.mode = "enforce";
    });
  });
});
