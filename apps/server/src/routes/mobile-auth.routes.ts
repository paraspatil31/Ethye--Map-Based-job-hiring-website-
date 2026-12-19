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
import {
  createLimiter,
  createIpLimiter,
  getClientIp,
  type IRateLimitStore,
} from "../middleware/rate-limit.js";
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

  const mobileActionLimiter = createIpLimiter("mob:auth:action", 30, 15 * 60 * 1000, { store });
  const mobileRefreshLimiter = createIpLimiter("mob:auth:refresh", 60, 15 * 60 * 1000, { store });

  // Public mobile auth endpoints
  router.post("/auth/mobile/register", registerIpLimiter, registerEmailLimiter, registerMobile);
  router.post("/auth/mobile/login", loginIpLimiter, loginEmailIpLimiter, loginMobile);
  router.post("/auth/mobile/google", mobileActionLimiter, googleMobile);
  router.post("/auth/mobile/refresh", mobileRefreshLimiter, refreshMobile);
  router.post("/auth/mobile/logout", mobileRefreshLimiter, logoutMobile);

  // Authenticated mobile endpoints
  router.post("/auth/mobile/logout-all", mobileActionLimiter, requireAuth, logoutAllMobile);

  return router;
}

export default createMobileAuthRouter();
