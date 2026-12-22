import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../app.js";
import {
  UserModel,
  BusinessModel,
  DailyCounterModel,
  AdminAuditLogModel,
} from "../models/index.js";
import {
  signAccessToken,
  signAdminAccessToken,
  signAdminReauthToken,
} from "../lib/session.js";

describe("BIZ-011: Campaign Packs & Manual UPI Payment Recording", () => {
  let mongoServer: MongoMemoryServer;
  let server: http.Server;
  let baseUrl: string;
  let ownerToken: string;
  let seekerToken: string;
  let adminToken: string;
  let adminReauthToken: string;
  let businessId: string;
  let campaignId = "";

  before(async () => {
    process.env["JWT_SECRET"] = process.env["JWT_SECRET"] || "test-jwt-secret-key-min-32-chars-long";
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());

    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const owner = await UserModel.create({
      fullName: "Campaign Shop Owner",
      email: "campaign.owner@ethye.com",
      location: "Navi Mumbai",
      passwordHash: "$2a$12$testHash000000000000000000000000000000000000000000",
      role: "recruiter",
      roles: ["recruiter"],
      activeRole: "recruiter",
      emailVerified: true,
      status: "active",
    });

    const seeker = await UserModel.create({
      fullName: "Campaign NonAdmin",
      email: "campaign.seeker@ethye.com",
      location: "Navi Mumbai",
      passwordHash: "$2a$12$testHash000000000000000000000000000000000000000000",
      role: "seeker",
      roles: ["seeker"],
      activeRole: "seeker",
      emailVerified: true,
      status: "active",
    });

    const admin = await UserModel.create({
      fullName: "Campaign Admin",
      email: "campaign.admin@ethye.com",
      location: "Navi Mumbai",
      passwordHash: "$2a$12$testHash000000000000000000000000000000000000000000",
      role: "admin",
      roles: ["admin"],
      activeRole: "admin",
      emailVerified: true,
      status: "active",
    });

    const business = await BusinessModel.create({
      ownerUserId: owner._id,
      name: "Kharghar Spice Kitchen",
      businessType: "food_cafe",
      category: "Food & Cafe",
      address: "Sector 12, Kharghar, Navi Mumbai",
      location: { type: "Point", coordinates: [73.069, 19.047] },
      moderationStatus: "clean",
    });
    businessId = String(business._id);

    ownerToken = signAccessToken(owner._id.toString(), 0, "recruiter", owner.email, true);
    seekerToken = signAccessToken(seeker._id.toString(), 0, "seeker", seeker.email, true);
    adminToken = signAdminAccessToken(admin._id.toString(), 0, admin.email);
    adminReauthToken = signAdminReauthToken(admin._id.toString(), 0);
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it("GET /api/campaign-packs returns the Rs 100 / 7-day featured pack definition", async () => {
    const res = await fetch(`${baseUrl}/api/campaign-packs`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      packs: Array<{ id: string; priceInr: number; durationDays: number }>;
    };
    assert.equal(body.packs.length, 1);
    assert.equal(body.packs[0]?.id, "featured_7d");
    assert.equal(body.packs[0]?.priceInr, 100);
    assert.equal(body.packs[0]?.durationDays, 7);
  });

  it("POST /api/me/campaigns creates a pending_payment request (no payment gateway)", async () => {
    const res = await fetch(`${baseUrl}/api/me/campaigns`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ packId: "featured_7d", notes: "Pilot request" }),
    });
    assert.equal(res.status, 201);
    const body = (await res.json()) as {
      campaign: { _id: string; status: string; priceInr: number; durationDays: number };
    };
    assert.equal(body.campaign.status, "pending_payment");
    assert.equal(body.campaign.priceInr, 100);
    assert.equal(body.campaign.durationDays, 7);
    campaignId = body.campaign._id;
  });

  it("Non-admin cannot list or record manual UPI payments (403)", async () => {
    const resList = await fetch(`${baseUrl}/api/admin/campaigns`, {
      headers: { Authorization: `Bearer ${seekerToken}` },
    });
    assert.equal(resList.status, 403);

    const resPay = await fetch(`${baseUrl}/api/admin/campaigns/${campaignId}/record-payment`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${seekerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ upiRef: "UTR99999999" }),
    });
    assert.equal(resPay.status, 403);
  });

  it("Admin records manual UPI payment, activates featured pin on map, and writes audit log", async () => {
    const payRes = await fetch(`${baseUrl}/api/admin/campaigns/${campaignId}/record-payment`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminToken}`,
        "X-Admin-Reauth": adminReauthToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ upiRef: "UTR4123456789", notes: "Verified in bank statement" }),
    });
    assert.equal(payRes.status, 200);
    const payBody = (await payRes.json()) as {
      campaign: { status: string; manualUpiRef: string; startsAt: string; endsAt: string };
    };
    assert.equal(payBody.campaign.status, "active");
    assert.equal(payBody.campaign.manualUpiRef, "UTR4123456789");
    assert.ok(payBody.campaign.startsAt && payBody.campaign.endsAt);

    // Audit log check
    const audit = await AdminAuditLogModel.findOne({
      action: "record_campaign_upi_payment",
      targetId: campaignId,
    }).lean();
    assert.ok(audit);

    // Map pin should now be marked isFeatured: true
    const mapRes = await fetch(`${baseUrl}/api/map/businesses`);
    assert.equal(mapRes.status, 200);
    const mapBody = (await mapRes.json()) as {
      businesses: Array<{ _id: string; isFeatured?: boolean }>;
    };
    const pin = mapBody.businesses.find((b) => b._id === businessId);
    assert.equal(pin?.isFeatured, true);

    // Seed a daily counter >= 5 and < 5 to verify 7-day results report privacy
    const todayIst = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    await DailyCounterModel.create({
      businessId,
      dateIst: todayIst,
      views: 12,
      calls: 2,
      directions: 0,
      whatsappTaps: 6,
      qrScans: 1,
    });

    const mineRes = await fetch(`${baseUrl}/api/me/campaigns`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(mineRes.status, 200);
    const mineBody = (await mineRes.json()) as {
      campaigns: Array<{
        status: string;
        results?: {
          views: number;
          calls: number;
          whatsappTaps: number;
          qrScans: number;
          hiddenBelowThreshold: boolean;
        };
      }>;
    };
    const active = mineBody.campaigns[0];
    assert.equal(active?.status, "active");
    assert.equal(active?.results?.views, 12);
    assert.equal(active?.results?.whatsappTaps, 6);
    assert.equal(active?.results?.calls, 0);
    assert.equal(active?.results?.qrScans, 0);
    assert.equal(active?.results?.hiddenBelowThreshold, true);
  });
});
