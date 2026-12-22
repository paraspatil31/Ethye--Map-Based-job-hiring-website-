import { type Request, type Response, type NextFunction } from "express";
import { getEnabledCities, getCityBySlug } from "@workspace/shared";
import { BusinessModel, JobModel } from "../models/index.js";
import { AppError } from "../middlewares/error.middleware.js";
import { publicBusinessFilter } from "../utils/ist-time.js";
import { detectScamContent } from "../utils/scam-detector.js";

/**
 * GET /api/cities (BIZ-014)
 * Returns cities enabled by per-city rollout flags.
 */
export async function listSupportedCities(
  _req: Request,
  res: Response
): Promise<void> {
  res.json({ cities: getEnabledCities() });
}

/**
 * GET /api/jobs/cross-city (BIZ-014)
 * Returns verified-employer, scam-checked jobs for an enabled city with safety notes.
 */
export async function listCrossCityJobs(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const citySlug = String(req.query["city"] || "").trim();
    if (!citySlug) {
      next(new AppError(400, "Query parameter 'city' is required", "VALIDATION_ERROR"));
      return;
    }

    const city = getCityBySlug(citySlug);
    if (!city) {
      next(new AppError(404, "City not found", "CITY_NOT_FOUND"));
      return;
    }

    if (!city.enabled) {
      next(
        new AppError(
          403,
          `Cross-city jobs are not yet enabled for ${city.name}`,
          "CITY_NOT_ENABLED"
        )
      );
      return;
    }

    const limitRaw = Number(req.query["limit"] ?? 30);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(1, limitRaw), 100) : 30;
    const q = typeof req.query["q"] === "string" ? req.query["q"].trim() : "";

    // Verified employers only (moderation clean)
    const verifiedBusinesses = await BusinessModel.find({
      "verification.status": "verified",
      ...publicBusinessFilter(),
    })
      .select({ _id: 1, ownerUserId: 1 })
      .lean();

    if (verifiedBusinesses.length === 0) {
      res.json({ city, safetyNote: city.safetyNote, jobs: [] });
      return;
    }

    const verifiedBizIds = verifiedBusinesses.map((b) => b._id);
    const verifiedOwnerIds = verifiedBusinesses.map((b) => b.ownerUserId);

    const jobFilter: Record<string, unknown> = {
      $and: [
        { $or: [{ businessId: { $in: verifiedBizIds } }, { recruiter: { $in: verifiedOwnerIds } }] },
        {
          $or: [
            {
              geoLocation: {
                $geoWithin: {
                  $centerSphere: [[city.lng, city.lat], city.defaultRadiusKm / 6378.1],
                },
              },
            },
            { location: new RegExp(city.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") },
          ],
        },
      ],
      isActive: true,
      status: { $in: ["active", null, undefined] },
      moderationStatus: { $nin: ["flagged", "under_review", "actioned"] },
    };

    if (q) {
      const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      (jobFilter["$and"] as Array<Record<string, unknown>>).push({
        $or: [{ title: rx }, { company: rx }, { description: rx }],
      });
    }

    const candidates = await JobModel.find(jobFilter)
      .sort({ createdAt: -1 })
      .limit(limit * 2)
      .lean();

    const safeJobs = candidates
      .filter((j) => !detectScamContent(`${j.title} ${j.description || ""}`).isSuspicious)
      .slice(0, limit);

    res.json({
      city,
      safetyNote: city.safetyNote,
      jobs: safeJobs,
    });
  } catch (err) {
    next(err);
  }
}
