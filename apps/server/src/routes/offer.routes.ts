import { Router, type IRouter } from "express";
import { requireAuth } from "../middlewares/auth.middleware.js";
import {
  listMyOffers,
  createOffer,
  updateOffer,
  deleteOffer,
} from "../controllers/offer.controller.js";

const router: IRouter = Router();

router.get("/me/offers", requireAuth, listMyOffers);
router.post("/me/offers", requireAuth, createOffer);
router.patch("/me/offers/:id", requireAuth, updateOffer);
router.delete("/me/offers/:id", requireAuth, deleteOffer);

export default router;
