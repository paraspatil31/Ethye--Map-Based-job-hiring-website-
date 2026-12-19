import test, { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/database.js";
import {
  UserModel,
  RefreshTokenModel,
  DeviceModel,
  JobAlertModel,
  SavedJobModel,
  NotificationModel,
  SeekerProfileModel,
  ApplicationModel,
  JobModel,
} from "../models/index.js";
import { signAccessToken } from "../lib/session.js";

describe("AUTH-004: Account Deletion & Data Export (DPDP Act Compliance)", () => {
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
   * 1. GET /api/me/export — Data Portability
   * ───────────────────────────────────────────────────────────── */
  describe("1. GET /api/me/export", () => {
    it("rejects unauthenticated requests with 401", async () => {
      const res = await fetch(`${baseUrl}/me/export`);
      assert.equal(res.status, 401);
    });

    it("returns complete user data package with DPDP metadata", async () => {
      const passwordHash = await bcrypt.hash("Password123!", 10);
      const user = await UserModel.create({
        fullName: "Rohan Sharma",
        email: "rohan.export@example.com",
        password: passwordHash,
        activeRole: "seeker",
        roles: ["seeker"],
        phone: "+919876543210",
        preferredLanguage: "mr",
        location: "Pune, Maharashtra",
      });
      const userId = String(user._id);
      const token = signAccessToken(userId, 0, "seeker", user.email);

      // Create associated records
      await SeekerProfileModel.create({
        userId,
        skills: ["Inventory", "Billing"],
        immediateJoiner: true,
        completeness: 80,
      });

      await JobAlertModel.create({
        userId,
        title: "Retail Jobs Alert",
        locationName: "Kothrud, Pune",
        geoLocation: { type: "Point", coordinates: [73.8567, 18.5204] },
        radiusKm: 5,
        categories: ["Retail & Shop Assistant"],
        jobTypes: ["full-time"],
        minSalaryMonthly: 15000,
        isEnabled: true,
      });

      await NotificationModel.create({
        userId,
        title: "Welcome Rohan",
        message: "Your profile is ready",
        type: "system",
        read: false,
      });

      const res = await fetch(`${baseUrl}/me/export`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      assert.equal(res.status, 200);
      const data = (await res.json()) as any;

      assert.ok(data.meta);
      assert.equal(data.meta.format, "DPDP_PORTABILITY_JSON");
      assert.equal(data.user.email, "rohan.export@example.com");
      assert.equal(data.user.preferredLanguage, "mr");
      assert.equal(data.user.password, undefined); // Sensitive hash omitted
      assert.ok(data.seekerProfile);
      assert.equal(data.seekerProfile.skills.length, 2);
      assert.equal(data.jobAlerts.length, 1);
      assert.equal(data.jobAlerts[0].locationName, "Kothrud, Pune");
      assert.equal(data.notifications.length, 1);
      assert.equal(data.notifications[0].title, "Welcome Rohan");
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 2. DELETE /api/me — Cascading Erasure
   * ───────────────────────────────────────────────────────────── */
  describe("2. DELETE /api/me", () => {
    it("rejects unauthenticated requests with 401", async () => {
      const res = await fetch(`${baseUrl}/me`, { method: "DELETE" });
      assert.equal(res.status, 401);
    });

    it("rejects account deletion if password is wrong", async () => {
      const passwordHash = await bcrypt.hash("CorrectPassword123!", 10);
      const user = await UserModel.create({
        fullName: "Aarti Patil",
        email: "aarti.delete@example.com",
        password: passwordHash,
        activeRole: "seeker",
        location: "Mumbai, Maharashtra",
      });
      const userId = String(user._id);
      const token = signAccessToken(userId, 0, "seeker", user.email);

      const res = await fetch(`${baseUrl}/me`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ password: "WrongPassword!" }),
      });

      assert.equal(res.status, 401);
      // Confirm user was not deleted
      const found = await UserModel.findById(userId);
      assert.ok(found);
    });

    it("cascades account deletion across tokens, devices, alerts, and applications", async () => {
      const passwordHash = await bcrypt.hash("ValidPassword123!", 10);
      const user = await UserModel.create({
        fullName: "Deepak Verma",
        email: "deepak.erase@example.com",
        password: passwordHash,
        activeRole: "seeker",
        location: "Pune, Maharashtra",
      });
      const userId = String(user._id);
      const token = signAccessToken(userId, 0, "seeker", user.email);

      // Create dependent records
      await RefreshTokenModel.create({
        userId,
        tokenHash: "dummy-token-hash-for-deepak",
        expiresAt: new Date(Date.now() + 86400000),
      });

      await DeviceModel.create({
        userId,
        token: "fcm-device-token-deepak",
        platform: "android",
      });

      await JobAlertModel.create({
        userId,
        title: "Viman Nagar Jobs",
        locationName: "Viman Nagar",
        geoLocation: { type: "Point", coordinates: [73.9143, 18.5679] },
        radiusKm: 10,
        categories: ["Restaurant & Café"],
        jobTypes: ["full-time"],
      });

      await SavedJobModel.create({
        userId,
        jobId: new mongoose.Types.ObjectId(),
      });

      await NotificationModel.create({
        userId,
        title: "Test Alert",
        message: "Job nearby",
        type: "job_alert",
      });

      await SeekerProfileModel.create({
        userId,
        skills: ["Cooking"],
      });

      await ApplicationModel.create({
        seekerId: userId,
        jobId: new mongoose.Types.ObjectId(),
        status: "applied",
        note: "Initial note",
      });

      // Execute account deletion with confirmation
      const res = await fetch(`${baseUrl}/me`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ confirmation: "DELETE_MY_ACCOUNT" }),
      });

      assert.equal(res.status, 200);
      const data = (await res.json()) as any;
      assert.equal(data.success, true);

      // Verify cascading erasure in database
      const [
        userDoc,
        refreshTokens,
        devices,
        alerts,
        saved,
        notifs,
        profile,
        applications,
      ] = await Promise.all([
        UserModel.findById(userId),
        RefreshTokenModel.find({ userId }),
        DeviceModel.find({ userId }),
        JobAlertModel.find({ userId }),
        SavedJobModel.find({ userId }),
        NotificationModel.find({ userId }),
        SeekerProfileModel.find({ userId }),
        ApplicationModel.find({ seekerId: userId }),
      ]);

      assert.equal(userDoc, null);
      assert.equal(refreshTokens.length, 0);
      assert.equal(devices.length, 0);
      assert.equal(alerts.length, 0);
      assert.equal(saved.length, 0);
      assert.equal(notifs.length, 0);
      assert.equal(profile.length, 0);
      assert.equal(applications[0].status, "withdrawn");
      assert.ok(applications[0].note?.toLowerCase().includes("account deleted"));
    });
  });
});
