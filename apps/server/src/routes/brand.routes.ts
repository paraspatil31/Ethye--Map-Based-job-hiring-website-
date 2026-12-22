import { Router } from "express";
import {
  getPublicBrandById,
  listMyBrands,
  createMyBrand,
  createBrandBranch,
  listBrandMembers,
  addBrandMember,
  removeBrandMember,
} from "../controllers/brand.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { apiReadLimiter, sensitiveWriteLimiter } from "../middleware/rate-limit.js";

const router = Router();

router.get("/brands/:id", apiReadLimiter, getPublicBrandById);
router.get("/me/brands", apiReadLimiter, requireAuth, listMyBrands);
router.post("/me/brands", sensitiveWriteLimiter, requireAuth, createMyBrand);
router.post("/me/brands/:id/branches", sensitiveWriteLimiter, requireAuth, createBrandBranch);
router.get("/me/brands/:id/members", apiReadLimiter, requireAuth, listBrandMembers);
router.post("/me/brands/:id/members", sensitiveWriteLimiter, requireAuth, addBrandMember);
router.delete("/me/brands/:id/members/:userId", sensitiveWriteLimiter, requireAuth, removeBrandMember);

export default router;
