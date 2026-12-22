import { Router } from "express";
import {
  getMe,
  getUser,
  updateUser,
  deleteUser,
} from "../controllers/user.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { apiReadLimiter, sensitiveWriteLimiter } from "../middleware/rate-limit.js";

const router = Router();

router.get("/users/me", apiReadLimiter, requireAuth, getMe);
router.get("/users/:id", apiReadLimiter, requireAuth, getUser);
router.put("/users/:id", sensitiveWriteLimiter, requireAuth, updateUser);
router.delete("/users/:id", sensitiveWriteLimiter, requireAuth, deleteUser);

export default router;
