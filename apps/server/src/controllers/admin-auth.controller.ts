import { type Request, type Response, type NextFunction } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { UserModel, RefreshTokenModel, AdminAuditLogModel } from "../models/index.js";
import { AppError } from "../middlewares/error.middleware.js";
import { getClientIp } from "../middleware/rate-limit.js";
import {
  generateTotpSecret,
  verifyTotpCode,
  getTotpAuthUrl,
} from "../utils/totp.js";
import {
  signAdminAccessToken,
  signAdminReauthToken,
  setAdminRefreshTokenCookie,
  clearAdminRefreshTokenCookie,
  ADMIN_REFRESH_COOKIE_NAME,
  generateRefreshToken,
  hashToken,
} from "../lib/session.js";
import { serializeAdminUser } from "../utils/serializers.js";

const ADMIN_SESSION_MAX_MS = 8 * 60 * 60 * 1000; // 8 hours absolute session max

/**
 * POST /api/admin/auth/login
 * Step 1 of admin authentication: verifies email and password,
 * then returns a temporary JWT for TOTP verification.
 */
export async function adminLogin(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email, password } = req.body;
    if (!email || typeof email !== "string" || !password || typeof password !== "string") {
      throw new AppError(400, "Email and password are required");
    }

    const user = await UserModel.findOne({ email: email.toLowerCase().trim() })
      .select("+password +totpSecret +totpEnabled");

    if (!user || !user.roles?.includes("admin")) {
      throw new AppError(401, "Invalid administrator credentials");
    }

    if (user.status !== "active") {
      throw new AppError(403, "Administrator account is suspended or banned");
    }

    if (!user.password) {
      throw new AppError(401, "Password login is not available for this account");
    }

    const passwordMatches = await bcrypt.compare(password, user.password);
    if (!passwordMatches) {
      throw new AppError(401, "Invalid administrator credentials");
    }

    const secret = process.env["JWT_SECRET"];
    if (!secret) throw new AppError(500, "Server misconfiguration");

    // Check if TOTP is configured
    if (!user.totpSecret) {
      const newTotpSecret = generateTotpSecret();
      user.totpSecret = newTotpSecret;
      await user.save();

      const qrUrl = getTotpAuthUrl(user.email, newTotpSecret);
      const tempToken = jwt.sign(
        { userId: String(user._id), type: "admin_totp_pending", tokenVersion: user.tokenVersion ?? 0 },
        secret,
        { expiresIn: "10m", algorithm: "HS256" }
      );

      res.status(200).json({
        requiresTotpSetup: true,
        tempToken,
        totpSecret: newTotpSecret,
        qrUrl,
        message: "2FA setup required. Scan the QR code or enter the secret in your authenticator app.",
      });
      return;
    }

    const tempToken = jwt.sign(
      { userId: String(user._id), type: "admin_totp_pending", tokenVersion: user.tokenVersion ?? 0 },
      secret,
      { expiresIn: "10m", algorithm: "HS256" }
    );

    res.status(200).json({
      requiresTotp: true,
      tempToken,
      message: "Please enter the 6-digit TOTP code from your authenticator app.",
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/admin/auth/verify-totp
 * Step 2: validates TOTP code and establishes the admin session.
 */
export async function adminVerifyTotp(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { tempToken, code } = req.body;
    if (!tempToken || typeof tempToken !== "string" || !code || typeof code !== "string") {
      throw new AppError(400, "Temporary token and 6-digit TOTP code are required");
    }

    const secret = process.env["JWT_SECRET"];
    if (!secret) throw new AppError(500, "Server misconfiguration");

    let payload: any;
    try {
      payload = jwt.verify(tempToken, secret, { algorithms: ["HS256"] });
    } catch {
      throw new AppError(401, "Temporary token expired or invalid. Please sign in again.");
    }

    if (payload.type !== "admin_totp_pending" || !payload.userId) {
      throw new AppError(401, "Invalid token type");
    }

    const user = await UserModel.findById(payload.userId).select("+totpSecret +totpEnabled");
    if (!user || !user.roles?.includes("admin") || user.status !== "active") {
      throw new AppError(401, "Administrator account invalid or inactive");
    }

    if (user.tokenVersion !== undefined && payload.tokenVersion !== undefined && payload.tokenVersion < user.tokenVersion) {
      throw new AppError(401, "Token revoked. Please sign in again.");
    }

    if (!user.totpSecret) {
      throw new AppError(400, "2FA has not been initiated for this account");
    }

    const isValidCode = verifyTotpCode(user.totpSecret, code.trim());
    if (!isValidCode) {
      throw new AppError(400, "Invalid 2FA code. Please check your authenticator and try again.");
    }

    if (!user.totpEnabled) {
      user.totpEnabled = true;
      await user.save();
    }

    // Generate short-lived access token (15 mins) and reauth token (15 mins)
    const accessToken = signAdminAccessToken(String(user._id), user.tokenVersion ?? 0, user.email);
    const reauthToken = signAdminReauthToken(String(user._id), user.tokenVersion ?? 0);

    // Create refresh token session (8 hour max lifetime for admin)
    const refreshToken = generateRefreshToken();
    const tokenHash = hashToken(refreshToken);
    const expiresAt = new Date(Date.now() + ADMIN_SESSION_MAX_MS);
    const clientIp = getClientIp(req);
    const userAgent = req.headers["user-agent"] || undefined;

    await RefreshTokenModel.create({
      userId: user._id,
      tokenHash,
      expiresAt,
      createdByIp: clientIp,
      userAgent,
      platform: "admin_web",
    });

    setAdminRefreshTokenCookie(res, refreshToken, expiresAt);

    // Log admin login to append-only audit trail
    await AdminAuditLogModel.create({
      actorId: user._id,
      actorEmail: user.email,
      action: "admin_login",
      targetType: "user",
      targetId: user._id,
      reasonCode: "AUTH_SUCCESS",
      note: "Administrator signed in with 2FA TOTP",
      ip: clientIp,
      userAgent,
    });

    res.status(200).json({
      accessToken,
      reauthToken,
      user: serializeAdminUser(user),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/admin/auth/refresh
 * Rotates the admin refresh session and issues a fresh 15-minute access token.
 */
export async function adminRefresh(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawRefreshToken =
      req.cookies?.[ADMIN_REFRESH_COOKIE_NAME] || req.body?.refreshToken;

    if (!rawRefreshToken || typeof rawRefreshToken !== "string") {
      clearAdminRefreshTokenCookie(res);
      throw new AppError(401, "No admin refresh token provided");
    }

    const oldHash = hashToken(rawRefreshToken);
    const session = await RefreshTokenModel.findOne({ tokenHash: oldHash });

    if (!session || session.revokedAt || session.replacedByTokenHash) {
      clearAdminRefreshTokenCookie(res);
      throw new AppError(401, "Invalid or revoked admin refresh token");
    }

    if (session.expiresAt.getTime() < Date.now()) {
      clearAdminRefreshTokenCookie(res);
      throw new AppError(401, "Admin session has expired. Please sign in again.");
    }

    const user = await UserModel.findById(session.userId);
    if (!user || !user.roles?.includes("admin") || user.status !== "active") {
      clearAdminRefreshTokenCookie(res);
      throw new AppError(403, "Administrator account suspended or invalid");
    }

    // Generate new refresh token
    const newRefreshToken = generateRefreshToken();
    const newHash = hashToken(newRefreshToken);
    const expiresAt = new Date(Date.now() + ADMIN_SESSION_MAX_MS);

    session.revokedAt = new Date();
    session.replacedByTokenHash = newHash;
    await session.save();

    const clientIp = getClientIp(req);
    const userAgent = req.headers["user-agent"] || undefined;

    await RefreshTokenModel.create({
      userId: user._id,
      tokenHash: newHash,
      expiresAt,
      createdByIp: clientIp,
      userAgent,
      platform: "admin_web",
    });

    setAdminRefreshTokenCookie(res, newRefreshToken, expiresAt);

    const accessToken = signAdminAccessToken(String(user._id), user.tokenVersion ?? 0, user.email);

    res.status(200).json({
      accessToken,
      user: serializeAdminUser(user),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/admin/auth/logout
 * Revokes the current admin refresh token and clears the admin cookie.
 */
export async function adminLogout(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawRefreshToken = req.cookies?.[ADMIN_REFRESH_COOKIE_NAME];
    if (rawRefreshToken && typeof rawRefreshToken === "string") {
      const tokenHash = hashToken(rawRefreshToken);
      await RefreshTokenModel.updateOne({ tokenHash }, { revokedAt: new Date() });
    }

    clearAdminRefreshTokenCookie(res);
    res.status(200).json({ success: true, message: "Logged out successfully" });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/admin/auth/reauth
 * Elevated re-authentication for destructive administrative actions (ban, suspend, remove).
 * Requires current admin auth, password, and TOTP code.
 */
export async function adminReauth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const adminId = req.user?.id;
    if (!adminId) throw new AppError(401, "Admin authentication required");

    const { password, code } = req.body;
    if (!password || typeof password !== "string" || !code || typeof code !== "string") {
      throw new AppError(400, "Password and 6-digit TOTP code are required for re-authentication");
    }

    const user = await UserModel.findById(adminId).select("+password +totpSecret");
    if (!user || !user.roles?.includes("admin") || user.status !== "active") {
      throw new AppError(403, "Administrator account inactive");
    }

    if (!user.password || !user.totpSecret) {
      throw new AppError(400, "Administrator 2FA or password not configured");
    }

    const passwordMatches = await bcrypt.compare(password, user.password);
    if (!passwordMatches) {
      throw new AppError(401, "Invalid password");
    }

    const isValidCode = verifyTotpCode(user.totpSecret, code.trim());
    if (!isValidCode) {
      throw new AppError(400, "Invalid 2FA code");
    }

    const reauthToken = signAdminReauthToken(String(user._id), user.tokenVersion ?? 0);

    res.status(200).json({
      success: true,
      reauthToken,
      message: "Re-authentication verified. Valid for 15 minutes.",
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/admin/auth/me
 * Retrieves current admin profile.
 */
export async function adminGetMe(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Admin authentication required");
    res.status(200).json({ user: serializeAdminUser(req.user) });
  } catch (err) {
    next(err);
  }
}
