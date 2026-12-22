import { Router, type IRouter } from "express";
import { getAppConfig } from "../controllers/app-config.controller.js";

export function createAppConfigRouter(): IRouter {
  const router: IRouter = Router();

  // Public endpoint for mobile app version & feature checks
  router.get("/app-config", getAppConfig);

  return router;
}

export default createAppConfigRouter();
