import { type Request, type Response, type NextFunction } from "express";
import crypto from "node:crypto";
import path from "node:path";
import {
  SeekerProfileModel,
  UserModel,
  ResumeAuditModel,
  computeProfileCompletion,
  type ISeekerProfile,
} from "../models/index.js";
import {
  serializeSeekerProfile,
  serializeSeekerProfileForEmployer,
} from "../utils/serializers.js";
import { AppError } from "../middlewares/error.middleware.js";
import { getStorageService } from "../lib/storage.js";
import {
  validateResumeBuffer,
  scanResume,
  sanitizeFileName,
} from "../lib/resume-validator.js";

function getSuggestions(profile: Partial<ISeekerProfile>): string[] {
  const suggestions: string[] = [];
  if (!profile.headline || profile.headline.trim().length < 3) {
    suggestions.push("Add a headline (e.g. 'Experienced Store Assistant')");
  }
  if (!profile.categories || profile.categories.length === 0) {
    suggestions.push("Select at least 1 job category you are interested in");
  }
  if (!profile.skills || profile.skills.length < 2) {
    suggestions.push("Add 2 or more skills you know");
  }
  if (!profile.availability?.shifts || profile.availability.shifts.length === 0) {
    suggestions.push("Select your preferred shifts (Morning / Evening / Night)");
  }
  if (!profile.expectedPay?.min || profile.expectedPay.min <= 0) {
    suggestions.push("Set your minimum expected pay in ₹");
  }
  if (!profile.languages || profile.languages.length === 0) {
    suggestions.push("Mention languages you speak (e.g. Hindi, English, Marathi)");
  }
  return suggestions;
}

export async function getMeSeekerProfile(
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

    let profile = await SeekerProfileModel.findOne({ userId });

    if (!profile) {
      // Initialize with existing user data if available
      const user = await UserModel.findById(userId).lean();
      profile = await SeekerProfileModel.create({
        userId,
        headline: user?.jobTitle || "",
        skills: user?.skills || [],
        experienceYears: 0,
        education: "none",
        categories: [],
        availability: {
          type: "full-time",
          shifts: ["morning"],
          immediateJoin: true,
        },
        expectedPay: {
          min: 15000,
          period: "month",
          currency: "INR",
        },
        languages: ["Hindi"],
      });
    }

    const suggestions = getSuggestions(profile);
    res.json({ profile: serializeSeekerProfile(profile), suggestions });
  } catch (err) {
    next(err);
  }
}

export async function updateMeSeekerProfile(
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

    const {
      headline,
      bio,
      categories,
      skills,
      experienceYears,
      education,
      availability,
      expectedPay,
      languages,
    } = req.body as Partial<ISeekerProfile>;

    const updateData: Record<string, unknown> = {};
    if (headline !== undefined) updateData.headline = String(headline).trim();
    if (bio !== undefined) updateData.bio = String(bio).trim();
    if (Array.isArray(categories)) updateData.categories = categories.map((c) => String(c).trim()).filter(Boolean);
    if (Array.isArray(skills)) updateData.skills = skills.map((s) => String(s).trim()).filter(Boolean);
    if (typeof experienceYears === "number") updateData.experienceYears = Math.max(0, experienceYears);
    if (education !== undefined) updateData.education = education;
    if (availability && typeof availability === "object") {
      updateData.availability = {
        type: availability.type || "full-time",
        shifts: Array.isArray(availability.shifts) ? availability.shifts : [],
        immediateJoin: Boolean(availability.immediateJoin),
      };
    }
    if (expectedPay && typeof expectedPay === "object") {
      updateData.expectedPay = {
        min: Number(expectedPay.min) || 0,
        max: expectedPay.max ? Number(expectedPay.max) : undefined,
        period: expectedPay.period || "month",
        currency: "INR",
      };
    }
    if (Array.isArray(languages)) updateData.languages = languages.map((l) => String(l).trim()).filter(Boolean);

    // Compute updated completion score (résumé does NOT add bonus, keeps it truly optional)
    updateData.completionPercentage = computeProfileCompletion(updateData as Partial<ISeekerProfile>);

    const profile = await SeekerProfileModel.findOneAndUpdate(
      { userId },
      { $set: updateData },
      { new: true, upsert: true, runValidators: true }
    );

    // Also sync headline / skills to UserModel for cross-feature consistency
    await UserModel.findByIdAndUpdate(userId, {
      $set: {
        ...(updateData.headline ? { jobTitle: updateData.headline } : {}),
        ...(updateData.skills ? { skills: updateData.skills } : {}),
      },
    });

    const suggestions = getSuggestions(profile);
    res.json({
      message: "Seeker profile updated successfully",
      profile: serializeSeekerProfile(profile),
      suggestions,
    });
  } catch (err) {
    next(err);
  }
}

export async function getSeekerProfileForEmployer(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const targetUserId = req.params["userId"];
    if (!targetUserId) {
      next(new AppError(400, "User ID is required"));
      return;
    }

    const profile = await SeekerProfileModel.findOne({ userId: targetUserId })
      .select("-__v")
      .lean();

    if (!profile) {
      next(new AppError(404, "Seeker profile not found"));
      return;
    }

    // PRIV-001 & D2: Ensure no location, address, or internal fileKey fields are returned
    res.json({ profile: serializeSeekerProfileForEmployer(profile) });
  } catch (err) {
    next(err);
  }
}

/* ─────────────────────────────────────────────────────────────
 * Seeker Résumé Management (SEEK-004)
 * ───────────────────────────────────────────────────────────── */

/**
 * 1. Request presigned upload URL for résumé
 */
export async function getResumeUploadUrl(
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

    const body = req.body as {
      fileName?: string;
      fileType?: string;
      mimeType?: string;
      fileSize?: number;
      fileSizeBytes?: number;
    };

    const fileName = body.fileName;
    const fileType = body.fileType || body.mimeType;
    const fileSize = body.fileSize ?? body.fileSizeBytes;

    if (!fileName || !fileType || typeof fileSize !== "number") {
      next(new AppError(400, "fileName, fileType/mimeType, and fileSize/fileSizeBytes are required"));
      return;
    }

    const ext = path.extname(fileName).toLowerCase().replace(/^\./, "");
    if (ext !== "pdf" && ext !== "docx") {
      next(
        new AppError(
          400,
          "Only PDF (.pdf) and Word (.docx) files are supported.",
          "INVALID_FILE_TYPE"
        )
      );
      return;
    }

    const allowedMimeTypes = [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/octet-stream", // Some browsers report octet-stream for docx
    ];
    if (!allowedMimeTypes.includes(fileType)) {
      next(
        new AppError(
          400,
          "Invalid file type. Only PDF and Word (DOCX) are accepted.",
          "INVALID_FILE_TYPE"
        )
      );
      return;
    }

    const maxBytes = 5 * 1024 * 1024;
    if (fileSize <= 0 || fileSize > maxBytes) {
      next(
        new AppError(
          400,
          "File size must be greater than 0 and at most 5 MB.",
          "FILE_TOO_LARGE"
        )
      );
      return;
    }

    const storageKey = `pending/${userId}/${crypto.randomUUID()}.${ext}`;
    const storageService = getStorageService();

    const postData = await storageService.createPresignedPost({
      key: storageKey,
      contentType: fileType === "application/octet-stream" ? (ext === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document") : fileType,
      maxBytes,
      expiresInSeconds: 900,
    });

    res.json({
      uploadUrl: postData.url,
      fields: postData.fields,
      key: storageKey,
      maxBytes,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 2. Confirm résumé upload and validate magic bytes & contents
 */
export async function confirmResume(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const userId = req.auth?.userId;
  if (!userId) {
    next(new AppError(401, "Authorisation required"));
    return;
  }

  const { key, fileName } = req.body as { key?: string; fileName?: string };
  if (!key || !fileName) {
    next(new AppError(400, "key and fileName are required"));
    return;
  }

  // Guard: key MUST belong to this user's pending/ path
  if (!key.startsWith(`pending/${userId}/`)) {
    next(new AppError(403, "Unauthorised storage key access"));
    return;
  }

  const storageService = getStorageService();

  try {
    const head = await storageService.head(key);
    if (!head || head.size <= 0) {
      next(new AppError(400, "Uploaded file not found in storage. Please try uploading again.", "FILE_NOT_FOUND"));
      return;
    }

    if (head.size > 5 * 1024 * 1024) {
      await storageService.delete(key).catch(() => {});
      next(new AppError(400, "Uploaded file exceeds 5 MB size limit.", "FILE_TOO_LARGE"));
      return;
    }

    const ext = path.extname(key).toLowerCase().replace(/^\./, "");
    // Read whole buffer for validation
    const buffer = await storageService.readRange(key, 0, head.size - 1);

    // Validate real file content (magic bytes and internal document structure)
    const validation = validateResumeBuffer(buffer, ext);
    if (!validation.valid) {
      await storageService.delete(key).catch(() => {});
      next(new AppError(400, validation.error || "Invalid résumé document.", "INVALID_RESUME_FORMAT"));
      return;
    }

    // Malware inspection hook
    const scan = await scanResume(buffer);
    if (!scan.clean) {
      await storageService.delete(key).catch(() => {});
      next(new AppError(400, scan.error || "File rejected due to safety policy.", "RESUME_INFECTED"));
      return;
    }

    // Move to permanent resumes/ folder
    const destKey = `resumes/${userId}/${crypto.randomUUID()}.${ext}`;
    await storageService.copy(key, destKey);
    await storageService.delete(key).catch(() => {});

    // Delete previous profile resume if one existed
    const existingProfile = await SeekerProfileModel.findOne({ userId });
    if (existingProfile?.resume?.fileKey) {
      await storageService.delete(existingProfile.resume.fileKey).catch(() => {});
    }

    const safeName = sanitizeFileName(fileName, ext as "pdf" | "docx");

    const profile = await SeekerProfileModel.findOneAndUpdate(
      { userId },
      {
        $set: {
          resume: {
            fileKey: destKey,
            fileName: safeName,
            fileSizeBytes: head.size,
            mimeType: validation.mimeType!,
            uploadedAt: new Date(),
            scanStatus: scan.status,
          },
        },
      },
      { new: true, upsert: true }
    );

    // Audit log
    await ResumeAuditModel.create({
      actorId: userId,
      action: "upload",
      at: new Date(),
      ip: req.ip,
    }).catch(() => {});

    res.json({
      message: "Résumé uploaded and verified successfully",
      profile: serializeSeekerProfile(profile),
    });
  } catch (err) {
    await storageService.delete(key).catch(() => {});
    next(err);
  }
}

/**
 * 3. Generate signed download URL for seeker's own résumé
 */
export async function getOwnResumeDownloadUrl(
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

    const profile = await SeekerProfileModel.findOne({ userId });
    if (!profile?.resume?.fileKey) {
      next(new AppError(404, "No résumé found on profile", "RESUME_NOT_FOUND"));
      return;
    }

    const storageService = getStorageService();
    const downloadUrl = await storageService.createPresignedDownloadUrl({
      key: profile.resume.fileKey,
      downloadFileName: profile.resume.fileName,
      expiresInSeconds: 900,
    });

    // Audit log
    await ResumeAuditModel.create({
      actorId: userId,
      action: "download",
      at: new Date(),
      ip: req.ip,
    }).catch(() => {});

    res.json({
      downloadUrl,
      fileName: profile.resume.fileName,
      fileSizeBytes: profile.resume.fileSizeBytes,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 4. Delete own résumé from profile (submitted copies are unaffected)
 */
export async function deleteOwnResume(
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

    const profile = await SeekerProfileModel.findOne({ userId });
    if (profile?.resume?.fileKey) {
      const storageService = getStorageService();
      await storageService.delete(profile.resume.fileKey).catch(() => {});
      await SeekerProfileModel.updateOne({ userId }, { $unset: { resume: 1 } });

      // Audit log
      await ResumeAuditModel.create({
        actorId: userId,
        action: "delete",
        at: new Date(),
        ip: req.ip,
      }).catch(() => {});
    }

    res.json({ message: "Résumé deleted successfully" });
  } catch (err) {
    next(err);
  }
}
