import { Router, type Request, type Response, type NextFunction } from "express";
import cookieParser from "cookie-parser";
import {
  requireAuth,
  requireAdmin,
  requireRecentReauth,
} from "../middlewares/auth.middleware.js";
import { AppError } from "../middlewares/error.middleware.js";
import { requireTrustedOriginForCookieAuth } from "../middlewares/csrf.middleware.js";
import { createLimiter, getClientIp } from "../middleware/rate-limit.js";
import {
  listAdminCampaigns,
  recordAdminCampaignPayment,
} from "../controllers/campaign.controller.js";
import {
  adminLogin,
  adminVerifyTotp,
  adminRefresh,
  adminLogout,
  adminReauth,
  adminGetMe,
} from "../controllers/admin-auth.controller.js";
import {
  getAdminMetrics,
  listAdminReports,
  getAdminReport,
  claimAdminReport,
  resolveAdminReport,
  listAdminJobs,
  moderateAdminJob,
  listAdminUsers,
  getAdminUser,
  suspendAdminUser,
  banAdminUser,
  unbanAdminUser,
  listAdminAuditLogs,
} from "../controllers/admin.controller.js";
import {
  listAdminOffers,
  moderateAdminOffer,
  listAdminBusinesses,
  moderateAdminBusiness,
} from "../controllers/admin-biz-moderation.controller.js";

const router: Router = Router();

/**
 * Production gate middleware (ADMIN-001 §3):
 * Admin routes refuse to start/operate in production unless ADMIN_ENABLED=true.
 */
function adminProductionGate(
  _req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (
    process.env.NODE_ENV === "production" &&
    process.env["ADMIN_ENABLED"] !== "true"
  ) {
    next(
      new AppError(
        503,
        "Admin backoffice is disabled in this environment.",
        "ADMIN_DISABLED"
      )
    );
    return;
  }
  next();
}

/**
 * Optional IP allowlist check (ADMIN-001 §3 & §5.1)
 */
function adminIpAllowlist(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const allowlistStr = process.env["ADMIN_IP_ALLOWLIST"];
  if (allowlistStr && allowlistStr.trim().length > 0) {
    const allowedIps = allowlistStr
      .split(",")
      .map((ip) => ip.trim())
      .filter(Boolean);
    const clientIp = getClientIp(req);
    if (!allowedIps.includes(clientIp)) {
      next(
        new AppError(
          403,
          "Administrative access is forbidden from this IP address.",
          "IP_NOT_ALLOWED"
        )
      );
      return;
    }
  }
  next();
}

// Stricter rate limits for admin authentication
const adminAuthLimiter = createLimiter({
  keyGenerator: (req) => `admin_auth:${getClientIp(req)}`,
  windowMs: 15 * 60 * 1000,
  max: 30,
});

// Stricter rate limits for admin backoffice actions
const adminApiLimiter = createLimiter({
  keyGenerator: (req) => `admin_api:${req.user?.id || getClientIp(req)}`,
  windowMs: 60 * 1000,
  max: 120,
});

// Apply production gate, cookie parsing, IP allow-list, and CSRF origin guard to all /api/admin routes
router.use(adminProductionGate);
router.use(cookieParser());
router.use(adminIpAllowlist);
router.use((req, res, next) => {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    return requireTrustedOriginForCookieAuth(req, res, next);
  }
  next();
});

// --- Admin Authentication Routes ---
router.post("/auth/login", adminAuthLimiter, adminLogin);
router.post("/auth/verify-totp", adminAuthLimiter, adminVerifyTotp);
router.post("/auth/refresh", adminAuthLimiter, adminRefresh);
router.post("/auth/logout", adminAuthLimiter, adminLogout);

// --- Protected Admin Routes ---
// Router-level protection: requireAuth + requireAdmin
router.use(requireAuth);
router.use(requireAdmin);
router.use(adminApiLimiter);

router.get("/auth/me", adminGetMe);
router.post("/auth/reauth", adminReauth);

// Dashboard metrics
router.get("/metrics", getAdminMetrics);

// Reports Queue
router.get("/reports", listAdminReports);
router.get("/reports/:id", getAdminReport);
router.post("/reports/:id/claim", claimAdminReport);
router.patch("/reports/:id", resolveAdminReport);

// Job Moderation
router.get("/jobs", listAdminJobs);
router.patch("/jobs/:id", (req, res, next) => {
  // If destructive action (suspend, remove, restore), require recent reauth
  const action = req.body?.action;
  if (["suspend", "remove", "restore"].includes(action)) {
    return requireRecentReauth(req, res, (err) => {
      if (err) return next(err);
      return moderateAdminJob(req, res, next);
    });
  }
  return moderateAdminJob(req, res, next);
});

// User Moderation
router.get("/users", listAdminUsers);
router.get("/users/:id", getAdminUser);
router.post("/users/:id/suspend", requireRecentReauth, suspendAdminUser);
router.post("/users/:id/ban", requireRecentReauth, banAdminUser);
router.post("/users/:id/unban", requireRecentReauth, unbanAdminUser);

// Business & Offer Moderation (BIZ-010)
router.get("/offers", listAdminOffers);
router.patch("/offers/:id", (req, res, next) => {
  const action = req.body?.action;
  if (["remove", "restore"].includes(action)) {
    return requireRecentReauth(req, res, (err) => {
      if (err) return next(err);
      return moderateAdminOffer(req, res, next);
    });
  }
  return moderateAdminOffer(req, res, next);
});
router.get("/businesses", listAdminBusinesses);
router.patch("/businesses/:id", requireRecentReauth, moderateAdminBusiness);

// Campaign Packs & Manual UPI Recording (BIZ-011)
router.get("/campaigns", listAdminCampaigns);
router.post("/campaigns/:id/record-payment", requireRecentReauth, recordAdminCampaignPayment);

// Audit Log (Read-only, append-only)
router.get("/audit-log", listAdminAuditLogs);

export default router;
