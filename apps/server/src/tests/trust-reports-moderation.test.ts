import test, { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import mongoose from "mongoose";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/database.js";
import { JobModel, UserModel, ReportModel } from "../models/index.js";
import { signAccessToken } from "../lib/session.js";

describe("TRUST-001 & TRUST-002: Job Reporting & Moderation Queue", () => {
  let server: Server;
  let baseUrl: string;
  let adminToken: string;
  let recruiterUser: any;
  let seekerUser: any;
  const JWT_SECRET = "test-jwt-secret-key-32chars-minimum!";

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

    // Create recruiter
    recruiterUser = await UserModel.create({
      fullName: "Employer One",
      email: "employer.trust@example.com",
      activeRole: "recruiter",
      location: "Pune, Maharashtra",
    });

    // Create seeker
    seekerUser = await UserModel.create({
      fullName: "Seeker Reporter",
      email: "seeker.trust@example.com",
      activeRole: "seeker",
      location: "Pune, Maharashtra",
    });

    adminToken = signAccessToken(String(seekerUser._id), 0, "seeker", seekerUser.email);
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectDB();
  });

  /* ─────────────────────────────────────────────────────────────
   * 1. POST /api/jobs/:id/report — Job Abuse Reporting
   * ───────────────────────────────────────────────────────────── */
  describe("1. POST /api/jobs/:id/report", () => {
    it("rejects reporting non-existent job with 404", async () => {
      const fakeId = new mongoose.Types.ObjectId().toString();
      const res = await fetch(`${baseUrl}/jobs/${fakeId}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "asking_for_money" }),
      });
      assert.equal(res.status, 404);
    });

    it("rejects invalid report reason with 400", async () => {
      const job = await JobModel.create({
        title: "Cashier Helper",
        company: "Local Store",
        category: "Retail & Shop Assistant",
        location: "Kothrud, Pune",
        description: "Looking for retail helper",
        recruiter: recruiterUser._id,
        openings: 1,
      });

      const res = await fetch(`${baseUrl}/jobs/${job._id}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "invalid_reason_string" }),
      });
      assert.equal(res.status, 400);
    });

    it("submits valid report and increments reportCount", async () => {
      const job = await JobModel.create({
        title: "Store Assistant",
        company: "Mart Pune",
        category: "Retail & Shop Assistant",
        location: "Shivajinagar, Pune",
        description: "Need immediate shop assistant",
        recruiter: recruiterUser._id,
        openings: 1,
      });

      const res = await fetch(`${baseUrl}/jobs/${job._id}/report`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          reason: "incorrect_details",
          details: "Store has already closed down last week",
        }),
      });

      assert.equal(res.status, 201);
      const data = (await res.json()) as any;
      assert.equal(data.success, true);
      assert.ok(data.reportId);

      // Verify report in DB
      const report = await ReportModel.findById(data.reportId);
      assert.ok(report);
      assert.equal(report.reason, "incorrect_details");
      assert.equal(report.details, "Store has already closed down last week");

      // Verify job reportCount incremented
      const updatedJob = await JobModel.findById(job._id);
      assert.equal(updatedJob?.reportCount, 1);
    });

    it("prevents duplicate report from same reporter (409)", async () => {
      const job = await JobModel.create({
        title: "Delivery Driver",
        company: "Fast Delivery",
        category: "Delivery & Driving",
        location: "Pune",
        description: "Driver needed",
        recruiter: recruiterUser._id,
        openings: 2,
      });

      // First report
      const res1 = await fetch(`${baseUrl}/jobs/${job._id}/report`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ reason: "fake_job_or_employer" }),
      });
      assert.equal(res1.status, 201);

      // Duplicate report
      const res2 = await fetch(`${baseUrl}/jobs/${job._id}/report`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ reason: "fake_job_or_employer" }),
      });
      assert.equal(res2.status, 409);
    });

    it("auto-flags job when reported for 'asking_for_money'", async () => {
      const job = await JobModel.create({
        title: "Data Entry Operator",
        company: "Quick Earn Pvt",
        category: "Office & Data Entry",
        location: "Swargate, Pune",
        description: "Part time data entry job",
        recruiter: recruiterUser._id,
        openings: 5,
      });

      const uniqueSeeker = await UserModel.create({
        fullName: "Another Seeker",
        email: "seeker.money.report@example.com",
        activeRole: "seeker",
        location: "Pune, Maharashtra",
      });
      const uniqueToken = signAccessToken(String(uniqueSeeker._id), 0, "seeker", uniqueSeeker.email);

      const res = await fetch(`${baseUrl}/jobs/${job._id}/report`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${uniqueToken}`,
        },
        body: JSON.stringify({
          reason: "asking_for_money",
          details: "Recruiter called and asked for Rs 500 registration fee before interview",
        }),
      });

      assert.equal(res.status, 201);

      // Verify job was automatically flagged
      const flaggedJob = await JobModel.findById(job._id);
      assert.equal(flaggedJob?.moderationStatus, "flagged");
      assert.ok(flaggedJob?.moderationReason?.includes("money / fee"));
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 2. Moderation Queue & Resolution
   * ───────────────────────────────────────────────────────────── */
  describe("2. Moderation Queue Endpoints", () => {
    it("lists reports with pagination (GET /api/moderation/reports)", async () => {
      const res = await fetch(`${baseUrl}/moderation/reports?status=pending`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });

      assert.equal(res.status, 200);
      const data = (await res.json()) as any;
      assert.ok(Array.isArray(data.reports));
      assert.ok(data.reports.length >= 1);
      assert.ok(data.pagination);
      assert.ok(data.reports[0].job);
    });

    it("updates report status (PATCH /api/moderation/reports/:id)", async () => {
      const pendingReport = await ReportModel.findOne({ status: "pending" });
      assert.ok(pendingReport);

      const res = await fetch(`${baseUrl}/moderation/reports/${pendingReport._id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          status: "actioned",
          adminNotes: "Investigated and verified employer fraudulent fees",
        }),
      });

      assert.equal(res.status, 200);
      const data = (await res.json()) as any;
      assert.equal(data.success, true);
      assert.equal(data.report.status, "actioned");
      assert.equal(data.report.adminNotes, "Investigated and verified employer fraudulent fees");
    });

    it("moderates job status (PATCH /api/moderation/jobs/:id/status)", async () => {
      const job = await JobModel.create({
        title: "Fraudulent Job",
        company: "Scam Co",
        category: "Other",
        location: "Pune",
        description: "Scam description",
        recruiter: recruiterUser._id,
        openings: 1,
      });

      const res = await fetch(`${baseUrl}/moderation/jobs/${job._id}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          status: "removed",
          moderationStatus: "actioned",
          moderationReason: "Removed for violation of zero-fee policy",
        }),
      });

      assert.equal(res.status, 200);
      const data = (await res.json()) as any;
      assert.equal(data.success, true);
      assert.equal(data.job.status, "removed");
      assert.equal(data.job.moderationStatus, "actioned");
    });
  });
});
