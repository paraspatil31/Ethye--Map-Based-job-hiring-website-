import { Router, type IRouter } from "express";
import {
  getMyAlerts,
  createAlert,
  updateAlert,
  deleteAlert,
} from "../controllers/job-alert.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { createLimiter, type IRateLimitStore } from "../middleware/rate-limit.js";

export function createJobAlertRouter(options: { store?: IRateLimitStore } = {}): IRouter {
  const router: IRouter = Router();

  const alertLimiter = createLimiter({
    keyGenerator: (req) => `job_alerts_${req.auth?.userId || req.ip}`,
    windowMs: 15 * 60 * 1000,
    max: 60,
    store: options.store,
  });

  router.get("/me/job-alerts", requireAuth, alertLimiter, getMyAlerts);
  router.post("/me/job-alerts", requireAuth, alertLimiter, createAlert);
  router.patch("/me/job-alerts/:id", requireAuth, alertLimiter, updateAlert);
  router.delete("/me/job-alerts/:id", requireAuth, alertLimiter, deleteAlert);

  return router;
}

export default createJobAlertRouter();
