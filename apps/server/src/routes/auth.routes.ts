import { Router, type Request, type Response, type NextFunction } from "express";
import { rateLimit } from "express-rate-limit";
import {
  register,
  login,
  googleAuth,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  refresh,
  logout,
  logoutAll,
  getSessions,
  revokeSessionById,
  changePassword,
  getLoginActivity,
  getTwoFactorStatus,
  setupTwoFactor,
  verifyTwoFactorSetup,
  disableTwoFactor,
  regenerateRecoveryCodes,
  verifyTwoFactorLogin,
} from "../controllers/auth.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import {
  createLimiter,
  createIpLimiter,
  getClientIp,
  type IRateLimitStore,
} from "../middleware/rate-limit.js";
import { abuseConfig } from "../config/abuse.js";
import { getAllowedOrigins } from "../config/origins.js";
import { AppError } from "../middlewares/error.middleware.js";
import { normalizeEmail } from "../utils/email.js";

function requireTrustedOriginForCookieAuth(req: Request, _res: Response, next: NextFunction): void {
  // Block cross-site browser requests unconditionally via Fetch Metadata header.
  const fetchSite = req.headers["sec-fetch-site"];
  if (typeof fetchSite === "string" && fetchSite.toLowerCase() === "cross-site") {
    next(new AppError(403, "Cross-site cookie request blocked", "FORBIDDEN_ORIGIN"));
    return;
  }

  const originHeader = req.headers["origin"];
  const refererHeader = req.headers["referer"];
  let candidateOrigin: string | undefined;

  if (typeof originHeader === "string" && originHeader.trim()) {
    candidateOrigin = originHeader.trim();
  } else if (typeof refererHeader === "string" && refererHeader.trim()) {
    try {
      candidateOrigin = new URL(refererHeader).origin;
    } catch {
      next(new AppError(403, "Invalid referer header", "FORBIDDEN_ORIGIN"));
      return;
    }
  }

  // Always validate Origin/Referer when present (not only in production).
  if (candidateOrigin && !getAllowedOrigins().includes(candidateOrigin)) {
    next(new AppError(403, "Untrusted request origin", "FORBIDDEN_ORIGIN"));
    return;
  }

  next();
}

export function createAuthRouter(store?: IRateLimitStore) {
  const router = Router();

  // Standard express-rate-limit guard (recognized by CodeQL js/missing-rate-limiting)
  // layered alongside the fine-grained per-IP / per-email limiters below.
  const authBaseLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => abuseConfig.rateLimitsDisabled,
  });
  router.use("/auth", authBaseLimiter);

  const registerIpLimiter = createLimiter({
    keyGenerator: (req) => `reg:ip:${getClientIp(req)}`,
    max: abuseConfig.limits.registerPerIp.max,
    windowMs: abuseConfig.limits.registerPerIp.windowMs,
    store,
  });

  const registerEmailLimiter = createLimiter({
    keyGenerator: (req) => `reg:email:${normalizeEmail(req.body?.email || "")}`,
    max: abuseConfig.limits.registerPerEmail.max,
    windowMs: abuseConfig.limits.registerPerEmail.windowMs,
    store,
  });

  const loginIpLimiter = createLimiter({
    keyGenerator: (req) => `login:ip:${getClientIp(req)}`,
    max: abuseConfig.limits.loginPerIp.max,
    windowMs: abuseConfig.limits.loginPerIp.windowMs,
    store,
  });

  const loginEmailIpLimiter = createLimiter({
    keyGenerator: (req) => `login:emip:${normalizeEmail(req.body?.email || "")}:${getClientIp(req)}`,
    max: abuseConfig.limits.loginPerEmailIp.max,
    windowMs: abuseConfig.limits.loginPerEmailIp.windowMs,
    skipSuccessfulRequests: true,
    store,
  });

  const forgotEmailLimiter = createLimiter({
    keyGenerator: (req) => `forgot:email:${normalizeEmail(req.body?.email || "")}`,
    max: abuseConfig.limits.forgotPasswordPerEmail.max,
    windowMs: abuseConfig.limits.forgotPasswordPerEmail.windowMs,
    store,
  });

  const forgotIpLimiter = createLimiter({
    keyGenerator: (req) => `forgot:ip:${getClientIp(req)}`,
    max: abuseConfig.limits.forgotPasswordPerIp.max,
    windowMs: abuseConfig.limits.forgotPasswordPerIp.windowMs,
    store,
  });

  const twoFactorIpLimiter = createLimiter({
    keyGenerator: (req) => `2fa:ip:${getClientIp(req)}`,
    max: 10,
    windowMs: 15 * 60 * 1000,
    skipSuccessfulRequests: true,
    store,
  });

  const authActionLimiter = createIpLimiter("auth:action", 30, 15 * 60 * 1000, { store });
  const authRefreshLimiter = createIpLimiter("auth:refresh", 60, 15 * 60 * 1000, { store });
  const authReadLimiter = createIpLimiter("auth:read", 120, 15 * 60 * 1000, { store });

  router.post("/auth/register", registerIpLimiter, registerEmailLimiter, register);
  router.post("/auth/login", loginIpLimiter, loginEmailIpLimiter, login);
  router.post("/auth/google", authActionLimiter, googleAuth);
  router.post("/auth/verify-email", authActionLimiter, verifyEmail);
  router.get("/auth/verify-email", authActionLimiter, verifyEmail);
  router.post("/auth/resend-verification", forgotEmailLimiter, resendVerification);
  router.post("/auth/forgot-password", forgotIpLimiter, forgotEmailLimiter, forgotPassword);
  router.post("/auth/reset-password", authActionLimiter, resetPassword);
  router.post("/auth/refresh", authRefreshLimiter, requireTrustedOriginForCookieAuth, refresh);
  router.post("/auth/logout", authRefreshLimiter, requireTrustedOriginForCookieAuth, logout);
  router.post("/auth/logout-all", authActionLimiter, requireAuth, logoutAll);
  router.get("/auth/sessions", authReadLimiter, requireAuth, getSessions);
  router.delete("/auth/sessions/:id", authActionLimiter, requireAuth, revokeSessionById);
  router.post("/auth/change-password", authActionLimiter, requireAuth, changePassword);
  router.get("/auth/activity", authReadLimiter, requireAuth, getLoginActivity);
  router.get("/auth/2fa/status", authReadLimiter, requireAuth, getTwoFactorStatus);
  router.post("/auth/2fa/setup", authActionLimiter, requireAuth, setupTwoFactor);
  router.post("/auth/2fa/verify-setup", authActionLimiter, requireAuth, verifyTwoFactorSetup);
  router.post("/auth/2fa/disable", authActionLimiter, requireAuth, disableTwoFactor);
  router.post("/auth/2fa/recovery-codes", authActionLimiter, requireAuth, regenerateRecoveryCodes);
  router.post("/auth/2fa/verify-login", twoFactorIpLimiter, verifyTwoFactorLogin);

  return router;
}

const defaultAuthRouter = createAuthRouter();
export default defaultAuthRouter;
