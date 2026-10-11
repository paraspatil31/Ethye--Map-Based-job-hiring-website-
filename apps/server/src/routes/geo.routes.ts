import { Router } from "express";
import { searchGeo, reverseGeo } from "../controllers/geo.controller.js";

const router = Router();

router.get("/geo/search", searchGeo);
router.get("/geo/reverse", reverseGeo);

export default router;
