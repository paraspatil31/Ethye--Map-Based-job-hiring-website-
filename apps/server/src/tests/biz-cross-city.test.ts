import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../app.js";
import { UserModel, BusinessModel, JobModel } from "../models/index.js";

describe("BIZ-014: Cross-City Jobs, Flags, Verified Employers & Scam Checks", () => {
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

    const [verifiedOwner, unverifiedOwner] = await UserModel.create([
      {
        fullName: "Verified Owner",
        email: "cc.verified@ethye.com",
        location: "Navi Mumbai",
        passwordHash: "$2a$12$testHash000000000000000000000000000000000000000000",
        role: "recruiter",
        roles: ["recruiter"],
        activeRole: "recruiter",
        emailVerified: true,
        status: "active",
      },
      {
        fullName: "Unverified Owner",
        email: "cc.unverified@ethye.com",
        location: "Navi Mumbai",
        passwordHash: "$2a$12$testHash000000000000000000000000000000000000000000",
        role: "recruiter",
        roles: ["recruiter"],
        activeRole: "recruiter",
        emailVerified: true,
        status: "active",
      },
    ]);

    const verifiedBiz = await BusinessModel.create({
      ownerUserId: verifiedOwner._id,
      name: "Vashi Verified Pharmacy",
      businessType: "pharmacy_clinic",
      category: "Healthcare & Nursing",
      address: "Sector 17, Vashi, Navi Mumbai",
      location: { type: "Point", coordinates: [72.998, 19.076] },
      verification: { status: "verified", verifiedAt: new Date() },
      moderationStatus: "clean",
    });

    const unverifiedBiz = await BusinessModel.create({
      ownerUserId: unverifiedOwner._id,
      name: "Unverified Shop",
      businessType: "other_business",
      category: "Retail & Shop Assistant",
      address: "Sector 10, Vashi, Navi Mumbai",
      location: { type: "Point", coordinates: [72.999, 19.077] },
      verification: { status: "none" },
      moderationStatus: "clean",
    });

    await JobModel.create([
      {
        title: "Pharmacy Counter Assistant",
        company: "Vashi Verified Pharmacy",
        category: "Healthcare & Nursing",
        jobType: "full-time",
        payMin: 18000,
        payMax: 22000,
        payPeriod: "month",
        location: "Vashi, Navi Mumbai",
        latitude: 19.076,
        longitude: 72.998,
        geoLocation: { type: "Point", coordinates: [72.998, 19.076] },
        description: "Assist customers at pharmacy counter.",
        recruiter: verifiedOwner._id,
        businessId: verifiedBiz._id,
        isActive: true,
        status: "active",
      },
      {
        title: "Delivery Helper (Scam Test)",
        company: "Vashi Verified Pharmacy",
        category: "Delivery & Logistics",
        jobType: "full-time",
        payMin: 15000,
        payMax: 18000,
        payPeriod: "month",
        location: "Vashi, Navi Mumbai",
        latitude: 19.076,
        longitude: 72.998,
        geoLocation: { type: "Point", coordinates: [72.998, 19.076] },
        description: "Must pay registration fee before joining.",
        recruiter: verifiedOwner._id,
        businessId: verifiedBiz._id,
        isActive: true,
        status: "active",
      },
      {
        title: "Unverified Shop Cashier",
        company: "Unverified Shop",
        category: "Retail & Shop Assistant",
        jobType: "full-time",
        payMin: 15000,
        payMax: 18000,
        payPeriod: "month",
        location: "Vashi, Navi Mumbai",
        latitude: 19.077,
        longitude: 72.999,
        geoLocation: { type: "Point", coordinates: [72.999, 19.077] },
        description: "Counter cashier.",
        recruiter: unverifiedOwner._id,
        businessId: unverifiedBiz._id,
        isActive: true,
        status: "active",
      },
    ]);
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it("GET /api/cities returns only enabled cities", async () => {
    const res = await fetch(`${baseUrl}/api/cities`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      cities: Array<{ slug: string; enabled: boolean }>;
    };
    const slugs = body.cities.map((c) => c.slug);
    assert.ok(slugs.includes("navi_mumbai"));
    assert.ok(slugs.includes("pune"));
    assert.ok(slugs.includes("thane"));
    assert.ok(!slugs.includes("mumbai"), "Disabled city must not be returned");
  });

  it("GET /api/jobs/cross-city returns 403 for disabled cities", async () => {
    const res = await fetch(`${baseUrl}/api/jobs/cross-city?city=mumbai`);
    assert.equal(res.status, 403);
  });

  it("GET /api/jobs/cross-city returns only verified, non-scam jobs with safetyNote", async () => {
    const res = await fetch(`${baseUrl}/api/jobs/cross-city?city=navi_mumbai`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      city: { slug: string };
      safetyNote: string;
      jobs: Array<{ title: string }>;
    };
    assert.equal(body.city.slug, "navi_mumbai");
    assert.ok(body.safetyNote.length > 10);
    assert.equal(body.jobs.length, 1);
    assert.equal(body.jobs[0]?.title, "Pharmacy Counter Assistant");
  });
});
