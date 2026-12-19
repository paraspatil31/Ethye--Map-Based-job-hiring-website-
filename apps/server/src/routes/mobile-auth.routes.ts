import { Router } from "express";
import {
  registerMobile,
  loginMobile,
  googleMobile,
  refreshMobile,
  logoutMobile,
  logoutAllMobile,
} from "../controllers/mobile-auth.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { createLimiter, getClientIp, type IRateLimitStore } from "../middleware/rate-limit.js";
import { abuseConfig } from "../config/abuse.js";
import { normalizeEmail } from "../utils/email.js";

export function createMobileAuthRouter(store?: IRateLimitStore) {
  const router = Router();

  const registerIpLimiter = createLimiter({
    keyGenerator: (req) => `mob:reg:ip:${getClientIp(req)}`,
    max: abuseConfig.limits.registerPerIp.max,
    windowMs: abuseConfig.limits.registerPerIp.windowMs,
    store,
  });

  const registerEmailLimiter = createLimiter({
    keyGenerator: (req) => `mob:reg:email:${normalizeEmail(req.body?.email || "")}`,
    max: abuseConfig.limits.registerPerEmail.max,
    windowMs: abuseConfig.limits.registerPerEmail.windowMs,
    store,
  });

  const loginIpLimiter = createLimiter({
    keyGenerator: (req) => `mob:login:ip:${getClientIp(req)}`,
    max: abuseConfig.limits.loginPerIp.max,
    windowMs: abuseConfig.limits.loginPerIp.windowMs,
    store,
  });

  const loginEmailIpLimiter = createLimiter({
    keyGenerator: (req) => `mob:login:emip:${normalizeEmail(req.body?.email || "")}:${getClientIp(req)}`,
    max: abuseConfig.limits.loginPerEmailIp.max,
    windowMs: abuseConfig.limits.loginPerEmailIp.windowMs,
    skipSuccessfulRequests: true,
    store,
  });

  // Public mobile auth endpoints
  router.post("/auth/mobile/register", registerIpLimiter, registerEmailLimiter, registerMobile);
  router.post("/auth/mobile/login", loginIpLimiter, loginEmailIpLimiter, loginMobile);
  router.post("/auth/mobile/google", googleMobile);
  router.post("/auth/mobile/refresh", refreshMobile);
  router.post("/auth/mobile/logout", logoutMobile);

  // Authenticated mobile endpoints
  router.post("/auth/mobile/logout-all", requireAuth, logoutAllMobile);

  return router;
}

export default createMobileAuthRouter();
