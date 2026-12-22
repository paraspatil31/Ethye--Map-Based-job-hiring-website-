import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { type Request, type Response, type NextFunction } from "express";
import { BusinessModel, MediaModel } from "../models/index.js";
import { AppError } from "../middlewares/error.middleware.js";
import { processBusinessImage } from "../services/image-pipeline.service.js";

const MEDIA_DIR = path.resolve(process.cwd(), ".uploads", "media");

export async function listBusinessMedia(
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
      next(new AppError(403, "Only business owners can manage media"));
      return;
    }

    const media = await MediaModel.find({
      ownerUserId: req.auth.userId,
      moderationStatus: { $ne: "actioned" },
    })
      .sort({ createdAt: -1 })
      .limit(24)
      .lean();

    res.json({ media });
  } catch (err) {
    next(err);
  }
}

export async function uploadBusinessMedia(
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
      next(new AppError(403, "Only business owners can upload media"));
      return;
    }

    const business = await BusinessModel.findOne({ ownerUserId: req.auth.userId });

    const rawBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const processed = await processBusinessImage(rawBuffer);

    const ownerPrefix = business ? business._id.toString() : req.auth.userId;
    const fileName = `${ownerPrefix}-${crypto.randomBytes(8).toString("hex")}.webp`;
    await fsp.mkdir(MEDIA_DIR, { recursive: true });
    await fsp.writeFile(path.join(MEDIA_DIR, fileName), processed.buffer);

    const cdnBase = (process.env["MEDIA_CDN_URL"] || "").replace(/\/+$/, "");
    const url = cdnBase ? `${cdnBase}/media/${fileName}` : `/media/${fileName}`;

    const media = await MediaModel.create({
      ...(business ? { businessId: business._id } : {}),
      ownerUserId: req.auth.userId,
      key: `media/${fileName}`,
      url,
      mimeType: processed.mimeType,
      width: processed.width,
      height: processed.height,
      sizeBytes: processed.sizeBytes,
      exifStripped: true,
    });

    if (business) {
      const nextPhotos = [url, ...(business.photos || [])].slice(0, 12);
      business.photos = nextPhotos;
      await business.save();
    }

    res.status(201).json({ media });
  } catch (err) {
    next(err);
  }
}

export async function deleteBusinessMedia(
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
      next(new AppError(403, "Only business owners can delete media"));
      return;
    }

    const mediaId = String(req.params["id"] || "").trim();
    if (!/^[0-9a-fA-F]{24}$/.test(mediaId)) {
      next(new AppError(400, "Invalid media ID", "INVALID_ID"));
      return;
    }

    const media = await MediaModel.findOneAndDelete({
      _id: mediaId,
      ownerUserId: req.auth.userId,
    });
    if (!media) {
      next(new AppError(404, "Media asset not found", "NOT_FOUND"));
      return;
    }

    const fileName = path.basename(media.key);
    await fsp.unlink(path.join(MEDIA_DIR, fileName)).catch(() => {});
    if (media.businessId) {
      await BusinessModel.updateOne(
        { _id: media.businessId },
        { $pull: { photos: media.url } }
      );
    }

    res.json({ success: true, message: "Media deleted" });
  } catch (err) {
    next(err);
  }
}
