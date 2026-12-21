import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import bcrypt from "bcryptjs";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/database.js";
import { UserModel, RefreshTokenModel } from "../models/index.js";
import { hashToken } from "../lib/session.js";

describe("AUTH security v2: googleAuth wipe, hash-only tokens, explicit opt-in", () => {
  let server: Server;
  let baseUrl: string;
  const prevSecret = process.env["JWT_SECRET"];
  const prevAllow = process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"];
  const prevClientId = process.env["GOOGLE_CLIENT_ID"];
  const prevNodeEnv = process.env["NODE_ENV"];

  before(async () => {
    process.env["JWT_SECRET"] = "test-jwt-secret-key-32chars-minimum!";
    delete process.env["GOOGLE_CLIENT_ID"];
    delete process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"];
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
    if (prevSecret === undefined) delete process.env["JWT_SECRET"];
    else process.env["JWT_SECRET"] = prevSecret;
    if (prevAllow === undefined) delete process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"];
    else process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"] = prevAllow;
    if (prevClientId === undefined) delete process.env["GOOGLE_CLIENT_ID"];
    else process.env["GOOGLE_CLIENT_ID"] = prevClientId;
    if (prevNodeEnv === undefined) delete process.env["NODE_ENV"];
    else process.env["NODE_ENV"] = prevNodeEnv;

    if (server?.listening) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await disconnectDB();
  });

  it("googleAuth strips password, 2FA, tokens and revokes sessions when linking an unverified account", async () => {
    const email = "pretakeover-v2@test.local";
    const existing = await UserModel.create({
      fullName: "Unverified Account",
      email,
      emailNormalized: email,
      password: await bcrypt.hash("AttackerPass123!", 10),
      authProvider: "local",
      emailVerified: false,
      totpEnabled: true,
      totpSecret: "ENC_ATTACKER_SECRET",
      totpRecoveryCodes: ["attacker-code-hash-1"],
      verificationToken: hashToken("pending-verify"),
      verificationTokenExpiresAt: new Date(Date.now() + 3600000),
      resetPasswordToken: hashToken("pending-reset"),
      resetPasswordExpiresAt: new Date(Date.now() + 3600000),
      roles: ["seeker"],
      activeRole: "seeker",
      location: "Pune, Maharashtra",
      tokenVersion: 0,
      status: "active",
    });

    const oldRawRefresh = "old-attacker-refresh-v2";
    const oldTokenHash = hashToken(oldRawRefresh);
    await RefreshTokenModel.create({
      userId: existing._id,
      familyId: "fam-pretakeover-v2",
      tokenHash: oldTokenHash,
      expiresAt: new Date(Date.now() + 86400000),
    });

    let googleAccessToken = "";
    process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"] = "true";
    try {
      const res = await fetch(`${baseUrl}/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          fullName: "Legit Google User",
          googleId: "google-sub-v2-123",
        }),
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as { requiresTwoFactor?: boolean; token?: string };
      assert.equal(body.requiresTwoFactor, undefined);
      assert.ok(body.token);
      googleAccessToken = body.token;
    } finally {
      delete process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"];
    }

    // 1. Newly issued Google access token MUST work on a protected route (tokenVersion in sync)
    const meRes = await fetch(`${baseUrl}/me`, {
      headers: { Authorization: `Bearer ${googleAccessToken}` },
    });
    assert.equal(meRes.status, 200);

    // 2. Old attacker password MUST fail
    const oldLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "AttackerPass123!" }),
    });
    assert.equal(oldLoginRes.status, 401);

    // 3. Old attacker refresh session MUST fail
    const oldRefreshRes = await fetch(`${baseUrl}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: oldRawRefresh }),
    });
    assert.equal(oldRefreshRes.status, 401);

    // 4. Verify password, 2FA fields, and pending tokens are cleared in MongoDB
    const updated = await UserModel.findById(existing._id)
      .select("+password +totpSecret +totpRecoveryCodes +verificationToken +verificationTokenExpiresAt +resetPasswordToken +resetPasswordExpiresAt")
      .lean();
    assert.ok(updated);
    assert.equal(updated.password, undefined);
    assert.equal(updated.totpEnabled, false);
    assert.equal(updated.totpSecret, undefined);
    assert.deepEqual(updated.totpRecoveryCodes, []);
    assert.equal(updated.verificationToken, undefined);
    assert.equal(updated.verificationTokenExpiresAt, undefined);
    assert.equal(updated.resetPasswordToken, undefined);
    assert.equal(updated.resetPasswordExpiresAt, undefined);
    assert.equal(updated.emailVerified, true);
    assert.equal(updated.googleId, "google-sub-v2-123");
    assert.ok((updated.tokenVersion ?? 0) >= 1);

    const oldSession = await RefreshTokenModel.findOne({ tokenHash: oldTokenHash }).lean();
    assert.ok(oldSession?.revokedAt, "Old session must be revoked");
  });

  it("verifyEmail and resetPassword reject raw DB tokens and accept only hashToken(token)", async () => {
    const rawVerify = "raw-verify-v2-token";
    const verifyUser = await UserModel.create({
      fullName: "Verify User V2",
      email: "verifyv2@test.local",
      emailNormalized: "verifyv2@test.local",
      authProvider: "local",
      emailVerified: false,
      verificationToken: rawVerify,
      verificationTokenExpiresAt: new Date(Date.now() + 3600000),
      roles: ["seeker"],
      activeRole: "seeker",
      location: "Pune, Maharashtra",
      tokenVersion: 0,
      status: "active",
    });

    const rawVerifyRes = await fetch(`${baseUrl}/auth/verify-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: rawVerify }),
    });
    assert.equal(rawVerifyRes.status, 400);

    await UserModel.updateOne(
      { _id: verifyUser._id },
      { verificationToken: hashToken(rawVerify) }
    );
    const hashedVerifyRes = await fetch(`${baseUrl}/auth/verify-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: rawVerify }),
    });
    assert.equal(hashedVerifyRes.status, 200);

    const rawReset = "raw-reset-v2-token";
    const resetUser = await UserModel.create({
      fullName: "Reset User V2",
      email: "resetv2@test.local",
      emailNormalized: "resetv2@test.local",
      authProvider: "local",
      emailVerified: true,
      resetPasswordToken: rawReset,
      resetPasswordExpiresAt: new Date(Date.now() + 3600000),
      roles: ["seeker"],
      activeRole: "seeker",
      location: "Pune, Maharashtra",
      tokenVersion: 0,
      status: "active",
    });

    const rawResetRes = await fetch(`${baseUrl}/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: rawReset, newPassword: "NewStrongPassword123!" }),
    });
    assert.equal(rawResetRes.status, 400);

    await UserModel.updateOne(
      { _id: resetUser._id },
      { resetPasswordToken: hashToken(rawReset) }
    );
    const hashedResetRes = await fetch(`${baseUrl}/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: rawReset, newPassword: "NewStrongPassword123!" }),
    });
    assert.equal(hashedResetRes.status, 200);
  });

  it("googleAuth requires explicit opt-in, blocks unverified in production, and requires GOOGLE_CLIENT_ID for verified credentials", async () => {
    delete process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"];
    delete process.env["GOOGLE_CLIENT_ID"];

    const noOptInRes = await fetch(`${baseUrl}/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "spoof@test.local", googleId: "sub-spoof" }),
    });
    assert.equal(noOptInRes.status, 400);

    const missingClientIdRes = await fetch(`${baseUrl}/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credential: "fake.jwt.token" }),
    });
    assert.equal(missingClientIdRes.status, 503);

    process.env["NODE_ENV"] = "production";
    process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"] = "true";
    try {
      const prodRes = await fetch(`${baseUrl}/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "prodspoof@test.local", googleId: "sub-prod" }),
      });
      assert.equal(prodRes.status, 400);
    } finally {
      delete process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"];
      if (prevNodeEnv === undefined) delete process.env["NODE_ENV"];
      else process.env["NODE_ENV"] = prevNodeEnv;
    }
  });
});
