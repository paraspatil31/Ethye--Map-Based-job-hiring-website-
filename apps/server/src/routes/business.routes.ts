import { Router } from "express";
import {
  getMyBusiness,
  createOrUpdateMyBusiness,
  getBusinessById,
  requestVerification,
  getMapBusinesses,
  searchBusinesses,
  recordBusinessEvent,
  getMyBusinessCounters,
  getBusinessQr,
} from "../controllers/business.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import {
  createLimiter,
  getClientIp,
  apiReadLimiter,
  sensitiveWriteLimiter,
} from "../middleware/rate-limit.js";

const eventLimiter = createLimiter({
  windowMs: 60_000,
  max: 30,
  keyGenerator: (req) => `biz-evt:${getClientIp(req)}`,
});

const publicMapSearchLimiter = createLimiter({
  windowMs: 60_000,
  max: 120,
  keyGenerator: (req) => `biz-pub:${getClientIp(req)}`,
});

const router = Router();

// Authenticated employer business management
router.get("/me/business", apiReadLimiter, requireAuth, getMyBusiness);
router.put("/me/business", sensitiveWriteLimiter, requireAuth, createOrUpdateMyBusiness);
router.post("/me/business/verify", sensitiveWriteLimiter, requireAuth, requestVerification);
router.get("/me/business/counters", apiReadLimiter, requireAuth, getMyBusinessCounters);

// Public business map & search (must precede /businesses/:id)
router.get("/map/businesses", publicMapSearchLimiter, getMapBusinesses);
router.get("/businesses/search", publicMapSearchLimiter, searchBusinesses);

// Public business profile view, QR, & totals-only event counter
router.get("/businesses/:id", getBusinessById);
router.get("/businesses/:id/qr", getBusinessQr);
router.post("/businesses/:id/events", eventLimiter, recordBusinessEvent);

export default router;
