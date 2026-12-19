import { type Request, type Response, type NextFunction } from "express";
import mongoose from "mongoose";
import { DeviceModel } from "../models/device.model.js";
import { AppError } from "../middlewares/error.middleware.js";

const MAX_DEVICES_PER_USER = 5;

/**
 * POST /api/me/devices
 * Register or update a mobile device token for push notifications
 */
export async function registerDevice(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = (req as any).auth?.userId;
    if (!userId) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    const { token, platform, appVersion, locale } = req.body as {
      token?: string;
      platform?: string;
      appVersion?: string;
      locale?: string;
    };

    if (!token || typeof token !== "string" || !token.trim()) {
      next(new AppError(400, "Device token is required"));
      return;
    }

    const cleanToken = token.trim();
    const cleanPlatform = platform === "ios" ? "ios" : "android";

    const device = await DeviceModel.findOneAndUpdate(
      { token: cleanToken },
      {
        userId: new mongoose.Types.ObjectId(userId),
        platform: cleanPlatform,
        appVersion: appVersion ? String(appVersion).slice(0, 32) : undefined,
        locale: locale ? String(locale).slice(0, 10) : "en",
      },
      { upsert: true, new: true }
    );

    // Enforce max devices cap per user (prune oldest)
    const count = await DeviceModel.countDocuments({ userId });
    if (count > MAX_DEVICES_PER_USER) {
      const oldest = await DeviceModel.find({ userId })
        .sort({ updatedAt: 1 })
        .limit(count - MAX_DEVICES_PER_USER)
        .select("_id");
      const idsToDelete = oldest.map((d) => d._id);
      await DeviceModel.deleteMany({ _id: { $in: idsToDelete } });
    }

    res.status(200).json({
      success: true,
      device: {
        id: device._id,
        token: device.token,
        platform: device.platform,
        appVersion: device.appVersion,
        locale: device.locale,
        createdAt: device.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/me/devices/:id
 * Remove a device token by ID or by token string
 */
export async function deleteDevice(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = (req as any).auth?.userId;
    if (!userId) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    const rawId = req.params["id"];
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id || typeof id !== "string") {
      next(new AppError(400, "Device identifier is required"));
      return;
    }

    const userIdStr = String(userId);
    const isObjectId = mongoose.Types.ObjectId.isValid(id);
    const deleteFilter: Record<string, unknown> = {
      userId: new mongoose.Types.ObjectId(userIdStr),
    };

    if (isObjectId) {
      deleteFilter["$or"] = [{ _id: new mongoose.Types.ObjectId(id) }, { token: id }];
    } else {
      deleteFilter["token"] = id;
    }

    const deleted = await DeviceModel.findOneAndDelete(deleteFilter);
    if (!deleted) {
      next(new AppError(404, "Device not found or does not belong to you"));
      return;
    }

    res.json({ success: true, message: "Device unregistered successfully" });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/me/devices
 * List all devices registered for current user
 */
export async function listDevices(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = (req as any).auth?.userId;
    if (!userId) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    const devices = await DeviceModel.find({ userId }).sort({ createdAt: -1 });
    res.json({
      devices: devices.map((d) => ({
        id: d._id,
        token: d.token,
        platform: d.platform,
        appVersion: d.appVersion,
        locale: d.locale,
        createdAt: d.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
}
