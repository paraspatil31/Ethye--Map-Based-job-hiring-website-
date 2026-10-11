import test, { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import jwt from "jsonwebtoken";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/database.js";
import { UserModel, RefreshTokenModel } from "../models/index.js";
import { hashToken, REFRESH_COOKIE_NAME } from "../lib/session.js";

describe("AUTH-003: Refresh Tokens, Logout, & Session Management", () => {
  let server: Server;
  let baseUrl: string;
  const JWT_SECRET = "test-jwt-secret-key-32chars-minimum-auth003!";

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

  function extractCookie(res: Response, cookieName: string): string | null {
    const rawCookies = res.headers.get("set-cookie");
    if (!rawCookies) return null;
    const match = rawCookies.match(new RegExp(`${cookieName}=([^;]+)`));
    return match && match[1] ? match[1] : null;
  }

  /* ─────────────────────────────────────────────────────────────
   * 1. 15-Minute Access Token & Refresh Cookie on Register/Login
   * ───────────────────────────────────────────────────────────── */
  describe("1. Access Token Lifetime & Refresh Cookie", () => {
    it("issues a 15-minute access token and httpOnly refresh cookie on register", async () => {
      const res = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Session Test User",
          email: "session_user@example.com",
          password: "Password123!",
          location: "Pune, Maharashtra",
        }),
      });

      assert.equal(res.status, 201);
      const data = (await res.json()) as any;
      assert.ok(data.token, "Expected token in response");

      // Verify JWT expiration is ~15 minutes (900 seconds)
      const decoded = jwt.decode(data.token) as { exp: number; iat: number; userId: string };
      assert.ok(decoded.exp && decoded.iat);
      const ttlSeconds = decoded.exp - decoded.iat;
      assert.equal(ttlSeconds, 15 * 60, "Access token TTL must be exactly 15 minutes (900 seconds)");

      // Verify Set-Cookie header contains refreshToken and HttpOnly
      const cookieHeader = res.headers.get("set-cookie");
      assert.ok(cookieHeader, "Expected set-cookie header");
      assert.ok(cookieHeader.includes(`${REFRESH_COOKIE_NAME}=`), "Cookie must contain refreshToken");
      assert.ok(/httponly/i.test(cookieHeader), "Cookie must have HttpOnly flag");
      assert.ok(/samesite=lax/i.test(cookieHeader), "Cookie must have SameSite=Lax flag");

      // Verify refresh token was hashed in DB
      const cookieVal = extractCookie(res, REFRESH_COOKIE_NAME)!;
      const hashed = hashToken(cookieVal);
      const sessionDoc = await RefreshTokenModel.findOne({ tokenHash: hashed });
      assert.ok(sessionDoc, "Session document must exist with hashed token in MongoDB");
      assert.equal(String(sessionDoc.userId), decoded.userId);
    });

    it("issues a 15-minute access token and refresh cookie on login", async () => {
      const res = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "session_user@example.com",
          password: "Password123!",
        }),
      });

      assert.equal(res.status, 200);
      const data = (await res.json()) as any;
      const decoded = jwt.decode(data.token) as { exp: number; iat: number };
      assert.equal(decoded.exp - decoded.iat, 900, "Login token must expire in 15 minutes");

      const cookieVal = extractCookie(res, REFRESH_COOKIE_NAME);
      assert.ok(cookieVal, "Login must set refreshToken cookie");
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 2. Token Refresh & Rotation (POST /api/auth/refresh)
   * ───────────────────────────────────────────────────────────── */
  describe("2. Token Refresh & Rotation", () => {
    it("successfully refreshes token with valid cookie and rotates the refresh token", async () => {
      // 1. Login to obtain initial cookie
      const loginRes = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "session_user@example.com",
          password: "Password123!",
        }),
      });
      const initialCookie = extractCookie(loginRes, REFRESH_COOKIE_NAME)!;
      assert.ok(initialCookie);

      // 2. Call /auth/refresh with Cookie header
      const refreshRes = await fetch(`${baseUrl}/auth/refresh`, {
        method: "POST",
        headers: {
          Cookie: `${REFRESH_COOKIE_NAME}=${initialCookie}`,
        },
      });

      assert.equal(refreshRes.status, 200);
      const refreshData = (await refreshRes.json()) as any;
      assert.ok(refreshData.token, "Expected new access token");

      const decoded = jwt.decode(refreshData.token) as { exp: number; iat: number };
      assert.equal(decoded.exp - decoded.iat, 900);

      // 3. Verify that the refresh token was ROTATED (new cookie value returned)
      const rotatedCookie = extractCookie(refreshRes, REFRESH_COOKIE_NAME)!;
      assert.ok(rotatedCookie);
      assert.notEqual(rotatedCookie, initialCookie, "Refresh token must rotate on each refresh call");

      // 4. Verify old session document is marked as revoked and replaced
      const oldSession = await RefreshTokenModel.findOne({ tokenHash: hashToken(initialCookie) });
      assert.ok(oldSession?.revokedAt, "Old session must have revokedAt timestamp");
      assert.equal(oldSession.replacedByTokenHash, hashToken(rotatedCookie));

      // 5. Verify new session document is active in DB
      const newSession = await RefreshTokenModel.findOne({ tokenHash: hashToken(rotatedCookie) });
      assert.ok(newSession, "New session must be stored in DB");
      assert.equal(newSession.revokedAt, null, "New session must not be revoked");
    });

    it("supports refresh token in JSON body as a fallback", async () => {
      // Login to get a valid token
      const loginRes = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "session_user@example.com",
          password: "Password123!",
        }),
      });
      const cookie = extractCookie(loginRes, REFRESH_COOKIE_NAME)!;

      const refreshRes = await fetch(`${baseUrl}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: cookie }),
      });

      assert.equal(refreshRes.status, 200);
      const data = (await refreshRes.json()) as any;
      assert.ok(data.token);
    });

    it("rejects refresh request when no refresh token is provided", async () => {
      const res = await fetch(`${baseUrl}/auth/refresh`, {
        method: "POST",
      });
      assert.equal(res.status, 401);
      const data = (await res.json()) as any;
      assert.equal(data.error.code, "NO_REFRESH_TOKEN");
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 3. Stolen Token Reuse Detection & Automatic Invalidation
   * ───────────────────────────────────────────────────────────── */
  describe("3. Token Reuse Detection", () => {
    it("detects reuse of an old rotated token, revokes all sessions, and increments tokenVersion", async () => {
      // 1. Login
      const loginRes = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "session_user@example.com",
          password: "Password123!",
        }),
      });
      const initialToken = ((await loginRes.json()) as any).token;
      const initialCookie = extractCookie(loginRes, REFRESH_COOKIE_NAME)!;

      // 2. Legitimate client refreshes (initialCookie is now rotated/replaced)
      const firstRefresh = await fetch(`${baseUrl}/auth/refresh`, {
        method: "POST",
        headers: { Cookie: `${REFRESH_COOKIE_NAME}=${initialCookie}` },
      });
      assert.equal(firstRefresh.status, 200);
      const rotatedCookie = extractCookie(firstRefresh, REFRESH_COOKIE_NAME)!;

      // Check user tokenVersion before reuse
      const userBefore = await UserModel.findOne({ email: "session_user@example.com" });
      const versionBefore = userBefore!.tokenVersion;

      // 3. Attacker attempts to use initialCookie (REUSE ATTEMPT!)
      const reuseAttempt = await fetch(`${baseUrl}/auth/refresh`, {
        method: "POST",
        headers: { Cookie: `${REFRESH_COOKIE_NAME}=${initialCookie}` },
      });

      assert.equal(reuseAttempt.status, 401);
      const reuseData = (await reuseAttempt.json()) as any;
      assert.equal(reuseData.error.code, "TOKEN_REUSE_DETECTED");

      // 4. Verify ALL sessions for user are now revoked
      const activeSessions = await RefreshTokenModel.find({
        userId: userBefore!._id,
        revokedAt: null,
      });
      assert.equal(activeSessions.length, 0, "All sessions must be revoked upon reuse detection");

      // 5. Verify user tokenVersion was incremented
      const userAfter = await UserModel.findOne({ email: "session_user@example.com" });
      assert.equal(userAfter!.tokenVersion, versionBefore + 1, "tokenVersion must be incremented");

      // 6. Verify rotatedCookie is also rejected now
      const subsequentRefresh = await fetch(`${baseUrl}/auth/refresh`, {
        method: "POST",
        headers: { Cookie: `${REFRESH_COOKIE_NAME}=${rotatedCookie}` },
      });
      assert.equal(subsequentRefresh.status, 401);

      // 7. Verify previous access token is rejected by requireAuth
      const meRes = await fetch(`${baseUrl}/me`, {
        headers: { Authorization: `Bearer ${initialToken}` },
      });
      assert.equal(meRes.status, 401);
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 4. Logout & Session Revocation
   * ───────────────────────────────────────────────────────────── */
  describe("4. Logout & Session Revocation", () => {
    it("revokes current refresh token and clears cookie on logout", async () => {
      // Login
      const loginRes = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "session_user@example.com",
          password: "Password123!",
        }),
      });
      const cookie = extractCookie(loginRes, REFRESH_COOKIE_NAME)!;

      // Logout
      const logoutRes = await fetch(`${baseUrl}/auth/logout`, {
        method: "POST",
        headers: { Cookie: `${REFRESH_COOKIE_NAME}=${cookie}` },
      });
      assert.equal(logoutRes.status, 200);

      // Check cookie was cleared (expires in past / empty value)
      const clearCookie = logoutRes.headers.get("set-cookie");
      assert.ok(clearCookie?.includes(`${REFRESH_COOKIE_NAME}=;`) || clearCookie?.includes("Max-Age=0") || clearCookie?.includes("expires="));

      // Check session in DB is revoked
      const session = await RefreshTokenModel.findOne({ tokenHash: hashToken(cookie) });
      assert.ok(session?.revokedAt);

      // Subsequent refresh with that cookie must fail
      const refreshRes = await fetch(`${baseUrl}/auth/refresh`, {
        method: "POST",
        headers: { Cookie: `${REFRESH_COOKIE_NAME}=${cookie}` },
      });
      assert.equal(refreshRes.status, 401);
    });

    it("POST /auth/logout-all revokes all sessions and increments tokenVersion", async () => {
      // Login to get access token and refresh token
      const loginRes = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "session_user@example.com",
          password: "Password123!",
        }),
      });
      const loginData = (await loginRes.json()) as any;
      const accessToken = loginData.token;
      const cookie = extractCookie(loginRes, REFRESH_COOKIE_NAME)!;

      // Call logout-all with valid access token
      const logoutAllRes = await fetch(`${baseUrl}/auth/logout-all`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Cookie: `${REFRESH_COOKIE_NAME}=${cookie}`,
        },
      });
      assert.equal(logoutAllRes.status, 200);

      // All sessions for this user should be revoked
      const user = await UserModel.findOne({ email: "session_user@example.com" });
      const activeSessions = await RefreshTokenModel.find({
        userId: user!._id,
        revokedAt: null,
      });
      assert.equal(activeSessions.length, 0);

      // The old access token should now be rejected because tokenVersion incremented
      const meRes = await fetch(`${baseUrl}/me`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      assert.equal(meRes.status, 401);
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 5. Expired Token Handling & Suspended Accounts
   * ───────────────────────────────────────────────────────────── */
  describe("5. Edge Cases: Expiry & Suspensions", () => {
    it("rejects an expired refresh token with REFRESH_TOKEN_EXPIRED", async () => {
      const user = await UserModel.findOne({ email: "session_user@example.com" });
      const expiredToken = "expired_raw_test_token_1234567890abcdef";
      await RefreshTokenModel.create({
        userId: user!._id,
        tokenHash: hashToken(expiredToken),
        expiresAt: new Date(Date.now() - 10000), // in the past
      });

      const res = await fetch(`${baseUrl}/auth/refresh`, {
        method: "POST",
        headers: { Cookie: `${REFRESH_COOKIE_NAME}=${expiredToken}` },
      });
      assert.equal(res.status, 401);
      const data = (await res.json()) as any;
      assert.equal(data.error.code, "REFRESH_TOKEN_EXPIRED");
    });

    it("rejects refresh attempt for suspended (banned) account with 403", async () => {
      // Create a banned user
      const bannedUser = await UserModel.create({
        fullName: "Banned User",
        email: "banned_session@example.com",
        password: "Password123!",
        location: "Pune",
        roles: ["seeker"],
        activeRole: "seeker",
        status: "banned",
      });

      const bannedToken = "banned_raw_token_9876543210abcdef";
      await RefreshTokenModel.create({
        userId: bannedUser._id,
        tokenHash: hashToken(bannedToken),
        expiresAt: new Date(Date.now() + 86400000),
      });

      const res = await fetch(`${baseUrl}/auth/refresh`, {
        method: "POST",
        headers: { Cookie: `${REFRESH_COOKIE_NAME}=${bannedToken}` },
      });
      assert.equal(res.status, 403);
    });
  });
});
