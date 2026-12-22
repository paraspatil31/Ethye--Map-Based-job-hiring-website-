import { Router, type IRouter } from "express";
import {
  reportJob,
  getReports,
  updateReportStatus,
  moderateJob,
} from "../controllers/report.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import {
  createLimiter,
  apiReadLimiter,
  sensitiveWriteLimiter,
  type IRateLimitStore,
} from "../middleware/rate-limit.js";

export function createReportRouter(options: { store?: IRateLimitStore } = {}): IRouter {
  const router: IRouter = Router();

  const reportLimiter = createLimiter({
    keyGenerator: (req) => `report_${req.auth?.userId || req.ip}`,
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 10, // max 10 reports per hour
    store: options.store,
  });

  // Public/user report submission
  router.post("/jobs/:id/report", reportLimiter, reportJob);

  // Moderation queue management (authenticated)
  router.get("/moderation/reports", apiReadLimiter, requireAuth, getReports);
  router.patch("/moderation/reports/:id", sensitiveWriteLimiter, requireAuth, updateReportStatus);
  router.patch("/moderation/jobs/:id/status", sensitiveWriteLimiter, requireAuth, moderateJob);

  return router;
}

export default createReportRouter();
