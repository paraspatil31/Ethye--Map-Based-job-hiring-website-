import { type Request, type Response, type NextFunction } from "express";
import mongoose from "mongoose";
import { ReportModel, JobModel, REPORT_REASONS, type ReportReason } from "../models/index.js";
import { AppError } from "../middlewares/error.middleware.js";
import { getClientIp } from "../middleware/rate-limit.js";
import { detectScamContent } from "../utils/scam-detector.js";

/**
 * POST /api/jobs/:id/report
 * Allows users to report a suspicious or fraudulent job listing.
 */
export async function reportJob(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawId = req.params["id"];
    const jobId = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!jobId || !mongoose.Types.ObjectId.isValid(jobId)) {
      next(new AppError(400, "Valid job ID is required"));
      return;
    }

    const { reason, details } = req.body as {
      reason?: ReportReason;
      details?: string;
    };

    if (!reason || !REPORT_REASONS.includes(reason)) {
      next(
        new AppError(
          400,
          `Invalid report reason. Must be one of: ${REPORT_REASONS.join(", ")}`
        )
      );
      return;
    }

    const job = await JobModel.findById(jobId);
    if (!job) {
      next(new AppError(404, "Job listing not found"));
      return;
    }

    const reporterId = req.user?.id || req.auth?.userId;
    const ipAddress = getClientIp(req);
    const userAgent = req.headers["user-agent"] || "";

    // Deduplication check: check if already reported by this user or this IP within last 24h
    const existingQuery: Record<string, unknown> = {
      jobId: new mongoose.Types.ObjectId(jobId),
      targetType: "job",
    };
    if (reporterId) {
      existingQuery["reporterId"] = new mongoose.Types.ObjectId(reporterId);
    } else if (ipAddress) {
      existingQuery["ipAddress"] = ipAddress;
      existingQuery["createdAt"] = { $gt: new Date(Date.now() - 24 * 60 * 60 * 1000) };
    }

    const alreadyReported = await ReportModel.findOne(existingQuery);
    if (alreadyReported) {
      next(new AppError(409, "You have already reported this job listing"));
      return;
    }

    // Create report
    const report = await ReportModel.create({
      reporterId: reporterId ? new mongoose.Types.ObjectId(reporterId) : undefined,
      targetType: "job",
      targetId: job._id,
      jobId: job._id,
      reason,
      details: details?.trim().slice(0, 1000),
      ipAddress,
      userAgent,
      status: "pending",
    });

    // Check scam heuristics on details or job description
    const scamCheck = detectScamContent(`${job.title} ${job.description} ${details || ""}`);

    // Update job reportCount and moderationStatus
    const newReportCount = (job.reportCount || 0) + 1;
    job.reportCount = newReportCount;

    // Auto-flagging rules:
    // 1. Asking for money / registration fee is immediately flagged
    // 2. 3 or more reports flags the job
    // 3. High severity scam keyword match
    if (
      reason === "asking_for_money" ||
      newReportCount >= 3 ||
      scamCheck.severity === "high"
    ) {
      job.moderationStatus = "flagged";
      job.moderationReason =
        reason === "asking_for_money"
          ? "Reported for demanding money / fee"
          : scamCheck.severity === "high"
          ? "Flagged by scam keyword detector"
          : "Accumulated multiple seeker reports";
    }

    await job.save();

    res.status(201).json({
      success: true,
      message: "Thank you for reporting. Our moderation team will investigate this listing.",
      reportId: String(report._id),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/moderation/reports
 * Moderation queue: retrieves reports with filtering and pagination.
 */
export async function getReports(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawStatus = req.query["status"];
    const rawPage = req.query["page"];
    const rawLimit = req.query["limit"];
    const status = typeof rawStatus === "string" ? rawStatus : "pending";
    const page = typeof rawPage === "string" ? rawPage : "1";
    const limit = typeof rawLimit === "string" ? rawLimit : "20";

    const ALLOWED_STATUSES = new Set(["pending", "reviewing", "resolved", "dismissed"]);
    const filter: Record<string, unknown> = {};
    if (status && status !== "all") {
      if (!ALLOWED_STATUSES.has(status)) {
        next(new AppError(400, "Invalid report status filter"));
        return;
      }
      filter["status"] = status;
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const [reports, total] = await Promise.all([
      ReportModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .populate("jobId", "title company location status moderationStatus reportCount")
        .populate("reporterId", "fullName email")
        .lean(),
      ReportModel.countDocuments(filter),
    ]);

    res.json({
      reports: reports.map((r: any) => ({
        id: String(r._id),
        targetType: r.targetType,
        targetId: String(r.targetId),
        job: r.jobId
          ? {
              id: String(r.jobId._id),
              title: r.jobId.title,
              company: r.jobId.company,
              location: r.jobId.location,
              status: r.jobId.status,
              moderationStatus: r.jobId.moderationStatus,
              reportCount: r.jobId.reportCount,
            }
          : null,
        reporter: r.reporterId
          ? {
              id: String(r.reporterId._id),
              fullName: r.reporterId.fullName,
              email: r.reporterId.email,
            }
          : null,
        reason: r.reason,
        details: r.details,
        status: r.status,
        adminNotes: r.adminNotes,
        createdAt: r.createdAt,
      })),
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/moderation/reports/:id
 * Resolves or dismisses a report.
 */
export async function updateReportStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawReportId = req.params["id"];
    const reportId = Array.isArray(rawReportId) ? rawReportId[0] : rawReportId;
    if (!reportId || !mongoose.Types.ObjectId.isValid(reportId)) {
      next(new AppError(400, "Valid report ID is required"));
      return;
    }

    const { status, adminNotes } = req.body as {
      status?: "pending" | "reviewed" | "dismissed" | "actioned";
      adminNotes?: string;
    };

    if (!status || !["pending", "reviewed", "dismissed", "actioned"].includes(status)) {
      next(new AppError(400, "Invalid status. Must be pending, reviewed, dismissed, or actioned"));
      return;
    }

    const reviewerId = req.user?.id || req.auth?.userId;

    const report = await ReportModel.findByIdAndUpdate(
      reportId,
      {
        $set: {
          status,
          adminNotes: adminNotes?.trim(),
          reviewedBy: reviewerId ? new mongoose.Types.ObjectId(reviewerId) : undefined,
          reviewedAt: new Date(),
        },
      },
      { new: true }
    );

    if (!report) {
      next(new AppError(404, "Report not found"));
      return;
    }

    res.json({
      success: true,
      report: {
        id: String(report._id),
        status: report.status,
        adminNotes: report.adminNotes,
        reviewedAt: report.reviewedAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/moderation/jobs/:id/status
 * Moderation action on a job listing (e.g. pause or remove fake/scam job).
 */
export async function moderateJob(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawJobId = req.params["id"];
    const jobId = Array.isArray(rawJobId) ? rawJobId[0] : rawJobId;
    if (!jobId || !mongoose.Types.ObjectId.isValid(jobId)) {
      next(new AppError(400, "Valid job ID is required"));
      return;
    }

    const { status, moderationStatus, moderationReason } = req.body as {
      status?: "active" | "paused" | "removed";
      moderationStatus?: "clean" | "flagged" | "under_review" | "actioned";
      moderationReason?: string;
    };

    const update: Record<string, unknown> = {};
    if (status) update["status"] = status;
    if (moderationStatus) update["moderationStatus"] = moderationStatus;
    if (moderationReason) update["moderationReason"] = moderationReason;

    const job = await JobModel.findByIdAndUpdate(
      jobId,
      { $set: update },
      { new: true }
    );

    if (!job) {
      next(new AppError(404, "Job not found"));
      return;
    }

    res.json({
      success: true,
      job: {
        id: String(job._id),
        title: job.title,
        company: job.company,
        status: job.status,
        moderationStatus: job.moderationStatus,
        moderationReason: job.moderationReason,
      },
    });
  } catch (err) {
    next(err);
  }
}
