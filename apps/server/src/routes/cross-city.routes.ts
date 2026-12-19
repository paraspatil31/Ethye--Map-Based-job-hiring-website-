import { Router } from "express";
import {
  listSupportedCities,
  listCrossCityJobs,
} from "../controllers/cross-city.controller.js";

const router = Router();

router.get("/cities", listSupportedCities);
router.get("/jobs/cross-city", listCrossCityJobs);

export default router;
