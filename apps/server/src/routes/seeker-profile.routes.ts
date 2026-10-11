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
import { createLimiter } from "../middleware/rate-limit.js";

const router = Router();

const resumeUploadLimiter = createLimiter({
  keyGenerator: (req) => `resume_upload_${req.auth?.userId || req.ip}`,
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10, // max 10 upload token requests per hour
});

// Seeker self profile management
router.get("/me/seeker-profile", requireAuth, getMeSeekerProfile);
router.put("/me/seeker-profile", requireAuth, updateMeSeekerProfile);

// Seeker résumé management (SEEK-004)
router.post(
  "/me/seeker-profile/resume/upload-url",
  requireAuth,
  resumeUploadLimiter,
  getResumeUploadUrl
);
router.post(
  "/me/seeker-profile/resume/confirm",
  requireAuth,
  confirmResume
);
router.get(
  "/me/seeker-profile/resume/download-url",
  requireAuth,
  getOwnResumeDownloadUrl
);
router.delete(
  "/me/seeker-profile/resume",
  requireAuth,
  deleteOwnResume
);

// Employer view for an applicant's profile (privacy preserved per PRIV-001)
router.get("/seeker-profiles/:userId", requireAuth, getSeekerProfileForEmployer);

export default router;
