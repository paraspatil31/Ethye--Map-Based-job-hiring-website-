import { type Request, type Response, type NextFunction } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { OfferModel, BusinessModel, AdminAuditLogModel } from "../models/index.js";
import { AppError } from "../middlewares/error.middleware.js";
import { getClientIp } from "../middleware/rate-limit.js";

const moderateOfferSchema = z
  .object({
    action: z.enum(["claim", "clear", "remove", "restore"]),
    reasonCode: z.string().trim().min(2).max(80),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

const moderateBusinessSchema = z
  .object({
    action: z.enum(["suspend", "restore"]),
    reasonCode: z.string().trim().min(2).max(80),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export async function listAdminOffers(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const modStatus = req.query["moderationStatus"];
    const limit = Math.min(100, Math.max(1, Number(req.query["limit"]) || 30));
    const filter: Record<string, unknown> = {};
    if (typeof modStatus === "string" && ["clean", "flagged", "under_review", "actioned"].includes(modStatus)) {
      filter["moderationStatus"] = modStatus;
    }

    const [offers, total] = await Promise.all([
      OfferModel.find(filter).sort({ createdAt: -1 }).limit(limit).lean(),
      OfferModel.countDocuments(filter),
    ]);

    res.json({ offers, total });
  } catch (err) {
    next(err);
  }
}

export async function moderateAdminOffer(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawId = req.params["id"];
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, "Invalid offer ID");
    }

    const parsed = moderateOfferSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, parsed.error.issues[0]?.message || "Invalid moderation payload");
    }

    const adminId = req.user?.id || req.auth?.userId;
    if (!adminId) throw new AppError(401, "Admin authentication required");

    const offer = await OfferModel.findById(id);
    if (!offer) throw new AppError(404, "Offer not found");

    const before = { status: offer.status, moderationStatus: offer.moderationStatus };
    const { action, reasonCode, note } = parsed.data;

    if (action === "claim") {
      offer.moderationStatus = "under_review";
    } else if (action === "clear") {
      offer.moderationStatus = "clean";
    } else if (action === "remove") {
      offer.moderationStatus = "actioned";
      offer.status = "removed";
    } else if (action === "restore") {
      offer.moderationStatus = "clean";
      offer.status = "active";
    }
    offer.moderationReason = note ? `${reasonCode}: ${note}` : reasonCode;
    await offer.save();

    await AdminAuditLogModel.create({
      actorId: adminId,
      action: `offer.${action}`,
      targetType: "offer",
      targetId: offer._id,
      before,
      after: { status: offer.status, moderationStatus: offer.moderationStatus },
      reasonCode,
      note,
      ip: getClientIp(req),
      userAgent: req.headers["user-agent"],
    });

    res.json({ offer });
  } catch (err) {
    next(err);
  }
}

export async function listAdminBusinesses(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const modStatus = req.query["moderationStatus"];
    const limit = Math.min(100, Math.max(1, Number(req.query["limit"]) || 30));
    const filter: Record<string, unknown> = {};
    if (typeof modStatus === "string" && ["clean", "flagged", "under_review", "actioned"].includes(modStatus)) {
      filter["moderationStatus"] = modStatus;
    }

    const [businesses, total] = await Promise.all([
      BusinessModel.find(filter).sort({ createdAt: -1 }).limit(limit).lean(),
      BusinessModel.countDocuments(filter),
    ]);

    res.json({ businesses, total });
  } catch (err) {
    next(err);
  }
}

export async function moderateAdminBusiness(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawId = req.params["id"];
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, "Invalid business ID");
    }

    const parsed = moderateBusinessSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, parsed.error.issues[0]?.message || "Invalid moderation payload");
    }

    const adminId = req.user?.id || req.auth?.userId;
    if (!adminId) throw new AppError(401, "Admin authentication required");

    const business = await BusinessModel.findById(id);
    if (!business) throw new AppError(404, "Business not found");

    const before = { moderationStatus: business.moderationStatus };
    const { action, reasonCode, note } = parsed.data;

    business.moderationStatus = action === "suspend" ? "actioned" : "clean";
    business.moderationReason = note ? `${reasonCode}: ${note}` : reasonCode;
    await business.save();

    await AdminAuditLogModel.create({
      actorId: adminId,
      action: `business.${action}`,
      targetType: "business",
      targetId: business._id,
      before,
      after: { moderationStatus: business.moderationStatus },
      reasonCode,
      note,
      ip: getClientIp(req),
      userAgent: req.headers["user-agent"],
    });

    res.json({ business });
  } catch (err) {
    next(err);
  }
}
