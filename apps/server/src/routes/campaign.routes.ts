import { Router } from "express";
import {
  listCampaignPacks,
  listMyCampaigns,
  createMyCampaign,
} from "../controllers/campaign.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { apiReadLimiter, sensitiveWriteLimiter } from "../middleware/rate-limit.js";

const router = Router();

router.get("/campaign-packs", apiReadLimiter, listCampaignPacks);
router.get("/me/campaigns", apiReadLimiter, requireAuth, listMyCampaigns);
router.post("/me/campaigns", sensitiveWriteLimiter, requireAuth, createMyCampaign);

export default router;
