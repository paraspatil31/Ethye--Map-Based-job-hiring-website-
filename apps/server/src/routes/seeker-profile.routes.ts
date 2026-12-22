import { Router } from "express";
import {
  getMeSeekerProfile,
  updateMeSeekerProfile,
  getSeekerProfileForEmployer,
  getResumeUploadUrl,
  confirmResume,
  getOwnResumeDownloadUrl,
  deleteOwnResume,
} from "../controllers/seeker-profile.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import {
  createLimiter,
  apiReadLimiter,
  sensitiveWriteLimiter,
} from "../middleware/rate-limit.js";

const router = Router();

const resumeUploadLimiter = createLimiter({
  keyGenerator: (req) => `resume_upload_${req.auth?.userId || req.ip}`,
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10, // max 10 upload token requests per hour
});

// Seeker self profile management
router.get("/me/seeker-profile", apiReadLimiter, requireAuth, getMeSeekerProfile);
router.put("/me/seeker-profile", sensitiveWriteLimiter, requireAuth, updateMeSeekerProfile);

// Seeker résumé management (SEEK-004)
router.post(
  "/me/seeker-profile/resume/upload-url",
  sensitiveWriteLimiter,
  requireAuth,
  resumeUploadLimiter,
  getResumeUploadUrl
);
router.post(
  "/me/seeker-profile/resume/confirm",
  sensitiveWriteLimiter,
  requireAuth,
  confirmResume
);
router.get(
  "/me/seeker-profile/resume/download-url",
  apiReadLimiter,
  requireAuth,
  getOwnResumeDownloadUrl
);
router.delete(
  "/me/seeker-profile/resume",
  sensitiveWriteLimiter,
  requireAuth,
  deleteOwnResume
);

// Employer view for an applicant's profile (privacy preserved per PRIV-001)
router.get("/seeker-profiles/:userId", apiReadLimiter, requireAuth, getSeekerProfileForEmployer);

export default router;
