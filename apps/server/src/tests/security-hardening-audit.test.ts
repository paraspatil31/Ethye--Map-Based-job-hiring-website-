import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/database.js";
import { UserModel } from "../models/index.js";
import { createMobileSession, rotateMobileSession } from "../lib/session.js";
import { createAuthRouter } from "../routes/auth.routes.js";
import { MemoryRateLimitStore } from "../middleware/rate-limit.js";
import { refreshAbuseConfig } from "../config/abuse.js";
import express from "express";

describe("ETHYE COMPLETE SECURITY HARDENING & PENETRATION TESTS", () => {
  let server: Server;
  let baseUrl: string;
  const JWT_SECRET = "test-jwt-secret-key-32chars-minimum-pen!";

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

  it("sets Content-Security-Policy, Permissions-Policy, X-Frame-Options, and nosniff headers", async () => {
    const res = await fetch(`${baseUrl}/healthz`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.ok(res.headers.get("permissions-policy")?.includes("geolocation=(self)"));
    const csp = res.headers.get("content-security-policy") || "";
    assert.ok(csp.includes("object-src 'none'"));
    assert.ok(csp.includes("frame-ancestors 'none'"));
    const scriptSrc = new Set(
      csp
        .split(";")
        .map((d) => d.trim())
        .find((d) => d.startsWith("script-src "))
        ?.split(/\s+/) ?? []
    );
    assert.ok(scriptSrc.has("https://accounts.google.com"));
  });

  it("prevents ReDoS, NoSQL operator injection, and NaN pagination on job search endpoints", async () => {
    const redosRes = await fetch(
      `${baseUrl}/jobs/nearby?lat=18.52&lng=73.85&search=${encodeURIComponent("((((((a)*)*)*)*)*)!")}`
    );
    assert.equal(redosRes.status, 200);

    const nosqlRes = await fetch(`${baseUrl}/jobs?type[$ne]=full-time&page=abc&limit=xyz`);
    assert.equal(nosqlRes.status, 200);
    const data = (await nosqlRes.json()) as { page: number };
    assert.equal(data.page, 1);
  });

  it("rejects out-of-range coordinates and safely clamps excessive radiusKm", async () => {
    const badLat = await fetch(`${baseUrl}/jobs/nearby?lat=999&lng=73.85`);
    assert.equal(badLat.status, 400);

    const badLng = await fetch(`${baseUrl}/jobs/nearby?lat=18.52&lng=-250`);
    assert.equal(badLng.status, 400);

    const hugeRadius = await fetch(`${baseUrl}/jobs/nearby?lat=18.52&lng=73.85&radiusKm=999999`);
    assert.equal(hugeRadius.status, 200);
  });

  it("handles malformed JSON and oversized payloads safely", async () => {
    const badJson = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad json",
    });
    assert.equal(badJson.status, 400);

    const oversized = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "a@b.com", password: "x".repeat(200_000) }),
    });
    assert.equal(oversized.status, 413);
  });

  it("rejects SVG/executable payloads on media upload", async () => {
    const reg = await fetch(`${baseUrl}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role: "recruiter",
        fullName: "Biz Owner",
        companyName: "Safe Shop",
        email: "biz_upload_sec@example.com",
        password: "Password123!",
        location: "Pune, Maharashtra",
      }),
    });
    assert.equal(reg.status, 201);
    const { token } = (await reg.json()) as { token: string };

    const svgPayload = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const svgRes = await fetch(`${baseUrl}/me/media`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/octet-stream",
      },
      body: svgPayload,
    });
    assert.equal(svgRes.status, 400);
  });

  it("enforces atomic mobile refresh-token rotation under concurrent requests", async () => {
    const user = await UserModel.findOne({ email: "biz_upload_sec@example.com" });
    assert.ok(user);

    const mockReq = { headers: { "user-agent": "TestApp/1.0" }, ip: "127.0.0.1" } as any;
    const { refreshToken } = await createMobileSession({
      userId: user._id,
      req: mockReq,
      platform: "android",
    });

    const results = await Promise.allSettled([
      rotateMobileSession(refreshToken, mockReq),
      rotateMobileSession(refreshToken, mockReq),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
  });

  it("enforces HTTP 429 rate limiting with X-RateLimit-* and Retry-After headers on /auth/2fa/verify-login", async () => {
    const prevEnabled = process.env["RATE_LIMITS_ENABLED"];
    const prevDisabled = process.env["RATE_LIMITS_DISABLED"];
    process.env["RATE_LIMITS_ENABLED"] = "true";
    delete process.env["RATE_LIMITS_DISABLED"];
    refreshAbuseConfig();

    const store = new MemoryRateLimitStore();
    const miniApp = express();
    miniApp.use(express.json());
    miniApp.use("/api", createAuthRouter(store));
    const miniServer = createServer(miniApp);

    await new Promise<void>((resolve) => miniServer.listen(0, () => resolve()));
    try {
      const addr = miniServer.address();
      const url = `http://127.0.0.1:${(addr as { port: number }).port}/api/auth/2fa/verify-login`;

      // First 10 requests pass the limiter (reaching handler -> 400 missing fields)
      for (let i = 0; i < 10; i++) {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        assert.equal(res.status, 400);
        assert.ok(res.headers.get("x-ratelimit-limit"));
        assert.ok(res.headers.get("x-ratelimit-remaining") !== null);
      }

      // 11th request must be rejected with 429 and Retry-After
      const blocked = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      assert.equal(blocked.status, 429);
      assert.ok(blocked.headers.get("retry-after"));
      const body = (await blocked.json()) as { error?: { code?: string } };
      assert.equal(body.error?.code, "RATE_LIMITED");
    } finally {
      await new Promise<void>((resolve) => miniServer.close(() => resolve()));
      if (prevEnabled === undefined) delete process.env["RATE_LIMITS_ENABLED"];
      else process.env["RATE_LIMITS_ENABLED"] = prevEnabled;
      if (prevDisabled !== undefined) process.env["RATE_LIMITS_DISABLED"] = prevDisabled;
      refreshAbuseConfig();
    }
  });

  it("blocks cross-site CSRF requests on cookie-authenticated auth endpoints", async () => {
    const crossSiteRes = await fetch(`${baseUrl}/auth/refresh`, {
      method: "POST",
      headers: { "Sec-Fetch-Site": "cross-site" },
    });
    assert.equal(crossSiteRes.status, 403);
    const crossSiteBody = (await crossSiteRes.json()) as { error?: { code?: string } };
    assert.equal(crossSiteBody.error?.code, "FORBIDDEN_ORIGIN");

    const evilOriginRes = await fetch(`${baseUrl}/auth/logout`, {
      method: "POST",
      headers: { Origin: "https://evil.example.com" },
    });
    assert.equal(evilOriginRes.status, 403);
    const evilOriginBody = (await evilOriginRes.json()) as { error?: { code?: string } };
    assert.equal(evilOriginBody.error?.code, "FORBIDDEN_ORIGIN");

    // Admin cookie-authenticated endpoints must enforce the same CSRF origin guard
    const adminCrossSiteRes = await fetch(`${baseUrl}/admin/auth/refresh`, {
      method: "POST",
      headers: { "Sec-Fetch-Site": "cross-site" },
    });
    assert.equal(adminCrossSiteRes.status, 403);
    const adminCrossSiteBody = (await adminCrossSiteRes.json()) as { error?: { code?: string } };
    assert.equal(adminCrossSiteBody.error?.code, "FORBIDDEN_ORIGIN");

    const adminEvilOriginRes = await fetch(`${baseUrl}/admin/auth/logout`, {
      method: "POST",
      headers: { Origin: "https://evil.example.com" },
    });
    assert.equal(adminEvilOriginRes.status, 403);
    const adminEvilOriginBody = (await adminEvilOriginRes.json()) as { error?: { code?: string } };
    assert.equal(adminEvilOriginBody.error?.code, "FORBIDDEN_ORIGIN");

    // Untrusted Origin is rejected on login, google, register, and 2fa/verify-login
    for (const authPath of ["/auth/login", "/auth/google", "/auth/register", "/auth/2fa/verify-login"]) {
      const res = await fetch(`${baseUrl}${authPath}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil.example.com",
        },
        body: JSON.stringify({}),
      });
      assert.equal(res.status, 403, `Expected 403 for untrusted Origin on ${authPath}`);
      const body = (await res.json()) as { error?: { code?: string } };
      assert.equal(body.error?.code, "FORBIDDEN_ORIGIN");
    }

    // Trusted Origin passes CSRF guard on /auth/login (reaches validation -> 400, not 403)
    const trustedRes = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:5173",
      },
      body: JSON.stringify({}),
    });
    assert.equal(trustedRes.status, 400);

    // In production, missing Origin/Referer is rejected WITH Cookie header and allowed WITHOUT it
    const prevNodeEnv = process.env["NODE_ENV"];
    process.env["NODE_ENV"] = "production";
    try {
      const withCookieRes = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: "refreshToken=some-cookie-value",
        },
        body: JSON.stringify({}),
      });
      assert.equal(withCookieRes.status, 403);
      const withCookieBody = (await withCookieRes.json()) as { error?: { code?: string } };
      assert.equal(withCookieBody.error?.code, "FORBIDDEN_ORIGIN");

      const withoutCookieRes = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      assert.equal(withoutCookieRes.status, 400);
    } finally {
      if (prevNodeEnv === undefined) delete process.env["NODE_ENV"];
      else process.env["NODE_ENV"] = prevNodeEnv;
    }
  });
});
