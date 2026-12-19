import { Router, type IRouter } from "express";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { apiReadLimiter, sensitiveWriteLimiter } from "../middleware/rate-limit.js";
import {
  listMyOffers,
  createOffer,
  updateOffer,
  deleteOffer,
} from "../controllers/offer.controller.js";

const router: IRouter = Router();

router.get("/me/offers", apiReadLimiter, requireAuth, listMyOffers);
router.post("/me/offers", sensitiveWriteLimiter, requireAuth, createOffer);
router.patch("/me/offers/:id", sensitiveWriteLimiter, requireAuth, updateOffer);
router.delete("/me/offers/:id", sensitiveWriteLimiter, requireAuth, deleteOffer);

export default router;
