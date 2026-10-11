import { Router } from "express";
import {
  getMe,
  getUser,
  updateUser,
  deleteUser,
} from "../controllers/user.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/users/me", requireAuth, getMe);
router.get("/users/:id", requireAuth, getUser);
router.put("/users/:id", requireAuth, updateUser);
router.delete("/users/:id", requireAuth, deleteUser);

export default router;
