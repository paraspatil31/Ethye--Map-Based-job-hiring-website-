import { type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { BusinessModel, OfferModel } from "../models/index.js";
import { AppError } from "../middlewares/error.middleware.js";

const createOfferSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    description: z.string().trim().max(500).optional(),
    imageUrl: z.string().trim().url().optional(),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
  })
  .strict();

const updateOfferSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(500).optional(),
    imageUrl: z.string().trim().url().optional(),
    startsAt: z.string().datetime().optional(),
    endsAt: z.string().datetime().optional(),
    status: z.enum(["active", "paused"]).optional(),
  })
  .strict();

export async function listMyOffers(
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
      next(new AppError(403, "Only business owners can manage offers"));
      return;
    }

    const offers = await OfferModel.find({
      ownerUserId: req.auth.userId,
      status: { $ne: "removed" },
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({ offers });
  } catch (err) {
    next(err);
  }
}

export async function createOffer(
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
      next(new AppError(403, "Only business owners can create offers"));
      return;
    }

    const parsed = createOfferSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(400, parsed.error.issues[0]?.message || "Invalid offer payload", "VALIDATION_ERROR"));
      return;
    }

    const startsAt = new Date(parsed.data.startsAt);
    const endsAt = new Date(parsed.data.endsAt);
    if (endsAt <= startsAt) {
      next(new AppError(400, "Offer end time must be after start time", "VALIDATION_ERROR"));
      return;
    }

    const business = await BusinessModel.findOne({ ownerUserId: req.auth.userId }).lean();
    if (!business) {
      next(new AppError(404, "Please create a business profile first", "NOT_FOUND"));
      return;
    }

    const offer = await OfferModel.create({
      businessId: business._id,
      ownerUserId: req.auth.userId,
      title: parsed.data.title,
      description: parsed.data.description,
      imageUrl: parsed.data.imageUrl,
      startsAt,
      endsAt,
      status: "active",
    });

    res.status(201).json({ offer });
  } catch (err) {
    next(err);
  }
}

export async function updateOffer(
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
      next(new AppError(403, "Only business owners can update offers"));
      return;
    }

    const parsed = updateOfferSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(400, parsed.error.issues[0]?.message || "Invalid offer update", "VALIDATION_ERROR"));
      return;
    }

    const existing = await OfferModel.findOne({
      _id: req.params["id"],
      ownerUserId: req.auth.userId,
    });
    if (!existing) {
      next(new AppError(404, "Offer not found", "NOT_FOUND"));
      return;
    }

    if (existing.moderationStatus === "under_review" || existing.moderationStatus === "actioned") {
      next(new AppError(403, "Offer is locked by moderation", "MODERATION_LOCKED"));
      return;
    }

    const nextStarts = parsed.data.startsAt ? new Date(parsed.data.startsAt) : existing.startsAt;
    const nextEnds = parsed.data.endsAt ? new Date(parsed.data.endsAt) : existing.endsAt;
    if (nextEnds <= nextStarts) {
      next(new AppError(400, "Offer end time must be after start time", "VALIDATION_ERROR"));
      return;
    }

    if (parsed.data.title !== undefined) existing.title = parsed.data.title;
    if (parsed.data.description !== undefined) existing.description = parsed.data.description;
    if (parsed.data.imageUrl !== undefined) existing.imageUrl = parsed.data.imageUrl;
    if (parsed.data.status !== undefined) existing.status = parsed.data.status;
    existing.startsAt = nextStarts;
    existing.endsAt = nextEnds;

    await existing.save();
    res.json({ offer: existing });
  } catch (err) {
    next(err);
  }
}

export async function deleteOffer(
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
      next(new AppError(403, "Only business owners can delete offers"));
      return;
    }

    const deleted = await OfferModel.findOneAndDelete({
      _id: req.params["id"],
      ownerUserId: req.auth.userId,
    });
    if (!deleted) {
      next(new AppError(404, "Offer not found", "NOT_FOUND"));
      return;
    }

    res.json({ success: true, message: "Offer deleted" });
  } catch (err) {
    next(err);
  }
}
