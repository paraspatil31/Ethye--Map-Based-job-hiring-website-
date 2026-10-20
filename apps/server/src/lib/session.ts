import crypto from "node:crypto";
import { type Request, type Response } from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { RefreshTokenModel, UserModel, type IUser } from "../models/index.js";
import { AppError } from "../middlewares/error.middleware.js";
import { getClientIp } from "../middleware/rate-limit.js";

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
    tokenHash,
    expiresAt,
    createdByIp: clientIp,
    userAgent,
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
  const session = await RefreshTokenModel.findOne({ tokenHash: oldHash });

  if (!session) {
    clearRefreshTokenCookie(res);
    throw new AppError(401, "Invalid refresh token", "INVALID_REFRESH_TOKEN");
  }

  // Reuse Detection: Token was already revoked or replaced!
  if (session.revokedAt || session.replacedByTokenHash) {
    // Stolen / reused token detected — terminate ALL sessions for this user!
    await RefreshTokenModel.updateMany(
      { userId: session.userId },
      { revokedAt: new Date() }
    );
    await UserModel.updateOne(
      { _id: session.userId },
      { $inc: { tokenVersion: 1 } }
    );
    clearRefreshTokenCookie(res);
    throw new AppError(
      401,
      "Security alert: Token reuse detected. All sessions terminated.",
      "TOKEN_REUSE_DETECTED"
    );
  }

  // Check expiration
  if (session.expiresAt.getTime() < Date.now()) {
    clearRefreshTokenCookie(res);
    throw new AppError(
      401,
      "Refresh token expired. Please sign in again.",
      "REFRESH_TOKEN_EXPIRED"
    );
  }

  // Fetch user
  const user = await UserModel.findById(session.userId);
  if (!user || user.status === "banned") {
    clearRefreshTokenCookie(res);
    throw new AppError(403, "Account is suspended or does not exist");
  }

  // Generate new refresh token
  const newRefreshToken = generateRefreshToken();
  const newHash = hashToken(newRefreshToken);
  const expiresAt = new Date(
    Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000
  );

  // Mark old session as revoked and record replacement
  session.revokedAt = new Date();
  session.replacedByTokenHash = newHash;
  await session.save();

  // Create new session document
  const clientIp = getClientIp(req);
  const userAgent = req.headers["user-agent"] || undefined;
  await RefreshTokenModel.create({
    userId: user._id,
    tokenHash: newHash,
    expiresAt,
    createdByIp: clientIp,
    userAgent,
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
