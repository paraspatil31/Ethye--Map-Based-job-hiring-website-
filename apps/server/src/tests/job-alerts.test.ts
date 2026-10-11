import test, { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import mongoose, { Types } from "mongoose";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/database.js";
import { UserModel } from "../models/user.model.js";
import { JobModel } from "../models/job.model.js";
import { JobAlertModel } from "../models/job-alert.model.js";
import { NotificationModel } from "../models/notification.model.js";
import {
  processJobAlertFanout,
  getJobMonthlyMax,
  salaryMatchClause,
} from "../services/alert-fanout.service.js";

describe("SEEK-003: Job Alerts, Area + Category + Type", () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    process.env["JWT_SECRET"] = "test-jwt-secret-key-32chars-minimum!";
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
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectDB();
  });

  let seeker1Token: string;
  let seeker1Id: string;
  let seeker2Token: string;
  let seeker2Id: string;
  let recruiterToken: string;
  let recruiterId: string;
  let alertId1: string;

  describe("1. Test Users Setup", () => {
    it("creates seekers and verified recruiter", async () => {
      // Seeker 1
      const res1 = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Alice Seeker",
          email: "alice.alert@test.local",
          password: "Password123!",
          role: "seeker",
          location: "Pune, Maharashtra",
        }),
      });
      assert.equal(res1.status, 201);
      const data1 = (await res1.json()) as any;
      seeker1Token = data1.token;
      seeker1Id = data1.user.id;

      // Seeker 2
      const res2 = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Bob Seeker",
          email: "bob.alert@test.local",
          password: "Password123!",
          role: "seeker",
          location: "Mumbai, Maharashtra",
        }),
      });
      assert.equal(res2.status, 201);
      const data2 = (await res2.json()) as any;
      seeker2Token = data2.token;
      seeker2Id = data2.user.id;

      // Recruiter
      const resR = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Carol Recruiter",
          email: "carol.recruiter@test.local",
          password: "Password123!",
          role: "recruiter",
          location: "Pune, Maharashtra",
          companyName: "Acme Supermarket",
        }),
      });
      assert.equal(resR.status, 201);
      const dataR = (await resR.json()) as any;
      recruiterToken = dataR.token;
      recruiterId = dataR.user.id;

      // Ensure verified recruiter with complete profile
      await UserModel.updateOne(
        { _id: recruiterId },
        {
          emailVerified: true,
          status: "active",
          employerProfile: {
            businessName: "Acme Supermarket",
            contactPhone: "+919876543210",
            address: "Kothrud, Pune",
            description: "Leading retail business in Pune",
          },
        }
      );
    });
  });

  describe("2. Salary Normalization Unit Tests", () => {
    it("correctly normalizes pay to monthly equivalent in INR", () => {
      // Monthly
      assert.equal(getJobMonthlyMax({ period: "month", min: 20000, max: 30000, currency: "INR" }), 30000);
      assert.equal(getJobMonthlyMax({ period: "month", min: 25000, currency: "INR" }), 25000);

      // Daily wage (* 26)
      assert.equal(getJobMonthlyMax({ period: "day", min: 1000, currency: "INR" }), 26000);
      assert.equal(getJobMonthlyMax({ period: "day", min: 800, max: 1200, currency: "INR" }), 31200);

      // Hourly (* 208)
      assert.equal(getJobMonthlyMax({ period: "hour", min: 150, currency: "INR" }), 31200);

      // Yearly (/ 12)
      assert.equal(getJobMonthlyMax({ period: "year", min: 600000, currency: "INR" }), 50000);

      // Undefined or invalid pay
      assert.equal(getJobMonthlyMax(undefined), null);
    });

    it("builds correct salary match clause", () => {
      // When job has no salary, match clause is empty (matches all)
      assert.deepEqual(salaryMatchClause(null), {});

      // When job monthly max is 25000
      const clause = salaryMatchClause(25000);
      assert.ok(clause["$or"]);
    });
  });

  describe("3. Job Alert API Access & Validation Guards", () => {
    it("rejects unauthenticated requests with 401", async () => {
      const res = await fetch(`${baseUrl}/me/job-alerts`);
      assert.equal(res.status, 401);
    });

    it("rejects recruiters from creating job alerts with 403", async () => {
      const res = await fetch(`${baseUrl}/me/job-alerts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${recruiterToken}`,
        },
        body: JSON.stringify({
          locationName: "Kothrud, Pune",
          lat: 18.5074,
          lng: 73.8077,
          radiusKm: 10,
        }),
      });
      assert.equal(res.status, 403);
    });

    it("rejects invalid coordinates and radius", async () => {
      const res = await fetch(`${baseUrl}/me/job-alerts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seeker1Token}`,
        },
        body: JSON.stringify({
          locationName: "Invalid Coords",
          lat: 150, // invalid lat > 90
          lng: 73.8077,
          radiusKm: 60, // invalid radius > 50
        }),
      });
      assert.equal(res.status, 400);
    });
  });

  describe("4. Job Alert CRUD & 5-Alert Atomic Quota", () => {
    it("creates a new job alert with server-generated title and initializes counter", async () => {
      const res = await fetch(`${baseUrl}/me/job-alerts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seeker1Token}`,
        },
        body: JSON.stringify({
          locationName: "Kothrud, Pune",
          lat: 18.5074,
          lng: 73.8077,
          radiusKm: 10,
          categories: ["Retail & Shop Assistant"],
          jobTypes: ["full-time"],
          minSalaryMonthly: 20000,
        }),
      });

      assert.equal(res.status, 201);
      const alert = (await res.json()) as any;
      alertId1 = alert._id;
      assert.equal(alert.locationName, "Kothrud, Pune");
      assert.equal(alert.radiusKm, 10);
      assert.deepEqual(alert.categories, ["Retail & Shop Assistant"]);
      assert.deepEqual(alert.jobTypes, ["full-time"]);
      assert.equal(alert.minSalaryMonthly, 20000);
      assert.equal(alert.isEnabled, true);
      assert.ok(alert.title.includes("Retail & Shop Assistant"));
      assert.ok(alert.title.includes("Kothrud, Pune"));

      // Check atomic user alertCount
      const user = await UserModel.findById(seeker1Id);
      assert.equal(user?.alertCount, 1);
    });

    it("lists alerts for the authenticated seeker", async () => {
      const res = await fetch(`${baseUrl}/me/job-alerts`, {
        headers: { Authorization: `Bearer ${seeker1Token}` },
      });
      assert.equal(res.status, 200);
      const data = (await res.json()) as any;
      assert.equal(data.count, 1);
      assert.equal(data.max, 5);
      assert.equal(data.alerts.length, 1);
      assert.equal(data.alerts[0]._id, alertId1);
    });

    it("updates alert fields and title regenerates", async () => {
      const res = await fetch(`${baseUrl}/me/job-alerts/${alertId1}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seeker1Token}`,
        },
        body: JSON.stringify({
          radiusKm: 15,
          isEnabled: false,
          minSalaryMonthly: 22000,
        }),
      });
      assert.equal(res.status, 200);
      const updated = (await res.json()) as any;
      assert.equal(updated.radiusKm, 15);
      assert.equal(updated.isEnabled, false);
      assert.equal(updated.minSalaryMonthly, 22000);
      assert.ok(updated.title.includes("15 km"));

      // Re-enable for subsequent fan-out tests
      await fetch(`${baseUrl}/me/job-alerts/${alertId1}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seeker1Token}`,
        },
        body: JSON.stringify({ isEnabled: true, minSalaryMonthly: 20000 }),
      });
    });

    it("enforces Decision D2: other users cannot see or update another user's alert", async () => {
      // Seeker 2 tries to update Seeker 1's alert
      const resPatch = await fetch(`${baseUrl}/me/job-alerts/${alertId1}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seeker2Token}`,
        },
        body: JSON.stringify({ radiusKm: 20 }),
      });
      assert.equal(resPatch.status, 404);

      // Seeker 2 tries to delete Seeker 1's alert
      const resDel = await fetch(`${baseUrl}/me/job-alerts/${alertId1}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${seeker2Token}` },
      });
      assert.equal(resDel.status, 404);
    });

    it("enforces atomic 5-alert cap per seeker (409 ALERT_LIMIT)", async () => {
      // Seeker 1 currently has 1 alert. Create 4 more to reach cap of 5
      for (let i = 2; i <= 5; i++) {
        const res = await fetch(`${baseUrl}/me/job-alerts`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${seeker1Token}`,
          },
          body: JSON.stringify({
            locationName: `Locality ${i}`,
            lat: 18.5 + i * 0.01,
            lng: 73.8 + i * 0.01,
            radiusKm: 10,
          }),
        });
        assert.equal(res.status, 201);
      }

      const userAt5 = await UserModel.findById(seeker1Id);
      assert.equal(userAt5?.alertCount, 5);

      // 6th alert creation attempt must fail with 409 ALERT_LIMIT
      const res6 = await fetch(`${baseUrl}/me/job-alerts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seeker1Token}`,
        },
        body: JSON.stringify({
          locationName: "Locality 6",
          lat: 18.6,
          lng: 73.9,
          radiusKm: 5,
        }),
      });
      assert.equal(res6.status, 409);
      const err = (await res6.json()) as any;
      assert.ok(err.error?.code === "ALERT_LIMIT" || err.message?.includes("limit of 5"));

      // alertCount remains 5
      const userStill5 = await UserModel.findById(seeker1Id);
      assert.equal(userStill5?.alertCount, 5);
    });

    it("deletes an alert and atomically decrements alertCount", async () => {
      // Find an alert to delete
      const alertToDelete = await JobAlertModel.findOne({ userId: seeker1Id, locationName: "Locality 5" });
      assert.ok(alertToDelete);

      const res = await fetch(`${baseUrl}/me/job-alerts/${alertToDelete._id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${seeker1Token}` },
      });
      assert.equal(res.status, 200);

      const userAfterDelete = await UserModel.findById(seeker1Id);
      assert.equal(userAfterDelete?.alertCount, 4);

      // Verify alert no longer exists
      const found = await JobAlertModel.findById(alertToDelete._id);
      assert.equal(found, null);
    });
  });

  describe("5. Background Fan-Out & Notification Deduplication", () => {
    it("fans out notifications to matching alerts within radius, category, and salary", async () => {
      // Seeker 1 has an active alert in Kothrud, Pune [73.8077, 18.5074], 15 km, Retail, full-time, min INR 20,000
      // Seeker 2 creates an alert in Mumbai [72.8777, 19.0760], 10 km, Retail
      await fetch(`${baseUrl}/me/job-alerts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seeker2Token}`,
        },
        body: JSON.stringify({
          locationName: "Andheri, Mumbai",
          lat: 19.076,
          lng: 72.8777,
          radiusKm: 10,
          categories: ["Retail & Shop Assistant"],
        }),
      });

      // Recruiter creates a job in Kothrud, Pune [73.81, 18.51] (~1.5 km away from Seeker 1's alert)
      const job = await JobModel.create({
        title: "Store Cashier & Associate",
        company: "Acme Supermarket",
        category: "Retail & Shop Assistant",
        type: "full-time",
        location: "Kothrud, Pune",
        description: "Looking for friendly store cashier in Kothrud.",
        openings: 2,
        recruiter: new Types.ObjectId(recruiterId),
        geoLocation: {
          type: "Point",
          coordinates: [73.81, 18.51], // [lng, lat]
        },
        latitude: 18.51,
        longitude: 73.81,
        pay: {
          min: 24000,
          max: 28000,
          period: "month",
          currency: "INR",
        },
        status: "active",
        isActive: true,
      });

      // Run fan-out worker
      const result = await processJobAlertFanout(job._id);
      assert.equal(result.status, "done");
      assert.ok(result.matchedCount >= 1);
      assert.ok(result.insertedCount >= 1);

      // Verify Seeker 1 received a job_alert notification
      const seeker1Notifs = await NotificationModel.find({
        userId: new Types.ObjectId(seeker1Id),
        type: "job_alert",
        jobId: job._id,
      });
      assert.equal(seeker1Notifs.length, 1);
      assert.equal(seeker1Notifs[0]!.forRole, "seeker");
      assert.ok(seeker1Notifs[0]!.title.includes("Store Cashier"));
      assert.equal(seeker1Notifs[0]!.link, `/jobs/${job._id}`);

      // Verify Seeker 2 (Mumbai, >100km away) did NOT receive a notification
      const seeker2Notifs = await NotificationModel.find({
        userId: new Types.ObjectId(seeker2Id),
        type: "job_alert",
        jobId: job._id,
      });
      assert.equal(seeker2Notifs.length, 0);

      // Verify Recruiter did NOT receive a notification for their own job
      const recruiterNotifs = await NotificationModel.find({
        userId: new Types.ObjectId(recruiterId),
        type: "job_alert",
        jobId: job._id,
      });
      assert.equal(recruiterNotifs.length, 0);

      // Verify Idempotency: Re-running fan-out does not create duplicate notifications
      const rerun = await processJobAlertFanout(job._id);
      assert.equal(rerun.status, "done");
      const seeker1NotifsAfterRerun = await NotificationModel.find({
        userId: new Types.ObjectId(seeker1Id),
        type: "job_alert",
        jobId: job._id,
      });
      assert.equal(seeker1NotifsAfterRerun.length, 1);
    });

    it("respects salary filter: job paying less than alert minimum is not matched", async () => {
      // Remove additional alerts from quota test so only alertId1 (min INR 20,000 / mo) remains
      await JobAlertModel.deleteMany({ userId: seeker1Id, _id: { $ne: alertId1 } });

      // Seeker 1 alert requires min INR 20,000 / mo
      // Create a job paying INR 12,000 / mo in Kothrud
      const lowPayJob = await JobModel.create({
        title: "Part-time Store Helper",
        company: "Acme Supermarket",
        category: "Retail & Shop Assistant",
        type: "full-time",
        location: "Kothrud, Pune",
        description: "Entry helper job.",
        recruiter: new Types.ObjectId(recruiterId),
        geoLocation: {
          type: "Point",
          coordinates: [73.81, 18.51],
        },
        latitude: 18.51,
        longitude: 73.81,
        pay: {
          min: 12000,
          max: 12000,
          period: "month",
          currency: "INR",
        },
        status: "active",
        isActive: true,
      });

      const res = await processJobAlertFanout(lowPayJob._id);
      assert.equal(res.status, "done");

      // Verify Seeker 1 did not get notification because 12000 < 20000
      const notifs = await NotificationModel.find({
        userId: new Types.ObjectId(seeker1Id),
        type: "job_alert",
        jobId: lowPayJob._id,
      });
      assert.equal(notifs.length, 0);
    });

    it("skips fanout when job is inactive or missing coordinates", async () => {
      const draftJob = await JobModel.create({
        title: "Draft Job",
        company: "Acme Supermarket",
        category: "Retail & Shop Assistant",
        type: "full-time",
        location: "Kothrud, Pune",
        description: "Draft only.",
        recruiter: new Types.ObjectId(recruiterId),
        status: "draft",
        isActive: false,
      });

      const res = await processJobAlertFanout(draftJob._id);
      assert.equal(res.status, "skipped");
      const updated = await JobModel.findById(draftJob._id);
      assert.equal(updated?.fanoutStatus, "skipped");
    });
  });
});
