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
import offerRouter from "./offer.routes.js";
import mediaRouter from "./media.routes.js";
import campaignRouter from "./campaign.routes.js";
import brandRouter from "./brand.routes.js";
import crossCityRouter from "./cross-city.routes.js";
import jobAlertRouter from "./job-alert.routes.js";
import storageRouter from "./storage.routes.js";
import mobileAuthRouter from "./mobile-auth.routes.js";
import deviceRouter from "./device.routes.js";
import appConfigRouter from "./app-config.routes.js";
import reportRouter from "./report.routes.js";
import adminRouter from "./admin.routes.js";
import docsRouter from "./docs.routes.js";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(mobileAuthRouter);
router.use(meRouter);
router.use(deviceRouter);
router.use(crossCityRouter);
router.use(jobRouter);
router.use(userRouter);
router.use(notificationsRouter);
router.use(applicationRouter);
router.use(geoRouter);
router.use(seekerProfileRouter);
router.use(businessRouter);
router.use(offerRouter);
router.use(mediaRouter);
router.use(campaignRouter);
router.use(brandRouter);
router.use(jobAlertRouter);
router.use(appConfigRouter);
router.use(reportRouter);
router.use("/admin", adminRouter);
router.use("/storage", storageRouter);
router.use("/docs", docsRouter);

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
