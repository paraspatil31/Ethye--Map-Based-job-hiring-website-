import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import jwt from "jsonwebtoken";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/database.js";
import { UserModel, JobModel } from "../models/index.js";
import { signAccessToken } from "../lib/session.js";

describe("SEC-006 Workstream 4: Authentication & Authorization Security Matrix", () => {
  let server: Server;
  let baseUrl: string;
  const JWT_SECRET = "test-jwt-secret-key-32chars-minimum-sec006!";
  let userAId: string;
  let userBId: string;
  let userAToken: string;
  let userBToken: string;
  let sampleJobId: string;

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

    // Create User A (Seeker)
    const userA = await UserModel.create({
      fullName: "User Alpha",
      email: "user.alpha@security-test.local",
      password: "HashedPassword123!",
      roles: ["seeker"],
      activeRole: "seeker",
      emailVerified: true,
      tokenVersion: 1,
      status: "active",
      location: "Mumbai, Maharashtra",
    });
    userAId = String(userA._id);
    userAToken = signAccessToken(userAId, 1, "seeker", userA.email, true);

    // Create User B (Recruiter)
    const userB = await UserModel.create({
      fullName: "User Beta",
      email: "user.beta@security-test.local",
      password: "HashedPassword123!",
      roles: ["recruiter"],
      activeRole: "recruiter",
      emailVerified: true,
      tokenVersion: 1,
      status: "active",
      location: "Pune, Maharashtra",
      companyName: "Beta Corp",
    });
    userBId = String(userB._id);
    userBToken = signAccessToken(userBId, 1, "recruiter", userB.email, true);

    // Create sample Job posted by User B
    const job = await JobModel.create({
      title: "Security Engineer",
      company: "Beta Corp",
      category: "Engineering",
      type: "full-time",
      location: "Pune, Maharashtra",
      description: "Perform security audits",
      recruiter: userBId,
      isActive: true,
      geoLocation: { type: "Point", coordinates: [73.8567, 18.5204] },
    });
    sampleJobId = String(job._id);
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectDB();
  });

  describe("1. JWT Hardening: Algorithms, Expiry, and Revocation", () => {
    it("rejects tokens crafted with alg: 'none'", async () => {
      // Craft an unverified token with alg: none
      const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
      const payload = Buffer.from(JSON.stringify({ userId: userAId, tokenVersion: 1, role: "seeker" })).toString("base64url");
      const forgedToken = `${header}.${payload}.`;

      const res = await fetch(`${baseUrl}/users/me`, {
        headers: { Authorization: `Bearer ${forgedToken}` },
      });
      assert.equal(res.status, 401);
    });

    it("rejects tokens with invalid or tampered signature", async () => {
      const forgedToken = jwt.sign(
        { userId: userAId, tokenVersion: 1, role: "seeker" },
        "wrong-secret-key-attacker-guess-12345",
        { algorithm: "HS256" }
      );

      const res = await fetch(`${baseUrl}/users/me`, {
        headers: { Authorization: `Bearer ${forgedToken}` },
      });
      assert.equal(res.status, 401);
    });

    it("rejects expired access tokens", async () => {
      const expiredToken = jwt.sign(
        {
          userId: userAId,
          tokenVersion: 1,
          role: "seeker",
          exp: Math.floor(Date.now() / 1000) - 300, // 5 minutes ago
        },
        JWT_SECRET,
        { algorithm: "HS256" }
      );

      const res = await fetch(`${baseUrl}/users/me`, {
        headers: { Authorization: `Bearer ${expiredToken}` },
      });
      assert.equal(res.status, 401);
    });

    it("rejects tokens with stale tokenVersion after session invalidation", async () => {
      const staleToken = signAccessToken(userAId, 0, "seeker", "user.alpha@security-test.local", true);

      const res = await fetch(`${baseUrl}/users/me`, {
        headers: { Authorization: `Bearer ${staleToken}` },
      });
      assert.equal(res.status, 401);
    });
  });

  describe("2. Mass-Assignment Protection", () => {
    it("prevents changing role, emailVerified, or tokenVersion via PUT /api/users/:id", async () => {
      const maliciousPayload = {
        fullName: "Updated Alpha Name",
        role: "admin",
        roles: ["admin", "superadmin"],
        emailVerified: true,
        tokenVersion: 999,
        status: "banned",
        isAdmin: true,
      };

      const res = await fetch(`${baseUrl}/users/${userAId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${userAToken}`,
        },
        body: JSON.stringify(maliciousPayload),
      });

      assert.equal(res.status, 200);

      // Verify in DB that sensitive fields were NOT overwritten
      const dbUser = await UserModel.findById(userAId).lean();
      assert.ok(dbUser);
      assert.equal(dbUser.fullName, "Updated Alpha Name");
      assert.deepEqual(dbUser.roles, ["seeker"]);
      assert.equal(dbUser.activeRole, "seeker");
      assert.equal(dbUser.tokenVersion, 1);
      assert.equal(dbUser.status, "active");
      assert.equal((dbUser as any).isAdmin, undefined);
    });
  });

  describe("3. Cross-User Write & IDOR Protection", () => {
    it("prevents User A from modifying User B's profile", async () => {
      const res = await fetch(`${baseUrl}/users/${userBId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${userAToken}`,
        },
        body: JSON.stringify({ fullName: "Compromised Name" }),
      });

      assert.ok(res.status === 403 || res.status === 404, `Expected 403 or 404, got ${res.status}`);

      const userBInDb = await UserModel.findById(userBId).lean();
      assert.equal(userBInDb?.fullName, "User Beta");
    });

    it("prevents User A from deleting User B", async () => {
      const res = await fetch(`${baseUrl}/users/${userBId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${userAToken}` },
      });

      assert.ok(res.status === 403 || res.status === 404, `Expected 403 or 404, got ${res.status}`);
      const userBInDb = await UserModel.findById(userBId).lean();
      assert.ok(userBInDb);
    });
  });

  describe("4. Route Authorization & Role Gates", () => {
    it("prevents seeker from posting a job listing (403)", async () => {
      const res = await fetch(`${baseUrl}/jobs`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${userAToken}`,
        },
        body: JSON.stringify({
          title: "Malicious Job",
          company: "Evil Inc",
          category: "Engineering",
          type: "full-time",
          location: "Mumbai",
          description: "Unauthorized listing",
          geoLocation: { type: "Point", coordinates: [72.8, 19.0] },
        }),
      });

      assert.equal(res.status, 403);
    });

    it("prevents unauthenticated user from accessing /api/me (401)", async () => {
      const res = await fetch(`${baseUrl}/me`);
      assert.equal(res.status, 401);
    });

    it("prevents unauthenticated user from accessing /api/notifications (401)", async () => {
      const res = await fetch(`${baseUrl}/notifications`);
      assert.equal(res.status, 401);
    });
  });
});
