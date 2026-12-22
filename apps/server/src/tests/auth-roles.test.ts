import test, { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/database.js";
import { UserModel, JobModel, ApplicationModel, AuditLogModel } from "../models/index.js";
import { normalizeRole } from "../utils/role.js";
import { migrateUserRoles } from "../scripts/migrate-roles.js";

describe("AUTH-002: Role & Profile Setup (Dual-Role & Context Switching)", () => {
  let server: Server;
  let baseUrl: string;
  const JWT_SECRET = "test-jwt-secret-key-32chars-minimum!";

  before(async () => {
    process.env["JWT_SECRET"] = JWT_SECRET;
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

  /* ─────────────────────────────────────────────────────────────
   * 1. Role Normalization Utility
   * ───────────────────────────────────────────────────────────── */
  describe("1. Role Normalization", () => {
    it("normalizes 'seeker', 'recruiter', and 'employer' correctly", () => {
      assert.equal(normalizeRole("seeker"), "seeker");
      assert.equal(normalizeRole("SEEKER "), "seeker");
      assert.equal(normalizeRole("recruiter"), "recruiter");
      assert.equal(normalizeRole("employer"), "recruiter");
      assert.equal(normalizeRole("EMPLOYER"), "recruiter");
      assert.equal(normalizeRole("admin"), null);
      assert.equal(normalizeRole(""), null);
      assert.equal(normalizeRole(123), null);
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 2. Registration & Default Role Assignment
   * ───────────────────────────────────────────────────────────── */
  describe("2. Registration & Role Assignment", () => {
    it("assigns 'seeker' as default role and activeRole if omitted", async () => {
      const res = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Default Seeker",
          email: "default_seeker@example.com",
          password: "Password123!",
          location: "Pune, Maharashtra",
        }),
      });

      assert.equal(res.status, 201);
      const data = (await res.json()) as any;
      assert.deepEqual(data.user.roles, ["seeker"]);
      assert.equal(data.user.activeRole, "seeker");
      assert.equal(data.user.role, "seeker");
    });

    it("normalizes 'employer' alias to 'recruiter' on registration", async () => {
      const res = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: "employer",
          fullName: "Shop Owner",
          companyName: "Kirana Store",
          email: "employer_reg@example.com",
          password: "Password123!",
          location: "Mumbai, Maharashtra",
        }),
      });

      assert.equal(res.status, 201);
      const data = (await res.json()) as any;
      assert.deepEqual(data.user.roles, ["recruiter"]);
      assert.equal(data.user.activeRole, "recruiter");
      assert.equal(data.user.role, "recruiter");
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 3. Add-Role Endpoint & Audit Logging
   * ───────────────────────────────────────────────────────────── */
  describe("3. POST /api/me/add-role", () => {
    it("allows a seeker to add the recruiter role with postingRequirements", async () => {
      // Create user
      const user = await UserModel.create({
        fullName: "Dual Candidate",
        email: "dual_add@example.com",
        roles: ["seeker"],
        activeRole: "seeker",
        emailVerified: false,
        location: "Mumbai",
      });

      const token = jwt.sign({ userId: String(user._id), tokenVersion: 0 }, JWT_SECRET);

      const res = await fetch(`${baseUrl}/me/add-role`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ role: "employer", switchTo: true }),
      });

      assert.equal(res.status, 200);
      const data = (await res.json()) as any;
      assert.equal(data.success, true);
      assert.ok(data.user.roles.includes("seeker"));
      assert.ok(data.user.roles.includes("recruiter"));
      assert.equal(data.user.activeRole, "recruiter");
      assert.equal(data.postingRequirements.emailVerified, false);
      assert.equal(data.postingRequirements.employerProfileComplete, false);

      // Verify audit log entry
      const audit = await AuditLogModel.findOne({
        userId: user._id,
        action: "role_added",
        role: "recruiter",
      });
      assert.ok(audit);
    });

    it("is idempotent when adding an already owned role", async () => {
      const user = await UserModel.create({
        fullName: "Already Recruiter",
        email: "already_rec@example.com",
        roles: ["recruiter"],
        activeRole: "recruiter",
        emailVerified: true,
        location: "Pune",
      });

      const token = jwt.sign({ userId: String(user._id), tokenVersion: 0 }, JWT_SECRET);

      const res = await fetch(`${baseUrl}/me/add-role`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ role: "recruiter" }),
      });

      assert.equal(res.status, 200);
      const data = (await res.json()) as any;
      assert.deepEqual(data.user.roles, ["recruiter"]);
    });

    it("rejects invalid role with 400", async () => {
      const user = await UserModel.create({
        fullName: "Test User",
        email: "invalid_role_test@example.com",
        roles: ["seeker"],
        activeRole: "seeker",
        location: "Pune",
      });

      const token = jwt.sign({ userId: String(user._id), tokenVersion: 0 }, JWT_SECRET);

      const res = await fetch(`${baseUrl}/me/add-role`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ role: "superadmin" }),
      });

      assert.equal(res.status, 400);
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 4. Switch-Role Endpoint
   * ───────────────────────────────────────────────────────────── */
  describe("4. POST /api/me/switch-role", () => {
    it("allows switching between enabled roles and logs audit entry", async () => {
      const user = await UserModel.create({
        fullName: "Switcher User",
        email: "switcher@example.com",
        roles: ["seeker", "recruiter"],
        activeRole: "seeker",
        emailVerified: true,
        location: "Mumbai",
      });

      const token = jwt.sign({ userId: String(user._id), tokenVersion: 0 }, JWT_SECRET);

      // Switch to recruiter
      const res1 = await fetch(`${baseUrl}/me/switch-role`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ role: "recruiter" }),
      });

      assert.equal(res1.status, 200);
      const data1 = (await res1.json()) as any;
      assert.equal(data1.user.activeRole, "recruiter");

      const audit1 = await AuditLogModel.findOne({
        userId: user._id,
        action: "role_switched",
        role: "recruiter",
      });
      assert.ok(audit1);

      // Switching to same role is idempotent 200
      const res2 = await fetch(`${baseUrl}/me/switch-role`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ role: "recruiter" }),
      });
      assert.equal(res2.status, 200);
    });

    it("rejects switching to a role that is not enabled with 403 ROLE_NOT_ENABLED", async () => {
      const user = await UserModel.create({
        fullName: "Seeker Only",
        email: "seeker_only_switch@example.com",
        roles: ["seeker"],
        activeRole: "seeker",
        location: "Mumbai",
      });

      const token = jwt.sign({ userId: String(user._id), tokenVersion: 0 }, JWT_SECRET);

      const res = await fetch(`${baseUrl}/me/switch-role`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ role: "recruiter" }),
      });

      assert.equal(res.status, 403);
      const data = (await res.json()) as any;
      assert.equal(data.error?.code, "ROLE_NOT_ENABLED");
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 5. Capability-Based Authorization
   * ───────────────────────────────────────────────────────────── */
  describe("5. Authorization By Capability", () => {
    it("allows recruiter action if user has recruiter in roles regardless of activeRole", async () => {
      const user = await UserModel.create({
        fullName: "Dual User Capability",
        email: "dual_cap@example.com",
        roles: ["seeker", "recruiter"],
        activeRole: "seeker", // UI is currently in seeker mode!
        emailVerified: true,
        location: "Mumbai",
        companyName: "Multi Shop",
        employerProfile: {
          businessName: "Multi Shop",
          contactPhone: "9876543210",
          description: "A great local store",
          location: { type: "Point", coordinates: [72.8777, 19.076] },
        },
      });

      const token = jwt.sign({ userId: String(user._id), tokenVersion: 0 }, JWT_SECRET);

      // Posting job succeeds because roles includes recruiter (capability)
      const res = await fetch(`${baseUrl}/jobs`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: "Cashier",
          company: "Multi Shop",
          category: "Retail & Shop Assistant",
          type: "full-time",
          location: "Bandra, Mumbai",
          description: "Full-time cashier wanted immediately",
          latitude: 19.076,
          longitude: 72.8777,
        }),
      });

      assert.equal(res.status, 201);
    });

    it("rejects recruiter actions for seeker-only user with 403", async () => {
      const user = await UserModel.create({
        fullName: "Seeker Only Cap",
        email: "seeker_only_cap@example.com",
        roles: ["seeker"],
        activeRole: "seeker",
        emailVerified: true,
        location: "Pune",
      });

      const token = jwt.sign({ userId: String(user._id), tokenVersion: 0 }, JWT_SECRET);

      const res = await fetch(`${baseUrl}/jobs`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: "Cashier",
          company: "Fake Shop",
          category: "Retail & Shop Assistant",
          type: "full-time",
          location: "Pune",
          description: "Description",
        }),
      });

      assert.equal(res.status, 403);
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 6. Posting Gates: Email Verification & Incomplete Employer Profile
   * ───────────────────────────────────────────────────────────── */
  describe("6. Posting Gates", () => {
    it("rejects job posting if recruiter email is unverified with EMAIL_NOT_VERIFIED", async () => {
      const user = await UserModel.create({
        fullName: "Unverified Recruiter",
        email: "unverified_rec@example.com",
        roles: ["recruiter"],
        activeRole: "recruiter",
        emailVerified: false,
        location: "Pune",
        employerProfile: {
          businessName: "Biz",
          contactPhone: "9876543210",
          description: "Biz Desc",
          location: { type: "Point", coordinates: [73.8567, 18.5204] },
        },
      });

      const token = jwt.sign({ userId: String(user._id), tokenVersion: 0 }, JWT_SECRET);

      const res = await fetch(`${baseUrl}/jobs`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: "Helper",
          company: "Biz",
          category: "Retail & Shop Assistant",
          type: "full-time",
          location: "Pune",
          description: "Helper required",
        }),
      });

      assert.equal(res.status, 403);
      const data = (await res.json()) as any;
      assert.equal(data.error?.code, "EMAIL_NOT_VERIFIED");
    });

    it("rejects job posting if employer profile is incomplete with EMPLOYER_PROFILE_INCOMPLETE", async () => {
      const user = await UserModel.create({
        fullName: "Incomplete Recruiter",
        email: "incomplete_rec@example.com",
        roles: ["recruiter"],
        activeRole: "recruiter",
        emailVerified: true,
        location: "Pune",
        employerProfile: {
          // Missing businessName, contactPhone, description, location
        },
      });

      const token = jwt.sign({ userId: String(user._id), tokenVersion: 0 }, JWT_SECRET);

      const res = await fetch(`${baseUrl}/jobs`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: "Helper",
          company: "Biz",
          category: "Retail & Shop Assistant",
          type: "full-time",
          location: "Pune",
          description: "Helper required",
        }),
      });

      assert.equal(res.status, 400);
      const data = (await res.json()) as any;
      assert.equal(data.error?.code, "EMPLOYER_PROFILE_INCOMPLETE");
      assert.ok(Array.isArray(data.error?.missingFields));
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 7. Self-Dealing Prevention
   * ───────────────────────────────────────────────────────────── */
  describe("7. Self-Dealing Prevention", () => {
    it("rejects a user applying to their own job with 400 CANNOT_APPLY_OWN_JOB", async () => {
      const user = await UserModel.create({
        fullName: "Shop Owner Self",
        email: "self_apply@example.com",
        roles: ["seeker", "recruiter"],
        activeRole: "recruiter",
        emailVerified: true,
        location: "Pune",
      });

      const job = await JobModel.create({
        title: "Store Assistant",
        company: "My Own Shop",
        recruiter: user._id,
        category: "Retail & Shop Assistant",
        type: "full-time",
        location: "Pune",
        description: "Store assistant needed",
        isActive: true,
        status: "active",
      });

      const token = jwt.sign({ userId: String(user._id), tokenVersion: 0 }, JWT_SECRET);

      const res = await fetch(`${baseUrl}/jobs/${job._id}/apply`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ note: "Applying to my own job" }),
      });

      assert.equal(res.status, 400);
      const data = (await res.json()) as any;
      assert.equal(data.error?.code, "CANNOT_APPLY_OWN_JOB");
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 8. Stale-Token & Status Behavior (TokenVersion & Ban)
   * ───────────────────────────────────────────────────────────── */
  describe("8. TokenVersion & Account Status", () => {
    it("rejects token if tokenVersion in payload is less than DB tokenVersion", async () => {
      const user = await UserModel.create({
        fullName: "Versioned User",
        email: "versioned@example.com",
        roles: ["seeker"],
        activeRole: "seeker",
        tokenVersion: 1, // bumped to 1
        location: "Mumbai",
      });

      // Old token with tokenVersion 0
      const staleToken = jwt.sign({ userId: String(user._id), tokenVersion: 0 }, JWT_SECRET);

      const res = await fetch(`${baseUrl}/me`, {
        headers: { Authorization: `Bearer ${staleToken}` },
      });

      assert.equal(res.status, 401);
    });

    it("rejects banned user with 403 Account is suspended", async () => {
      const user = await UserModel.create({
        fullName: "Banned User",
        email: "banned@example.com",
        roles: ["seeker"],
        activeRole: "seeker",
        status: "banned",
        location: "Mumbai",
      });

      const token = jwt.sign({ userId: String(user._id), tokenVersion: 0 }, JWT_SECRET);

      const res = await fetch(`${baseUrl}/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      assert.equal(res.status, 403);
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 9. Google Sign-In Role Preservation
   * ───────────────────────────────────────────────────────────── */
  describe("9. Google Sign-In Role Preservation", () => {
    it("never overwrites existing user's roles or activeRole on Google login", async () => {
      const user = await UserModel.create({
        fullName: "Existing Dual Google",
        email: "existing_google@example.com",
        roles: ["seeker", "recruiter"],
        activeRole: "recruiter",
        authProvider: "google",
        emailVerified: true,
        location: "Mumbai",
      });

      const prevAllowUnverified = process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"];
      process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"] = "true";
      let res: Response;
      try {
        res = await fetch(`${baseUrl}/auth/google`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: "existing_google@example.com",
            role: "seeker", // Request tries to pass 'seeker'
            googleId: "google-12345",
          }),
        });
      } finally {
        if (prevAllowUnverified === undefined) {
          delete process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"];
        } else {
          process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"] = prevAllowUnverified;
        }
      }

      assert.equal(res.status, 200);
      const data = (await res.json()) as any;
      assert.deepEqual(data.user.roles, ["seeker", "recruiter"]);
      assert.equal(data.user.activeRole, "recruiter");
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 10. Migration Script Verification
   * ───────────────────────────────────────────────────────────── */
  describe("10. Migration Script Verification", () => {
    it("correctly backfills legacy roles, is idempotent, and reports anomalies", async () => {
      const rawCollection = mongoose.connection.collection("users");

      // Insert raw unmigrated users directly into MongoDB collection
      const legacySeekerId = new mongoose.Types.ObjectId();
      const legacyRecruiterId = new mongoose.Types.ObjectId();
      const anomalyUserId = new mongoose.Types.ObjectId();

      await rawCollection.insertMany([
        {
          _id: legacySeekerId,
          email: "legacy_seeker@example.com",
          role: "seeker",
          fullName: "Legacy Seeker",
          location: "Pune",
        },
        {
          _id: legacyRecruiterId,
          email: "legacy_recruiter@example.com",
          role: "recruiter",
          fullName: "Legacy Recruiter",
          location: "Mumbai",
        },
        {
          _id: anomalyUserId,
          email: "anomaly@example.com",
          role: "super_admin",
          fullName: "Anomaly Admin",
          location: "Delhi",
        },
      ]);

      // Run migration
      const summary = await migrateUserRoles({ dryRun: false });
      assert.ok(summary.migrated >= 2);
      assert.ok(summary.anomalies.some((a) => a.email === "anomaly@example.com"));

      // Verify migrated seeker
      const migratedSeeker = await UserModel.findById(legacySeekerId);
      assert.deepEqual(migratedSeeker?.roles, ["seeker"]);
      assert.equal(migratedSeeker?.activeRole, "seeker");

      // Verify migrated recruiter
      const migratedRecruiter = await UserModel.findById(legacyRecruiterId);
      assert.deepEqual(migratedRecruiter?.roles, ["recruiter"]);
      assert.equal(migratedRecruiter?.activeRole, "recruiter");

      // Idempotency: second run should skip already migrated users
      const secondRun = await migrateUserRoles({ dryRun: false });
      assert.equal(secondRun.migrated, 0);
      assert.ok(secondRun.skipped >= 2);
    });
  });
});
