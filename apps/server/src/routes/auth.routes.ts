import { Router, type Request, type Response, type NextFunction } from "express";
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
import { createLimiter, getClientIp, type IRateLimitStore } from "../middleware/rate-limit.js";
import { abuseConfig } from "../config/abuse.js";
import { getAllowedOrigins } from "../config/origins.js";
import { AppError } from "../middlewares/error.middleware.js";
import { normalizeEmail } from "../utils/email.js";

function requireTrustedOriginForCookieAuth(req: Request, _res: Response, next: NextFunction): void {
  if (process.env["NODE_ENV"] !== "production") {
    next();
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

  if (candidateOrigin && !getAllowedOrigins().includes(candidateOrigin)) {
    next(new AppError(403, "Untrusted request origin", "FORBIDDEN_ORIGIN"));
    return;
  }

  next();
}

export function createAuthRouter(store?: IRateLimitStore) {
  const router = Router();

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

  router.post("/auth/register", registerIpLimiter, registerEmailLimiter, register);
  router.post("/auth/login", loginIpLimiter, loginEmailIpLimiter, login);
  router.post("/auth/google", googleAuth);
  router.post("/auth/verify-email", verifyEmail);
  router.get("/auth/verify-email", verifyEmail);
  router.post("/auth/resend-verification", forgotEmailLimiter, resendVerification);
  router.post("/auth/forgot-password", forgotIpLimiter, forgotEmailLimiter, forgotPassword);
  router.post("/auth/reset-password", resetPassword);
  router.post("/auth/refresh", requireTrustedOriginForCookieAuth, refresh);
  router.post("/auth/logout", requireTrustedOriginForCookieAuth, logout);
  router.post("/auth/logout-all", requireAuth, logoutAll);
  router.get("/auth/sessions", requireAuth, getSessions);
  router.delete("/auth/sessions/:id", requireAuth, revokeSessionById);
  router.post("/auth/change-password", requireAuth, changePassword);
  router.get("/auth/activity", requireAuth, getLoginActivity);
  router.get("/auth/2fa/status", requireAuth, getTwoFactorStatus);
  router.post("/auth/2fa/setup", requireAuth, setupTwoFactor);
  router.post("/auth/2fa/verify-setup", requireAuth, verifyTwoFactorSetup);
  router.post("/auth/2fa/disable", requireAuth, disableTwoFactor);
  router.post("/auth/2fa/recovery-codes", requireAuth, regenerateRecoveryCodes);
  router.post("/auth/2fa/verify-login", twoFactorIpLimiter, verifyTwoFactorLogin);

  return router;
}

const defaultAuthRouter = createAuthRouter();
export default defaultAuthRouter;
