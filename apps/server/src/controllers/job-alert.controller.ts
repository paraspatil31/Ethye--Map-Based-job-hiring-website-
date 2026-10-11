import { type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { Types } from "mongoose";
import { JobAlertModel, type IJobAlert } from "../models/job-alert.model.js";
import { UserModel } from "../models/user.model.js";
import { JOB_CATEGORIES, JOB_TYPES } from "../models/job.model.js";
import { AppError } from "../middlewares/error.middleware.js";

export function generateAlertTitle(params: {
  locationName: string;
  radiusKm: number;
  categories?: string[];
  jobTypes?: string[];
  minSalaryMonthly?: number;
}): string {
  const parts: string[] = [];
  if (params.categories && params.categories.length > 0) {
    if (params.categories.length <= 2) {
      parts.push(params.categories.join(", "));
    } else {
      parts.push(`${params.categories[0]} +${params.categories.length - 1}`);
    }
  } else {
    parts.push("All Jobs");
  }

  const loc = params.locationName.trim() || "Selected Area";
  parts.push(`in ${loc} (${params.radiusKm} km)`);

  let title = parts.join(" ");
  if (title.length > 120) {
    title = title.substring(0, 117) + "...";
  }
  return title;
}

const createAlertSchema = z.object({
  locationName: z.string().trim().min(1, "Location name is required").max(100, "Location name too long"),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  geoLocation: z
    .object({
      type: z.literal("Point"),
      coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
    })
    .optional(),
  radiusKm: z.number().int().min(1).max(50).default(10),
  categories: z.array(z.enum(JOB_CATEGORIES)).default([]),
  jobTypes: z.array(z.enum(JOB_TYPES)).default([]),
  minSalaryMonthly: z.number().min(0).optional(),
  isEnabled: z.boolean().default(true),
});

const updateAlertSchema = z.object({
  locationName: z.string().trim().min(1).max(100).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  geoLocation: z
    .object({
      type: z.literal("Point"),
      coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
    })
    .optional(),
  radiusKm: z.number().int().min(1).max(50).optional(),
  categories: z.array(z.enum(JOB_CATEGORIES)).optional(),
  jobTypes: z.array(z.enum(JOB_TYPES)).optional(),
  minSalaryMonthly: z.number().min(0).nullable().optional(),
  isEnabled: z.boolean().optional(),
});

function hasSeekerPermission(req: Request): boolean {
  const roles = req.user?.roles || req.auth?.roles;
  if (roles && roles.includes("seeker")) return true;
  if (req.auth?.role === "seeker" || req.user?.activeRole === "seeker") return true;
  return false;
}

export async function getMyAlerts(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!hasSeekerPermission(req) || !req.auth?.userId) {
      return next(new AppError(403, "Access restricted to job seekers", "FORBIDDEN"));
    }

    const userId = req.auth.userId;
    const alerts = await JobAlertModel.find({ userId }).sort({ createdAt: -1 }).lean();
    res.json({
      alerts,
      count: alerts.length,
      max: 5,
    });
  } catch (err) {
    next(err);
  }
}

export async function createAlert(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!hasSeekerPermission(req) || !req.auth?.userId) {
      return next(new AppError(403, "Access restricted to job seekers", "FORBIDDEN"));
    }

    const parsed = createAlertSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(
        new AppError(
          400,
          parsed.error.errors.map((e: z.ZodIssue) => e.message).join(", "),
          "VALIDATION_ERROR"
        )
      );
    }

    const data = parsed.data;
    const lat = data.lat ?? data.latitude ?? data.geoLocation?.coordinates[1];
    const lng = data.lng ?? data.longitude ?? data.geoLocation?.coordinates[0];

    if (lat === undefined || lng === undefined) {
      return next(
        new AppError(400, "Latitude and longitude coordinates are required", "VALIDATION_ERROR")
      );
    }

    const userId = req.auth.userId;

    // 1. Atomic check-and-increment user alertCount to guarantee cap of 5
    const user = await UserModel.findOneAndUpdate(
      { _id: userId, alertCount: { $lt: 5 } },
      { $inc: { alertCount: 1 } },
      { new: true }
    );

    if (!user) {
      return next(
        new AppError(
          409,
          "Maximum limit of 5 job alerts reached.",
          "ALERT_LIMIT"
        )
      );
    }

    const title = generateAlertTitle({
      locationName: data.locationName,
      radiusKm: data.radiusKm,
      categories: data.categories,
      jobTypes: data.jobTypes,
      minSalaryMonthly: data.minSalaryMonthly,
    });

    try {
      const alert = await JobAlertModel.create({
        userId: new Types.ObjectId(userId),
        title,
        locationName: data.locationName,
        geoLocation: {
          type: "Point",
          coordinates: [lng, lat],
        },
        radiusKm: data.radiusKm,
        categories: data.categories,
        jobTypes: data.jobTypes,
        minSalaryMonthly: data.minSalaryMonthly,
        isEnabled: data.isEnabled,
      });

      res.status(201).json(alert);
    } catch (createErr) {
      // Rollback counter if insert fails
      await UserModel.updateOne(
        { _id: userId, alertCount: { $gt: 0 } },
        { $inc: { alertCount: -1 } }
      );
      throw createErr;
    }
  } catch (err) {
    next(err);
  }
}

export async function updateAlert(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!hasSeekerPermission(req) || !req.auth?.userId) {
      return next(new AppError(403, "Access restricted to job seekers", "FORBIDDEN"));
    }

    const id = String(req.params["id"] || "");
    if (!Types.ObjectId.isValid(id)) {
      return next(new AppError(404, "Job alert not found"));
    }

    const parsed = updateAlertSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(
        new AppError(
          400,
          parsed.error.errors.map((e: z.ZodIssue) => e.message).join(", "),
          "VALIDATION_ERROR"
        )
      );
    }

    const userId = req.auth.userId;
    // Always query by {_id, userId}; other users' alerts return 404 (Privacy D2)
    const alert = await JobAlertModel.findOne({ _id: new Types.ObjectId(id), userId });
    if (!alert) {
      return next(new AppError(404, "Job alert not found"));
    }

    const data = parsed.data;

    if (data.locationName !== undefined) alert.locationName = data.locationName;
    if (data.radiusKm !== undefined) alert.radiusKm = data.radiusKm;
    if (data.categories !== undefined) alert.categories = data.categories;
    if (data.jobTypes !== undefined) alert.jobTypes = data.jobTypes;
    if (data.minSalaryMonthly !== undefined) {
      alert.minSalaryMonthly = data.minSalaryMonthly === null ? undefined : data.minSalaryMonthly;
    }
    if (data.isEnabled !== undefined) alert.isEnabled = data.isEnabled;

    const lat = data.lat ?? data.latitude ?? data.geoLocation?.coordinates[1];
    const lng = data.lng ?? data.longitude ?? data.geoLocation?.coordinates[0];
    if (lat !== undefined && lng !== undefined) {
      alert.geoLocation = {
        type: "Point",
        coordinates: [lng, lat],
      };
    }

    // Regenerate title if relevant fields changed
    alert.title = generateAlertTitle({
      locationName: alert.locationName,
      radiusKm: alert.radiusKm,
      categories: alert.categories,
      jobTypes: alert.jobTypes,
      minSalaryMonthly: alert.minSalaryMonthly,
    });

    await alert.save();
    res.json(alert);
  } catch (err) {
    next(err);
  }
}

export async function deleteAlert(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!hasSeekerPermission(req) || !req.auth?.userId) {
      return next(new AppError(403, "Access restricted to job seekers", "FORBIDDEN"));
    }

    const id = String(req.params["id"] || "");
    if (!Types.ObjectId.isValid(id)) {
      return next(new AppError(404, "Job alert not found"));
    }

    const userId = req.auth.userId;
    // Always query by {_id, userId}; other users' alerts return 404 (Privacy D2)
    const alert = await JobAlertModel.findOneAndDelete({ _id: new Types.ObjectId(id), userId });
    if (!alert) {
      return next(new AppError(404, "Job alert not found"));
    }

    // Atomically decrement user's alertCount
    await UserModel.updateOne(
      { _id: userId, alertCount: { $gt: 0 } },
      { $inc: { alertCount: -1 } }
    );

    res.json({ message: "Job alert deleted successfully" });
  } catch (err) {
    next(err);
  }
}
