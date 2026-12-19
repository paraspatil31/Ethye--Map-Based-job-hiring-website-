import crypto from "node:crypto";
import { type Request, type Response } from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { RefreshTokenModel, UserModel, type IUser } from "../models/index.js";
import { AppError } from "../middlewares/error.middleware.js";
import { getClientIp } from "../middleware/rate-limit.js";
import { recordSecurityEvent } from "./security-activity.js";

const REFRESH_TOKEN_EXPIRY_DAYS = 30;
export const REFRESH_COOKIE_NAME = "refreshToken";
export const REFRESH_COOKIE_PATH = "/api/auth";

export function signAccessToken(
  userId: string,
  tokenVersion = 0,
  role = "seeker",
  email?: string,
  emailVerified = false
): string {
  const secret = process.env["JWT_SECRET"];
  if (!secret) throw new AppError(500, "JWT_SECRET is not set");
  return jwt.sign(
    { userId, tokenVersion, role, email, emailVerified },
    secret,
    { expiresIn: "15m", algorithm: "HS256" }
  );
}

export function generateRefreshToken(): string {
  return crypto.randomBytes(40).toString("hex");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function setRefreshTokenCookie(
  res: Response,
  token: string,
  expiresAt: Date
): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: REFRESH_COOKIE_PATH,
    expires: expiresAt,
  });
}

export function clearRefreshTokenCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: REFRESH_COOKIE_PATH,
  });
}

export async function createSession(params: {
  userId: string | mongoose.Types.ObjectId;
  req: Request;
  res: Response;
}): Promise<{ refreshToken: string; expiresAt: Date }> {
  const { userId, req, res } = params;
  const refreshToken = generateRefreshToken();
  const tokenHash = hashToken(refreshToken);
  const expiresAt = new Date(
    Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000
  );

  const clientIp = getClientIp(req);
  const userAgent = req.headers["user-agent"] || undefined;

  await RefreshTokenModel.create({
    userId,
    familyId: crypto.randomUUID(),
    tokenHash,
    expiresAt,
    createdByIp: clientIp,
    userAgent,
    lastUsedAt: new Date(),
  });

  setRefreshTokenCookie(res, refreshToken, expiresAt);

  return { refreshToken, expiresAt };
}

export async function rotateSession(
  oldRefreshToken: string,
  req: Request,
  res: Response
): Promise<{ newAccessToken: string; user: IUser; newRefreshToken: string }> {
  if (!oldRefreshToken || typeof oldRefreshToken !== "string") {
    clearRefreshTokenCookie(res);
    throw new AppError(401, "No refresh token provided", "INVALID_REFRESH_TOKEN");
  }

  const oldHash = hashToken(oldRefreshToken);
  const newRefreshToken = generateRefreshToken();
  const newHash = hashToken(newRefreshToken);
  const now = new Date();

  // Atomically claim and rotate the refresh token to prevent concurrent refresh races
  const session = await RefreshTokenModel.findOneAndUpdate(
    {
      tokenHash: oldHash,
      revokedAt: null,
      replacedByTokenHash: null,
      expiresAt: { $gt: now },
    },
    {
      $set: {
        revokedAt: now,
        replacedByTokenHash: newHash,
        lastUsedAt: now,
      },
    },
    { new: false }
  );

  if (!session) {
    const existing = await RefreshTokenModel.findOne({ tokenHash: oldHash });
    if (!existing) {
      clearRefreshTokenCookie(res);
      throw new AppError(401, "Invalid refresh token", "INVALID_REFRESH_TOKEN");
    }

    // Reuse Detection: A rotated token (replacedByTokenHash) was replayed!
    if (existing.replacedByTokenHash) {
      if (existing.familyId) {
        await RefreshTokenModel.updateMany(
          { familyId: existing.familyId },
          { revokedAt: new Date() }
        );
      }
      await RefreshTokenModel.updateMany(
        { userId: existing.userId },
        { revokedAt: new Date() }
      );
      await UserModel.updateOne(
        { _id: existing.userId },
        { $inc: { tokenVersion: 1 } }
      );
      await recordSecurityEvent({
        userId: existing.userId,
        eventType: "token_reuse_detected",
        success: false,
        req,
        notify: true,
        metadata: { familyId: existing.familyId },
      });
      clearRefreshTokenCookie(res);
      throw new AppError(
        401,
        "Security alert: Token reuse detected. All sessions terminated.",
        "TOKEN_REUSE_DETECTED"
      );
    }

    if (existing.revokedAt) {
      clearRefreshTokenCookie(res);
      throw new AppError(401, "Session has been revoked", "REFRESH_TOKEN_REVOKED");
    }

    clearRefreshTokenCookie(res);
    throw new AppError(
      401,
      "Refresh token expired. Please sign in again.",
      "REFRESH_TOKEN_EXPIRED"
    );
  }

  // Fetch user
  const user = await UserModel.findById(session.userId);
  if (!user || user.status === "banned" || user.status === "suspended") {
    clearRefreshTokenCookie(res);
    throw new AppError(403, "Account is suspended or does not exist");
  }

  const expiresAt = new Date(
    Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000
  );
  const familyId = session.familyId || crypto.randomUUID();

  // Create new session document in the same family
  const clientIp = getClientIp(req);
  const userAgent = req.headers["user-agent"] || undefined;
  await RefreshTokenModel.create({
    userId: user._id,
    familyId,
    tokenHash: newHash,
    expiresAt,
    createdByIp: clientIp,
    userAgent,
    lastUsedAt: now,
  });

  // Set new cookie
  setRefreshTokenCookie(res, newRefreshToken, expiresAt);

  // Generate fresh 15-minute access token
  const newAccessToken = signAccessToken(
    String(user._id),
    user.tokenVersion ?? 0,
    user.activeRole || "seeker",
    user.email,
    user.emailVerified
  );

  return { newAccessToken, user, newRefreshToken };
}

export async function revokeSession(
  refreshToken: string,
  res: Response
): Promise<void> {
  clearRefreshTokenCookie(res);
  if (!refreshToken || typeof refreshToken !== "string") return;

  const tokenHash = hashToken(refreshToken);
  await RefreshTokenModel.updateOne(
    { tokenHash },
    { revokedAt: new Date() }
  );
}

export async function revokeAllUserSessions(
  userId: string | mongoose.Types.ObjectId,
  res: Response
): Promise<void> {
  clearRefreshTokenCookie(res);
  await RefreshTokenModel.updateMany(
    { userId },
    { revokedAt: new Date() }
  );
  await UserModel.updateOne(
    { _id: userId },
    { $inc: { tokenVersion: 1 } }
  );
}

export async function createMobileSession(params: {
  userId: string | mongoose.Types.ObjectId;
  req: Request;
  platform?: string;
  deviceLabel?: string;
}): Promise<{ refreshToken: string; expiresAt: Date }> {
  const { userId, req, platform = "android", deviceLabel } = params;
  const refreshToken = generateRefreshToken();
  const tokenHash = hashToken(refreshToken);
  const expiresAt = new Date(
    Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000
  );

  const clientIp = getClientIp(req);
  const userAgent = req.headers["user-agent"] || undefined;

  await RefreshTokenModel.create({
    userId,
    familyId: crypto.randomUUID(),
    tokenHash,
    expiresAt,
    createdByIp: clientIp,
    userAgent,
    platform,
    deviceLabel,
    lastUsedAt: new Date(),
  });

  return { refreshToken, expiresAt };
}

export async function rotateMobileSession(
  oldRefreshToken: string,
  req: Request,
  deviceLabel?: string
): Promise<{ newAccessToken: string; user: IUser; newRefreshToken: string; expiresAt: Date }> {
  if (!oldRefreshToken || typeof oldRefreshToken !== "string") {
    throw new AppError(401, "No refresh token provided", "INVALID_REFRESH_TOKEN");
  }

  const oldHash = hashToken(oldRefreshToken);
  const newRefreshToken = generateRefreshToken();
  const newHash = hashToken(newRefreshToken);
  const now = new Date();

  const session = await RefreshTokenModel.findOneAndUpdate(
    {
      tokenHash: oldHash,
      revokedAt: null,
      replacedByTokenHash: null,
      expiresAt: { $gt: now },
    },
    {
      $set: {
        revokedAt: now,
        replacedByTokenHash: newHash,
        lastUsedAt: now,
      },
    },
    { new: false }
  );

  if (!session) {
    const existing = await RefreshTokenModel.findOne({ tokenHash: oldHash });
    if (!existing) {
      throw new AppError(401, "Invalid refresh token", "INVALID_REFRESH_TOKEN");
    }

    // Reuse Detection: A rotated token (replacedByTokenHash) was replayed!
    if (existing.replacedByTokenHash) {
      if (existing.familyId) {
        await RefreshTokenModel.updateMany(
          { familyId: existing.familyId },
          { revokedAt: new Date() }
        );
      }
      await RefreshTokenModel.updateMany(
        { userId: existing.userId },
        { revokedAt: new Date() }
      );
      await UserModel.updateOne(
        { _id: existing.userId },
        { $inc: { tokenVersion: 1 } }
      );
      await recordSecurityEvent({
        userId: existing.userId,
        eventType: "token_reuse_detected",
        success: false,
        req,
        notify: true,
        metadata: { familyId: existing.familyId, platform: existing.platform },
      });
      throw new AppError(
        401,
        "Security alert: Token reuse detected. All sessions terminated.",
        "TOKEN_REUSE_DETECTED"
      );
    }

    if (existing.revokedAt) {
      throw new AppError(401, "Session has been revoked", "REFRESH_TOKEN_REVOKED");
    }

    throw new AppError(
      401,
      "Refresh token expired. Please sign in again.",
      "REFRESH_TOKEN_EXPIRED"
    );
  }

  // Fetch user
  const user = await UserModel.findById(session.userId);
  if (!user || user.status === "banned" || user.status === "suspended") {
    throw new AppError(403, "Account is suspended or does not exist");
  }

  const expiresAt = new Date(
    Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000
  );
  const familyId = session.familyId || crypto.randomUUID();

  // Create new session document
  const clientIp = getClientIp(req);
  const userAgent = req.headers["user-agent"] || undefined;
  await RefreshTokenModel.create({
    userId: user._id,
    familyId,
    tokenHash: newHash,
    expiresAt,
    createdByIp: clientIp,
    userAgent,
    platform: session.platform || "android",
    deviceLabel: deviceLabel || session.deviceLabel,
    lastUsedAt: now,
  });

  // Generate fresh 15-minute access token
  const newAccessToken = signAccessToken(
    String(user._id),
    user.tokenVersion ?? 0,
    user.activeRole || "seeker",
    user.email,
    user.emailVerified
  );

  return { newAccessToken, user, newRefreshToken, expiresAt };
}

export async function revokeMobileSession(refreshToken: string): Promise<void> {
  if (!refreshToken || typeof refreshToken !== "string") return;
  const tokenHash = hashToken(refreshToken);
  await RefreshTokenModel.updateOne(
    { tokenHash },
    { revokedAt: new Date() }
  );
}

export async function revokeAllMobileUserSessions(
  userId: string | mongoose.Types.ObjectId
): Promise<void> {
  await RefreshTokenModel.updateMany(
    { userId },
    { revokedAt: new Date() }
  );
  await UserModel.updateOne(
    { _id: userId },
    { $inc: { tokenVersion: 1 } }
  );
}

export const ADMIN_REFRESH_COOKIE_NAME = "adminRefreshToken";
export const ADMIN_REFRESH_COOKIE_PATH = "/api/admin/auth";

export function signAdminAccessToken(
  userId: string,
  tokenVersion = 0,
  email?: string
): string {
  const secret = process.env["JWT_SECRET"];
  if (!secret) throw new AppError(500, "JWT_SECRET is not set");
  return jwt.sign(
    { userId, tokenVersion, role: "admin", roles: ["admin"], email, adminSession: true },
    secret,
    { expiresIn: "15m", algorithm: "HS256" }
  );
}

export function signAdminReauthToken(
  userId: string,
  tokenVersion = 0
): string {
  const secret = process.env["JWT_SECRET"];
  if (!secret) throw new AppError(500, "JWT_SECRET is not set");
  return jwt.sign(
    { userId, tokenVersion, type: "admin_reauth" },
    secret,
    { expiresIn: "15m", algorithm: "HS256" }
  );
}

export function setAdminRefreshTokenCookie(
  res: Response,
  token: string,
  expiresAt: Date
): void {
  res.cookie(ADMIN_REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: ADMIN_REFRESH_COOKIE_PATH,
    expires: expiresAt,
  });
}

export function clearAdminRefreshTokenCookie(res: Response): void {
  res.clearCookie(ADMIN_REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: ADMIN_REFRESH_COOKIE_PATH,
  });
}

