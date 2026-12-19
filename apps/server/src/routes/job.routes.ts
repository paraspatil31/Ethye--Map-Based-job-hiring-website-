import { Router } from "express";
import {
  listJobs,
  nearbyJobs,
  getJob,
  createJob,
  updateJob,
  deleteJob,
  getMyJobs,
} from "../controllers/job.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import {
  createLimiter,
  getClientIp,
  apiReadLimiter,
  sensitiveWriteLimiter,
} from "../middleware/rate-limit.js";

const publicJobsLimiter = createLimiter({
  windowMs: 60_000,
  max: 120,
  keyGenerator: (req) => `jobs-pub:${getClientIp(req)}`,
});

const router = Router();

router.get("/jobs/nearby", publicJobsLimiter, nearbyJobs);
router.get("/jobs/mine", apiReadLimiter, requireAuth, getMyJobs);
router.get("/jobs", publicJobsLimiter, listJobs);
router.get("/jobs/:id", publicJobsLimiter, getJob);
router.post("/jobs", sensitiveWriteLimiter, requireAuth, createJob);
router.put("/jobs/:id", sensitiveWriteLimiter, requireAuth, updateJob);
router.patch("/jobs/:id", sensitiveWriteLimiter, requireAuth, updateJob);
router.delete("/jobs/:id", sensitiveWriteLimiter, requireAuth, deleteJob);

export default router;
