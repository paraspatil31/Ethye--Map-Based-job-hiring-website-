import test, { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import mongoose from "mongoose";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/database.js";
import { UserModel, RefreshTokenModel, DeviceModel } from "../models/index.js";

describe("MOB-003: Native Mobile Backend Additions", () => {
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
   * 1. Public App Config Endpoint
   * ───────────────────────────────────────────────────────────── */
  describe("1. GET /api/app-config", () => {
    it("returns public app configuration with version requirements and features", async () => {
      const res = await fetch(`${baseUrl}/app-config`);
      assert.equal(res.status, 200);
      const data = (await res.json()) as any;
      assert.ok(data.minSupportedVersion);
      assert.ok(data.latestVersion);
      assert.equal(typeof data.maintenance, "boolean");
      assert.equal(typeof data.features, "object");
      assert.equal(data.features.quickApply, true);
      assert.equal(data.features.jobAlerts, true);
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 2. Mobile Registration (JSON-based Tokens)
   * ───────────────────────────────────────────────────────────── */
  describe("2. POST /api/auth/mobile/register", () => {
    it("rejects registration when required fields are missing (400)", async () => {
      const res = await fetch(`${baseUrl}/auth/mobile/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "missing_fields@example.com" }),
      });
      assert.equal(res.status, 400);
    });

    it("registers a new mobile seeker and returns tokens in JSON body", async () => {
      const res = await fetch(`${baseUrl}/auth/mobile/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Aarav Sharma",
          email: "aarav.mobile@example.com",
          password: "Password123!",
          location: "Kothrud, Pune",
          role: "seeker",
          deviceLabel: "Pixel 7 Android 14",
        }),
      });

      assert.equal(res.status, 201);
      const data = (await res.json()) as any;
      assert.ok(data.accessToken, "Should return accessToken in body");
      assert.ok(data.refreshToken, "Should return refreshToken in body");
      assert.ok(data.expiresAt, "Should return expiresAt");
      assert.equal(data.user.email, "aarav.mobile@example.com");
      assert.equal(data.user.role, "seeker");

      // Verify session stored in MongoDB with platform 'android'
      const session = await RefreshTokenModel.findOne({ userId: data.user.id });
      assert.ok(session, "Session should be persisted in DB");
      assert.equal(session.platform, "android");
      assert.equal(session.deviceLabel, "Pixel 7 Android 14");
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 3. Mobile Login & Session Management
   * ───────────────────────────────────────────────────────────── */
  describe("3. POST /api/auth/mobile/login & refresh", () => {
    it("rejects login with incorrect password (401)", async () => {
      const res = await fetch(`${baseUrl}/auth/mobile/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "aarav.mobile@example.com",
          password: "WrongPassword999",
        }),
      });
      assert.equal(res.status, 401);
    });

    it("logs in successfully and returns fresh accessToken + refreshToken in body", async () => {
      const res = await fetch(`${baseUrl}/auth/mobile/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "aarav.mobile@example.com",
          password: "Password123!",
          deviceLabel: "Pixel 7 Android 14",
        }),
      });

      assert.equal(res.status, 200);
      const data = (await res.json()) as any;
      assert.ok(data.accessToken);
      assert.ok(data.refreshToken);
      assert.equal(data.user.email, "aarav.mobile@example.com");
    });

    it("rotates refresh token via POST /api/auth/mobile/refresh", async () => {
      // First log in to get a refresh token
      const loginRes = await fetch(`${baseUrl}/auth/mobile/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "aarav.mobile@example.com",
          password: "Password123!",
        }),
      });
      const loginData = (await loginRes.json()) as any;
      const initialRefreshToken = loginData.refreshToken;

      // Refresh using the token
      const refreshRes = await fetch(`${baseUrl}/auth/mobile/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: initialRefreshToken }),
      });

      assert.equal(refreshRes.status, 200);
      const refreshData = (await refreshRes.json()) as any;
      assert.ok(refreshData.accessToken);
      assert.ok(refreshData.refreshToken);
      assert.notEqual(refreshData.refreshToken, initialRefreshToken, "Refresh token must rotate");

      // Reusing the old initialRefreshToken must trigger reuse detection and 401
      const reuseRes = await fetch(`${baseUrl}/auth/mobile/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: initialRefreshToken }),
      });
      assert.equal(reuseRes.status, 401);
      const reuseData = (await reuseRes.json()) as any;
      const code = reuseData.error?.code || reuseData.code;
      assert.equal(code, "TOKEN_REUSE_DETECTED");
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 4. Mobile Google Sign-In
   * ───────────────────────────────────────────────────────────── */
  describe("4. POST /api/auth/mobile/google", () => {
    it("creates or signs in a user with Google credentials returning tokens in body", async () => {
      const res = await fetch(`${baseUrl}/auth/mobile/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "google.mobile@example.com",
          fullName: "Priya Patel",
          googleId: "google-mobile-uid-1001",
          role: "seeker",
          deviceLabel: "Samsung Galaxy A54",
        }),
      });

      assert.equal(res.status, 200);
      const data = (await res.json()) as any;
      assert.ok(data.accessToken);
      assert.ok(data.refreshToken);
      assert.equal(data.user.email, "google.mobile@example.com");
      assert.equal(data.user.emailVerified, true);
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 5. Mobile Device Tokens & Push Management
   * ───────────────────────────────────────────────────────────── */
  describe("5. Device Management (/api/me/devices)", () => {
    let authToken: string;

    before(async () => {
      const loginRes = await fetch(`${baseUrl}/auth/mobile/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "aarav.mobile@example.com",
          password: "Password123!",
        }),
      });
      const data = (await loginRes.json()) as any;
      authToken = data.accessToken;
    });

    it("rejects unauthenticated requests with 401", async () => {
      const res = await fetch(`${baseUrl}/me/devices`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "fcm-token-123" }),
      });
      assert.equal(res.status, 401);
    });

    it("rejects registering a device without a token (400)", async () => {
      const res = await fetch(`${baseUrl}/me/devices`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ platform: "android" }),
      });
      assert.equal(res.status, 400);
    });

    it("registers an Android device token and retrieves device list", async () => {
      const registerRes = await fetch(`${baseUrl}/me/devices`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          token: "fcm_device_token_abc_123",
          platform: "android",
          appVersion: "1.0.0",
          locale: "hi",
        }),
      });

      assert.equal(registerRes.status, 200);
      const regData = (await registerRes.json()) as any;
      assert.equal(regData.success, true);
      assert.equal(regData.device.token, "fcm_device_token_abc_123");
      assert.equal(regData.device.locale, "hi");

      // Verify in list
      const listRes = await fetch(`${baseUrl}/me/devices`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      assert.equal(listRes.status, 200);
      const listData = (await listRes.json()) as any;
      assert.ok(Array.isArray(listData.devices));
      const found = listData.devices.find((d: any) => d.token === "fcm_device_token_abc_123");
      assert.ok(found, "Registered device must be present in devices list");
    });

    it("deletes a device token via DELETE /api/me/devices/:id", async () => {
      const deleteRes = await fetch(`${baseUrl}/me/devices/fcm_device_token_abc_123`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${authToken}` },
      });
      assert.equal(deleteRes.status, 200);

      // Verify it is no longer listed
      const listRes = await fetch(`${baseUrl}/me/devices`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const listData = (await listRes.json()) as any;
      const found = listData.devices.find((d: any) => d.token === "fcm_device_token_abc_123");
      assert.equal(found, undefined, "Device must be deleted");
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 6. Mobile Logout
   * ───────────────────────────────────────────────────────────── */
  describe("6. POST /api/auth/mobile/logout", () => {
    it("revokes token on logout so it can no longer be refreshed", async () => {
      const loginRes = await fetch(`${baseUrl}/auth/mobile/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "aarav.mobile@example.com",
          password: "Password123!",
        }),
      });
      const loginData = (await loginRes.json()) as any;
      const tokenToLogout = loginData.refreshToken;

      const logoutRes = await fetch(`${baseUrl}/auth/mobile/logout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: tokenToLogout }),
      });
      assert.equal(logoutRes.status, 200);

      // Trying to refresh with the logged-out token should fail
      const refreshRes = await fetch(`${baseUrl}/auth/mobile/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: tokenToLogout }),
      });
      assert.equal(refreshRes.status, 401);
    });
  });
});
