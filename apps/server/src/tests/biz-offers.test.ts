import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../app.js";
import { UserModel, BusinessModel, OfferModel } from "../models/index.js";
import { signAccessToken } from "../lib/session.js";
import { isOpenNowIst } from "../utils/ist-time.js";

describe("BIZ-002 & BIZ-003: Business Page v2 & Offers (IST)", () => {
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
      fullName: "Navi Mumbai Store Owner",
      email: "owner.biz@ethye.com",
      location: "Navi Mumbai",
      passwordHash: "$2a$12$testHash000000000000000000000000000000000000000000",
      role: "recruiter",
      roles: ["recruiter"],
      activeRole: "recruiter",
      emailVerified: true,
      status: "active",
    });

    const seeker = await UserModel.create({
      fullName: "Local Customer",
      email: "customer.biz@ethye.com",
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
      name: "Vashi Fresh Kirana",
      businessType: "grocery_kirana",
      category: "Retail & Shop",
      address: "Sector 17, Vashi, Navi Mumbai",
      weeklyHours: [
        { day: "mon", open: "08:00", close: "22:00", closed: false },
        { day: "sun", open: "09:00", close: "21:00", closed: false },
      ],
    });
    businessId = biz._id.toString();
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it("evaluates isOpenNowIst accurately in Asia/Kolkata (UTC+5:30)", () => {
    const slots = [{ day: "mon" as const, open: "09:00", close: "21:00", closed: false }];
    // Monday 14 Dec 2026 10:30 IST = 05:00 UTC
    assert.equal(isOpenNowIst(slots, new Date("2026-12-14T05:00:00Z")), true);
    // Monday 14 Dec 2026 22:00 IST = 16:30 UTC
    assert.equal(isOpenNowIst(slots, new Date("2026-12-14T16:30:00Z")), false);
  });

  it("creates, updates, and expires offers in IST, exposing only active non-expired offers publicly", async () => {
    const now = Date.now();
    const activeRes = await fetch(`${baseUrl}/api/me/offers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({
        title: "10% Off Monthly Ration",
        description: "Valid on orders above ₹1,000",
        startsAt: new Date(now - 3600_000).toISOString(),
        endsAt: new Date(now + 86400_000).toISOString(),
      }),
    });
    assert.equal(activeRes.status, 201);
    const { offer: createdActive } = (await activeRes.json()) as { offer: { _id: string } };

    // Create an expired offer directly in DB
    await OfferModel.create({
      businessId,
      ownerUserId: (await BusinessModel.findById(businessId))!.ownerUserId,
      title: "Expired Diwali Offer",
      startsAt: new Date(now - 172800_000),
      endsAt: new Date(now - 3600_000),
      status: "active",
    });

    // Seeker cannot create offers (403)
    const forbiddenRes = await fetch(`${baseUrl}/api/me/offers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${seekerToken}`,
      },
      body: JSON.stringify({
        title: "Unauthorized Offer",
        startsAt: new Date(now).toISOString(),
        endsAt: new Date(now + 3600_000).toISOString(),
      }),
    });
    assert.equal(forbiddenRes.status, 403);

    // Public GET /api/businesses/:id returns only the active, non-expired offer
    const pubRes = await fetch(`${baseUrl}/api/businesses/${businessId}`);
    assert.equal(pubRes.status, 200);
    const pubBody = (await pubRes.json()) as {
      business: { businessType: string };
      activeOffers: Array<{ title: string }>;
    };
    assert.equal(pubBody.business.businessType, "grocery_kirana");
    assert.equal(pubBody.activeOffers.length, 1);
    assert.equal(pubBody.activeOffers[0].title, "10% Off Monthly Ration");

    // Owner pauses offer -> disappears from public endpoint
    const pauseRes = await fetch(`${baseUrl}/api/me/offers/${createdActive._id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({ status: "paused" }),
    });
    assert.equal(pauseRes.status, 200);

    const pubAfterPause = await fetch(`${baseUrl}/api/businesses/${businessId}`);
    const pubAfterBody = (await pubAfterPause.json()) as { activeOffers: unknown[] };
    assert.equal(pubAfterBody.activeOffers.length, 0);
  });
});
