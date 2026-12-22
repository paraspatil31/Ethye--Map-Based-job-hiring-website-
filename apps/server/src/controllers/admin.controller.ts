import { type Request, type Response, type NextFunction } from "express";
import mongoose from "mongoose";
import {
  UserModel,
  JobModel,
  ReportModel,
  AdminAuditLogModel,
  BlockedIdentityModel,
  DeviceModel,
  hashIdentityForBlocklist,
} from "../models/index.js";
import { AppError } from "../middlewares/error.middleware.js";
import { getClientIp } from "../middleware/rate-limit.js";
import { closeUserStreams, createAndSendNotification } from "../lib/notifications.js";
import { revokeAllUserSessions, revokeAllMobileUserSessions } from "../lib/session.js";
import {
  serializeAdminUser,
  serializeAdminJob,
  serializeAdminReport,
  serializeAdminAuditLog,
} from "../utils/serializers.js";

// In-memory 60s cache for aggregate metrics
let cachedMetricsData: any = null;
let lastMetricsCacheTime = 0;
const METRICS_CACHE_TTL_MS = 60 * 1000;

/**
 * GET /api/admin/metrics?window=
 * Cached counts: users by role (dual-role users counted in both),
 * active jobs, flagged jobs, open reports, auto-flagged scam detections.
 * Aggregate only — strictly zero per-user data.
 */
export async function getAdminMetrics(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const now = Date.now();
    if (cachedMetricsData && now - lastMetricsCacheTime < METRICS_CACHE_TTL_MS) {
      res.status(200).json({
        ...cachedMetricsData,
        fromCache: true,
        cachedAt: new Date(lastMetricsCacheTime).toISOString(),
      });
      return;
    }

    const [
      seekersCount,
      recruitersCount,
      adminsCount,
      activeJobsCount,
      flaggedJobsCount,
      underReviewJobsCount,
      actionedJobsCount,
      openReportsCount,
      resolvedReportsCount,
      autoFlaggedJobsCount,
    ] = await Promise.all([
      UserModel.countDocuments({ roles: "seeker" }),
      UserModel.countDocuments({ roles: "recruiter" }),
      UserModel.countDocuments({ roles: "admin" }),
      JobModel.countDocuments({ status: "active", moderationStatus: { $in: ["clean", "flagged"] } }),
      JobModel.countDocuments({ moderationStatus: "flagged" }),
      JobModel.countDocuments({ moderationStatus: "under_review" }),
      JobModel.countDocuments({ moderationStatus: "actioned" }),
      ReportModel.countDocuments({ status: "open" }),
      ReportModel.countDocuments({ status: { $in: ["reviewed", "dismissed", "actioned"] } }),
      JobModel.countDocuments({
        $or: [
          { scamScore: { $gt: 0 } },
          { autoFlaggedReason: { $exists: true, $ne: null } },
          { scamFlags: { $exists: true, $not: { $size: 0 } } },
        ],
      }),
    ]);

    cachedMetricsData = {
      users: {
        seekers: seekersCount,
        recruiters: recruitersCount,
        admins: adminsCount,
        dualRoleNote: "Dual-role users are counted in both seeker and recruiter aggregates.",
      },
      jobs: {
        active: activeJobsCount,
        flagged: flaggedJobsCount,
        underReview: underReviewJobsCount,
        actioned: actionedJobsCount,
        autoFlaggedDetections: autoFlaggedJobsCount,
      },
      reports: {
        open: openReportsCount,
        resolved: resolvedReportsCount,
      },
    };
    lastMetricsCacheTime = now;

    res.status(200).json({
      ...cachedMetricsData,
      fromCache: false,
      cachedAt: new Date(now).toISOString(),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/admin/reports
 * Paginated reports queue with filtering by status, reason, or job.
 */
export async function listAdminReports(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const page = Math.max(1, parseInt((req.query["page"] as string) || "1", 10));
    const limit = Math.min(50, Math.max(1, parseInt((req.query["limit"] as string) || "20", 10)));
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = {};
    if (req.query["status"] && typeof req.query["status"] === "string") {
      filter["status"] = req.query["status"];
    }
    if (req.query["reason"] && typeof req.query["reason"] === "string") {
      filter["reason"] = req.query["reason"];
    }
    if (req.query["jobId"] && typeof req.query["jobId"] === "string") {
      filter["jobId"] = req.query["jobId"];
    }

    const [reports, total] = await Promise.all([
      ReportModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      ReportModel.countDocuments(filter),
    ]);

    res.status(200).json({
      reports: reports.map(serializeAdminReport),
      total,
      page,
      limit,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/admin/reports/:id
 * Detail view of report including target job summary.
 * Audited read.
 */
export async function getAdminReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawId = req.params["id"];
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, "Invalid report ID");
    }

    const report = await ReportModel.findById(id).lean();
    if (!report) {
      throw new AppError(404, "Report not found");
    }

    // Audited sensitive read
    const clientIp = getClientIp(req);
    const userAgent = req.headers["user-agent"] || undefined;
    await AdminAuditLogModel.create({
      actorId: req.user?.id ? new mongoose.Types.ObjectId(req.user.id) : undefined,
      actorEmail: req.user?.email,
      action: "view_report_detail",
      targetType: "report",
      targetId: report._id,
      reasonCode: "REPORT_DETAIL_VIEW",
      ip: clientIp,
      userAgent,
    });

    let job = null;
    if (report.jobId) {
      job = await JobModel.findById(report.jobId).lean();
    }

    res.status(200).json({
      report: serializeAdminReport(report),
      job: job ? serializeAdminJob(job) : null,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/admin/reports/:id/claim
 * Claims a report for review. Prevents concurrency conflicts via version check.
 */
export async function claimAdminReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawId = req.params["id"];
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, "Invalid report ID");
    }

    const adminId = req.user?.id;
    if (!adminId) throw new AppError(401, "Admin authentication required");

    const report = await ReportModel.findById(id);
    if (!report) throw new AppError(404, "Report not found");

    // Conflict check: if claimed by another admin within the last 30 minutes
    if (
      report.claimedBy &&
      String(report.claimedBy) !== adminId &&
      report.claimedAt &&
      Date.now() - new Date(report.claimedAt).getTime() < 30 * 60 * 1000
    ) {
      throw new AppError(
        409,
        "Report is currently claimed by another administrator",
        "CLAIM_CONFLICT"
      );
    }

    report.claimedBy = new mongoose.Types.ObjectId(adminId);
    report.claimedAt = new Date();
    report.version = (report.version ?? 0) + 1;
    await report.save();

    const clientIp = getClientIp(req);
    const userAgent = req.headers["user-agent"] || undefined;
    await AdminAuditLogModel.create({
      actorId: new mongoose.Types.ObjectId(adminId),
      actorEmail: req.user?.email,
      action: "claim_report",
      targetType: "report",
      targetId: report._id,
      reasonCode: "CLAIM_REPORT",
      ip: clientIp,
      userAgent,
    });

    res.status(200).json({
      success: true,
      report: serializeAdminReport(report),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/admin/reports/:id
 * Resolves a report: reviewed, dismissed, actioned with reason code and note.
 * Links resolution to the audit entry.
 */
export async function resolveAdminReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawId = req.params["id"];
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, "Invalid report ID");
    }

    const { action, reasonCode, note } = req.body;
    if (!action || !["reviewed", "dismissed", "actioned"].includes(action)) {
      throw new AppError(400, "Action must be 'reviewed', 'dismissed', or 'actioned'");
    }
    if (!reasonCode || typeof reasonCode !== "string") {
      throw new AppError(400, "Reason code is required to resolve a report");
    }

    const adminId = req.user?.id;
    if (!adminId) throw new AppError(401, "Admin authentication required");

    const report = await ReportModel.findById(id);
    if (!report) throw new AppError(404, "Report not found");

    const clientIp = getClientIp(req);
    const userAgent = req.headers["user-agent"] || undefined;

    // Write audit entry first
    const audit = await AdminAuditLogModel.create({
      actorId: new mongoose.Types.ObjectId(adminId),
      actorEmail: req.user?.email,
      action: "resolve_report",
      targetType: "report",
      targetId: report._id,
      before: { status: report.status },
      after: { status: action },
      reasonCode,
      note: note || undefined,
      ip: clientIp,
      userAgent,
    });

    report.status = action;
    report.resolution = {
      action,
      reasonCode,
      note: note || "",
      by: new mongoose.Types.ObjectId(adminId),
      at: new Date(),
      auditLogId: audit._id,
    };
    await report.save();

    res.status(200).json({
      success: true,
      report: serializeAdminReport(report),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/admin/jobs
 * Filter by moderationStatus and status, paginated.
 */
export async function listAdminJobs(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const page = Math.max(1, parseInt((req.query["page"] as string) || "1", 10));
    const limit = Math.min(50, Math.max(1, parseInt((req.query["limit"] as string) || "20", 10)));
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = {};
    if (req.query["moderationStatus"] && typeof req.query["moderationStatus"] === "string") {
      filter["moderationStatus"] = req.query["moderationStatus"];
    }
    if (req.query["status"] && typeof req.query["status"] === "string") {
      filter["status"] = req.query["status"];
    }

    const [jobs, total] = await Promise.all([
      JobModel.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
      JobModel.countDocuments(filter),
    ]);

    res.status(200).json({
      jobs: jobs.map(serializeAdminJob),
      total,
      page,
      limit,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/admin/jobs/:id
 * Moderate a job: claim, clear, suspend, remove, restore.
 * Validates strictly against the transition table (ADMIN-001 §4.3).
 */
export async function moderateAdminJob(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawId = req.params["id"];
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, "Invalid job ID");
    }

    const { action, reasonCode, note } = req.body;
    if (!action || !["claim", "clear", "suspend", "remove", "restore"].includes(action)) {
      throw new AppError(400, "Invalid moderation action");
    }
    if (!reasonCode || typeof reasonCode !== "string") {
      throw new AppError(400, "Reason code is required for moderation actions");
    }

    const adminId = req.user?.id;
    if (!adminId) throw new AppError(401, "Admin authentication required");

    const job = await JobModel.findById(id);
    if (!job) throw new AppError(404, "Job not found");

    const currentModStatus = job.moderationStatus || "clean";
    const currentStatus = job.status;
    const beforeSnapshot = { status: currentStatus, moderationStatus: currentModStatus };

    // Validate Transition Table (ADMIN-001 §4.3):
    // clean or flagged to under_review: admin claims it.
    // under_review to clean: admin clears it; status restored.
    // under_review or flagged to actioned: admin suspends (status = paused) or removes (status = removed).
    // actioned to under_review or clean: admin restore only.
    let newModStatus = currentModStatus;
    let newStatus = currentStatus;

    if (action === "claim") {
      if (currentModStatus !== "clean" && currentModStatus !== "flagged") {
        throw new AppError(400, `Cannot claim job in '${currentModStatus}' status`, "INVALID_TRANSITION");
      }
      newModStatus = "under_review";
    } else if (action === "clear") {
      if (currentModStatus !== "under_review") {
        throw new AppError(400, `Cannot clear job in '${currentModStatus}' status (must be 'under_review')`, "INVALID_TRANSITION");
      }
      newModStatus = "clean";
      // If job was previously paused, restore it to active
      if (job.moderation?.previousStatus) {
        newStatus = job.moderation.previousStatus as any;
      }
    } else if (action === "suspend") {
      if (currentModStatus !== "under_review" && currentModStatus !== "flagged") {
        throw new AppError(400, `Cannot suspend job in '${currentModStatus}' status`, "INVALID_TRANSITION");
      }
      newModStatus = "actioned";
      newStatus = "paused";
    } else if (action === "remove") {
      if (currentModStatus !== "under_review" && currentModStatus !== "flagged") {
        throw new AppError(400, `Cannot remove job in '${currentModStatus}' status`, "INVALID_TRANSITION");
      }
      newModStatus = "actioned";
      newStatus = "removed";
    } else if (action === "restore") {
      if (currentModStatus !== "actioned" && currentModStatus !== "under_review") {
        throw new AppError(400, `Cannot restore job in '${currentModStatus}' status`, "INVALID_TRANSITION");
      }
      newModStatus = "clean";
      newStatus = "active";
    }

    job.moderationStatus = newModStatus as any;
    job.status = newStatus as any;
    job.moderation = {
      reasonCode,
      note: note || undefined,
      by: new mongoose.Types.ObjectId(adminId),
      at: new Date(),
      previousStatus: currentStatus,
    };
    await job.save();

    const clientIp = getClientIp(req);
    const userAgent = req.headers["user-agent"] || undefined;

    await AdminAuditLogModel.create({
      actorId: new mongoose.Types.ObjectId(adminId),
      actorEmail: req.user?.email,
      action: `moderate_job_${action}` as any,
      targetType: "job",
      targetId: job._id,
      before: beforeSnapshot,
      after: { status: newStatus, moderationStatus: newModStatus },
      reasonCode,
      note: note || undefined,
      ip: clientIp,
      userAgent,
    });

    // Notify job owner if suspended or removed
    if (action === "suspend" || action === "remove") {
      const appealsContact = process.env["APPEALS_CONTACT"] || "appeals@ethye.com";
      await createAndSendNotification({
        userId: String(job.recruiter),
        forRole: "recruiter",
        title: action === "remove" ? "Job Listing Removed" : "Job Listing Suspended",
        message: `Your job "${job.title}" has been ${action === "remove" ? "removed" : "suspended"} by platform moderation. Reason: ${reasonCode}. You may appeal at ${appealsContact}.`,
        type: "system",
        metadata: {
          jobId: String(job._id),
          action,
          reasonCode,
          appealsContact,
        },
      }).catch(() => {});
    }

    res.status(200).json({
      success: true,
      job: serializeAdminJob(job),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/admin/users?query=
 * Minimal lookup by exact email or user ID.
 * Audited read.
 */
export async function listAdminUsers(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = req.query["query"];
    if (!query || typeof query !== "string") {
      throw new AppError(400, "Search query (email or ID) is required");
    }

    const trimmed = query.trim().toLowerCase();
    const filter: Record<string, any> = {};

    if (mongoose.Types.ObjectId.isValid(trimmed)) {
      filter["_id"] = new mongoose.Types.ObjectId(trimmed);
    } else {
      filter["email"] = trimmed;
    }

    const users = await UserModel.find(filter).limit(10).lean();

    // Audited search
    const clientIp = getClientIp(req);
    const userAgent = req.headers["user-agent"] || undefined;
    await AdminAuditLogModel.create({
      actorId: req.user?.id ? new mongoose.Types.ObjectId(req.user.id) : undefined,
      actorEmail: req.user?.email,
      action: "view_user_detail",
      targetType: "user",
      reasonCode: "USER_LOOKUP",
      note: `Searched query: ${trimmed}`,
      ip: clientIp,
      userAgent,
    });

    res.status(200).json({
      users: users.map(serializeAdminUser),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/admin/users/:id
 * Safe user summary: role, status, job count, reports count.
 * Audited read.
 */
export async function getAdminUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawId = req.params["id"];
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, "Invalid user ID");
    }

    const user = await UserModel.findById(id).lean();
    if (!user) throw new AppError(404, "User not found");

    const [jobCount, reportCount] = await Promise.all([
      JobModel.countDocuments({ recruiter: user._id }),
      ReportModel.countDocuments({ targetId: user._id }),
    ]);

    const clientIp = getClientIp(req);
    const userAgent = req.headers["user-agent"] || undefined;
    await AdminAuditLogModel.create({
      actorId: req.user?.id ? new mongoose.Types.ObjectId(req.user.id) : undefined,
      actorEmail: req.user?.email,
      action: "view_user_detail",
      targetType: "user",
      targetId: user._id,
      ip: clientIp,
      userAgent,
    });

    res.status(200).json({
      user: serializeAdminUser(user),
      jobCount,
      reportCount,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/admin/users/:id/suspend
 * Temporary suspension with optional 'until' expiration date.
 * Revokes refresh sessions and closes SSE streams.
 */
export async function suspendAdminUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawId = req.params["id"];
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, "Invalid user ID");
    }

    const adminId = req.user?.id;
    if (!adminId) throw new AppError(401, "Admin authentication required");

    if (id === adminId) {
      throw new AppError(400, "Administrators cannot suspend their own account");
    }

    const { reasonCode, note, until } = req.body;
    if (!reasonCode || typeof reasonCode !== "string") {
      throw new AppError(400, "Reason code is required for suspension");
    }

    const user = await UserModel.findById(id);
    if (!user) throw new AppError(404, "User not found");

    if (user.roles?.includes("admin")) {
      throw new AppError(403, "Cannot suspend another administrator");
    }

    const beforeStatus = user.status;
    user.status = "suspended";
    user.moderation = {
      reasonCode,
      note: note || undefined,
      by: new mongoose.Types.ObjectId(adminId),
      at: new Date(),
      until: until ? new Date(until) : undefined,
    };
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();

    // Revoke web and mobile refresh sessions
    await Promise.all([
      revokeAllUserSessions(user._id, res),
      revokeAllMobileUserSessions(user._id),
    ]);

    // Close open SSE streams
    closeUserStreams(String(user._id));

    // Pause user's active jobs
    await JobModel.updateMany(
      { recruiter: user._id, status: "active" },
      { $set: { status: "paused", moderationStatus: "actioned" } }
    );

    const clientIp = getClientIp(req);
    const userAgent = req.headers["user-agent"] || undefined;
    await AdminAuditLogModel.create({
      actorId: new mongoose.Types.ObjectId(adminId),
      actorEmail: req.user?.email,
      action: "suspend_user",
      targetType: "user",
      targetId: user._id,
      before: { status: beforeStatus },
      after: { status: "suspended" },
      reasonCode,
      note: note || undefined,
      ip: clientIp,
      userAgent,
    });

    res.status(200).json({
      success: true,
      user: serializeAdminUser(user),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/admin/users/:id/ban
 * Full idempotent 8-step ban procedure (ADMIN-001 §5.3):
 * 1. Reject if target is caller or another admin.
 * 2. Set status = banned and moderation record first.
 * 3. Increment tokenVersion; revoke all refresh sessions.
 * 4. Delete push device tokens; close open SSE streams.
 * 5. Pause active jobs and set actioned.
 * 6. Add blocked identity (peppered hash).
 * 7. Write audit log entry.
 * 8. Return completion status for each step.
 */
export async function banAdminUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawId = req.params["id"];
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, "Invalid user ID");
    }

    const adminId = req.user?.id;
    if (!adminId) throw new AppError(401, "Admin authentication required");

    // Step 1: Reject caller or other admin
    if (id === adminId) {
      throw new AppError(400, "Administrators cannot ban their own account");
    }

    const { reasonCode, note } = req.body;
    if (!reasonCode || typeof reasonCode !== "string") {
      throw new AppError(400, "Reason code is required to ban a user");
    }

    const user = await UserModel.findById(id);
    if (!user) throw new AppError(404, "User not found");

    if (user.roles?.includes("admin")) {
      throw new AppError(403, "Cannot ban another administrator");
    }

    const stepsCompleted = {
      statusBanned: false,
      sessionsRevoked: false,
      devicesDeleted: false,
      streamsClosed: false,
      jobsPaused: false,
      identityBlocked: false,
      auditLogged: false,
    };

    // Step 2: Set status = banned and moderation record
    const beforeStatus = user.status;
    user.status = "banned";
    user.moderation = {
      reasonCode,
      note: note || undefined,
      by: new mongoose.Types.ObjectId(adminId),
      at: new Date(),
    };
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();
    stepsCompleted.statusBanned = true;

    // Step 3: Revoke web and mobile refresh sessions
    await Promise.all([
      revokeAllUserSessions(user._id, res),
      revokeAllMobileUserSessions(user._id),
    ]);
    stepsCompleted.sessionsRevoked = true;

    // Step 4: Delete push device tokens and close SSE streams
    await DeviceModel.deleteMany({ userId: user._id });
    stepsCompleted.devicesDeleted = true;

    closeUserStreams(String(user._id));
    stepsCompleted.streamsClosed = true;

    // Step 5: Pause user's active jobs and set actioned
    await JobModel.updateMany(
      { recruiter: user._id, status: { $in: ["active", "paused"] } },
      { $set: { status: "paused", moderationStatus: "actioned" } }
    );
    stepsCompleted.jobsPaused = true;

    // Step 6: Add blocked identity (peppered hash)
    const emailHash = hashIdentityForBlocklist(user.email);
    await BlockedIdentityModel.findOneAndUpdate(
      { emailHash },
      {
        emailHash,
        reasonCode,
        bannedUserId: user._id,
        createdAt: new Date(),
      },
      { upsert: true }
    );
    stepsCompleted.identityBlocked = true;

    // Step 7: Write audit log entry
    const clientIp = getClientIp(req);
    const userAgent = req.headers["user-agent"] || undefined;
    await AdminAuditLogModel.create({
      actorId: new mongoose.Types.ObjectId(adminId),
      actorEmail: req.user?.email,
      action: "ban_user",
      targetType: "user",
      targetId: user._id,
      before: { status: beforeStatus },
      after: { status: "banned" },
      reasonCode,
      note: note || undefined,
      ip: clientIp,
      userAgent,
    });
    stepsCompleted.auditLogged = true;

    // Step 8: Return completed steps
    res.status(200).json({
      success: true,
      steps: stepsCompleted,
      user: serializeAdminUser(user),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/admin/users/:id/unban
 * Lifts suspension or ban, removes blocked identity, writes audit log.
 */
export async function unbanAdminUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawId = req.params["id"];
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, "Invalid user ID");
    }

    const adminId = req.user?.id;
    if (!adminId) throw new AppError(401, "Admin authentication required");

    const { reasonCode, note } = req.body;
    if (!reasonCode || typeof reasonCode !== "string") {
      throw new AppError(400, "Reason code is required to unban a user");
    }

    const user = await UserModel.findById(id);
    if (!user) throw new AppError(404, "User not found");

    const beforeStatus = user.status;
    user.status = "active";
    user.moderation = undefined;
    await user.save();

    // Remove blocked identity
    const emailHash = hashIdentityForBlocklist(user.email);
    await BlockedIdentityModel.deleteOne({ emailHash });

    const clientIp = getClientIp(req);
    const userAgent = req.headers["user-agent"] || undefined;
    await AdminAuditLogModel.create({
      actorId: new mongoose.Types.ObjectId(adminId),
      actorEmail: req.user?.email,
      action: "unban_user",
      targetType: "user",
      targetId: user._id,
      before: { status: beforeStatus },
      after: { status: "active" },
      reasonCode,
      note: note || undefined,
      ip: clientIp,
      userAgent,
    });

    res.status(200).json({
      success: true,
      user: serializeAdminUser(user),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/admin/audit-log
 * Read-only append-only audit trail with filtering and pagination.
 */
export async function listAdminAuditLogs(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const page = Math.max(1, parseInt((req.query["page"] as string) || "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt((req.query["limit"] as string) || "20", 10)));
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = {};
    if (req.query["actorId"] && typeof req.query["actorId"] === "string" && mongoose.Types.ObjectId.isValid(req.query["actorId"])) {
      filter["actorId"] = new mongoose.Types.ObjectId(req.query["actorId"]);
    }
    if (req.query["targetType"] && typeof req.query["targetType"] === "string") {
      filter["targetType"] = req.query["targetType"];
    }
    if (req.query["targetId"] && typeof req.query["targetId"] === "string" && mongoose.Types.ObjectId.isValid(req.query["targetId"])) {
      filter["targetId"] = new mongoose.Types.ObjectId(req.query["targetId"]);
    }
    if (req.query["action"] && typeof req.query["action"] === "string") {
      filter["action"] = req.query["action"];
    }

    const [logs, total] = await Promise.all([
      AdminAuditLogModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      AdminAuditLogModel.countDocuments(filter),
    ]);

    res.status(200).json({
      logs: logs.map(serializeAdminAuditLog),
      total,
      page,
      limit,
    });
  } catch (err) {
    next(err);
  }
}
