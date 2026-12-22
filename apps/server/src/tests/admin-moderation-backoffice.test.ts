import test, { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/database.js";
import {
  JobModel,
  UserModel,
  ReportModel,
  AdminAuditLogModel,
  BlockedIdentityModel,
  DeviceModel,
} from "../models/index.js";
import {
  signAccessToken,
  signAdminAccessToken,
  signAdminReauthToken,
} from "../lib/session.js";
import { generateTotpSecret, generateTotpCode } from "../utils/totp.js";

const getMessage = (d: any) =>
  typeof d.error === "string" ? d.error : d.error?.message || d.message || "";
const getCode = (d: any) => d.code || d.error?.code;

describe("ADMIN-001: Admin Backoffice & Moderation Tests", () => {
  let server: Server;
  let baseUrl: string;
  const JWT_SECRET = "test-jwt-secret-key-32chars-minimum-auth!";

  let adminUser: any;
  let adminAccessToken: string;
  let adminReauthToken: string;
  let adminTotpSecret: string;

  let regularSeeker: any;
  let seekerToken: string;

  let recruiterUser: any;
  let recruiterToken: string;

  let targetJob: any;

  before(async () => {
    process.env["JWT_SECRET"] = JWT_SECRET;
    process.env["ADMIN_ENABLED"] = "true";
    process.env["BLOCK_PEPPER"] = "test-block-pepper-min16-bytes-ok";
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

    // 1. Create admin user with TOTP
    adminTotpSecret = generateTotpSecret();
    const hashedPassword = await bcrypt.hash("AdminPassword123!", 10);
    adminUser = await UserModel.create({
      fullName: "Super Admin",
      email: "admin.super@ethye.com",
      roles: ["admin"],
      activeRole: "admin",
      status: "active",
      password: hashedPassword,
      totpSecret: adminTotpSecret,
      totpEnabled: true,
      tokenVersion: 0,
      location: "Admin HQ",
    });

    adminAccessToken = signAdminAccessToken(String(adminUser._id), 0, adminUser.email);
    adminReauthToken = signAdminReauthToken(String(adminUser._id), 0);

    // 2. Create regular seeker
    regularSeeker = await UserModel.create({
      fullName: "Regular Seeker",
      email: "regular.seeker@ethye.com",
      roles: ["seeker"],
      activeRole: "seeker",
      status: "active",
      password: hashedPassword,
      location: "Pune, Maharashtra",
    });
    seekerToken = signAccessToken(String(regularSeeker._id), 0, "seeker", regularSeeker.email);

    // 3. Create recruiter
    recruiterUser = await UserModel.create({
      fullName: "Test Recruiter",
      email: "recruiter.test@ethye.com",
      roles: ["recruiter"],
      activeRole: "recruiter",
      status: "active",
      companyName: "Acme Corp",
      location: "Pune, Maharashtra",
    });
    recruiterToken = signAccessToken(String(recruiterUser._id), 0, "recruiter", recruiterUser.email);

    // 4. Create sample job
    targetJob = await JobModel.create({
      title: "Warehouse Associate",
      company: "Acme Corp",
      category: "Warehouse & Packing",
      audience: "local",
      type: "full-time",
      location: "Hadapsar, Pune",
      description: "Warehouse packing associate needed immediately.",
      skills: ["packing"],
      openings: 2,
      recruiter: recruiterUser._id,
      contactPreference: "in-app",
      status: "active",
      isActive: true,
      moderationStatus: "clean",
      geoLocation: { type: "Point", coordinates: [73.8567, 18.5204] },
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectDB();
  });

  /* ─────────────────────────────────────────────────────────────
   * 1. Access Control & Route Protection
   * ───────────────────────────────────────────────────────────── */
  describe("1. Access Control & Route Protection", () => {
    it("unauthenticated request returns 401 Unauthorized", async () => {
      const res = await fetch(`${baseUrl}/admin/metrics`);
      assert.equal(res.status, 401);
    });

    it("non-admin seeker request returns 403 Forbidden", async () => {
      const res = await fetch(`${baseUrl}/admin/metrics`, {
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      assert.equal(res.status, 403);
      const data: any = await res.json();
      assert.match(getMessage(data), /platform administrators/i);
    });

    it("non-admin recruiter request returns 403 Forbidden", async () => {
      const res = await fetch(`${baseUrl}/admin/metrics`, {
        headers: { Authorization: `Bearer ${recruiterToken}` },
      });
      assert.equal(res.status, 403);
    });

    it("valid admin request returns 200 OK", async () => {
      const res = await fetch(`${baseUrl}/admin/metrics`, {
        headers: { Authorization: `Bearer ${adminAccessToken}` },
      });
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.ok(data.users);
      assert.ok(data.jobs);
      assert.ok(data.reports);
    });

    it("destructive action without re-auth token returns 403 REAUTH_REQUIRED", async () => {
      const res = await fetch(`${baseUrl}/admin/users/${regularSeeker._id}/suspend`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminAccessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ reasonCode: "POLICY_VIOLATION" }),
      });
      assert.equal(res.status, 403);
      const data: any = await res.json();
      assert.equal(getCode(data), "REAUTH_REQUIRED");
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 2. Privilege Escalation Prevention
   * ───────────────────────────────────────────────────────────── */
  describe("2. Privilege Escalation Prevention", () => {
    it("public registration rejects role 'admin' and sets seeker", async () => {
      const res = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Attacker User",
          email: "attacker1@ethye.com",
          password: "Password123!",
          role: "admin",
          location: "Pune, Maharashtra",
        }),
      });
      // normalizeRole returns null for admin, so register rejects with 400 Invalid role
      assert.equal(res.status, 400);
      const data: any = await res.json();
      assert.match(getMessage(data), /invalid role/i);
    });

    it("public add-role endpoint rejects granting admin", async () => {
      const res = await fetch(`${baseUrl}/me/add-role`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${seekerToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ role: "admin" }),
      });
      assert.equal(res.status, 400);
    });

    it("PATCH /api/me rejects modifying roles to admin", async () => {
      const res = await fetch(`${baseUrl}/me`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${seekerToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ roles: ["admin"], activeRole: "admin" }),
      });
      assert.equal(res.status, 200);
      const updated = await UserModel.findById(regularSeeker._id);
      assert.ok(!updated?.roles.includes("admin"));
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 3. Admin Authentication & 2FA TOTP Flow
   * ───────────────────────────────────────────────────────────── */
  describe("3. Admin Authentication & 2FA TOTP Flow", () => {
    let tempToken: string;

    it("POST /api/admin/auth/login verifies credentials and returns tempToken", async () => {
      const res = await fetch(`${baseUrl}/admin/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "admin.super@ethye.com",
          password: "AdminPassword123!",
        }),
      });
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.equal(data.requiresTotp, true);
      assert.ok(data.tempToken);
      tempToken = data.tempToken;
    });

    it("POST /api/admin/auth/verify-totp rejects invalid code", async () => {
      const res = await fetch(`${baseUrl}/admin/auth/verify-totp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tempToken,
          code: "000000",
        }),
      });
      assert.equal(res.status, 400);
      const data: any = await res.json();
      assert.match(getMessage(data), /invalid 2fa code/i);
    });

    it("POST /api/admin/auth/verify-totp succeeds with authentic TOTP code", async () => {
      const authenticCode = generateTotpCode(adminTotpSecret);
      const res = await fetch(`${baseUrl}/admin/auth/verify-totp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tempToken,
          code: authenticCode,
        }),
      });
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.ok(data.accessToken);
      assert.ok(data.reauthToken);
      assert.equal(data.user.email, "admin.super@ethye.com");
      assert.ok(data.user.roles.includes("admin"));
    });

    it("POST /api/admin/auth/reauth generates fresh 15-minute reauth token", async () => {
      const authenticCode = generateTotpCode(adminTotpSecret);
      const res = await fetch(`${baseUrl}/admin/auth/reauth`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminAccessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          password: "AdminPassword123!",
          code: authenticCode,
        }),
      });
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.ok(data.reauthToken);
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 4. Reports Queue & Conflict Claiming
   * ───────────────────────────────────────────────────────────── */
  describe("4. Reports Queue & Concurrency Handling", () => {
    let reportId: string;

    before(async () => {
      const rep = await ReportModel.create({
        targetType: "job",
        targetId: targetJob._id,
        jobId: targetJob._id,
        reporterId: regularSeeker._id,
        reason: "asking_for_money",
        details: "Employer asked for 500 INR processing fee",
        status: "open",
      });
      reportId = String(rep._id);
    });

    it("lists reports in admin queue with status filter", async () => {
      const res = await fetch(`${baseUrl}/admin/reports?status=open`, {
        headers: { Authorization: `Bearer ${adminAccessToken}` },
      });
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.ok(Array.isArray(data.reports));
      assert.ok(data.reports.length >= 1);
    });

    it("claims a report successfully", async () => {
      const res = await fetch(`${baseUrl}/admin/reports/${reportId}/claim`, {
        method: "POST",
        headers: { Authorization: `Bearer ${adminAccessToken}` },
      });
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.equal(data.report.claimedBy, String(adminUser._id));
      assert.equal(data.report.version, 2);
    });

    it("resolves report with actioned status and links to audit log", async () => {
      const res = await fetch(`${baseUrl}/admin/reports/${reportId}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${adminAccessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "actioned",
          reasonCode: "FEE_CHARGING",
          note: "Confirmed illegal fee request. Job actioned.",
        }),
      });
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.equal(data.report.status, "actioned");
      assert.ok(data.report.resolution.auditLogId);

      const audit = await AdminAuditLogModel.findById(data.report.resolution.auditLogId);
      assert.ok(audit);
      assert.equal(audit?.reasonCode, "FEE_CHARGING");
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 5. Job Moderation Transition Table & Public Cutoff
   * ───────────────────────────────────────────────────────────── */
  describe("5. Job Moderation Transition Table & Public Cutoff", () => {
    it("claims job: transitions from clean to under_review", async () => {
      const res = await fetch(`${baseUrl}/admin/jobs/${targetJob._id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${adminAccessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "claim",
          reasonCode: "INVESTIGATION_OPENED",
        }),
      });
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.equal(data.job.moderationStatus, "under_review");
    });

    it("owner cannot edit job while under_review (403 MODERATION_LOCKED)", async () => {
      const res = await fetch(`${baseUrl}/jobs/${targetJob._id}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${recruiterToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "Bypassed Warehouse Associate" }),
      });
      assert.equal(res.status, 403);
      const data: any = await res.json();
      assert.equal(getCode(data), "MODERATION_LOCKED");
    });

    it("removes job: transitions to actioned & status removed", async () => {
      const res = await fetch(`${baseUrl}/admin/jobs/${targetJob._id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${adminAccessToken}`,
          "X-Admin-Reauth": adminReauthToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "remove",
          reasonCode: "SCAM_JOB",
          note: "Scam confirmed.",
        }),
      });
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.equal(data.job.moderationStatus, "actioned");
      assert.equal(data.job.status, "removed");
    });

    it("public cutoff: removed job returns 404 on public getJob", async () => {
      const res = await fetch(`${baseUrl}/jobs/${targetJob._id}`);
      assert.equal(res.status, 404);
    });

    it("public cutoff: removed job is excluded from public listJobs", async () => {
      const res = await fetch(`${baseUrl}/jobs`);
      assert.equal(res.status, 200);
      const data: any = await res.json();
      const ids = (data.jobs || []).map((j: any) => String(j.id || j._id));
      assert.ok(!ids.includes(String(targetJob._id)));
    });

    it("restores job: transitions back to clean & active", async () => {
      const res = await fetch(`${baseUrl}/admin/jobs/${targetJob._id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${adminAccessToken}`,
          "X-Admin-Reauth": adminReauthToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "restore",
          reasonCode: "APPEAL_APPROVED",
          note: "Employer verified legitimate.",
        }),
      });
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.equal(data.job.moderationStatus, "clean");
      assert.equal(data.job.status, "active");
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 6. User Suspension, Ban Procedure & Blocked Identities
   * ───────────────────────────────────────────────────────────── */
  describe("6. User Suspension & Idempotent Ban Procedure", () => {
    let abusiveUser: any;
    let abusiveToken: string;

    before(async () => {
      abusiveUser = await UserModel.create({
        fullName: "Abusive Recruiter",
        email: "abusive.recruiter@ethye.com",
        roles: ["recruiter"],
        activeRole: "recruiter",
        status: "active",
        password: await bcrypt.hash("AbusivePass123!", 10),
        location: "Mumbai, Maharashtra",
      });
      abusiveToken = signAccessToken(String(abusiveUser._id), 0, "recruiter", abusiveUser.email);

      // Register a device token for this user
      await DeviceModel.create({
        userId: abusiveUser._id,
        token: "fcm_test_device_token_xyz_123",
        platform: "android",
      });
    });

    it("rejects admin attempting to ban own account (400)", async () => {
      const res = await fetch(`${baseUrl}/admin/users/${adminUser._id}/ban`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminAccessToken}`,
          "X-Admin-Reauth": adminReauthToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ reasonCode: "SELF_BAN_TEST" }),
      });
      assert.equal(res.status, 400);
    });

    it("executes full 8-step ban procedure on abusive user", async () => {
      const res = await fetch(`${baseUrl}/admin/users/${abusiveUser._id}/ban`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminAccessToken}`,
          "X-Admin-Reauth": adminReauthToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          reasonCode: "HARASSMENT_POLICY",
          note: "Repeated violations.",
        }),
      });
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.equal(data.user.status, "banned");
      assert.equal(data.steps.statusBanned, true);
      assert.equal(data.steps.devicesDeleted, true);
      assert.equal(data.steps.identityBlocked, true);
      assert.equal(data.steps.auditLogged, true);

      // Verify device tokens were purged
      const devices = await DeviceModel.find({ userId: abusiveUser._id });
      assert.equal(devices.length, 0);

      // Verify identity blocklist entry
      const blocked = await BlockedIdentityModel.findOne({ bannedUserId: abusiveUser._id });
      assert.ok(blocked);
    });

    it("banned user cannot log in (403 ACCOUNT_SUSPENDED)", async () => {
      const res = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "abusive.recruiter@ethye.com",
          password: "AbusivePass123!",
        }),
      });
      assert.equal(res.status, 403);
      const data: any = await res.json();
      assert.equal(getCode(data), "ACCOUNT_SUSPENDED");
    });

    it("banned identity cannot re-register with same email (403 IDENTITY_BLOCKED)", async () => {
      const res = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Re-registering Abuser",
          email: "abusive.recruiter@ethye.com",
          password: "BrandNewPassword123!",
          role: "recruiter",
          location: "Mumbai, Maharashtra",
        }),
      });
      assert.equal(res.status, 403);
      const data: any = await res.json();
      assert.equal(getCode(data), "IDENTITY_BLOCKED");
    });

    it("unbans user: restores active status and purges blocklist entry", async () => {
      const res = await fetch(`${baseUrl}/admin/users/${abusiveUser._id}/unban`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminAccessToken}`,
          "X-Admin-Reauth": adminReauthToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          reasonCode: "APPEAL_GRANTED",
          note: "Identity verified, misunderstanding resolved.",
        }),
      });
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.equal(data.user.status, "active");

      // Verify blocklist was cleared
      const blocked = await BlockedIdentityModel.findOne({ bannedUserId: abusiveUser._id });
      assert.equal(blocked, null);
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 7. Append-Only Audit Trail & Privacy Serialization
   * ───────────────────────────────────────────────────────────── */
  describe("7. Append-Only Audit Trail & Privacy Serialization", () => {
    it("GET /api/admin/audit-log returns paginated audit records", async () => {
      const res = await fetch(`${baseUrl}/admin/audit-log`, {
        headers: { Authorization: `Bearer ${adminAccessToken}` },
      });
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.ok(Array.isArray(data.logs));
      assert.ok(data.total >= 1);
      const first = data.logs[0];
      assert.ok(first.action);
      assert.ok(first.createdAt);
      assert.equal(first.password, undefined);
      assert.equal(first.token, undefined);
    });

    it("privacy check: admin user DTO excludes password, secret, and seeker location", async () => {
      const res = await fetch(`${baseUrl}/admin/users/${regularSeeker._id}`, {
        headers: { Authorization: `Bearer ${adminAccessToken}` },
      });
      assert.equal(res.status, 200);
      const data: any = await res.json();
      const user = data.user;
      assert.equal(user.password, undefined);
      assert.equal(user.passwordHash, undefined);
      assert.equal(user.totpSecret, undefined);
      assert.equal(user.geoLocation, undefined);
      assert.equal(user.location, undefined);
    });
  });

  describe("8. Admin CSRF Origin Guard & Destructive Re-auth Enforcement", () => {
    it("rejects untrusted Origin on admin login, verify-totp, and PATCH routes", async () => {
      const loginRes = await fetch(`${baseUrl}/admin/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil.example.com",
        },
        body: JSON.stringify({
          email: "admin.super@ethye.com",
          password: "AdminPassword123!",
        }),
      });
      assert.equal(loginRes.status, 403);
      assert.equal(getCode(await loginRes.json()), "FORBIDDEN_ORIGIN");

      const totpRes = await fetch(`${baseUrl}/admin/auth/verify-totp`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil.example.com",
        },
        body: JSON.stringify({ tempToken: "invalid", code: "000000" }),
      });
      assert.equal(totpRes.status, 403);
      assert.equal(getCode(await totpRes.json()), "FORBIDDEN_ORIGIN");

      const patchJobRes = await fetch(`${baseUrl}/admin/jobs/${targetJob._id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminAccessToken}`,
          Origin: "https://evil.example.com",
        },
        body: JSON.stringify({ action: "suspend" }),
      });
      assert.equal(patchJobRes.status, 403);
      assert.equal(getCode(await patchJobRes.json()), "FORBIDDEN_ORIGIN");
    });

    it("allows trusted Origin on admin login", async () => {
      const res = await fetch(`${baseUrl}/admin/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost:5173",
        },
        body: JSON.stringify({
          email: "admin.super@ethye.com",
          password: "AdminPassword123!",
        }),
      });
      assert.equal(res.status, 200);
    });

    it("blocks suspend, remove, and restore on PATCH /jobs/:id without valid recent reauth", async () => {
      const beforeJob = await JobModel.findById(targetJob._id).lean();
      for (const action of ["suspend", "remove", "restore"]) {
        const res = await fetch(`${baseUrl}/admin/jobs/${targetJob._id}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminAccessToken}`,
          },
          body: JSON.stringify({ action }),
        });
        assert.equal(res.status, 403, `Expected 403 for action=${action}`);
        assert.equal(getCode(await res.json()), "REAUTH_REQUIRED");
      }
      const afterJob = await JobModel.findById(targetJob._id).lean();
      assert.equal(afterJob?.status, beforeJob?.status);
    });

    it("blocks remove and restore on PATCH /offers/:id without valid recent reauth", async () => {
      for (const action of ["remove", "restore"]) {
        const res = await fetch(`${baseUrl}/admin/offers/507f1f77bcf86cd799439011`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminAccessToken}`,
          },
          body: JSON.stringify({ action }),
        });
        assert.equal(res.status, 403, `Expected 403 for offer action=${action}`);
        assert.equal(getCode(await res.json()), "REAUTH_REQUIRED");
      }
    });
  });
});
