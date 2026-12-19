import { Router, type IRouter } from "express";
import {
  registerDevice,
  deleteDevice,
  listDevices,
} from "../controllers/device.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";

export function createDeviceRouter(): IRouter {
  const router: IRouter = Router();

  router.post("/me/devices", requireAuth, registerDevice);
  router.get("/me/devices", requireAuth, listDevices);
  router.delete("/me/devices/:id", requireAuth, deleteDevice);

  return router;
}

export default createDeviceRouter();
