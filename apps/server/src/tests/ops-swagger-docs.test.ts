import { describe, it, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../app.js";
import { UserModel } from "../models/user.model.js";
import { signAccessToken } from "../lib/session.js";
import { getSwaggerUiOptions, isSwaggerDocsEnabled } from "../routes/docs.routes.js";

describe("OPS-006: Swagger UI on staging/local only", () => {
  let mongoServer: MongoMemoryServer;
  let server: http.Server;
  let baseUrl: string;
  let seekerToken: string;
  let adminToken: string;

  const originalNodeEnv = process.env["NODE_ENV"];
  const originalAppEnv = process.env["APP_ENV"];
  const originalSwaggerEnabled = process.env["SWAGGER_ENABLED"];

  before(async () => {
    process.env["JWT_SECRET"] = process.env["JWT_SECRET"] || "test-jwt-secret-key-min-32-chars-long";
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());

    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const seeker = await UserModel.create({
      fullName: "Docs Seeker",
      email: "docs.seeker@ethye.com",
      location: "Pune",
      passwordHash: "$2a$12$testHashForDocsSeeker000000000000000000000000000000",
      role: "seeker",
      roles: ["seeker"],
      activeRole: "seeker",
      emailVerified: true,
      status: "active",
    });

    const admin = await UserModel.create({
      fullName: "Docs Admin",
      email: "docs.admin@ethye.com",
      location: "Pune",
      passwordHash: "$2a$12$testHashForDocsAdmin0000000000000000000000000000000",
      role: "admin",
      roles: ["admin"],
      activeRole: "admin",
      emailVerified: true,
      status: "active",
    });

    seekerToken = signAccessToken(seeker._id.toString(), 0, "seeker", seeker.email, true);

    adminToken = signAccessToken(admin._id.toString(), 0, "admin", admin.email, true);
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  afterEach(() => {
    if (originalNodeEnv === undefined) delete process.env["NODE_ENV"];
    else process.env["NODE_ENV"] = originalNodeEnv;

    if (originalAppEnv === undefined) delete process.env["APP_ENV"];
    else process.env["APP_ENV"] = originalAppEnv;

    if (originalSwaggerEnabled === undefined) delete process.env["SWAGGER_ENABLED"];
    else process.env["SWAGGER_ENABLED"] = originalSwaggerEnabled;
  });

  it("disables Swagger UI and specs in production (NODE_ENV=production or APP_ENV=production)", async () => {
    process.env["APP_ENV"] = "production";
    assert.equal(isSwaggerDocsEnabled(), false);

    const res1 = await fetch(`${baseUrl}/api/docs/openapi.yaml`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(res1.status, 404);

    const res2 = await fetch(`${baseUrl}/api/docs/admin`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(res2.status, 404);

    process.env["APP_ENV"] = "local";
    process.env["NODE_ENV"] = "production";
    assert.equal(isSwaggerDocsEnabled(), false);

    const res3 = await fetch(`${baseUrl}/api/docs/`, {
      headers: { Authorization: `Bearer ${seekerToken}` },
    });
    assert.equal(res3.status, 404);
  });

  it("requires authentication on /api/docs and /api/docs/openapi.yaml", async () => {
    process.env["APP_ENV"] = "staging";
    process.env["NODE_ENV"] = "test";
    assert.equal(isSwaggerDocsEnabled(), true);

    const resUi = await fetch(`${baseUrl}/api/docs/`);
    assert.equal(resUi.status, 401);

    const resSpec = await fetch(`${baseUrl}/api/docs/openapi.yaml`);
    assert.equal(resSpec.status, 401);
  });

  it("allows authenticated user to view public spec, and blocks non-admin from admin spec", async () => {
    process.env["APP_ENV"] = "staging";
    process.env["NODE_ENV"] = "test";

    const publicSpec = await fetch(`${baseUrl}/api/docs/openapi.yaml`, {
      headers: { Authorization: `Bearer ${seekerToken}` },
    });
    assert.equal(publicSpec.status, 200);
    assert.match(await publicSpec.text(), /openapi:\s*3\.1\.0/);

    const adminSpecForbidden = await fetch(`${baseUrl}/api/docs/openapi.admin.yaml`, {
      headers: { Authorization: `Bearer ${seekerToken}` },
    });
    assert.equal(adminSpecForbidden.status, 403);

    const adminUiForbidden = await fetch(`${baseUrl}/api/docs/admin/`, {
      headers: { Authorization: `Bearer ${seekerToken}` },
    });
    assert.equal(adminUiForbidden.status, 403);
  });

  it("allows admin user to view admin spec and UI on staging", async () => {
    process.env["APP_ENV"] = "staging";
    process.env["NODE_ENV"] = "test";

    const adminSpec = await fetch(`${baseUrl}/api/docs/openapi.admin.yaml`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminSpec.status, 200);
    assert.match(await adminSpec.text(), /Admin Backoffice/i);
  });

  it("disables Try-it-out so no credentials are submitted from Swagger UI", () => {
    const opts = getSwaggerUiOptions("/api/docs/openapi.yaml");
    assert.deepEqual(opts.swaggerOptions.supportedSubmitMethods, []);
    assert.equal(opts.swaggerOptions.tryItOutEnabled, false);
  });
});
