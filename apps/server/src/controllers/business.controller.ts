import crypto from "node:crypto";
import { type Request, type Response, type NextFunction } from "express";
import QRCode from "qrcode";
import { z } from "zod";
import { BUSINESS_TYPE_SLUGS, type BusinessTypeSlug } from "@workspace/shared";
import { BusinessModel, JobModel, OfferModel, DailyCounterModel, CampaignModel, BrandModel, type IBusiness } from "../models/index.js";
import { AppError } from "../middlewares/error.middleware.js";
import {
  isOpenNowIst,
  publicBusinessFilter,
  publicOfferFilter,
  type WeeklyHoursSlot,
} from "../utils/ist-time.js";

const mapBusinessesQuerySchema = z
  .object({
    swLat: z.coerce.number().min(-90).max(90).optional(),
    swLng: z.coerce.number().min(-180).max(180).optional(),
    neLat: z.coerce.number().min(-90).max(90).optional(),
    neLng: z.coerce.number().min(-180).max(180).optional(),
    zoom: z.coerce.number().min(1).max(22).optional(),
    businessType: z.enum(BUSINESS_TYPE_SLUGS).optional(),
    openNow: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    hasOffer: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    limit: z.coerce.number().int().min(1).max(200).default(100),
  })
  .strict();

const searchBusinessesQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(80),
    businessType: z.enum(BUSINESS_TYPE_SLUGS).optional(),
    swLat: z.coerce.number().min(-90).max(90).optional(),
    swLng: z.coerce.number().min(-180).max(180).optional(),
    neLat: z.coerce.number().min(-90).max(90).optional(),
    neLng: z.coerce.number().min(-180).max(180).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(30),
  })
  .strict();

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildBoundsFilter(params: {
  swLat?: number;
  swLng?: number;
  neLat?: number;
  neLng?: number;
}): Record<string, unknown> | null {
  const { swLat, swLng, neLat, neLng } = params;
  if (
    swLat !== undefined &&
    swLng !== undefined &&
    neLat !== undefined &&
    neLng !== undefined
  ) {
    return {
      location: {
        $geoWithin: {
          $box: [
            [swLng, swLat],
            [neLng, neLat],
          ],
        },
      },
    };
  }
  return null;
}

async function buildMapPins(businesses: Array<Pick<IBusiness, "_id" | "name" | "businessType" | "category" | "address" | "location" | "logo" | "bannerImage" | "verification" | "weeklyHours">>, now: Date) {
  const ids = businesses.map((b) => b._id);
  const activeOffers =
    ids.length > 0
      ? await OfferModel.find({
          businessId: { $in: ids },
          ...publicOfferFilter(now),
        })
          .select({ businessId: 1, title: 1 })
          .sort({ endsAt: 1 })
          .lean()
      : [];

  const activeCampaigns =
    ids.length > 0
      ? await CampaignModel.find({
          businessId: { $in: ids },
          status: "active",
          startsAt: { $lte: now },
          endsAt: { $gte: now },
        })
          .select({ businessId: 1 })
          .lean()
      : [];

  const featuredBizIds = new Set(activeCampaigns.map((c) => String(c.businessId)));

  const offerByBizId = new Map<string, string>();
  for (const offer of activeOffers) {
    const key = String(offer.businessId);
    if (!offerByBizId.has(key)) {
      offerByBizId.set(key, offer.title);
    }
  }

  return businesses.map((b) => {
    const offerTitle = offerByBizId.get(String(b._id));
    const coords =
      b.location?.coordinates && b.location.coordinates.length === 2
        ? ([b.location.coordinates[0], b.location.coordinates[1]] as [number, number])
        : null;
    return {
      _id: String(b._id),
      name: b.name,
      businessType: b.businessType,
      category: b.category,
      address: b.address,
      coordinates: coords,
      logo: b.logo,
      bannerImage: b.bannerImage,
      isVerified: b.verification?.status === "verified",
      isOpenNow: isOpenNowIst(b.weeklyHours, now),
      hasActiveOffer: offerTitle !== undefined,
      ...(offerTitle ? { activeOfferTitle: offerTitle } : {}),
      isFeatured: featuredBizIds.has(String(b._id)),
    };
  });
}

const weeklyHoursSlotSchema = z.object({
  day: z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]),
  open: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM 24-hour format"),
  close: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM 24-hour format"),
  closed: z.boolean(),
});

/**
 * GET /api/me/business
 * Returns the authenticated employer's business profile
 */
export async function getMyBusiness(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.auth) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    if (req.auth.role !== "recruiter") {
      next(new AppError(403, "Only employers can access business profile"));
      return;
    }

    const business = await BusinessModel.findOne({
      ownerUserId: req.auth.userId,
    }).lean();

    res.json({ business });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/me/business
 * Creates or updates the authenticated employer's business profile
 */
export async function createOrUpdateMyBusiness(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.auth) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    if (req.auth.role !== "recruiter") {
      next(new AppError(403, "Only employers can manage business profile"));
      return;
    }

    const {
      name,
      category,
      businessType,
      description,
      phone,
      whatsapp,
      email,
      website,
      address,
      latitude,
      longitude,
      photos,
      logo,
      bannerImage,
      openingHours,
      weeklyHours,
    } = req.body as {
      name?: string;
      category?: string;
      businessType?: BusinessTypeSlug;
      description?: string;
      phone?: string;
      whatsapp?: string;
      email?: string;
      website?: string;
      address?: string;
      latitude?: number;
      longitude?: number;
      photos?: string[];
      logo?: string;
      bannerImage?: string;
      openingHours?: string;
      weeklyHours?: WeeklyHoursSlot[];
    };

    if (!name || !name.trim()) {
      next(new AppError(400, "Business name is required"));
      return;
    }

    if (!address || !address.trim()) {
      next(new AppError(400, "Business address is required"));
      return;
    }

    const updateDoc: Record<string, unknown> = {
      name: name.trim(),
      category: category?.trim() || "Retail & Shop Assistant",
      address: address.trim(),
      ownerUserId: req.auth.userId,
    };

    if (description !== undefined) updateDoc["description"] = description.trim();
    if (phone !== undefined) updateDoc["phone"] = phone.trim();
    if (whatsapp !== undefined) updateDoc["whatsapp"] = whatsapp.trim();
    if (email !== undefined) updateDoc["email"] = email.trim().toLowerCase();
    if (website !== undefined) {
      if (website.trim() && !isSafeHttpOrMediaUrl(website)) {
        next(new AppError(400, "Website URL must use http:// or https://", "VALIDATION_ERROR"));
        return;
      }
      updateDoc["website"] = website.trim();
    }
    if (photos !== undefined) {
      if (!Array.isArray(photos) || photos.some((p) => typeof p !== "string" || !isSafeHttpOrMediaUrl(p))) {
        next(new AppError(400, "Invalid photo URL", "VALIDATION_ERROR"));
        return;
      }
      updateDoc["photos"] = photos.map((p) => p.trim()).filter(Boolean).slice(0, 12);
    }
    if (logo !== undefined) {
      if (logo.trim() && !isSafeHttpOrMediaUrl(logo)) {
        next(new AppError(400, "Invalid logo URL", "VALIDATION_ERROR"));
        return;
      }
      updateDoc["logo"] = logo.trim();
    }
    if (bannerImage !== undefined) {
      if (bannerImage.trim() && !isSafeHttpOrMediaUrl(bannerImage)) {
        next(new AppError(400, "Invalid banner URL", "VALIDATION_ERROR"));
        return;
      }
      updateDoc["bannerImage"] = bannerImage.trim();
    }
    if (openingHours !== undefined) updateDoc["openingHours"] = openingHours.trim();
    if (businessType !== undefined) {
      if (!BUSINESS_TYPE_SLUGS.includes(businessType)) {
        next(new AppError(400, "Invalid businessType", "VALIDATION_ERROR"));
        return;
      }
      updateDoc["businessType"] = businessType;
    }
    if (weeklyHours !== undefined) {
      const parsedHours = z.array(weeklyHoursSlotSchema).max(7).safeParse(weeklyHours);
      if (!parsedHours.success) {
        next(new AppError(400, parsedHours.error.issues[0]?.message || "Invalid weeklyHours", "VALIDATION_ERROR"));
        return;
      }
      updateDoc["weeklyHours"] = parsedHours.data;
    }

    if (
      typeof latitude === "number" &&
      typeof longitude === "number" &&
      !isNaN(latitude) &&
      !isNaN(longitude)
    ) {
      updateDoc["latitude"] = latitude;
      updateDoc["longitude"] = longitude;
      updateDoc["location"] = {
        type: "Point",
        coordinates: [longitude, latitude],
      };
    }

    const business = await BusinessModel.findOneAndUpdate(
      { ownerUserId: req.auth.userId },
      { $set: updateDoc },
      { new: true, upsert: true, runValidators: true }
    );

    // Auto-link existing jobs without businessId to this business
    void JobModel.updateMany(
      {
        recruiter: req.auth.userId,
        $or: [{ businessId: { $exists: false } }, { businessId: null }],
      },
      { $set: { businessId: business._id } }
    ).exec();

    res.json({ business });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/businesses/:id
 * Public endpoint to view a business profile and its active job openings
 */
export async function getBusinessById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params["id"] || "").trim();
    if (!id || !/^[0-9a-fA-F]{24}$/.test(id)) {
      next(new AppError(400, "Valid business ID required", "INVALID_ID"));
      return;
    }

    const business = await BusinessModel.findOne({
      _id: id,
      ...publicBusinessFilter(),
    }).lean();
    if (!business) {
      next(new AppError(404, "Business not found"));
      return;
    }

    const now = new Date();
    const isOpenNow = isOpenNowIst(business.weeklyHours, now);

    // Fetch active, non-expired offers (IST/UTC instant) and active jobs in parallel
    const [activeOffers, activeJobs] = await Promise.all([
      OfferModel.find({
        businessId: business._id,
        ...publicOfferFilter(now),
      })
        .sort({ endsAt: 1 })
        .limit(10)
        .lean(),
      JobModel.find({
        $or: [{ businessId: business._id }, { recruiter: business.ownerUserId }],
        isActive: true,
        status: { $in: ["active", null, undefined] },
        moderationStatus: { $nin: ["under_review", "actioned"] },
      })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
    ]);

    // Fetch brand & sibling branches when this business is part of a multi-branch brand
    let brand: { _id: unknown; name: string; logo?: string; bannerImage?: string; verificationStatus: string } | null = null;
    let siblingBranches: Array<{ _id: string; name: string; branchName?: string; address: string }> = [];
    if (business.brandId) {
      const [brandDoc, siblings] = await Promise.all([
        BrandModel.findById(business.brandId).select({ name: 1, logo: 1, bannerImage: 1, verificationStatus: 1 }).lean(),
        BusinessModel.find({
          brandId: business.brandId,
          _id: { $ne: business._id },
          ...publicBusinessFilter(),
        })
          .select({ name: 1, branchName: 1, address: 1 })
          .limit(12)
          .lean(),
      ]);
      if (brandDoc) {
        brand = brandDoc;
        siblingBranches = siblings.map((s) => ({
          _id: String(s._id),
          name: s.name,
          ...(s.branchName ? { branchName: s.branchName } : {}),
          address: s.address,
        }));
      }
    }

    res.json({
      business: {
        ...business,
        logo: business.logo || brand?.logo,
        bannerImage: business.bannerImage || brand?.bannerImage,
        isOpenNow,
      },
      activeOffers,
      activeJobs,
      ...(brand ? { brand, siblingBranches } : {}),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/me/business/verify
 * Request business verification (GST / Shop Act / Photo)
 */
export async function requestVerification(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.auth) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    const { docType, docNumber } = req.body as {
      docType?: string;
      docNumber?: string;
    };

    const business = await BusinessModel.findOne({
      ownerUserId: req.auth.userId,
    });

    if (!business) {
      next(new AppError(404, "Please create a business profile first"));
      return;
    }

    business.verification = {
      status: "pending",
      docs: docNumber ? [`${docType || "DOC"}:${docNumber}`] : business.verification?.docs || [],
      notes: "Verification requested by employer",
    };

    await business.save();

    res.json({
      message: "Verification submitted for review",
      business,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/map/businesses (BIZ-004)
 * Returns slim business pins and active offer flags within map bounds.
 */
export async function getMapBusinesses(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = mapBusinessesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      next(new AppError(400, parsed.error.issues[0]?.message || "Invalid map query", "VALIDATION_ERROR"));
      return;
    }

    const { businessType, openNow, hasOffer, limit } = parsed.data;
    const query: Record<string, unknown> = { ...publicBusinessFilter() };
    const boundsFilter = buildBoundsFilter(parsed.data);
    if (boundsFilter) Object.assign(query, boundsFilter);
    if (businessType) query["businessType"] = businessType;

    // Fetch up to limit + 1 (or 250 when post-filtering by openNow/hasOffer) to compute truncated accurately
    const fetchCap = openNow !== undefined || hasOffer !== undefined ? 250 : limit + 1;
    const docs = await BusinessModel.find(query)
      .select({
        name: 1,
        businessType: 1,
        category: 1,
        address: 1,
        location: 1,
        logo: 1,
        bannerImage: 1,
        "verification.status": 1,
        weeklyHours: 1,
      })
      .limit(fetchCap)
      .lean();

    const now = new Date();
    let pins = await buildMapPins(docs, now);

    if (openNow !== undefined) {
      pins = pins.filter((p) => p.isOpenNow === openNow);
    }
    if (hasOffer !== undefined) {
      pins = pins.filter((p) => p.hasActiveOffer === hasOffer);
    }

    const truncated = pins.length > limit;
    const sliced = pins.slice(0, limit);

    res.json({
      businesses: sliced,
      total: sliced.length,
      truncated,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/businesses/search (BIZ-019)
 * Searches public businesses by name, address, or category (supports English + Devanagari).
 */
export async function searchBusinesses(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = searchBusinessesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      next(new AppError(400, parsed.error.issues[0]?.message || "Invalid search query", "VALIDATION_ERROR"));
      return;
    }

    const { q, businessType, limit } = parsed.data;
    const regex = new RegExp(escapeRegex(q), "i");
    const query: Record<string, unknown> = {
      ...publicBusinessFilter(),
      $or: [{ name: regex }, { address: regex }, { category: regex }],
    };

    const boundsFilter = buildBoundsFilter(parsed.data);
    if (boundsFilter) Object.assign(query, boundsFilter);
    if (businessType) query["businessType"] = businessType;

    const docs = await BusinessModel.find(query)
      .select({
        name: 1,
        businessType: 1,
        category: 1,
        address: 1,
        location: 1,
        logo: 1,
        bannerImage: 1,
        "verification.status": 1,
        weeklyHours: 1,
      })
      .limit(limit + 1)
      .lean();

    const truncated = docs.length > limit;
    const slicedDocs = docs.slice(0, limit);
    const pins = await buildMapPins(slicedDocs, new Date());

    res.json({
      businesses: pins,
      total: pins.length,
      truncated,
    });
  } catch (err) {
    next(err);
  }
}

const businessEventSchema = z
  .object({
    eventType: z.enum(["view", "call", "directions", "whatsapp", "qr_scan"]),
  })
  .strict();

const EVENT_FIELD_MAP: Record<
  z.infer<typeof businessEventSchema>["eventType"],
  "views" | "calls" | "directions" | "whatsappTaps" | "qrScans"
> = {
  view: "views",
  call: "calls",
  directions: "directions",
  whatsapp: "whatsappTaps",
  qr_scan: "qrScans",
};

const COUNTER_PRIVACY_THRESHOLD = 5;

function isSafeHttpOrMediaUrl(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("/media/")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function getIstDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * POST /api/businesses/:id/events (BIZ-009)
 * Increments daily totals-only counter without storing user ID, IP, or location.
 */
export async function recordBusinessEvent(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = businessEventSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(400, parsed.error.issues[0]?.message || "Invalid event type", "VALIDATION_ERROR"));
      return;
    }

    const business = await BusinessModel.findOne({
      _id: req.params["id"],
      ...publicBusinessFilter(),
    })
      .select({ _id: 1 })
      .lean();
    if (!business) {
      next(new AppError(404, "Business not found", "NOT_FOUND"));
      return;
    }

    const field = EVENT_FIELD_MAP[parsed.data.eventType];
    const dateIst = getIstDateString();

    await DailyCounterModel.updateOne(
      { businessId: business._id, dateIst },
      { $inc: { [field]: 1 } },
      { upsert: true }
    );

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/me/business/counters (BIZ-009)
 * Returns 30-day aggregate totals with small-count hiding (< 5 hidden as 0).
 */
export async function getMyBusinessCounters(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.auth) {
      next(new AppError(401, "Authentication required"));
      return;
    }
    if (req.auth.role !== "recruiter") {
      next(new AppError(403, "Only business owners can view business counters"));
      return;
    }

    const business = await BusinessModel.findOne({ ownerUserId: req.auth.userId })
      .select({ _id: 1 })
      .lean();
    if (!business) {
      next(new AppError(404, "Business profile not found", "NOT_FOUND"));
      return;
    }

    const days = 30;
    const cutoffDate = getIstDateString(new Date(Date.now() - days * 24 * 60 * 60 * 1000));

    const rows = await DailyCounterModel.find({
      businessId: business._id,
      dateIst: { $gte: cutoffDate },
    }).lean();

    let views = 0;
    let calls = 0;
    let directions = 0;
    let whatsappTaps = 0;
    let qrScans = 0;
    for (const r of rows) {
      views += r.views || 0;
      calls += r.calls || 0;
      directions += r.directions || 0;
      whatsappTaps += r.whatsappTaps || 0;
      qrScans += r.qrScans || 0;
    }

    const applyThreshold = (val: number): { value: number; hidden: boolean } =>
      val > 0 && val < COUNTER_PRIVACY_THRESHOLD
        ? { value: 0, hidden: true }
        : { value: val, hidden: false };

    const v = applyThreshold(views);
    const c = applyThreshold(calls);
    const d = applyThreshold(directions);
    const w = applyThreshold(whatsappTaps);
    const q = applyThreshold(qrScans);

    res.json({
      days,
      totals: {
        views: v.value,
        calls: c.value,
        directions: d.value,
        whatsappTaps: w.value,
        qrScans: q.value,
        hiddenBelowThreshold: v.hidden || c.hidden || d.hidden || w.hidden || q.hidden,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/businesses/:id/qr (BIZ-008)
 * Returns a short link (persisting shortCode if absent) and an inline SVG QR code.
 */
export async function getBusinessQr(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const idParam = String(req.params["id"] || "").trim();
    if (!idParam || !idParam.match(/^[0-9a-fA-F]{24}$/)) {
      next(new AppError(400, "Invalid business ID", "INVALID_ID"));
      return;
    }

    const business = await BusinessModel.findOne({
      _id: idParam,
      ...publicBusinessFilter(),
    });
    if (!business) {
      next(new AppError(404, "Business not found", "BUSINESS_NOT_FOUND"));
      return;
    }

    if (!business.shortCode) {
      // Generate a short, URL-safe base36/hex code and persist it
      let generated = "";
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const candidate = crypto.randomBytes(4).toString("hex");
        const exists = await BusinessModel.exists({ shortCode: candidate });
        if (!exists) {
          generated = candidate;
          break;
        }
      }
      if (!generated) {
        generated = `${String(business._id).slice(-6)}${crypto.randomBytes(2).toString("hex")}`;
      }
      business.shortCode = generated;
      await business.save();
    }

    const baseUrl = (process.env.PUBLIC_WEB_URL || "https://ethye.com").replace(/\/+$/, "");
    const targetPath = `/businesses/${String(business._id)}`;
    const shortUrl = `${baseUrl}/b/${business.shortCode}`;
    const qrTargetUrl = `${shortUrl}?qr=1`;
    const qrSvg = await QRCode.toString(qrTargetUrl, {
      type: "svg",
      margin: 2,
      width: 256,
    });

    res.json({
      shortCode: business.shortCode,
      shortUrl,
      targetPath,
      qrSvg,
    });
  } catch (err) {
    next(err);
  }
}
