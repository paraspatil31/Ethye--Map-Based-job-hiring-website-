import { Router } from "express";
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
} from "../controllers/auth.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { createLimiter, getClientIp, type IRateLimitStore } from "../middleware/rate-limit.js";
import { abuseConfig } from "../config/abuse.js";
import { normalizeEmail } from "../utils/email.js";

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

  router.post("/auth/register", registerIpLimiter, registerEmailLimiter, register);
  router.post("/auth/login", loginIpLimiter, loginEmailIpLimiter, login);
  router.post("/auth/google", googleAuth);
  router.post("/auth/verify-email", verifyEmail);
  router.get("/auth/verify-email", verifyEmail);
  router.post("/auth/resend-verification", forgotEmailLimiter, resendVerification);
  router.post("/auth/forgot-password", forgotIpLimiter, forgotEmailLimiter, forgotPassword);
  router.post("/auth/reset-password", resetPassword);
  router.post("/auth/refresh", refresh);
  router.post("/auth/logout", logout);
  router.post("/auth/logout-all", requireAuth, logoutAll);

  return router;
}

const defaultAuthRouter = createAuthRouter();
export default defaultAuthRouter;
