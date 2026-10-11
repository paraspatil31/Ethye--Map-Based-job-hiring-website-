import { Router } from "express";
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

const router = Router();

/* Applications */
router.post("/jobs/:id/apply", requireAuth, applyToJob);
router.get("/me/applications", requireAuth, getMyApplications);
router.post("/applications/:id/withdraw", requireAuth, withdrawApplication);

/* Recruiter Applicants Pipeline */
router.get("/jobs/:id/applications", requireAuth, getJobApplicants);
router.patch("/applications/:id/status", requireAuth, updateApplicationStatus);
router.get("/applications/:id/resume/download-url", requireAuth, getApplicationResumeDownloadUrl);

/* Saved Jobs */
router.get("/me/saved-jobs", requireAuth, getSavedJobs);
router.post("/jobs/:id/save", requireAuth, saveJob);
router.delete("/jobs/:id/save", requireAuth, unsaveJob);

export default router;
