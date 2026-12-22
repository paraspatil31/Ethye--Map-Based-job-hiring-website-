import { type Request, type Response, type NextFunction } from "express";
import crypto from "node:crypto";
import path from "node:path";
import {
  ApplicationModel,
  JobModel,
  SavedJobModel,
  UserModel,
  SeekerProfileModel,
  ResumeAuditModel,
  type ApplicationStatus,
} from "../models/index.js";
import {
  serializeApplicationForSeeker,
  serializeApplicationForEmployer,
} from "../utils/serializers.js";
import { AppError } from "../middlewares/error.middleware.js";
import { notifyUser, createAndSendNotification } from "../lib/notifications.js";
import { consumeDailyCap, refundDailyCap } from "../lib/daily-cap.js";
import { recordAbuse } from "../lib/abuse-log.js";
import { abuseConfig } from "../config/abuse.js";
import { getStorageService } from "../lib/storage.js";
import { isJobPubliclyVisible } from "../utils/public-job-filter.js";

/* ── Apply to a job ── */
export async function applyToJob(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  let capConsumed = false;
  let capDay = "";
  const seekerId = req.auth?.userId;

  try {
    if (!seekerId) {
      next(new AppError(401, "Authorisation required"));
      return;
    }

    const seekerRoles = req.user?.roles || req.auth?.roles;
    const hasSeekerRole = seekerRoles ? seekerRoles.includes("seeker") : req.auth?.role === "seeker";
    if (!hasSeekerRole) {
      next(new AppError(403, "Access restricted to seekers"));
      return;
    }

    // 1. Email Verification Check
    let isVerified = req.user?.emailVerified ?? req.auth?.emailVerified;
    if (isVerified === undefined) {
      const user = await UserModel.findById(seekerId).select("emailVerified").lean();
      isVerified = user?.emailVerified ?? false;
    }

    if (!isVerified) {
      const { blocked } = recordAbuse(
        "unverified",
        { userId: seekerId, action: "apply" },
        req
      );
      if (blocked && !abuseConfig.rateLimitsDisabled) {
        next(
          new AppError(
            403,
            "Please verify your email before applying for jobs.",
            "EMAIL_NOT_VERIFIED"
          )
        );
        return;
      }
    }

    const jobId = req.params["id"];
    const job = await JobModel.findById(jobId);
    if (!job || !job.isActive || !isJobPubliclyVisible(job)) {
      next(new AppError(404, "Job listing not found or is no longer active"));
      return;
    }

    // Check self-dealing: cannot apply to own job
    if (String(job.recruiter) === String(seekerId)) {
      next(
        new AppError(
          400,
          "You cannot apply to a job you posted.",
          "CANNOT_APPLY_OWN_JOB"
        )
      );
      return;
    }

    // Check for duplicate application
    const existing = await ApplicationModel.findOne({ jobId, seekerId });
    if (existing) {
      next(new AppError(409, "You have already applied to this job"));
      return;
    }

    // 2. Atomic Daily Cap Check
    if (!abuseConfig.rateLimitsDisabled) {
      const capRes = await consumeDailyCap(
        seekerId,
        "apply",
        abuseConfig.caps.seekerApplicationsDaily
      );
      if (!capRes.allowed) {
        next(
          new AppError(
            429,
            `Daily application limit reached (${abuseConfig.caps.seekerApplicationsDaily}/day). Please try again tomorrow.`,
            "DAILY_LIMIT"
          )
        );
        return;
      }
      capConsumed = true;
      capDay = capRes.day;
    }

    const { note, includeResume } = req.body as { note?: string; includeResume?: boolean };

    // Fetch seeker profile snapshot (APP-005 Quick apply)
    const seekerProfile = await SeekerProfileModel.findOne({ userId: seekerId }).lean();
    const userDoc = await UserModel.findById(seekerId)
      .select("fullName email phone jobTitle skills")
      .lean();

    // SEEK-004: Resume Policy Enforcement
    const policy = job.resumePolicy || "none";
    let resumeAttachment: import("../models/application.model.js").IResumeAttachment | undefined;

    if (policy === "required" && (!includeResume || !seekerProfile?.resume?.fileKey)) {
      next(
        new AppError(
          400,
          "This job requires a résumé. Please upload a résumé to your profile before applying.",
          "RESUME_REQUIRED"
        )
      );
      return;
    }

    if (policy === "none" && includeResume) {
      // Ignored or rejected: as per spec, if job doesn't want resumes, do not attach
      // Or we can silently ignore or not attach. Let's not attach.
    } else if (includeResume && seekerProfile?.resume?.fileKey) {
      // Copy seeker's resume to application-scoped storage key
      const storageService = getStorageService();
      const rawExt = path.extname(seekerProfile.resume.fileName).replace(/^\./, "").toLowerCase();
      const ext = rawExt === "pdf" || rawExt === "docx" ? rawExt : "pdf";
      const attachmentUuid = crypto.randomUUID();
      // Pre-generate application id or create temp key and copy
      const tempAppId = new (await import("mongoose")).default.Types.ObjectId();
      const destKey = `applications/${tempAppId.toString()}/${attachmentUuid}.${ext}`;

      try {
        await storageService.copy(seekerProfile.resume.fileKey, destKey);
        resumeAttachment = {
          fileKey: destKey,
          fileName: seekerProfile.resume.fileName,
          fileSizeBytes: seekerProfile.resume.fileSizeBytes,
          mimeType: seekerProfile.resume.mimeType,
          submittedAt: new Date(),
        };
      } catch (copyErr) {
        // Fallback: if copy fails, return error
        next(new AppError(500, "Failed to attach résumé. Please try again."));
        return;
      }
    }

    const profileSnapshot = seekerProfile
      ? {
          headline: seekerProfile.headline || userDoc?.jobTitle || undefined,
          bio: seekerProfile.bio || undefined,
          categories: seekerProfile.categories || [],
          skills: seekerProfile.skills?.length ? seekerProfile.skills : (userDoc?.skills || []),
          experienceYears: seekerProfile.experienceYears ?? 0,
          education: seekerProfile.education || undefined,
          availability: seekerProfile.availability
            ? {
                type: seekerProfile.availability.type,
                shifts: seekerProfile.availability.shifts || [],
                immediateJoin: Boolean(seekerProfile.availability.immediateJoin),
              }
            : { immediateJoin: true },
          expectedPay: seekerProfile.expectedPay
            ? {
                min: seekerProfile.expectedPay.min,
                max: seekerProfile.expectedPay.max,
                period: seekerProfile.expectedPay.period,
                currency: seekerProfile.expectedPay.currency || "INR",
              }
            : undefined,
          languages: seekerProfile.languages || [],
          completionPercentage: seekerProfile.completionPercentage ?? 0,
        }
      : {
          headline: userDoc?.jobTitle || undefined,
          skills: userDoc?.skills || [],
          experienceYears: 0,
          availability: { immediateJoin: true },
          completionPercentage: userDoc?.skills?.length ? 30 : 15,
        };

    const application = await ApplicationModel.create({
      ...(resumeAttachment ? { _id: resumeAttachment.fileKey.split("/")[1] } : {}),
      jobId,
      seekerId,
      forRole: "seeker",
      status: "applied",
      note: note?.trim(),
      profileSnapshot,
      ...(resumeAttachment ? { resumeAttachment } : {}),
      statusHistory: [
        {
          status: "applied",
          at: new Date(),
          by: seekerId,
          note: "Application submitted",
        },
      ],
    });

    if (resumeAttachment) {
      await ResumeAuditModel.create({
        actorId: seekerId,
        action: "attach",
        applicationId: application._id,
        at: new Date(),
        ip: req.ip,
      }).catch(() => {});
    }

    const seekerEmail = req.auth?.email ?? "Candidate";

    // Notify the recruiter via persisted notification & real-time SSE
    await createAndSendNotification({
      userId: String(job.recruiter),
      forRole: "recruiter",
      title: "New Application Received",
      message: `${seekerEmail} applied for "${job.title}"`,
      type: "new_applicant",
      link: "/dashboard/recruiter",
      metadata: {
        jobId: String(job._id),
        jobTitle: job.title,
        applicationId: String(application._id),
        seekerEmail,
        appliedAt: new Date().toISOString(),
      },
    }).catch(() => {
      // Fallback in case of non-blocking persistence error
      notifyUser(String(job.recruiter), "new_application", {
        jobId: String(job._id),
        jobTitle: job.title,
        applicationId: String(application._id),
        seekerEmail,
        appliedAt: new Date().toISOString(),
      });
    });

    // Also persist confirmation notification for seeker
    await createAndSendNotification({
      userId: seekerId,
      forRole: "seeker",
      title: "Application Submitted",
      message: `You successfully applied for "${job.title}" at ${job.company}`,
      type: "application_status",
      link: "/applications",
      metadata: {
        jobId: String(job._id),
        jobTitle: job.title,
        company: job.company,
        applicationId: String(application._id),
      },
    }).catch(() => {});

    res.status(201).json({
      message: "Application submitted successfully",
      application: serializeApplicationForSeeker(application),
    });
  } catch (err) {
    if (capConsumed && seekerId) {
      await refundDailyCap(seekerId, "apply", capDay);
    }
    next(err);
  }
}

/* ── Seeker: Get my applications ── */
export async function getMyApplications(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const seekerId = req.auth?.userId;
    if (!seekerId) {
      next(new AppError(401, "Authorisation required"));
      return;
    }

    const applications = await ApplicationModel.find({ seekerId })
      .populate({
        path: "jobId",
        select: "title company location category type salary isActive",
      })
      .sort({ createdAt: -1 })
      .lean();

    const serialized = applications.map((app) => serializeApplicationForSeeker(app));
    res.json({ applications: serialized, total: serialized.length });
  } catch (err) {
    next(err);
  }
}

/* ── Seeker: Withdraw an application ── */
export async function withdrawApplication(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const seekerId = req.auth?.userId;
    const applicationId = req.params["id"];

    const application = await ApplicationModel.findOne({
      _id: applicationId,
      seekerId,
    });

    if (!application) {
      next(new AppError(404, "Application not found"));
      return;
    }

    if (application.status === "withdrawn") {
      res.json({ message: "Application already withdrawn", application: serializeApplicationForSeeker(application) });
      return;
    }

    application.status = "withdrawn";
    application.statusHistory.push({
      status: "withdrawn",
      at: new Date(),
      by: seekerId as unknown as import("mongoose").Types.ObjectId,
      note: "Withdrawn by seeker",
    });

    // If application has an attached resume copy, clean it up from storage per data minimization
    if (application.resumeAttachment?.fileKey) {
      const storageService = getStorageService();
      await storageService.delete(application.resumeAttachment.fileKey).catch(() => {});
      application.resumeAttachment = undefined;
    }

    await application.save();

    res.json({ message: "Application withdrawn successfully", application: serializeApplicationForSeeker(application) });
  } catch (err) {
    next(err);
  }
}

/* ── Recruiter: View applicants for a specific job ── */
export async function getJobApplicants(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const recruiterId = req.auth?.userId;
    const jobId = req.params["id"];

    const job = await JobModel.findById(jobId);
    if (!job) {
      next(new AppError(404, "Job listing not found"));
      return;
    }

    // Verify ownership
    if (String(job.recruiter) !== recruiterId) {
      next(new AppError(403, "Access restricted to job listing owner"));
      return;
    }

    const applications = await ApplicationModel.find({ jobId })
      .populate({
        path: "seekerId",
        select: "fullName email phone companyName jobTitle skills createdAt",
      })
      .sort({ createdAt: -1 })
      .lean();

    const serializedApplicants = applications.map((app) => serializeApplicationForEmployer(app));

    res.json({ applicants: serializedApplicants, total: applications.length });
  } catch (err) {
    next(err);
  }
}

/* ── Recruiter: Download application résumé ── */
export async function getApplicationResumeDownloadUrl(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const recruiterId = req.auth?.userId;
    const applicationId = req.params["id"];

    if (!recruiterId) {
      next(new AppError(401, "Authorisation required"));
      return;
    }

    const application = await ApplicationModel.findById(applicationId).populate<{
      jobId: import("../models/job.model.js").IJob;
    }>("jobId");

    // Return 404 to avoid leaking existence if application doesn't exist,
    // recruiter is not the owner, application is withdrawn, or no resume attached
    if (
      !application ||
      String(application.jobId?.recruiter) !== recruiterId ||
      application.status === "withdrawn" ||
      !application.resumeAttachment?.fileKey
    ) {
      next(new AppError(404, "Application résumé not found", "RESUME_NOT_FOUND"));
      return;
    }

    const storageService = getStorageService();
    const downloadUrl = await storageService.createPresignedDownloadUrl({
      key: application.resumeAttachment.fileKey,
      downloadFileName: application.resumeAttachment.fileName,
      expiresInSeconds: 900, // 15 minutes
    });

    // Audit log
    await ResumeAuditModel.create({
      actorId: recruiterId,
      action: "download",
      applicationId: application._id,
      at: new Date(),
      ip: req.ip,
    }).catch(() => {});

    res.json({
      downloadUrl,
      fileName: application.resumeAttachment.fileName,
      fileSizeBytes: application.resumeAttachment.fileSizeBytes,
    });
  } catch (err) {
    next(err);
  }
}

/* ── Recruiter: Update applicant status ── */
export async function updateApplicationStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const recruiterId = req.auth?.userId;
    const applicationId = req.params["id"];
    const { status, note } = req.body as {
      status?: ApplicationStatus;
      note?: string;
    };

    const validStatuses: ApplicationStatus[] = [
      "applied",
      "reviewing",
      "interview",
      "offer",
      "rejected",
      "withdrawn",
    ];

    if (!status || !validStatuses.includes(status)) {
      next(
        new AppError(
          400,
          `Invalid status. Valid values are: ${validStatuses.join(", ")}`
        )
      );
      return;
    }

    const application = await ApplicationModel.findById(applicationId).populate<{
      jobId: import("../models/job.model.js").IJob;
    }>("jobId");

    if (!application || !application.jobId) {
      next(new AppError(404, "Application not found"));
      return;
    }

    if (String(application.jobId.recruiter) !== recruiterId) {
      next(new AppError(403, "Access restricted to job listing owner"));
      return;
    }

    application.status = status;
    application.statusHistory.push({
      status,
      at: new Date(),
      by: recruiterId as unknown as import("mongoose").Types.ObjectId,
      note: note?.trim(),
    });

    await application.save();

    // Notify seeker via persisted notification & real-time SSE
    await createAndSendNotification({
      userId: String(application.seekerId),
      forRole: "seeker",
      title: "Application Status Updated",
      message: `Your application for "${application.jobId.title}" at ${application.jobId.company} was updated to ${status}.`,
      type: "application_status",
      link: "/applications",
      metadata: {
        applicationId: String(application._id),
        jobTitle: application.jobId.title,
        company: application.jobId.company,
        newStatus: status,
        updatedAt: new Date().toISOString(),
      },
    }).catch(() => {
      notifyUser(String(application.seekerId), "status_change", {
        applicationId: String(application._id),
        jobTitle: application.jobId.title,
        company: application.jobId.company,
        newStatus: status,
        updatedAt: new Date().toISOString(),
      });
    });

    res.json({
      message: "Status updated successfully",
      application: serializeApplicationForEmployer(application),
    });
  } catch (err) {
    next(err);
  }
}

/* ── Saved Jobs ── */
export async function getSavedJobs(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.auth?.userId;
    if (!userId) {
      next(new AppError(401, "Authorisation required"));
      return;
    }

    const saved = await SavedJobModel.find({ userId })
      .populate({
        path: "jobId",
        select: "title company location category type salary skills isActive createdAt",
      })
      .sort({ createdAt: -1 })
      .lean();

    res.json({ savedJobs: saved, total: saved.length });
  } catch (err) {
    next(err);
  }
}

export async function saveJob(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.auth?.userId;
    const jobId = req.params["id"];

    if (!userId) {
      next(new AppError(401, "Authorisation required"));
      return;
    }

    const roles = req.user?.roles || req.auth?.roles;
    const hasSeekerRole = roles ? roles.includes("seeker") : req.auth?.role === "seeker";
    if (!hasSeekerRole) {
      next(new AppError(403, "Access restricted to seekers"));
      return;
    }

    const job = await JobModel.findById(jobId);
    if (!job) {
      next(new AppError(404, "Job not found"));
      return;
    }

    const existing = await SavedJobModel.findOne({ userId, jobId });
    if (existing) {
      res.json({ message: "Job is already saved", saved: existing });
      return;
    }

    const saved = await SavedJobModel.create({ userId, jobId });
    res.status(201).json({ message: "Job saved successfully", saved });
  } catch (err) {
    next(err);
  }
}

export async function unsaveJob(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.auth?.userId;
    const jobId = req.params["id"];

    if (!userId) {
      next(new AppError(401, "Authorisation required"));
      return;
    }

    await SavedJobModel.findOneAndDelete({ userId, jobId });
    res.json({ message: "Job removed from saved list" });
  } catch (err) {
    next(err);
  }
}
