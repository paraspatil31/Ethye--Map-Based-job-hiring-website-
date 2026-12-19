import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../app.js";
import { UserModel, BusinessModel, DailyCounterModel } from "../models/index.js";
import { signAccessToken } from "../lib/session.js";

describe("BIZ-009: Totals-Only Daily Counters & Privacy", () => {
  let mongoServer: MongoMemoryServer;
  let server: http.Server;
  let baseUrl: string;
  let ownerToken: string;
  let seekerToken: string;
  let businessId: string;

  before(async () => {
    process.env["JWT_SECRET"] = process.env["JWT_SECRET"] || "test-jwt-secret-key-min-32-chars-long";
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());

    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const owner = await UserModel.create({
      fullName: "Counter Owner",
      email: "counter.owner@ethye.com",
      location: "Navi Mumbai",
      passwordHash: "$2a$12$testHash000000000000000000000000000000000000000000",
      role: "recruiter",
      roles: ["recruiter"],
      activeRole: "recruiter",
      emailVerified: true,
      status: "active",
    });

    const seeker = await UserModel.create({
      fullName: "Counter Visitor",
      email: "counter.visitor@ethye.com",
      location: "Navi Mumbai",
      passwordHash: "$2a$12$testHash000000000000000000000000000000000000000000",
      role: "seeker",
      roles: ["seeker"],
      activeRole: "seeker",
      emailVerified: true,
      status: "active",
    });

    ownerToken = signAccessToken(owner._id.toString(), 0, "recruiter", owner.email, true);
    seekerToken = signAccessToken(seeker._id.toString(), 0, "seeker", seeker.email, true);

    const biz = await BusinessModel.create({
      ownerUserId: owner._id,
      name: "Seawoods Bakery",
      businessType: "food_cafe",
      category: "Food & Cafe",
      address: "Sector 40, Seawoods, Navi Mumbai",
      moderationStatus: "clean",
    });
    businessId = biz._id.toString();
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it("stores totals only (no PII/IP/location) and hides counts below threshold (< 5)", async () => {
    // 5 views (>= threshold) and 2 calls (< threshold)
    for (let i = 0; i < 5; i++) {
      const r = await fetch(`${baseUrl}/api/businesses/${businessId}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventType: "view" }),
      });
      assert.equal(r.status, 200);
    }
    for (let i = 0; i < 2; i++) {
      const r = await fetch(`${baseUrl}/api/businesses/${businessId}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventType: "call" }),
      });
      assert.equal(r.status, 200);
    }

    // Verify stored document has zero userId/IP/location fields
    const doc = await DailyCounterModel.findOne({ businessId }).lean();
    assert.ok(doc);
    assert.equal(doc.views, 5);
    assert.equal(doc.calls, 2);
    assert.equal((doc as Record<string, unknown>)["userId"], undefined);
    assert.equal((doc as Record<string, unknown>)["ip"], undefined);
    assert.equal((doc as Record<string, unknown>)["location"], undefined);

    // Unauthenticated & non-owner checks
    const unauth = await fetch(`${baseUrl}/api/me/business/counters`);
    assert.equal(unauth.status, 401);

    const forbidden = await fetch(`${baseUrl}/api/me/business/counters`, {
      headers: { Authorization: `Bearer ${seekerToken}` },
    });
    assert.equal(forbidden.status, 403);

    // Owner sees views=5 and calls=0 (hidden below threshold)
    const ownerRes = await fetch(`${baseUrl}/api/me/business/counters`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(ownerRes.status, 200);
    const body = (await ownerRes.json()) as {
      totals: { views: number; calls: number; hiddenBelowThreshold: boolean };
    };
    assert.equal(body.totals.views, 5);
    assert.equal(body.totals.calls, 0);
    assert.equal(body.totals.hiddenBelowThreshold, true);
  });
});
