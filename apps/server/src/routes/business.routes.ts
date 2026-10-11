import { Router } from "express";
import {
  getMyBusiness,
  createOrUpdateMyBusiness,
  getBusinessById,
  requestVerification,
} from "../controllers/business.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";

const router = Router();

// Authenticated employer business management
router.get("/me/business", requireAuth, getMyBusiness);
router.put("/me/business", requireAuth, createOrUpdateMyBusiness);
router.post("/me/business/verify", requireAuth, requestVerification);

// Public business profile view
router.get("/businesses/:id", getBusinessById);

export default router;
