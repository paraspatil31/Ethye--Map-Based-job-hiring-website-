import { type Request, type Response, type NextFunction } from "express";
import { Types } from "mongoose";
import { NotificationModel } from "../models/notification.model.js";
import { AppError } from "../middlewares/error.middleware.js";
import { serializeNotification } from "../utils/serializers.js";

/* ── GET /api/notifications ── */
export async function getNotifications(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.auth?.userId;
    if (!userId) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    const page = Math.max(1, parseInt(req.query["page"] as string, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query["limit"] as string, 10) || 20));
    const unreadOnly = req.query["unreadOnly"] === "true";

    const filter: Record<string, unknown> = {
      userId: new Types.ObjectId(userId),
    };
    if (unreadOnly) {
      filter["read"] = false;
    }

    const roleParam = req.query["forRole"] as string | undefined;
    const currentMode = roleParam || req.user?.activeRole || req.auth?.activeRole;
    if (currentMode && (currentMode === "seeker" || currentMode === "recruiter")) {
      filter["$or"] = [
        { forRole: currentMode },
        { forRole: { $exists: false } },
        { forRole: null },
      ];
    }

    const unreadFilter: Record<string, unknown> = {
      userId: new Types.ObjectId(userId),
      read: false,
    };
    if (currentMode && (currentMode === "seeker" || currentMode === "recruiter")) {
      unreadFilter["$or"] = [
        { forRole: currentMode },
        { forRole: { $exists: false } },
        { forRole: null },
      ];
    }

    const [notifications, total, unreadCount] = await Promise.all([
      NotificationModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      NotificationModel.countDocuments(filter),
      NotificationModel.countDocuments(unreadFilter),
    ]);

    res.json({
      notifications: notifications.map((n) => serializeNotification(n)),
      unreadCount,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
    });
  } catch (err) {
    next(err);
  }
}

/* ── PATCH /api/notifications/:id/read ── */
export async function markAsRead(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.auth?.userId;
    const rawId = req.params["id"];
    const notifId = Array.isArray(rawId) ? rawId[0] : rawId;

    if (!userId) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    if (!notifId || !Types.ObjectId.isValid(notifId)) {
      next(new AppError(400, "Invalid notification ID"));
      return;
    }

    const notification = await NotificationModel.findById(notifId);
    if (!notification) {
      next(new AppError(404, "Notification not found"));
      return;
    }

    if (String(notification.userId) !== userId) {
      next(new AppError(403, "You are not authorized to modify this notification"));
      return;
    }

    notification.read = true;
    await notification.save();

    res.json({
      message: "Notification marked as read",
      notification: serializeNotification(notification),
    });
  } catch (err) {
    next(err);
  }
}

/* ── POST /api/notifications/read-all ── */
export async function markAllAsRead(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.auth?.userId;
    if (!userId) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    const result = await NotificationModel.updateMany(
      {
        userId: new Types.ObjectId(userId),
        read: false,
      },
      {
        $set: { read: true },
      }
    );

    res.json({
      message: "All notifications marked as read",
      count: result.modifiedCount,
    });
  } catch (err) {
    next(err);
  }
}

/* ── DELETE /api/notifications/:id ── */
export async function deleteNotification(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.auth?.userId;
    const rawId = req.params["id"];
    const notifId = Array.isArray(rawId) ? rawId[0] : rawId;

    if (!userId) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    if (!notifId || !Types.ObjectId.isValid(notifId)) {
      next(new AppError(400, "Invalid notification ID"));
      return;
    }

    const notification = await NotificationModel.findById(notifId);
    if (!notification) {
      next(new AppError(404, "Notification not found"));
      return;
    }

    if (String(notification.userId) !== userId) {
      next(new AppError(403, "You are not authorized to delete this notification"));
      return;
    }

    await notification.deleteOne();

    res.json({
      message: "Notification deleted successfully",
    });
  } catch (err) {
    next(err);
  }
}
