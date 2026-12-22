import express, { Router, type IRouter } from "express";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { apiReadLimiter, uploadWriteLimiter, sensitiveWriteLimiter } from "../middleware/rate-limit.js";
import {
  listBusinessMedia,
  uploadBusinessMedia,
  deleteBusinessMedia,
} from "../controllers/media.controller.js";

const router: IRouter = Router();

const rawImageParser = express.raw({
  type: ["image/jpeg", "image/png", "image/webp", "image/avif", "application/octet-stream"],
  limit: "5mb",
});

router.get("/me/media", apiReadLimiter, requireAuth, listBusinessMedia);
router.post("/me/media", uploadWriteLimiter, requireAuth, rawImageParser, uploadBusinessMedia);
router.delete("/me/media/:id", sensitiveWriteLimiter, requireAuth, deleteBusinessMedia);

export default router;
