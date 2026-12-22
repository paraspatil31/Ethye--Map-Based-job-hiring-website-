import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../app.js";
import { UserModel, BusinessModel, OfferModel } from "../models/index.js";

describe("BIZ-004 & BIZ-019: Business Map API & Search", () => {
  let mongoServer: MongoMemoryServer;
  let server: http.Server;
  let baseUrl: string;

  before(async () => {
    process.env["JWT_SECRET"] = process.env["JWT_SECRET"] || "test-jwt-secret-key-min-32-chars-long";
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());

    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const owner = await UserModel.create({
      fullName: "Navi Mumbai Merchant",
      email: "merchant.map@ethye.com",
      location: "Navi Mumbai",
      passwordHash: "$2a$12$testHash000000000000000000000000000000000000000000",
      role: "recruiter",
      roles: ["recruiter"],
      activeRole: "recruiter",
      emailVerified: true,
      status: "active",
    });

    // 1. Vashi Kirana (Navi Mumbai) with active offer
    const vashiBiz = await BusinessModel.create({
      ownerUserId: owner._id,
      name: "श्री गणेश किराणा (Vashi Kirana)",
      businessType: "grocery_kirana",
      category: "Retail & Shop",
      address: "Sector 17, Vashi, Navi Mumbai",
      location: { type: "Point", coordinates: [73.0005, 19.0748] },
      moderationStatus: "clean",
    });

    // 2. Nerul Cafe (Navi Mumbai) without offer
    await BusinessModel.create({
      ownerUserId: owner._id,
      name: "Nerul Chai & Snacks",
      businessType: "food_cafe",
      category: "Food & Cafe",
      address: "Sector 11, Nerul, Navi Mumbai",
      location: { type: "Point", coordinates: [73.0176, 19.033] },
      moderationStatus: "clean",
    });

    // 3. Moderated business (must never appear publicly)
    await BusinessModel.create({
      ownerUserId: owner._id,
      name: "Blocked Scam Store",
      businessType: "grocery_kirana",
      category: "Retail & Shop",
      address: "Sector 17, Vashi, Navi Mumbai",
      location: { type: "Point", coordinates: [73.001, 19.075] },
      moderationStatus: "actioned",
    });

    const now = Date.now();
    await OfferModel.create({
      businessId: vashiBiz._id,
      ownerUserId: owner._id,
      title: "Festive 15% Off",
      startsAt: new Date(now - 3600_000),
      endsAt: new Date(now + 86400_000),
      status: "active",
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it("returns bounded businesses with active offer flags, caps, and truncated flag (BIZ-004)", async () => {
    const res = await fetch(
      `${baseUrl}/api/map/businesses?swLat=19.0&swLng=72.95&neLat=19.12&neLng=73.05&limit=1`
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      businesses: Array<{ name: string; hasActiveOffer: boolean }>;
      total: number;
      truncated: boolean;
    };
    assert.equal(body.total, 1);
    assert.equal(body.truncated, true);

    const offerOnlyRes = await fetch(
      `${baseUrl}/api/map/businesses?swLat=19.0&swLng=72.95&neLat=19.12&neLng=73.05&hasOffer=true`
    );
    assert.equal(offerOnlyRes.status, 200);
    const offerBody = (await offerOnlyRes.json()) as {
      businesses: Array<{ name: string; hasActiveOffer: boolean; activeOfferTitle?: string }>;
    };
    assert.equal(offerBody.businesses.length, 1);
    assert.match(offerBody.businesses[0].name, /Vashi Kirana/);
    assert.equal(offerBody.businesses[0].hasActiveOffer, true);
    assert.equal(offerBody.businesses[0].activeOfferTitle, "Festive 15% Off");
  });

  it("searches English & Devanagari names while excluding moderated businesses (BIZ-019)", async () => {
    const devRes = await fetch(
      `${baseUrl}/api/businesses/search?q=${encodeURIComponent("किराणा")}`
    );
    assert.equal(devRes.status, 200);
    const devBody = (await devRes.json()) as { businesses: Array<{ name: string }> };
    assert.equal(devBody.businesses.length, 1);
    assert.match(devBody.businesses[0].name, /किराणा/);

    const blockedRes = await fetch(
      `${baseUrl}/api/businesses/search?q=${encodeURIComponent("Blocked Scam")}`
    );
    assert.equal(blockedRes.status, 200);
    const blockedBody = (await blockedRes.json()) as { businesses: unknown[] };
    assert.equal(blockedBody.businesses.length, 0);
  });
});
