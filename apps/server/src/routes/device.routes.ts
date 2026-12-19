import { Router, type IRouter } from "express";
import {
  registerDevice,
  deleteDevice,
  listDevices,
} from "../controllers/device.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { apiReadLimiter, sensitiveWriteLimiter } from "../middleware/rate-limit.js";

export function createDeviceRouter(): IRouter {
  const router: IRouter = Router();

  router.post("/me/devices", sensitiveWriteLimiter, requireAuth, registerDevice);
  router.get("/me/devices", apiReadLimiter, requireAuth, listDevices);
  router.delete("/me/devices/:id", sensitiveWriteLimiter, requireAuth, deleteDevice);

  return router;
}

export default createDeviceRouter();
