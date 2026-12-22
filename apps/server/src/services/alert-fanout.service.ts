import mongoose, { Types } from "mongoose";
import { JobModel, type IJob, type IJobPay } from "../models/job.model.js";
import { JobAlertModel } from "../models/job-alert.model.js";
import { NotificationModel, type INotification } from "../models/notification.model.js";
import { UserModel } from "../models/user.model.js";
import { notifyUser } from "../lib/notifications.js";
import { logger } from "../lib/logger.js";

export const PER_JOB_RECIPIENT_CAP = 1000;
export const DAILY_SEEKER_ALERT_CAP = 10;
export const MAX_FANOUT_ATTEMPTS = 3;

/**
 * Normalizes job pay to a monthly equivalent in INR.
 * - Monthly: as is
 * - Daily: x 26 working days
 * - Hourly: x 208 working hours
 * - Yearly: / 12
 * If job has no pay specified or period is non-standard, returns null (treated as comparable to all alerts).
 */
export function getJobMonthlyMax(pay?: IJobPay): number | null {
  if (!pay) return null;
  const maxVal = pay.max ?? pay.min;
  if (typeof maxVal !== "number" || isNaN(maxVal) || maxVal <= 0) return null;

  switch (pay.period) {
    case "month":
      return maxVal;
    case "day":
      return maxVal * 26;
    case "hour":
      return maxVal * 208;
    case "year":
      return Math.round(maxVal / 12);
    default:
      return null;
  }
}

/**
 * Build MongoDB match clause for salary.
 * If job has no comparable salary, it matches all alerts.
 * Otherwise, alert matches if minSalaryMonthly is not set or is <= job's monthly max.
 */
export function salaryMatchClause(jobMonthlyMax: number | null): Record<string, unknown> {
  if (jobMonthlyMax === null) {
    return {};
  }
  return {
    $or: [
      { minSalaryMonthly: { $exists: false } },
      { minSalaryMonthly: null },
      { minSalaryMonthly: 0 },
      { minSalaryMonthly: { $lte: jobMonthlyMax } },
    ],
  };
}

/**
 * Process job alert fan-out for a newly published or activated job.
 * Idempotent, retryable worker.
 */
export async function processJobAlertFanout(jobId: string | Types.ObjectId): Promise<{
  status: "done" | "skipped" | "failed";
  matchedCount: number;
  insertedCount: number;
}> {
  const job = await JobModel.findById(jobId);
  if (!job) {
    return { status: "skipped", matchedCount: 0, insertedCount: 0 };
  }

  // 1. Skip if job is not active, under moderation, or missing GeoJSON coordinates
  if (
    job.status !== "active" ||
    job.isActive === false ||
    job.moderationStatus === "under_review" ||
    job.moderationStatus === "actioned"
  ) {
    await JobModel.updateOne({ _id: job._id }, { fanoutStatus: "skipped" });
    return { status: "skipped", matchedCount: 0, insertedCount: 0 };
  }

  const coordinates = job.geoLocation?.coordinates;
  if (!coordinates || coordinates.length < 2 || isNaN(coordinates[0]!) || isNaN(coordinates[1]!)) {
    await JobModel.updateOne({ _id: job._id }, { fanoutStatus: "skipped" });
    return { status: "skipped", matchedCount: 0, insertedCount: 0 };
  }

  // 2. Check recruiter trust rules (non-banned, non-suspended, email verified)
  const recruiter = await UserModel.findById(job.recruiter).lean();
  if (
    !recruiter ||
    recruiter.status === "banned" ||
    recruiter.status === "suspended" ||
    !recruiter.emailVerified
  ) {
    await JobModel.updateOne({ _id: job._id }, { fanoutStatus: "skipped" });
    return { status: "skipped", matchedCount: 0, insertedCount: 0 };
  }

  // 3. Mark as processing with atomic lease locking (single-runner guard)
  const staleTime = new Date(Date.now() - 5 * 60 * 1000); // 5 min lease expiry
  const acquired = await JobModel.findOneAndUpdate(
    {
      _id: job._id,
      $or: [
        { fanoutStatus: "pending" },
        { fanoutStatus: { $exists: false } },
        { fanoutStatus: "done" },
        { fanoutStatus: "processing", updatedAt: { $lt: staleTime } },
      ],
    },
    {
      $set: {
        fanoutStatus: "processing",
        fanoutLockedAt: new Date(),
      },
    },
    { new: true }
  );

  if (!acquired) {
    // Another worker instance has already acquired this job
    return { status: "skipped", matchedCount: 0, insertedCount: 0 };
  }

  try {
    const [jobLng, jobLat] = coordinates;
    const jobMonthlyMax = getJobMonthlyMax(job.pay);
    const recruiterId = new Types.ObjectId(String(job.recruiter));

    // 4. Aggregation: $geoNear + per-alert radiusKm $expr + categories + jobTypes + salary + deduplicate per seeker
    const pipeline: mongoose.PipelineStage[] = [
      {
        $geoNear: {
          near: { type: "Point", coordinates: [jobLng!, jobLat!] },
          distanceField: "distM",
          spherical: true,
          maxDistance: 50_000,
          query: {
            isEnabled: true,
            userId: { $ne: recruiterId },
          },
        },
      },
      {
        $match: {
          $expr: {
            $lte: ["$distM", { $multiply: ["$radiusKm", 1000] }],
          },
        },
      },
      {
        $match: {
          $or: [
            { categories: { $size: 0 } },
            { categories: job.category },
          ],
        },
      },
      {
        $match: {
          $or: [
            { jobTypes: { $size: 0 } },
            { jobTypes: job.type },
          ],
        },
      },
    ];

    const salClause = salaryMatchClause(jobMonthlyMax);
    if (Object.keys(salClause).length > 0) {
      pipeline.push({ $match: salClause });
    }

    pipeline.push(
      {
        $group: {
          _id: "$userId",
          alertId: { $first: "$_id" },
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "user",
        },
      },
      { $unwind: "$user" },
      {
        $match: {
          "user.status": { $ne: "banned" },
          "user.roles": "seeker",
        },
      }
    );

    const matches = await JobAlertModel.aggregate(pipeline);
    const matchedCount = matches.length;

    // Apply per-job recipient cap
    const cappedMatches = matches.slice(0, PER_JOB_RECIPIENT_CAP);
    if (matchedCount > PER_JOB_RECIPIENT_CAP) {
      logger.warn(
        { jobId: String(job._id), matchedCount, recipientCap: PER_JOB_RECIPIENT_CAP },
        "Job alert fan-out reached per-job recipient cap"
      );
    }

    // 5. Process in batches of 500
    const BATCH_SIZE = 500;
    let totalInserted = 0;
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    for (let i = 0; i < cappedMatches.length; i += BATCH_SIZE) {
      const batch = cappedMatches.slice(i, i + BATCH_SIZE);
      const batchUserIds = batch.map((b) => b._id as Types.ObjectId);

      // Check daily seeker alert cap
      const dailyCounts = await NotificationModel.aggregate([
        {
          $match: {
            userId: { $in: batchUserIds },
            type: "job_alert",
            createdAt: { $gte: startOfDay },
          },
        },
        { $group: { _id: "$userId", count: { $sum: 1 } } },
      ]);

      const countMap = new Map<string, number>(
        dailyCounts.map((c) => [String(c._id), Number(c.count)])
      );

      const docsToInsert = [];
      for (const m of batch) {
        const uIdStr = String(m._id);
        const currentCount = countMap.get(uIdStr) || 0;
        if (currentCount >= DAILY_SEEKER_ALERT_CAP) {
          continue; // daily cap exceeded for seeker
        }

        docsToInsert.push({
          userId: m._id,
          forRole: "seeker" as const,
          jobId: job._id,
          alertId: m.alertId,
          type: "job_alert" as const,
          title: `New Job Alert: ${job.title}`,
          message: `${job.company} is hiring for ${job.title} in ${job.location}`,
          link: `/jobs/${job._id}`,
          metadata: {
            jobId: String(job._id),
            alertId: String(m.alertId),
            company: job.company,
            category: job.category,
            type: job.type,
          },
        });
      }

      if (docsToInsert.length === 0) continue;

      try {
        const inserted = await NotificationModel.insertMany(docsToInsert, { ordered: false });
        totalInserted += inserted.length;
        for (const notif of inserted) {
          notifyUser(String(notif.userId), "notification", notif.toObject());
        }
      } catch (insertErr: any) {
        // Handle partial insert if duplicate key error occurred
        if (insertErr.name === "MongoBulkWriteError" || insertErr.code === 11000) {
          const inserted = insertErr.insertedDocs || [];
          totalInserted += inserted.length;
          for (const notif of inserted) {
            notifyUser(
              String(notif.userId),
              "notification",
              typeof notif.toObject === "function" ? notif.toObject() : notif
            );
          }
        } else {
          throw insertErr;
        }
      }
    }

    // 6. Mark job fan-out done
    await JobModel.updateOne(
      { _id: job._id },
      {
        fanoutStatus: "done",
        fanoutAt: new Date(),
        fanoutAttempts: (job.fanoutAttempts || 0) + 1,
      }
    );

    // Rule D2: Never log coordinates, user IDs, or alert IDs
    logger.info(
      {
        jobId: String(job._id),
        matched: matchedCount,
        inserted: totalInserted,
        capped: matchedCount > PER_JOB_RECIPIENT_CAP,
      },
      "Job alert fan-out completed"
    );

    return { status: "done", matchedCount, insertedCount: totalInserted };
  } catch (err) {
    const attempts = (job.fanoutAttempts || 0) + 1;
    const finalStatus = attempts >= MAX_FANOUT_ATTEMPTS ? "failed" : "pending";
    await JobModel.updateOne(
      { _id: job._id },
      {
        fanoutStatus: finalStatus,
        fanoutAttempts: attempts,
      }
    );
    logger.error(
      { err, jobId: String(job._id), attempts, finalStatus },
      "Job alert fan-out encountered an error"
    );
    return { status: "failed", matchedCount: 0, insertedCount: 0 };
  }
}

/**
 * Startup sweep to process stale pending or interrupted processing jobs.
 */
export async function sweepPendingJobAlerts(): Promise<number> {
  try {
    const staleTime = new Date(Date.now() - 10 * 60 * 1000); // 10 minutes ago
    const pendingJobs = await JobModel.find({
      $or: [
        { fanoutStatus: "pending" },
        { fanoutStatus: "processing", updatedAt: { $lt: staleTime } },
      ],
      fanoutAttempts: { $lt: MAX_FANOUT_ATTEMPTS },
      status: "active",
      isActive: true,
    })
      .select("_id")
      .limit(50);

    for (const job of pendingJobs) {
      await processJobAlertFanout(job._id as Types.ObjectId);
    }

    if (pendingJobs.length > 0) {
      logger.info({ sweptCount: pendingJobs.length }, "Startup sweep completed for pending job alerts");
    }
    return pendingJobs.length;
  } catch (err) {
    logger.error({ err }, "Error sweeping pending job alerts");
    return 0;
  }
}

let isWorkerRunning = false;
let workerInterval: NodeJS.Timeout | null = null;
let lastSweepAt: Date | null = null;

export function getWorkerHealth(): { running: boolean; lastSweepAt: Date | null; mode: string } {
  return {
    running: isWorkerRunning,
    lastSweepAt,
    mode: "single-runner-polling",
  };
}

export function startAlertWorker(intervalMs = 30000): void {
  if (workerInterval) return;
  isWorkerRunning = true;
  lastSweepAt = new Date();

  workerInterval = setInterval(async () => {
    try {
      lastSweepAt = new Date();
      await sweepPendingJobAlerts();
    } catch (err) {
      logger.error({ err }, "Periodic alert fanout worker sweep error");
    }
  }, intervalMs);

  // Unref so the interval does not hold process open during tests or exits
  if (workerInterval.unref) {
    workerInterval.unref();
  }
}

export function stopAlertWorker(): void {
  if (workerInterval) {
    clearInterval(workerInterval);
    workerInterval = null;
  }
  isWorkerRunning = false;
}

