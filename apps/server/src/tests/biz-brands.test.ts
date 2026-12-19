import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../app.js";
import { UserModel, BrandModel } from "../models/index.js";
import { signAccessToken } from "../lib/session.js";

describe("BIZ-013: Multi-Branch Brands & Team Accounts", () => {
  let mongoServer: MongoMemoryServer;
  let server: http.Server;
  let baseUrl: string;
  let ownerToken: string;
  let managerToken: string;
  let staffToken: string;
  let outsiderToken: string;
  let staffId: string;
  let ownerId: string;
  let brandId = "";
  let branch1Id = "";

  before(async () => {
    process.env["JWT_SECRET"] = process.env["JWT_SECRET"] || "test-jwt-secret-key-min-32-chars-long";
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());

    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const [owner, manager, staff, outsider] = await UserModel.create([
      {
        fullName: "Brand Owner",
        email: "brand.owner@ethye.com",
        location: "Navi Mumbai",
        passwordHash: "$2a$12$testHash000000000000000000000000000000000000000000",
        role: "recruiter",
        roles: ["recruiter"],
        activeRole: "recruiter",
        emailVerified: true,
        status: "active",
      },
      {
        fullName: "Brand Manager",
        email: "brand.manager@ethye.com",
        location: "Navi Mumbai",
        passwordHash: "$2a$12$testHash000000000000000000000000000000000000000000",
        role: "recruiter",
        roles: ["recruiter"],
        activeRole: "recruiter",
        emailVerified: true,
        status: "active",
      },
      {
        fullName: "Brand Staff",
        email: "brand.staff@ethye.com",
        location: "Navi Mumbai",
        passwordHash: "$2a$12$testHash000000000000000000000000000000000000000000",
        role: "recruiter",
        roles: ["recruiter"],
        activeRole: "recruiter",
        emailVerified: true,
        status: "active",
      },
      {
        fullName: "Outsider User",
        email: "brand.outsider@ethye.com",
        location: "Navi Mumbai",
        passwordHash: "$2a$12$testHash000000000000000000000000000000000000000000",
        role: "recruiter",
        roles: ["recruiter"],
        activeRole: "recruiter",
        emailVerified: true,
        status: "active",
      },
    ]);

    ownerId = String(owner._id);
    staffId = String(staff._id);
    ownerToken = signAccessToken(ownerId, 0, "recruiter", owner.email, true);
    managerToken = signAccessToken(String(manager._id), 0, "recruiter", manager.email, true);
    staffToken = signAccessToken(staffId, 0, "recruiter", staff.email, true);
    outsiderToken = signAccessToken(String(outsider._id), 0, "recruiter", outsider.email, true);
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it("POST /api/me/brands creates a brand with owner membership and shared assets", async () => {
    const res = await fetch(`${baseUrl}/api/me/brands`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "Navi Mumbai Brews",
        businessType: "food_cafe",
        logo: "/media/brand-logo.webp",
        bannerImage: "/media/brand-banner.webp",
        description: "Specialty filter coffee across Navi Mumbai.",
      }),
    });
    assert.equal(res.status, 201);
    const body = (await res.json()) as { brand: { _id: string; name: string } };
    assert.equal(body.brand.name, "Navi Mumbai Brews");
    brandId = body.brand._id;

    // Mark brand verified to test branch verification inheritance
    await BrandModel.updateOne({ _id: brandId }, { $set: { verificationStatus: "verified" } });
  });

  it("Owner adds manager & staff; non-owners get 403 when managing members", async () => {
    const addMgr = await fetch(`${baseUrl}/api/me/brands/${brandId}/members`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: "brand.manager@ethye.com", role: "manager" }),
    });
    assert.equal(addMgr.status, 201);

    const addStaff = await fetch(`${baseUrl}/api/me/brands/${brandId}/members`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: "brand.staff@ethye.com", role: "staff" }),
    });
    assert.equal(addStaff.status, 201);

    // Manager cannot add members (403)
    const mgrTryAdd = await fetch(`${baseUrl}/api/me/brands/${brandId}/members`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${managerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: "brand.outsider@ethye.com", role: "staff" }),
    });
    assert.equal(mgrTryAdd.status, 403);
  });

  it("Owner & manager can add branches (inheriting brand verification & assets); staff & outsider get 403", async () => {
    const b1Res = await fetch(`${baseUrl}/api/me/brands/${brandId}/branches`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        branchName: "Vashi Sec 17",
        address: "Plot 12, Sector 17, Vashi, Navi Mumbai",
        latitude: 19.076,
        longitude: 72.998,
      }),
    });
    assert.equal(b1Res.status, 201);
    const b1Body = (await b1Res.json()) as { branch: { _id: string; isVerified: boolean } };
    assert.equal(b1Body.branch.isVerified, true);
    branch1Id = b1Body.branch._id;

    // Manager can add branch 2
    const b2Res = await fetch(`${baseUrl}/api/me/brands/${brandId}/branches`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${managerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        branchName: "Nerul Sec 15",
        address: "Shop 4, Sector 15, Nerul, Navi Mumbai",
      }),
    });
    assert.equal(b2Res.status, 201);

    // Staff cannot add branches (403)
    const staffTry = await fetch(`${baseUrl}/api/me/brands/${brandId}/branches`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${staffToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        branchName: "Unauthorized Branch",
        address: "Somewhere",
      }),
    });
    assert.equal(staffTry.status, 403);

    // Outsider cannot add branches (403)
    const outsiderTry = await fetch(`${baseUrl}/api/me/brands/${brandId}/branches`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${outsiderToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        branchName: "Outsider Branch",
        address: "Somewhere",
      }),
    });
    assert.equal(outsiderTry.status, 403);
  });

  it("Public brand and branch pages expose shared assets and sibling branches", async () => {
    const brandRes = await fetch(`${baseUrl}/api/brands/${brandId}`);
    assert.equal(brandRes.status, 200);
    const brandBody = (await brandRes.json()) as {
      brand: { name: string };
      branches: Array<{ _id: string; branchName?: string }>;
    };
    assert.equal(brandBody.brand.name, "Navi Mumbai Brews");
    assert.equal(brandBody.branches.length, 2);

    const bizRes = await fetch(`${baseUrl}/api/businesses/${branch1Id}`);
    assert.equal(bizRes.status, 200);
    const bizBody = (await bizRes.json()) as {
      business: { logo?: string; bannerImage?: string };
      brand?: { name: string };
      siblingBranches?: Array<{ branchName?: string }>;
    };
    assert.equal(bizBody.business.logo, "/media/brand-logo.webp");
    assert.equal(bizBody.business.bannerImage, "/media/brand-banner.webp");
    assert.equal(bizBody.brand?.name, "Navi Mumbai Brews");
    assert.equal(bizBody.siblingBranches?.length, 1);
    assert.equal(bizBody.siblingBranches?.[0]?.branchName, "Nerul Sec 15");
  });

  it("Cannot remove last owner; can remove staff member", async () => {
    const rmOwner = await fetch(`${baseUrl}/api/me/brands/${brandId}/members/${ownerId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(rmOwner.status, 400);

    const rmStaff = await fetch(`${baseUrl}/api/me/brands/${brandId}/members/${staffId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(rmStaff.status, 200);
  });
});
