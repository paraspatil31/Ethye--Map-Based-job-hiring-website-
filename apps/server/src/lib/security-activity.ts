import type { Request } from "express";
import type mongoose from "mongoose";
import {
  LoginActivityModel,
  NotificationModel,
  type SecurityEventType,
} from "../models/index.js";
import { getClientIp } from "../middleware/rate-limit.js";

const ALERT_TITLES: Partial<Record<SecurityEventType, { title: string; message: string }>> = {
  password_changed: {
    title: "Password changed",
    message: "Your account password was changed and other sessions were signed out.",
  },
  password_reset: {
    title: "Password reset completed",
    message: "Your password was reset and all previous sessions were signed out.",
  },
  totp_enabled: {
    title: "Two-factor authentication enabled",
    message: "Authenticator app 2FA has been enabled on your account.",
  },
  totp_disabled: {
    title: "Two-factor authentication disabled",
    message: "Authenticator app 2FA was turned off on your account.",
  },
  recovery_code_used: {
    title: "2FA recovery code used",
    message: "A single-use recovery code was used to sign in to your account.",
  },
  token_reuse_detected: {
    title: "Security alert: suspicious session activity",
    message: "Refresh token reuse was detected. All active sessions have been revoked.",
  },
  logout_all: {
    title: "Signed out of all devices",
    message: "All active sessions on your account were signed out.",
  },
};

export async function recordSecurityEvent(params: {
  userId: string | mongoose.Types.ObjectId;
  eventType: SecurityEventType;
  success?: boolean;
  req?: Request;
  forRole?: "seeker" | "recruiter";
  notify?: boolean;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const {
    userId,
    eventType,
    success = true,
    req,
    forRole = "seeker",
    notify = false,
    metadata = {},
  } = params;

  const ip = req ? getClientIp(req) : undefined;
  const userAgent = req?.headers["user-agent"] || undefined;

  try {
    let isNewDevice = false;
    if (
      (eventType === "login_success" || eventType === "google_login") &&
      success &&
      ip
    ) {
      const priorMatch = await LoginActivityModel.findOne({
        userId,
        eventType: { $in: ["login_success", "google_login"] },
        success: true,
        ip,
      })
        .select("_id")
        .lean();
      isNewDevice = !priorMatch;
    }

    await LoginActivityModel.create({
      userId,
      eventType,
      success,
      ip,
      userAgent,
      metadata,
    });

    const alertTemplate = ALERT_TITLES[eventType];
    if (alertTemplate || notify || isNewDevice) {
      const title =
        alertTemplate?.title ??
        (isNewDevice ? "New sign-in detected" : "Security activity");
      const message =
        alertTemplate?.message ??
        (isNewDevice
          ? `A new sign-in occurred from ${ip || "an unfamiliar IP"}.`
          : "New security activity was recorded on your account.");

      await NotificationModel.create({
        userId,
        forRole,
        type: "system",
        title,
        message,
        link: "/profile",
        metadata: { eventType, ip, userAgent, ...metadata },
      });
    }
  } catch {
    // Never fail primary auth flows if activity logging encounters a transient error
  }
}
