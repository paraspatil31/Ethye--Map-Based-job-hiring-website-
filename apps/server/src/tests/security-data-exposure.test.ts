import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/database.js";
import { UserModel, JobModel, ApplicationModel, NotificationModel, SeekerProfileModel } from "../models/index.js";
import { signAccessToken } from "../lib/session.js";
import {
  expectNoSensitiveKeys,
  FORBIDDEN_SENSITIVE_KEYS,
  FORBIDDEN_SEEKER_GEO_KEYS,
} from "./helpers/security-helpers.js";

describe("SEC-006 Workstream 2: Customer Data Exposure & Serializer Hardening", () => {
  let server: Server;
  let baseUrl: string;
  const JWT_SECRET = "test-jwt-secret-key-32chars-minimum-sec006!";
  let seekerId: string;
  let recruiterId: string;
  let otherSeekerId: string;
  let seekerToken: string;
  let recruiterToken: string;
  let otherSeekerToken: string;
  let jobId: string;
  let applicationId: string;
  let notificationId: string;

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

    // Seeker 1
    const seeker = await UserModel.create({
      fullName: "John Seeker",
      email: "john.seeker@data-sec.local",
      password: "HashedPassword123!",
      roles: ["seeker"],
      activeRole: "seeker",
      emailVerified: true,
      tokenVersion: 1,
      status: "active",
      location: "Bandra, Mumbai",
      geoLocation: { type: "Point", coordinates: [72.83, 19.05] },
      verificationToken: "secret-verify-token-12345",
      resetPasswordToken: "secret-reset-token-67890",
    });
    seekerId = String(seeker._id);
    seekerToken = signAccessToken(seekerId, 1, "seeker", seeker.email, true);

    // Seeker 2 (Third party)
    const otherSeeker = await UserModel.create({
      fullName: "Jane Other",
      email: "jane.other@data-sec.local",
      password: "HashedPassword123!",
      roles: ["seeker"],
      activeRole: "seeker",
      emailVerified: true,
      tokenVersion: 1,
      status: "active",
      location: "Pune, Maharashtra",
    });
    otherSeekerId = String(otherSeeker._id);
    otherSeekerToken = signAccessToken(otherSeekerId, 1, "seeker", otherSeeker.email, true);

    // Recruiter
    const recruiter = await UserModel.create({
      fullName: "Boss Employer",
      email: "boss@employer-sec.local",
      password: "HashedPassword123!",
      roles: ["recruiter"],
      activeRole: "recruiter",
      emailVerified: true,
      tokenVersion: 1,
      status: "active",
      location: "Andheri, Mumbai",
      companyName: "Acme Enterprises",
      employerProfile: {
        businessName: "Acme Enterprises",
        contactPhone: "+919876543210",
        address: "Andheri, Mumbai",
        description: "Leading retail chain",
        location: { type: "Point", coordinates: [72.85, 19.12] },
      },
    });
    recruiterId = String(recruiter._id);
    recruiterToken = signAccessToken(recruiterId, 1, "recruiter", recruiter.email, true);

    // Seeker Profile
    await SeekerProfileModel.create({
      userId: seekerId,
      headline: "Experienced Retail Cashier",
      bio: "5 years experience",
      categories: ["Retail & Shop Assistant"],
      skills: ["Cash Handling", "Inventory"],
      experienceYears: 5,
      education: "12th",
      availability: { immediateJoin: true },
    });

    // Job
    const job = await JobModel.create({
      title: "Store Cashier",
      company: "Acme Enterprises",
      category: "Retail & Shop Assistant",
      type: "full-time",
      location: "Andheri, Mumbai",
      description: "Operate POS",
      recruiter: recruiterId,
      isActive: true,
      geoLocation: { type: "Point", coordinates: [72.85, 19.12] },
    });
    jobId = String(job._id);

    // Application
    const appDoc = await ApplicationModel.create({
      jobId,
      seekerId,
      status: "applied",
      note: "Eager to join",
      profileSnapshot: {
        headline: "Experienced Retail Cashier",
        skills: ["Cash Handling", "Inventory"],
        experienceYears: 5,
        availability: { immediateJoin: true },
      },
    });
    applicationId = String(appDoc._id);

    // Notification
    const notif = await NotificationModel.create({
      userId: seekerId,
      title: "Application Received",
      message: "We got your application",
      type: "application_status",
      read: false,
    });
    notificationId = String(notif._id);
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectDB();
  });

  describe("1. Serializers: Recursive Forbidden Key Checks", () => {
    it("ensures /api/users/me response contains no sensitive secrets or tokens", async () => {
      const res = await fetch(`${baseUrl}/users/me`, {
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      assert.equal(res.status, 200);
      const json = await res.json();
      expectNoSensitiveKeys(json, FORBIDDEN_SENSITIVE_KEYS);
    });

    it("ensures /api/me response contains no sensitive secrets or tokens", async () => {
      const res = await fetch(`${baseUrl}/me`, {
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      assert.equal(res.status, 200);
      const json = await res.json();
      expectNoSensitiveKeys(json, FORBIDDEN_SENSITIVE_KEYS);
    });

    it("ensures /api/notifications response contains no sensitive secrets", async () => {
      const res = await fetch(`${baseUrl}/notifications`, {
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      assert.equal(res.status, 200);
      const json = await res.json();
      expectNoSensitiveKeys(json, FORBIDDEN_SENSITIVE_KEYS);
    });

    it("ensures /api/me/seeker-profile contains no sensitive secrets or raw storage keys", async () => {
      const res = await fetch(`${baseUrl}/me/seeker-profile`, {
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      assert.equal(res.status, 200);
      const json = await res.json();
      expectNoSensitiveKeys(json, FORBIDDEN_SENSITIVE_KEYS);
    });
  });

  describe("2. Decision D2: Seeker Location Privacy from Employers", () => {
    it("employer applicant list payload contains strictly no seeker coordinates or address", async () => {
      const res = await fetch(`${baseUrl}/jobs/${jobId}/applications`, {
        headers: { Authorization: `Bearer ${recruiterToken}` },
      });
      assert.equal(res.status, 200);
      const json = await res.json();

      // Check forbidden keys
      expectNoSensitiveKeys(json, FORBIDDEN_SENSITIVE_KEYS);
      expectNoSensitiveKeys(json, FORBIDDEN_SEEKER_GEO_KEYS);
    });

    it("employer viewing seeker profile (GET /api/seeker-profiles/:id) receives no location or coordinates", async () => {
      const res = await fetch(`${baseUrl}/seeker-profiles/${seekerId}`, {
        headers: { Authorization: `Bearer ${recruiterToken}` },
      });
      assert.equal(res.status, 200);
      const json = (await res.json()) as { profile: Record<string, unknown> };

      assert.equal(json.profile["location"], undefined);
      assert.equal(json.profile["geoLocation"], undefined);
      assert.equal(json.profile["address"], undefined);
      assert.equal(json.profile["coordinates"], undefined);
      expectNoSensitiveKeys(json, FORBIDDEN_SENSITIVE_KEYS);
    });
  });

  describe("3. Cross-User IDOR Access Control", () => {
    it("prevents Seeker B from reading Seeker A's notifications", async () => {
      const res = await fetch(`${baseUrl}/notifications`, {
        headers: { Authorization: `Bearer ${otherSeekerToken}` },
      });
      assert.equal(res.status, 200);
      const data = (await res.json()) as { notifications: Array<{ _id: string }> };
      const containsSeekerANotif = data.notifications.some((n) => n._id === notificationId);
      assert.equal(containsSeekerANotif, false);
    });

    it("prevents Seeker B from modifying Seeker A's notification", async () => {
      const res = await fetch(`${baseUrl}/notifications/${notificationId}/read`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${otherSeekerToken}` },
      });
      assert.ok(res.status === 403 || res.status === 404);
    });

    it("prevents Seeker B from reading Seeker A's private user record via /api/users/:id", async () => {
      const res = await fetch(`${baseUrl}/users/${seekerId}`, {
        headers: { Authorization: `Bearer ${otherSeekerToken}` },
      });
      assert.ok(res.status === 403 || res.status === 404);
    });
  });

  describe("4. Production Error Handling: No Stack Traces Leaked", () => {
    it("handles error responses without returning error stack trace in payload", async () => {
      const res = await fetch(`${baseUrl}/jobs/invalid-format-id/apply`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seekerToken}`,
        },
      });

      const body = await res.json() as Record<string, unknown>;
      assert.equal(body["stack"], undefined);
      assert.equal(typeof body["message"], "string");
    });
  });
});
