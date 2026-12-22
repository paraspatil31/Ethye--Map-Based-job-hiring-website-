import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import {
  applyToJob,
  getMyApplications,
  withdrawApplication,
  getJobApplicants,
  updateApplicationStatus,
  getApplicationResumeDownloadUrl,
  getSavedJobs,
  saveJob,
  unsaveJob,
} from "../controllers/application.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { createIpLimiter } from "../middleware/rate-limit.js";
import { abuseConfig } from "../config/abuse.js";

const applicationBaseLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => abuseConfig.rateLimitsDisabled,
});
const applicationWriteLimiter = createIpLimiter("app:write", 60, 15 * 60 * 1000);
const applicationReadLimiter = createIpLimiter("app:read", 180, 15 * 60 * 1000);

const router = Router();
router.use(applicationBaseLimiter);

/* Applications */
router.post("/jobs/:id/apply", applicationWriteLimiter, requireAuth, applyToJob);
router.get("/me/applications", applicationReadLimiter, requireAuth, getMyApplications);
router.post("/applications/:id/withdraw", applicationWriteLimiter, requireAuth, withdrawApplication);

/* Recruiter Applicants Pipeline */
router.get("/jobs/:id/applications", applicationReadLimiter, requireAuth, getJobApplicants);
router.patch("/applications/:id/status", applicationWriteLimiter, requireAuth, updateApplicationStatus);
router.get("/applications/:id/resume/download-url", applicationReadLimiter, requireAuth, getApplicationResumeDownloadUrl);

/* Saved Jobs */
router.get("/me/saved-jobs", applicationReadLimiter, requireAuth, getSavedJobs);
router.post("/jobs/:id/save", applicationWriteLimiter, requireAuth, saveJob);
router.delete("/jobs/:id/save", applicationWriteLimiter, requireAuth, unsaveJob);

export default router;
