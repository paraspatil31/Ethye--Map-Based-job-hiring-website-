import { type Request, type Response, type NextFunction } from "express";
import type { PipelineStage } from "mongoose";
import { JobModel, BusinessModel, UserModel, type JobType } from "../models/index.js";
import { AppError } from "../middlewares/error.middleware.js";
import { parseBounds, MAX_VIEWPORT_JOBS } from "../utils/bounds.js";
import { consumeDailyCap, refundDailyCap } from "../lib/daily-cap.js";
import { recordAbuse } from "../lib/abuse-log.js";
import { abuseConfig } from "../config/abuse.js";
import { checkEmployerProfileComplete } from "../middlewares/auth.middleware.js";
import { processJobAlertFanout } from "../services/alert-fanout.service.js";
import { publicJobFilter, isJobPubliclyVisible } from "../utils/public-job-filter.js";

const MAX_RADIUS_METERS = 100_000; // 100 km cap to prevent full-DB spatial scraping

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function asQueryString(val: unknown): string | undefined {
  return typeof val === "string" ? val : undefined;
}

export async function listJobs(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const type = asQueryString(req.query["type"]);
    const category = asQueryString(req.query["category"]);
    const search = asQueryString(req.query["search"]);
    const rawPage = asQueryString(req.query["page"]) ?? "1";
    const rawLimit = asQueryString(req.query["limit"]) ?? "20";

    const filter: Record<string, unknown> = publicJobFilter();
    if (type && type !== "all") filter["type"] = type;
    if (category && category !== "all") filter["category"] = category;
    if (search && search.trim()) {
      filter["$text"] = { $search: search.trim().slice(0, 100) };
    }

    const parsedPage = Number.parseInt(rawPage, 10);
    const parsedLimit = Number.parseInt(rawLimit, 10);
    const pageNum = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;
    const limitNum = Number.isFinite(parsedLimit) && parsedLimit >= 1 ? Math.min(50, parsedLimit) : 20;
    const skip = (pageNum - 1) * limitNum;

    const [jobs, total] = await Promise.all([
      JobModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      JobModel.countDocuments(filter),
    ]);

    res.json({ jobs, total, page: pageNum, pages: Math.ceil(total / limitNum) });
  } catch (err) {
    next(err);
  }
}

export async function nearbyJobs(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const boundsParam = req.query["bounds"] as string | string[] | undefined;

    /* ── Viewport Search (MAP-005): Precedence when bounds is passed ── */
    if (boundsParam) {
      const parsed = parseBounds(boundsParam);
      const category = asQueryString(req.query["category"]);
      const type = asQueryString(req.query["type"]);
      const payMin = asQueryString(req.query["payMin"]);
      const days = asQueryString(req.query["days"]);
      const search = asQueryString(req.query["search"]);

      // Base spatial + status filter (ADMIN-001 §6.1 publicJobFilter)
      const baseSpatialMatch: Record<string, unknown> = publicJobFilter({
        geoLocation: {
          $geoWithin: {
            $geometry: parsed.polygon,
          },
        },
      });

      // Filters
      const categoryFilter = category && category !== "all" ? { category: new RegExp(`^${escapeRegex(category.slice(0, 60))}`, "i") } : null;
      const typeFilter = type && type !== "all" ? { type } : null;
      const payFilter =
        payMin && !isNaN(Number(payMin))
          ? {
              $or: [
                { "pay.min": { $gte: Number(payMin) } },
                { "pay.max": { $gte: Number(payMin) } },
              ],
            }
          : null;
      const daysFilter =
        days && !isNaN(Number(days))
          ? { createdAt: { $gte: new Date(Date.now() - Number(days) * 24 * 60 * 60 * 1000) } }
          : null;
      const safeSearch = search && search.trim() ? escapeRegex(search.trim().slice(0, 100)) : "";
      const searchFilter = safeSearch
        ? {
            $or: [
              { title: new RegExp(safeSearch, "i") },
              { company: new RegExp(safeSearch, "i") },
              { description: new RegExp(safeSearch, "i") },
              { skills: new RegExp(safeSearch, "i") },
            ],
          }
        : null;
      const verifiedFilter =
        req.query["verified"] === "true" || req.query["verifiedOnly"] === "true"
          ? { businessId: { $exists: true, $ne: null } }
          : null;

      const buildMatchWithout = (excludeDimension?: "category" | "type"): Record<string, unknown> => {
        const match = { ...baseSpatialMatch };
        if (excludeDimension !== "category" && categoryFilter) Object.assign(match, categoryFilter);
        if (excludeDimension !== "type" && typeFilter) Object.assign(match, typeFilter);
        if (payFilter) Object.assign(match, payFilter);
        if (daysFilter) Object.assign(match, daysFilter);
        if (searchFilter) Object.assign(match, searchFilter);
        if (verifiedFilter) Object.assign(match, verifiedFilter);
        return match;
      };

      const allFiltersMatch = buildMatchWithout();
      const withoutCategoryMatch = buildMatchWithout("category");
      const withoutTypeMatch = buildMatchWithout("type");

      // Slim projection for lightweight network payload
      const slimProjection = {
        _id: 1,
        title: 1,
        company: 1,
        geoLocation: 1,
        salary: 1,
        pay: 1,
        category: 1,
        type: 1,
        location: 1,
        skills: 1,
        verified: { $cond: [{ $ifNull: ["$businessId", false] }, true, false] },
        createdAt: 1,
      };

      const [facetResult] = await JobModel.aggregate([
        {
          $facet: {
            jobs: [
              { $match: allFiltersMatch },
              { $sort: { createdAt: -1 } },
              { $limit: MAX_VIEWPORT_JOBS },
              { $project: slimProjection },
            ],
            totalCount: [
              { $match: allFiltersMatch },
              { $count: "count" },
            ],
            categoryFacet: [
              { $match: withoutCategoryMatch },
              { $group: { _id: "$category", count: { $sum: 1 } } },
              { $match: { _id: { $nin: [null, ""] } } },
              { $sort: { count: -1 } },
            ],
            jobTypeFacet: [
              { $match: withoutTypeMatch },
              { $group: { _id: "$type", count: { $sum: 1 } } },
              { $match: { _id: { $nin: [null, ""] } } },
              { $sort: { count: -1 } },
            ],
          },
        },
      ]);

      const jobs = (facetResult?.jobs ?? []) as Array<Record<string, unknown>>;
      const total = facetResult?.totalCount?.[0]?.count ?? 0;
      const truncated = total > MAX_VIEWPORT_JOBS;

      const categoryFacets: Record<string, number> = {};
      for (const c of facetResult?.categoryFacet ?? []) {
        if (c._id) categoryFacets[c._id] = c.count;
      }

      const jobTypeFacets: Record<string, number> = {};
      for (const t of facetResult?.jobTypeFacet ?? []) {
        if (t._id) jobTypeFacets[t._id] = t.count;
      }

      const categories = Object.entries(categoryFacets).map(([name, count]) => ({ name, count }));

      res.json({
        jobs,
        total,
        truncated,
        facets: {
          category: categoryFacets,
          jobType: jobTypeFacets,
        },
        bounds: parsed.boundsArray,
        totalJobs: total,
        categories,
      });
      return;
    }

    /* ── Radius Search Path: Untouched when bounds is absent ── */
    const qLat = asQueryString(req.query["lat"]);
    const qLatitude = asQueryString(req.query["latitude"]);
    const qLng = asQueryString(req.query["lng"]);
    const qLongitude = asQueryString(req.query["longitude"]);
    const qRadiusKm = asQueryString(req.query["radiusKm"]);
    const qRadius = asQueryString(req.query["radius"]);
    const category = asQueryString(req.query["category"]);
    const type = asQueryString(req.query["type"]);
    const payMin = asQueryString(req.query["payMin"]);
    const days = asQueryString(req.query["days"]);
    const search = asQueryString(req.query["search"]);

    const latStr = qLat ?? qLatitude;
    const lngStr = qLng ?? qLongitude;
    const lat = latStr ? parseFloat(latStr) : NaN;
    const lng = lngStr ? parseFloat(lngStr) : NaN;

    if ((latStr && (isNaN(lat) || lat < -90 || lat > 90)) || (lngStr && (isNaN(lng) || lng < -180 || lng > 180))) {
      next(new AppError(400, "Invalid latitude or longitude coordinates", "INVALID_COORDINATES"));
      return;
    }

    // Radius in metres (default 25 km, clamped to MAX_RADIUS_METERS = 100 km)
    let maxDistance = 25000;
    if (qRadiusKm) {
      const parsedKm = parseFloat(qRadiusKm);
      if (!isNaN(parsedKm) && parsedKm > 0) {
        maxDistance = Math.min(MAX_RADIUS_METERS, parsedKm * 1000);
      }
    } else if (qRadius) {
      const parsedRadius = parseFloat(qRadius);
      if (!isNaN(parsedRadius) && parsedRadius > 0) {
        maxDistance = Math.min(MAX_RADIUS_METERS, parsedRadius);
      }
    }

    const baseFilter: Record<string, unknown> = publicJobFilter();

    if (category && category !== "all") {
      baseFilter["category"] = new RegExp(`^${escapeRegex(category.slice(0, 60))}`, "i");
    }
    if (type && type !== "all") {
      baseFilter["type"] = type;
    }
    if (payMin && !isNaN(Number(payMin))) {
      const minAmount = Number(payMin);
      baseFilter["$or"] = [
        { "pay.min": { $gte: minAmount } },
        { "pay.max": { $gte: minAmount } },
      ];
    }
    if (days && !isNaN(Number(days))) {
      baseFilter["createdAt"] = {
        $gte: new Date(Date.now() - Number(days) * 24 * 60 * 60 * 1000),
      };
    }
    if (search && search.trim()) {
      const s = escapeRegex(search.trim().slice(0, 100));
      const reg = new RegExp(s, "i");
      baseFilter["$or"] = [
        { title: reg },
        { company: reg },
        { description: reg },
        { skills: reg },
      ];
    }

    if (isNaN(lat) || isNaN(lng)) {
      const jobs = await JobModel.find(baseFilter)
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();

      const catMap = new Map<string, number>();
      for (const job of jobs) {
        const cat = job.category || "Other";
        catMap.set(cat, (catMap.get(cat) ?? 0) + 1);
      }
      const categories = Array.from(catMap.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count);

      res.json({ totalJobs: jobs.length, categories, jobs });
      return;
    }

    let jobs: Array<Record<string, unknown>> = [];
    let categories: Array<{ name: string; count: number }> = [];

    try {
      const pipeline: PipelineStage[] = [
        {
          $geoNear: {
            near: { type: "Point", coordinates: [lng, lat] as [number, number] },
            distanceField: "distance",
            maxDistance,
            spherical: true,
            query: baseFilter,
          },
        },
        {
          $facet: {
            jobs: [{ $limit: 200 }],
            categories: [
              { $group: { _id: "$category", count: { $sum: 1 } } },
              { $match: { _id: { $nin: [null, ""] } } },
              { $sort: { count: -1 } },
            ],
          },
        },
      ];

      const [result] = await JobModel.aggregate(pipeline);
      jobs = (result?.jobs ?? []) as Array<Record<string, unknown>>;
      const rawCats = (result?.categories ?? []) as Array<{ _id: string; count: number }>;
      categories = rawCats.map((c) => ({ name: c._id || "Other", count: c.count }));
    } catch {
      // 2dsphere index may not exist yet — fall back to non-geo query
      const fallback = await JobModel.find(baseFilter).limit(100).lean();
      jobs = fallback as unknown as Array<Record<string, unknown>>;
      const catMap = new Map<string, number>();
      for (const j of fallback) {
        const cat = j.category || "Other";
        catMap.set(cat, (catMap.get(cat) ?? 0) + 1);
      }
      categories = Array.from(catMap.entries()).map(([name, count]) => ({ name, count }));
    }

    res.json({ totalJobs: jobs.length, categories, jobs });
  } catch (err) {
    next(err);
  }
}

export async function getJob(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const job = await JobModel.findById(req.params["id"]).lean();
    if (!job) {
      next(new AppError(404, "Job not found"));
      return;
    }

    // Check public visibility (ADMIN-001 §6.1)
    const isOwnerOrAdmin =
      Boolean(req.auth?.userId && String(job.recruiter) === req.auth.userId) ||
      Boolean(req.user?.roles?.includes("admin"));

    if (!isJobPubliclyVisible(job) && !isOwnerOrAdmin) {
      next(new AppError(404, "Job listing not found or is no longer available"));
      return;
    }

    // Increment view count non-blocking
    void JobModel.updateOne({ _id: req.params["id"] }, { $inc: { viewsCount: 1 } }).exec();

    res.json(job);
  } catch (err) {
    next(err);
  }
}

export async function createJob(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  let capConsumed = false;
  let capDay = "";
  const recruiterId = req.auth?.userId;

  try {
    const recruiterRoles = req.user?.roles || req.auth?.roles;
    const hasRecruiterRole = recruiterRoles ? recruiterRoles.includes("recruiter") : req.auth?.role === "recruiter";
    if (!hasRecruiterRole || !recruiterId) {
      next(new AppError(403, "Access restricted to recruiters"));
      return;
    }

    // 1. Email Verification Check
    let isVerified = req.user?.emailVerified ?? req.auth?.emailVerified;
    if (isVerified === undefined) {
      const user = await UserModel.findById(recruiterId).select("emailVerified").lean();
      isVerified = user?.emailVerified ?? false;
    }

    if (!isVerified) {
      recordAbuse(
        "unverified",
        { userId: recruiterId, action: "job_post" },
        req
      );
      next(
        new AppError(
          403,
          "Please verify your email before posting jobs.",
          "EMAIL_NOT_VERIFIED"
        )
      );
      return;
    }

    // 2. Employer Profile Completeness Check
    const reqUser = req.user || {
      id: recruiterId,
      userId: recruiterId,
      roles: ["recruiter"],
      activeRole: "recruiter",
      email: req.auth?.email || "",
      emailVerified: Boolean(isVerified),
      tokenVersion: 0,
      status: "active",
    };
    const employerStatus = await checkEmployerProfileComplete(reqUser as any);
    if (!employerStatus.complete) {
      const err = new AppError(
        400,
        `Employer profile incomplete. Missing: ${employerStatus.missingFields.join(", ")}`,
        "EMPLOYER_PROFILE_INCOMPLETE",
        undefined,
        true,
        employerStatus.missingFields
      );
      next(err);
      return;
    }

    const {
      title,
      company,
      category,
      subcategory,
      audience,
      type,
      location,
      address,
      pay,
      salary,
      description,
      skills,
      openings,
      radiusKm,
      latitude,
      longitude,
      contactPreference,
      status,
    } = req.body as {
      title?: string;
      company?: string;
      category?: string;
      subcategory?: string;
      audience?: "local" | "professional";
      type?: JobType;
      location?: string;
      address?: string;
      pay?: {
        min?: number;
        max?: number;
        period: "hour" | "day" | "month" | "year";
        currency?: string;
        negotiable?: boolean;
      };
      salary?: string;
      description?: string;
      skills?: string[];
      openings?: number;
      radiusKm?: number;
      latitude?: number;
      longitude?: number;
      contactPreference?: "in-app" | "call" | "whatsapp";
      resumePolicy?: "none" | "optional" | "required";
      status?: "draft" | "active" | "paused";
    };

    if (!title || !company || !type || !location || !description) {
      next(
        new AppError(
          400,
          "title, company, type, location, and description are required"
        )
      );
      return;
    }

    // 2. Near-Duplicate Listing Check (same recruiter + normalized title + location in window)
    const normalizedTitle = title.trim().toLowerCase();
    const duplicateWindow = new Date(
      Date.now() - abuseConfig.caps.duplicateJobWindowHours * 60 * 60 * 1000
    );
    const existingDuplicate = await JobModel.findOne({
      recruiter: recruiterId,
      title: { $regex: new RegExp(`^${normalizedTitle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
      location: location.trim(),
      createdAt: { $gte: duplicateWindow },
    });

    if (existingDuplicate) {
      const { blocked } = recordAbuse(
        "duplicate_job",
        { recruiter: recruiterId, title, location },
        req
      );
      if (blocked && !abuseConfig.rateLimitsDisabled) {
        next(
          new AppError(
            409,
            "You recently posted an identical job in this location. To avoid spam, please wait before reposting.",
            "DUPLICATE_JOB"
          )
        );
        return;
      }
    }

    // 3. Recruiter Trust Tier & Atomic Daily Cap
    const business = await BusinessModel.findOne({ ownerUserId: recruiterId }).lean();
    const hasVerifiedBusiness = business?.verification?.status === "verified";
    const dailyLimit = hasVerifiedBusiness
      ? abuseConfig.caps.recruiterJobsDailyVerified
      : abuseConfig.caps.recruiterJobsDailyUnverified;

    if (!abuseConfig.rateLimitsDisabled) {
      const capRes = await consumeDailyCap(recruiterId, "job_post", dailyLimit);
      if (!capRes.allowed) {
        next(
          new AppError(
            429,
            `Daily job posting limit reached (${dailyLimit}/day for your account tier). Please try again tomorrow.`,
            "DAILY_LIMIT"
          )
        );
        return;
      }
      capConsumed = true;
      capDay = capRes.day;
    }

    let formattedSalary = salary;
    if (!formattedSalary && pay && (pay.min || pay.max)) {
      const periodLabel = pay.period === "month" ? "mo" : pay.period;
      if (pay.min && pay.max) {
        formattedSalary = `₹${pay.min.toLocaleString("en-IN")} – ₹${pay.max.toLocaleString("en-IN")} / ${periodLabel}`;
      } else if (pay.min) {
        formattedSalary = `₹${pay.min.toLocaleString("en-IN")}+ / ${periodLabel}`;
      } else if (pay.max) {
        formattedSalary = `Up to ₹${pay.max.toLocaleString("en-IN")} / ${periodLabel}`;
      }
    }

    const jobData: Record<string, unknown> = {
      title,
      company,
      category: category ?? "Other",
      subcategory,
      audience: audience ?? "local",
      type,
      location,
      address,
      salary: formattedSalary,
      description,
      skills: skills ?? [],
      openings: openings ?? 1,
      recruiter: recruiterId,
      radiusKm: radiusKm ?? 25,
      contactPreference: contactPreference ?? "in-app",
      resumePolicy: ["none", "optional", "required"].includes(String(req.body.resumePolicy))
        ? req.body.resumePolicy
        : "none",
      status: status ?? "active",
      isActive: status !== "paused" && status !== "draft",
    };

    // Attach businessId if passed or if recruiter has a business profile
    if ((req.body as any).businessId) {
      jobData["businessId"] = (req.body as any).businessId;
    } else {
      const employerBusiness = await BusinessModel.findOne({
        ownerUserId: recruiterId,
      }).select("_id").lean();
      if (employerBusiness) {
        jobData["businessId"] = employerBusiness._id;
      }
    }

    if (pay) {
      jobData["pay"] = {
        min: pay.min,
        max: pay.max,
        period: pay.period || "month",
        currency: pay.currency || "INR",
        negotiable: Boolean(pay.negotiable),
      };
    }

    const bodyGeo = (req.body as Record<string, unknown>)["geoLocation"] as
      | { type?: string; coordinates?: [number, number] }
      | undefined;

    if (
      typeof latitude === "number" &&
      typeof longitude === "number" &&
      !isNaN(latitude) &&
      !isNaN(longitude)
    ) {
      jobData["latitude"] = latitude;
      jobData["longitude"] = longitude;
      jobData["geoLocation"] = {
        type: "Point",
        coordinates: [longitude, latitude],
      };
    } else if (
      bodyGeo?.coordinates &&
      Array.isArray(bodyGeo.coordinates) &&
      bodyGeo.coordinates.length === 2 &&
      !isNaN(bodyGeo.coordinates[0]) &&
      !isNaN(bodyGeo.coordinates[1])
    ) {
      jobData["longitude"] = bodyGeo.coordinates[0];
      jobData["latitude"] = bodyGeo.coordinates[1];
      jobData["geoLocation"] = {
        type: "Point",
        coordinates: [bodyGeo.coordinates[0], bodyGeo.coordinates[1]],
      };
    }

    if (jobData["status"] === "active") {
      jobData["fanoutStatus"] = "pending";
    }

    const job = await JobModel.create(jobData);

    if (job.status === "active") {
      setImmediate(() => {
        void processJobAlertFanout(job._id);
      });
    }

    res.status(201).json(job);
  } catch (err) {
    if (capConsumed && recruiterId) {
      await refundDailyCap(recruiterId, "job_post", capDay);
    }
    next(err);
  }
}

export async function updateJob(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const roles = req.user?.roles || req.auth?.roles;
    const hasRecruiterRole = roles ? roles.includes("recruiter") : req.auth?.role === "recruiter";
    if (!hasRecruiterRole) {
      next(new AppError(403, "Access restricted to recruiters"));
      return;
    }

    const job = await JobModel.findById(req.params["id"]);
    if (!job) {
      next(new AppError(404, "Job not found"));
      return;
    }

    if (String(job.recruiter) !== req.auth?.userId) {
      next(new AppError(403, "Not authorised to update this job"));
      return;
    }

    // Lock owner modifications while under moderation (ADMIN-001 §6.2)
    if (
      job.moderationStatus === "under_review" ||
      job.moderationStatus === "actioned"
    ) {
      next(
        new AppError(
          403,
          "This job listing is currently under moderation review and cannot be modified or resumed.",
          "MODERATION_LOCKED"
        )
      );
      return;
    }

    const allowed = [
      "title",
      "company",
      "category",
      "subcategory",
      "audience",
      "type",
      "location",
      "address",
      "pay",
      "salary",
      "description",
      "skills",
      "openings",
      "radiusKm",
      "contactPreference",
      "resumePolicy",
      "status",
      "isActive",
      "latitude",
      "longitude",
    ] as const;

    const body = req.body as Record<string, unknown>;
    const update: Record<string, unknown> = {};
    for (const key of allowed) {
      if (key in body) update[key] = body[key];
    }

    const updateGeo = body["geoLocation"] as
      | { type?: string; coordinates?: [number, number] }
      | undefined;

    if (
      typeof body["latitude"] === "number" &&
      typeof body["longitude"] === "number"
    ) {
      update["geoLocation"] = {
        type: "Point",
        coordinates: [body["longitude"], body["latitude"]],
      };
    } else if (
      updateGeo?.coordinates &&
      Array.isArray(updateGeo.coordinates) &&
      updateGeo.coordinates.length === 2
    ) {
      update["longitude"] = updateGeo.coordinates[0];
      update["latitude"] = updateGeo.coordinates[1];
      update["geoLocation"] = {
        type: "Point",
        coordinates: [updateGeo.coordinates[0], updateGeo.coordinates[1]],
      };
    }

    const isFirstActivation =
      job.status === "draft" && update["status"] === "active" && !job.fanoutStatus;
    if (isFirstActivation) {
      update["fanoutStatus"] = "pending";
    }

    const updated = await JobModel.findByIdAndUpdate(
      req.params["id"],
      { $set: update },
      { new: true, runValidators: true }
    ).lean();

    if (isFirstActivation && updated) {
      setImmediate(() => {
        void processJobAlertFanout(updated._id);
      });
    }

    res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function deleteJob(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const roles = req.user?.roles || req.auth?.roles;
    const hasRecruiterRole = roles ? roles.includes("recruiter") : req.auth?.role === "recruiter";
    if (!hasRecruiterRole) {
      next(new AppError(403, "Access restricted to recruiters"));
      return;
    }

    const job = await JobModel.findById(req.params["id"]);
    if (!job) {
      next(new AppError(404, "Job not found"));
      return;
    }

    if (String(job.recruiter) !== req.auth?.userId) {
      next(new AppError(403, "Not authorised to delete this job"));
      return;
    }

    await job.deleteOne();
    res.json({ message: "Job deleted successfully" });
  } catch (err) {
    next(err);
  }
}

export async function getMyJobs(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const roles = req.user?.roles || req.auth?.roles;
    const hasRecruiterRole = roles ? roles.includes("recruiter") : req.auth?.role === "recruiter";
    if (!hasRecruiterRole) {
      next(new AppError(403, "Access restricted to recruiters"));
      return;
    }

    if (!req.auth?.userId) {
      next(new AppError(401, "Authentication required"));
      return;
    }
    const jobs = await JobModel.find({ recruiter: req.auth.userId })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ jobs, total: jobs.length });
  } catch (err) {
    next(err);
  }
}
