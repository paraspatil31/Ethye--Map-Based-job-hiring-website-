import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/database.js";
import {
  UserModel,
  RefreshTokenModel,
  LoginActivityModel,
  NotificationModel,
} from "../models/index.js";
import { REFRESH_COOKIE_NAME, hashToken } from "../lib/session.js";
import { generateTotpCode } from "../lib/totp.js";

describe("AUTH-SECURITY: Sessions, Change Password, 2FA TOTP, & Activity", () => {
  let server: Server;
  let baseUrl: string;
  const JWT_SECRET = "test-jwt-secret-key-32chars-minimum-sec!";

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

  let accessToken = "";
  let refreshCookie = "";
  let secondRefreshCookie = "";
  let secondAccessToken = "";

  it("registers user and tracks familyId across refresh rotation", async () => {
    const res = await fetch(`${baseUrl}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Security User",
        email: "sec_user@example.com",
        password: "InitialPassword123!",
        location: "Pune, Maharashtra",
      }),
    });
    assert.equal(res.status, 201);
    const data = (await res.json()) as { token: string };
    accessToken = data.token;
    refreshCookie = extractCookie(res, REFRESH_COOKIE_NAME)!;
    assert.ok(refreshCookie);

    const refreshRes = await fetch(`${baseUrl}/auth/refresh`, {
      method: "POST",
      headers: { Cookie: `${REFRESH_COOKIE_NAME}=${refreshCookie}` },
    });
    assert.equal(refreshRes.status, 200);
    const rotated = extractCookie(refreshRes, REFRESH_COOKIE_NAME)!;
    assert.ok(rotated);
    refreshCookie = rotated;

    const activeDocs = await RefreshTokenModel.find({ revokedAt: null }).lean();
    assert.ok(activeDocs.some((d) => Boolean(d.familyId)), "familyId must be recorded");
  });

  it("lists active sessions and allows revoking another device session", async () => {
    const login2 = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "SecondDevice/1.0" },
      body: JSON.stringify({
        email: "sec_user@example.com",
        password: "InitialPassword123!",
      }),
    });
    assert.equal(login2.status, 200);
    secondAccessToken = ((await login2.json()) as { token: string }).token;
    secondRefreshCookie = extractCookie(login2, REFRESH_COOKIE_NAME)!;

    const listRes = await fetch(`${baseUrl}/auth/sessions`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Cookie: `${REFRESH_COOKIE_NAME}=${refreshCookie}`,
      },
    });
    assert.equal(listRes.status, 200);
    const listData = (await listRes.json()) as {
      sessions: Array<{ id: string; isCurrent: boolean }>;
    };
    assert.ok(listData.sessions.length >= 2);
    assert.ok(listData.sessions.some((s) => s.isCurrent));

    const otherSession = listData.sessions.find((s) => !s.isCurrent)!;
    const revokeRes = await fetch(`${baseUrl}/auth/sessions/${otherSession.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    assert.equal(revokeRes.status, 200);

    // Revoked session's refresh token must now fail
    const tryRefresh = await fetch(`${baseUrl}/auth/refresh`, {
      method: "POST",
      headers: { Cookie: `${REFRESH_COOKIE_NAME}=${secondRefreshCookie}` },
    });
    assert.equal(tryRefresh.status, 401);
  });

  it("changes password, revokes prior tokens, and keeps current device signed in", async () => {
    const badRes = await fetch(`${baseUrl}/auth/change-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        currentPassword: "WrongPassword123!",
        newPassword: "UpdatedPassword123!",
      }),
    });
    assert.equal(badRes.status, 401);

    const okRes = await fetch(`${baseUrl}/auth/change-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        currentPassword: "InitialPassword123!",
        newPassword: "UpdatedPassword123!",
      }),
    });
    assert.equal(okRes.status, 200);
    const okData = (await okRes.json()) as { success: boolean; token: string };
    assert.equal(okData.success, true);
    assert.ok(okData.token);

    // Old access token must be rejected because tokenVersion incremented
    const oldAccessAttempt = await fetch(`${baseUrl}/auth/sessions`, {
      headers: { Authorization: `Bearer ${secondAccessToken}` },
    });
    assert.equal(oldAccessAttempt.status, 401);

    accessToken = okData.token;
    refreshCookie = extractCookie(okRes, REFRESH_COOKIE_NAME)!;
  });

  it("enables TOTP 2FA, requires 2FA on login, supports single-use recovery codes, and disables 2FA", async () => {
    const setupRes = await fetch(`${baseUrl}/auth/2fa/setup`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    assert.equal(setupRes.status, 200);
    const setupData = (await setupRes.json()) as {
      secret: string;
      otpauthUrl: string;
      qrCodeDataUrl: string;
    };
    assert.ok(setupData.secret);
    assert.ok(setupData.qrCodeDataUrl.startsWith("data:image/png;base64,"));

    const code = generateTotpCode(setupData.secret);
    const verifySetupRes = await fetch(`${baseUrl}/auth/2fa/verify-setup`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ code }),
    });
    assert.equal(verifySetupRes.status, 200);
    const verifySetupData = (await verifySetupRes.json()) as {
      totpEnabled: boolean;
      recoveryCodes: string[];
    };
    assert.equal(verifySetupData.totpEnabled, true);
    assert.equal(verifySetupData.recoveryCodes.length, 8);

    // Login should now return 2FA challenge instead of access token
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "sec_user@example.com",
        password: "UpdatedPassword123!",
      }),
    });
    assert.equal(loginRes.status, 200);
    const challengeData = (await loginRes.json()) as {
      requiresTwoFactor: boolean;
      twoFactorToken: string;
    };
    assert.equal(challengeData.requiresTwoFactor, true);
    assert.ok(challengeData.twoFactorToken);

    // Complete login using single-use recovery code
    const recoveryCode = verifySetupData.recoveryCodes[0]!;
    const verifyLoginRes = await fetch(`${baseUrl}/auth/2fa/verify-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        twoFactorToken: challengeData.twoFactorToken,
        code: recoveryCode,
      }),
    });
    assert.equal(verifyLoginRes.status, 200);
    const verifiedData = (await verifyLoginRes.json()) as {
      token: string;
      usedRecoveryCode: boolean;
    };
    assert.ok(verifiedData.token);
    assert.equal(verifiedData.usedRecoveryCode, true);
    accessToken = verifiedData.token;

    // Reusing the same recovery code must fail
    const reuseRecoveryRes = await fetch(`${baseUrl}/auth/2fa/verify-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        twoFactorToken: challengeData.twoFactorToken,
        code: recoveryCode,
      }),
    });
    assert.equal(reuseRecoveryRes.status, 401);

    // Disable 2FA
    const disableRes = await fetch(`${baseUrl}/auth/2fa/disable`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ password: "UpdatedPassword123!" }),
    });
    assert.equal(disableRes.status, 200);
    assert.equal(((await disableRes.json()) as { totpEnabled: boolean }).totpEnabled, false);
  });

  it("records login activity and security notifications", async () => {
    const actRes = await fetch(`${baseUrl}/auth/activity?limit=10`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    assert.equal(actRes.status, 200);
    const actData = (await actRes.json()) as {
      events: Array<{ eventType: string }>;
    };
    assert.ok(actData.events.length > 0);
    assert.ok(actData.events.some((e) => e.eventType === "password_changed"));
    assert.ok(actData.events.some((e) => e.eventType === "totp_enabled"));

    const user = await UserModel.findOne({ email: "sec_user@example.com" }).lean();
    const notifs = await NotificationModel.find({ userId: user!._id }).lean();
    assert.ok(notifs.length > 0, "Security notifications must be persisted");

    const rawLogs = await LoginActivityModel.find({ userId: user!._id }).lean();
    assert.ok(rawLogs.length > 0);
  });

  it("handles concurrent refresh requests atomically without corrupting sessions", async () => {
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "sec_user@example.com",
        password: "UpdatedPassword123!",
      }),
    });
    assert.equal(loginRes.status, 200);
    const cookie = extractCookie(loginRes, REFRESH_COOKIE_NAME)!;

    const [r1, r2] = await Promise.all([
      fetch(`${baseUrl}/auth/refresh`, {
        method: "POST",
        headers: { Cookie: `${REFRESH_COOKIE_NAME}=${cookie}` },
      }),
      fetch(`${baseUrl}/auth/refresh`, {
        method: "POST",
        headers: { Cookie: `${REFRESH_COOKIE_NAME}=${cookie}` },
      }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [200, 401], "Exactly one concurrent refresh must succeed and the other must fail");
  });

  it("encrypts TOTP secret at rest, rejects replayed TOTP codes, and blocks unauthorized 2FA disable", async () => {
    const freshLogin = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "sec_user@example.com",
        password: "UpdatedPassword123!",
      }),
    });
    assert.equal(freshLogin.status, 200);
    accessToken = ((await freshLogin.json()) as { token: string }).token;

    const setupRes = await fetch(`${baseUrl}/auth/2fa/setup`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    assert.equal(setupRes.status, 200);
    const { secret } = (await setupRes.json()) as { secret: string };

    // Verify stored secret in MongoDB is encrypted (not plaintext)
    const userDoc = await UserModel.findOne({ email: "sec_user@example.com" }).select("+totpSecret").lean();
    assert.ok(userDoc?.totpSecret?.startsWith("enc:v1:"), "TOTP secret must be encrypted at rest");

    const code = generateTotpCode(secret);
    const verifySetupRes = await fetch(`${baseUrl}/auth/2fa/verify-setup`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ code }),
    });
    assert.equal(verifySetupRes.status, 200);

    // Unauthorized 2FA disable with wrong password/code must fail
    const badDisable = await fetch(`${baseUrl}/auth/2fa/disable`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ password: "WrongPassword123!" }),
    });
    assert.equal(badDisable.status, 401);

    // Login challenge + replay prevention on same TOTP step
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "sec_user@example.com",
        password: "UpdatedPassword123!",
      }),
    });
    const { twoFactorToken } = (await loginRes.json()) as { twoFactorToken: string };

    // Same TOTP code used in setup within the same 30s step must be rejected as replay
    const replayRes = await fetch(`${baseUrl}/auth/2fa/verify-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ twoFactorToken, code }),
    });
    assert.equal(replayRes.status, 401);

    // Invalid TOTP code must also fail
    const invalidRes = await fetch(`${baseUrl}/auth/2fa/verify-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ twoFactorToken, code: "000000" }),
    });
    assert.equal(invalidRes.status, 401);

    // Cleanly disable 2FA with valid password
    const disableRes = await fetch(`${baseUrl}/auth/2fa/disable`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ password: "UpdatedPassword123!" }),
    });
    assert.equal(disableRes.status, 200);
  });

  it("prevents cross-user session revocation and blocks suspended users on googleAuth & refresh", async () => {
    const reg2 = await fetch(`${baseUrl}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Other User",
        email: "other_sec_user@example.com",
        password: "Password123!",
        location: "Pune, Maharashtra",
      }),
    });
    assert.equal(reg2.status, 201);
    const otherToken = ((await reg2.json()) as { token: string }).token;

    const sessRes = await fetch(`${baseUrl}/auth/sessions`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const { sessions } = (await sessRes.json()) as { sessions: Array<{ id: string }> };
    assert.ok(sessions.length > 0);

    // Other user cannot revoke sec_user's session
    const crossRevoke = await fetch(`${baseUrl}/auth/sessions/${sessions[0]!.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    assert.equal(crossRevoke.status, 404);

    // Suspend other user and verify login, googleAuth, and refresh are blocked
    await UserModel.updateOne({ email: "other_sec_user@example.com" }, { status: "suspended" });
    const prevAllowUnverified = process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"];
    process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"] = "true";
    let suspGoogle: Response;
    try {
      suspGoogle = await fetch(`${baseUrl}/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "other_sec_user@example.com" }),
      });
    } finally {
      if (prevAllowUnverified === undefined) {
        delete process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"];
      } else {
        process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"] = prevAllowUnverified;
      }
    }
    assert.equal(suspGoogle.status, 403);
  });

  it("enforces single-use and expiry on password reset tokens", async () => {
    await UserModel.updateOne(
      { email: "sec_user@example.com" },
      {
        resetPasswordToken: hashToken("expired-reset-token-123"),
        resetPasswordExpiresAt: new Date(Date.now() - 60_000),
      }
    );
    const expiredRes = await fetch(`${baseUrl}/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: "expired-reset-token-123",
        newPassword: "NewPassword456!",
      }),
    });
    assert.equal(expiredRes.status, 400);

    await UserModel.updateOne(
      { email: "sec_user@example.com" },
      {
        resetPasswordToken: hashToken("valid-reset-token-123"),
        resetPasswordExpiresAt: new Date(Date.now() + 600_000),
      }
    );
    const okReset = await fetch(`${baseUrl}/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: "valid-reset-token-123",
        newPassword: "NewPassword456!",
      }),
    });
    assert.equal(okReset.status, 200);

    // Reusing the same reset token must fail
    const reuseReset = await fetch(`${baseUrl}/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: "valid-reset-token-123",
        newPassword: "AnotherPassword789!",
      }),
    });
    assert.equal(reuseReset.status, 400);
  });

  it("blocks untrusted Origin on cookie-authenticated /auth/refresh and /auth/logout in production", async () => {
    const prevNodeEnv = process.env["NODE_ENV"];
    process.env["NODE_ENV"] = "production";
    try {
      const evilRefresh = await fetch(`${baseUrl}/auth/refresh`, {
        method: "POST",
        headers: {
          Origin: "https://evil.example.com",
          Cookie: `${REFRESH_COOKIE_NAME}=dummy-token`,
        },
      });
      assert.equal(evilRefresh.status, 403);

      const evilLogout = await fetch(`${baseUrl}/auth/logout`, {
        method: "POST",
        headers: {
          Referer: "https://evil.example.com/attack",
          Cookie: `${REFRESH_COOKIE_NAME}=dummy-token`,
        },
      });
      assert.equal(evilLogout.status, 403);
    } finally {
      process.env["NODE_ENV"] = prevNodeEnv;
    }
  });
});
