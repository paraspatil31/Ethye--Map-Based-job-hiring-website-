import { Router } from "express";
import { searchGeo, reverseGeo } from "../controllers/geo.controller.js";
import { geoSearchLimiter } from "../middleware/rate-limit.js";

const router = Router();

router.get("/geo/search", geoSearchLimiter, searchGeo);
router.get("/geo/reverse", geoSearchLimiter, reverseGeo);

export default router;
