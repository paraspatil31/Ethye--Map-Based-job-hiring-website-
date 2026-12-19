import { Router } from "express";
import {
  listCampaignPacks,
  listMyCampaigns,
  createMyCampaign,
} from "../controllers/campaign.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/campaign-packs", listCampaignPacks);
router.get("/me/campaigns", requireAuth, listMyCampaigns);
router.post("/me/campaigns", requireAuth, createMyCampaign);

export default router;
