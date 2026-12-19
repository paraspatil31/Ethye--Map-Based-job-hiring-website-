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

const router = Router();

router.get("/brands/:id", getPublicBrandById);
router.get("/me/brands", requireAuth, listMyBrands);
router.post("/me/brands", requireAuth, createMyBrand);
router.post("/me/brands/:id/branches", requireAuth, createBrandBranch);
router.get("/me/brands/:id/members", requireAuth, listBrandMembers);
router.post("/me/brands/:id/members", requireAuth, addBrandMember);
router.delete("/me/brands/:id/members/:userId", requireAuth, removeBrandMember);

export default router;
