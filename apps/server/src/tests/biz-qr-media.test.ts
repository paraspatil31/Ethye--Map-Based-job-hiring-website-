import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import sharp from "sharp";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../app.js";
import { UserModel, BusinessModel, DailyCounterModel, MediaModel } from "../models/index.js";
import { signAccessToken } from "../lib/session.js";

describe("BIZ-007 & BIZ-008: QR Codes, OG Share Previews & EXIF-Free WebP Media Pipeline", () => {
  let mongoServer: MongoMemoryServer;
  let server: http.Server;
  let baseUrl: string;
  let ownerToken: string;
  let businessId: string;
  let shortCode = "";
  const createdFiles: string[] = [];

  before(async () => {
    process.env["JWT_SECRET"] = process.env["JWT_SECRET"] || "test-jwt-secret-key-min-32-chars-long";
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());

    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const owner = await UserModel.create({
      fullName: "QR Media Owner",
      email: "qrmedia.owner@ethye.com",
      location: "Navi Mumbai",
      passwordHash: "$2a$12$testHash000000000000000000000000000000000000000000",
      role: "recruiter",
      roles: ["recruiter"],
      activeRole: "recruiter",
      emailVerified: true,
      status: "active",
    });

    const business = await BusinessModel.create({
      ownerUserId: owner._id,
      name: "Vashi Fresh Bakery & Cafe",
      businessType: "food_cafe",
      category: "Food & Cafe",
      address: "Sector 17, Vashi, Navi Mumbai",
      description: "Fresh sourdough and filter coffee daily.",
      location: { type: "Point", coordinates: [72.998, 19.076] },
      moderationStatus: "clean",
    });
    businessId = String(business._id);

    ownerToken = signAccessToken(String(owner._id));
  });

  after(async () => {
    for (const filePath of createdFiles) {
      await fs.unlink(filePath).catch(() => {});
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it("GET /api/businesses/:id/qr generates and persists a shortUrl and SVG QR", async () => {
    const res = await fetch(`${baseUrl}/api/businesses/${businessId}/qr`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      shortCode?: string;
      shortUrl: string;
      targetPath: string;
      qrSvg: string;
    };

    assert.ok(body.shortCode && body.shortCode.length >= 6);
    shortCode = body.shortCode;
    assert.ok(body.shortUrl.includes(`/b/${shortCode}`));
    assert.equal(body.targetPath, `/businesses/${businessId}`);
    assert.ok(body.qrSvg.includes("<svg"));
  });

  it("GET /b/:shortCode serves OG HTML for WhatsApp/preview, redirects safely for browsers, and returns 404 on invalid codes", async () => {
    // 1. Preview flag returns HTML with OpenGraph tags
    const previewRes = await fetch(`${baseUrl}/b/${shortCode}?preview=1`, { redirect: "manual" });
    assert.equal(previewRes.status, 200);
    const previewHtml = await previewRes.text();
    assert.ok(previewHtml.includes('property="og:title"'));
    assert.ok(previewHtml.includes("Vashi Fresh Bakery"));
    assert.ok(previewHtml.includes('property="og:description"'));

    // 2. WhatsApp crawler User-Agent returns OG HTML
    const waRes = await fetch(`${baseUrl}/b/${shortCode}`, {
      headers: { "User-Agent": "WhatsApp/2.23.20.0 A" },
      redirect: "manual",
    });
    assert.equal(waRes.status, 200);
    const waHtml = await waRes.text();
    assert.ok(waHtml.includes('property="og:title"'));

    // 3. Regular browser with ?qr=1 redirects strictly to /businesses/:id and increments qrScans
    const redirectRes = await fetch(`${baseUrl}/b/${shortCode}?qr=1&next=https://evil.example`, {
      redirect: "manual",
    });
    assert.equal(redirectRes.status, 302);
    assert.equal(redirectRes.headers.get("location"), `/businesses/${businessId}`);

    const counters = await DailyCounterModel.find({ businessId }).lean();
    const totalQrScans = counters.reduce((acc, c) => acc + (c.qrScans || 0), 0);
    assert.equal(totalQrScans, 1);

    // 4. Unknown or malformed shortCode returns 404
    const missingRes = await fetch(`${baseUrl}/b/nonexistent99`, { redirect: "manual" });
    assert.equal(missingRes.status, 404);
  });

  it("GET /b/:shortCode?qr=1 deterministically increments qrScans before redirect completes and skips non-QR redirects", async () => {
    const beforeCounters = await DailyCounterModel.find({ businessId }).lean();
    const baseline = beforeCounters.reduce((acc, c) => acc + (c.qrScans || 0), 0);

    // Non-QR redirect must not increment qrScans
    const plainRedirect = await fetch(`${baseUrl}/b/${shortCode}`, { redirect: "manual" });
    assert.equal(plainRedirect.status, 302);
    assert.equal(plainRedirect.headers.get("location"), `/businesses/${businessId}`);

    const afterPlain = await DailyCounterModel.find({ businessId }).lean();
    assert.equal(
      afterPlain.reduce((acc, c) => acc + (c.qrScans || 0), 0),
      baseline
    );

    // Each ?qr=1 redirect must persist its increment before returning 302
    for (let i = 1; i <= 3; i++) {
      const qrRes = await fetch(`${baseUrl}/b/${shortCode}?qr=1`, { redirect: "manual" });
      assert.equal(qrRes.status, 302);
      assert.equal(qrRes.headers.get("location"), `/businesses/${businessId}`);

      const counters = await DailyCounterModel.find({ businessId }).lean();
      assert.equal(
        counters.reduce((acc, c) => acc + (c.qrScans || 0), 0),
        baseline + i
      );
    }
  });

  it("POST /api/me/media rejects non-image payloads with 400", async () => {
    const res = await fetch(`${baseUrl}/api/me/media`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        "Content-Type": "image/jpeg",
      },
      body: Buffer.from("not-an-image-payload"),
    });
    assert.equal(res.status, 400);
  });

  it("POST /api/me/media strips EXIF metadata, converts to WebP, and appends URL to business.photos", async () => {
    const jpegWithExif = await sharp({
      create: {
        width: 100,
        height: 80,
        channels: 3,
        background: { r: 245, g: 158, b: 11 },
      },
    })
      .jpeg()
      .withMetadata({
        exif: {
          IFD0: {
            Make: "SensitiveCamera",
            ImageDescription: "GPS:19.0760,72.8777",
          },
        },
      })
      .toBuffer();

    const beforeMeta = await sharp(jpegWithExif).metadata();
    assert.ok(beforeMeta.exif, "Input JPEG should carry EXIF metadata");

    const uploadRes = await fetch(`${baseUrl}/api/me/media`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        "Content-Type": "image/jpeg",
      },
      body: new Uint8Array(jpegWithExif),
    });
    assert.equal(uploadRes.status, 201);

    const { media } = (await uploadRes.json()) as {
      media: {
        _id: string;
        url: string;
        mimeType: string;
        exifStripped: boolean;
      };
    };

    assert.equal(media.mimeType, "image/webp");
    assert.equal(media.exifStripped, true);
    assert.ok(media.url.startsWith("/media/"));

    const mediaDoc = await MediaModel.findById(media._id).lean();
    assert.ok(mediaDoc);
    createdFiles.push(path.resolve(process.cwd(), ".uploads", "media", mediaDoc.key));

    const updatedBiz = await BusinessModel.findById(businessId).lean();
    assert.ok(updatedBiz?.photos?.includes(media.url));

    // Fetch served static WebP and verify EXIF is gone
    const servedRes = await fetch(`${baseUrl}${media.url}`);
    assert.equal(servedRes.status, 200);
    const servedBuf = Buffer.from(await servedRes.arrayBuffer());
    const afterMeta = await sharp(servedBuf).metadata();
    assert.equal(afterMeta.format, "webp");
    assert.equal(afterMeta.exif, undefined);
  });
});
