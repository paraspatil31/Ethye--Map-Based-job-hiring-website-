import { type Request, type Response, type NextFunction } from "express";
import { UserModel } from "../models/index.js";
import { AppError } from "../middlewares/error.middleware.js";
import { serializeUser } from "../utils/serializers.js";

// Never expose password or live geolocation in user response DTOs
const SAFE_FIELDS = "-password -geoLocation";

export async function getMe(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.auth?.userId) {
      next(new AppError(401, "Authorisation required"));
      return;
    }
    const userDoc = await UserModel.findById(req.auth.userId).select("-password");
    if (!userDoc) {
      next(new AppError(404, "User not found"));
      return;
    }
    res.json(serializeUser(userDoc));
  } catch (err) {
    next(err);
  }
}

export async function getUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const targetId = req.params["id"];
    // Account owner check
    if (req.auth?.userId !== targetId) {
      next(new AppError(403, "Access restricted to account owner"));
      return;
    }
    const userDoc = await UserModel.findById(targetId).select(SAFE_FIELDS);
    if (!userDoc) {
      next(new AppError(404, "User not found"));
      return;
    }
    res.json(serializeUser(userDoc));
  } catch (err) {
    next(err);
  }
}

export async function updateUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const targetId = req.params["id"];
    if (req.auth?.userId !== targetId) {
      next(new AppError(403, "Access restricted to account owner"));
      return;
    }

    const allowed = [
      "fullName",
      "phone",
      "location",
      "companyName",
      "jobTitle",
      "skills",
      "preferredRadius",
      "preferredLanguage",
    ] as const;
    type AllowedKey = (typeof allowed)[number];

    const body = req.body as Record<string, unknown>;
    const update: Partial<Record<AllowedKey, unknown>> = {};
    for (const key of allowed) {
      if (key in body) update[key] = body[key];
    }

    const userDoc = await UserModel.findByIdAndUpdate(
      targetId,
      { $set: update },
      { new: true, runValidators: true }
    ).select(SAFE_FIELDS);

    if (!userDoc) {
      next(new AppError(404, "User not found"));
      return;
    }

    res.json(serializeUser(userDoc));
  } catch (err) {
    next(err);
  }
}

export async function deleteUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const targetId = req.params["id"];
    if (req.auth?.userId !== targetId) {
      next(new AppError(403, "Access restricted to account owner"));
      return;
    }

    const user = await UserModel.findById(targetId);
    if (!user) {
      next(new AppError(404, "User not found"));
      return;
    }

    // Cascade deletions for complete erasure
    const {
      RefreshTokenModel,
      DeviceModel,
      JobAlertModel,
      SavedJobModel,
      NotificationModel,
      SeekerProfileModel,
      ApplicationModel,
      JobModel,
    } = await import("../models/index.js");

    await Promise.all([
      RefreshTokenModel.deleteMany({ userId: targetId }),
      DeviceModel.deleteMany({ userId: targetId }),
      JobAlertModel.deleteMany({ userId: targetId }),
      SavedJobModel.deleteMany({ userId: targetId }),
      NotificationModel.deleteMany({ userId: targetId }),
      SeekerProfileModel.deleteMany({ userId: targetId }),
      ApplicationModel.updateMany(
        { seekerId: targetId },
        { $set: { status: "withdrawn", note: "[Withdrawn — Account deleted]" } }
      ),
      JobModel.updateMany(
        { recruiterId: targetId, status: "active" },
        { $set: { status: "paused" } }
      ),
      UserModel.findByIdAndDelete(targetId),
    ]);

    res.json({ message: "User deleted successfully" });
  } catch (err) {
    next(err);
  }
}
