import { Router, type IRouter } from "express";
import {
  getMe,
  switchRole,
  addRole,
  updateRoleProfile,
  updateMe,
  exportMyData,
  deleteMyAccount,
} from "../controllers/me.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { createLimiter, type IRateLimitStore } from "../middleware/rate-limit.js";

export function createMeRouter(options: { store?: IRateLimitStore } = {}): IRouter {
  const router: IRouter = Router();

  const meRateLimiter = createLimiter({
    keyGenerator: (req) => `me_roles_${req.auth?.userId || req.ip}`,
    windowMs: 15 * 60 * 1000,
    max: 60,
    store: options.store,
  });

  router.get("/me", requireAuth, getMe);
  router.patch("/me", requireAuth, meRateLimiter, updateMe);
  router.get("/me/export", requireAuth, meRateLimiter, exportMyData);
  router.delete("/me", requireAuth, meRateLimiter, deleteMyAccount);
  router.post("/me/switch-role", requireAuth, meRateLimiter, switchRole);
  router.post("/me/add-role", requireAuth, meRateLimiter, addRole);
  router.patch("/me/profile/:role", requireAuth, meRateLimiter, updateRoleProfile);

  return router;
}

export default createMeRouter();
