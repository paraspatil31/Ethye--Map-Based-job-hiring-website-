import { Router, type IRouter } from "express";
import healthRouter from "./health.routes.js";
import authRouter from "./auth.routes.js";
import meRouter from "./me.routes.js";
import jobRouter from "./job.routes.js";
import userRouter from "./user.routes.js";
import notificationsRouter from "./notifications.routes.js";
import applicationRouter from "./application.routes.js";
import geoRouter from "./geo.routes.js";
import seekerProfileRouter from "./seeker-profile.routes.js";
import businessRouter from "./business.routes.js";
import jobAlertRouter from "./job-alert.routes.js";
import storageRouter from "./storage.routes.js";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(meRouter);
router.use(jobRouter);
router.use(userRouter);
router.use(notificationsRouter);
router.use(applicationRouter);
router.use(geoRouter);
router.use(seekerProfileRouter);
router.use(businessRouter);
router.use(jobAlertRouter);
router.use("/storage", storageRouter);

if (process.env["NODE_ENV"] !== "production" && process.env["E2E_MODE"] !== "true") {
  router.post("/dev/seed", async (_req, res, next) => {
    try {
      const { seedDatabase } = await import("../scripts/seed.js");
      const result = await seedDatabase();
      res.json({ success: true, ...result });
    } catch (err) {
      next(err);
    }
  });
}

// Test-only hooks (guaranteed disabled in production)
if (process.env["E2E_MODE"] === "true" && process.env["NODE_ENV"] !== "production") {
  router.get("/test/outbox", async (_req, res) => {
    const { getTestOutbox } = await import("../lib/email.js");
    res.json({ outbox: getTestOutbox() });
  });

  router.post("/test/reset-outbox", async (_req, res) => {
    const { clearTestOutbox } = await import("../lib/email.js");
    clearTestOutbox();
    res.json({ success: true });
  });
}

export default router;
