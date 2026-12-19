import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../app.js";
import {
  UserModel,
  BusinessModel,
  OfferModel,
  AdminAuditLogModel,
} from "../models/index.js";
import {
  signAccessToken,
  signAdminAccessToken,
  signAdminReauthToken,
} from "../lib/session.js";

describe("BIZ-010: Admin Offer & Business Moderation", () => {
  let mongoServer: MongoMemoryServer;
  let server: http.Server;
  let baseUrl: string;
  let adminToken: string;
  let adminReauthToken: string;
  let seekerToken: string;
  let businessId: string;
  let offerId: string;

  before(async () => {
    process.env["JWT_SECRET"] = process.env["JWT_SECRET"] || "test-jwt-secret-key-min-32-chars-long";
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());

    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const admin = await UserModel.create({
      fullName: "Mod Admin",
      email: "mod.admin@ethye.com",
      location: "Navi Mumbai",
      passwordHash: "$2a$12$testHash000000000000000000000000000000000000000000",
      role: "admin",
      roles: ["admin"],
      activeRole: "admin",
      emailVerified: true,
      status: "active",
    });

    const seeker = await UserModel.create({
      fullName: "Regular User",
      email: "mod.seeker@ethye.com",
      location: "Navi Mumbai",
      passwordHash: "$2a$12$testHash000000000000000000000000000000000000000000",
      role: "seeker",
      roles: ["seeker"],
      activeRole: "seeker",
      emailVerified: true,
      status: "active",
    });

    adminToken = signAdminAccessToken(admin._id.toString(), 0, admin.email);
    adminReauthToken = signAdminReauthToken(admin._id.toString(), 0);
    seekerToken = signAccessToken(seeker._id.toString(), 0, "seeker", seeker.email, true);

    const biz = await BusinessModel.create({
      ownerUserId: seeker._id,
      name: "Kharghar Electronics",
      businessType: "electronics_mobile",
      category: "Retail & Shop",
      address: "Sector 7, Kharghar, Navi Mumbai",
      location: { type: "Point", coordinates: [73.069, 19.047] },
      moderationStatus: "clean",
    });
    businessId = biz._id.toString();

    const now = Date.now();
    const offer = await OfferModel.create({
      businessId: biz._id,
      ownerUserId: seeker._id,
      title: "Fake 99% Off Deal",
      startsAt: new Date(now - 3600_000),
      endsAt: new Date(now + 86400_000),
      status: "active",
      moderationStatus: "flagged",
    });
    offerId = offer._id.toString();
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it("blocks non-admins and moderates offers & businesses with audit trail and public cutoff", async () => {
    const forbiddenRes = await fetch(`${baseUrl}/api/admin/offers`, {
      headers: { Authorization: `Bearer ${seekerToken}` },
    });
    assert.equal(forbiddenRes.status, 403);

    // List flagged offers
    const listRes = await fetch(`${baseUrl}/api/admin/offers?moderationStatus=flagged`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as { offers: Array<{ _id: string }> };
    assert.equal(listBody.offers.length, 1);

    // Remove offer (requires X-Admin-Reauth)
    const removeOfferRes = await fetch(`${baseUrl}/api/admin/offers/${offerId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        "X-Admin-Reauth": adminReauthToken,
      },
      body: JSON.stringify({
        action: "remove",
        reasonCode: "MISLEADING_DISCOUNT",
        note: "Confirmed fake discount",
      }),
    });
    assert.equal(removeOfferRes.status, 200);

    // Public business page must no longer show the removed offer
    const pubBiz = await fetch(`${baseUrl}/api/businesses/${businessId}`);
    assert.equal(pubBiz.status, 200);
    const pubBizBody = (await pubBiz.json()) as { activeOffers: unknown[] };
    assert.equal(pubBizBody.activeOffers.length, 0);

    // Suspend business (requires X-Admin-Reauth)
    const suspendBizRes = await fetch(`${baseUrl}/api/admin/businesses/${businessId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        "X-Admin-Reauth": adminReauthToken,
      },
      body: JSON.stringify({
        action: "suspend",
        reasonCode: "REPEATED_SCAM_OFFERS",
      }),
    });
    assert.equal(suspendBizRes.status, 200);

    // Suspended business disappears from public endpoints
    const pubAfterSuspend = await fetch(`${baseUrl}/api/businesses/${businessId}`);
    assert.equal(pubAfterSuspend.status, 404);

    const searchAfterSuspend = await fetch(
      `${baseUrl}/api/businesses/search?q=${encodeURIComponent("Kharghar Electronics")}`
    );
    const searchBody = (await searchAfterSuspend.json()) as { businesses: unknown[] };
    assert.equal(searchBody.businesses.length, 0);

    // Verify audit log entries were written
    const logs = await AdminAuditLogModel.find({
      targetId: { $in: [offerId, businessId] },
    }).lean();
    assert.equal(logs.length, 2);
  });
});
