import { type Request, type Response, type NextFunction } from "express";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { UserModel, BlockedIdentityModel, hashIdentityForBlocklist, type IUser } from "../models/index.js";
import { AppError } from "../middlewares/error.middleware.js";
import { geocodeLocation } from "./geo.controller.js";
import { sendEmail, generateToken, getVerificationEmail, type SupportedEmailLang } from "../lib/email.js";
import { isDisposable } from "../utils/disposable-emails.js";
import { normalizeEmail } from "../utils/email.js";
import { normalizeRole } from "../utils/role.js";
import {
  signAccessToken,
  createMobileSession,
  rotateMobileSession,
  revokeMobileSession,
  revokeAllMobileUserSessions,
} from "../lib/session.js";

function assertDB(next: NextFunction): boolean {
  if (mongoose.connection.readyState !== 1) {
    next(
      new AppError(
        503,
        "Database not connected. Set MONGODB_URI in .env to enable accounts."
      )
    );
    return false;
  }
  return true;
}

function serializeUser(user: IUser) {
  return {
    id: user._id,
    role: user.activeRole,
    roles: user.roles || [user.activeRole || "seeker"],
    activeRole: user.activeRole || "seeker",
    fullName: user.fullName,
    email: user.email,
    emailVerified: user.emailVerified,
    companyName: user.companyName,
    location: user.location,
  };
}

/**
 * POST /api/auth/mobile/register
 * Mobile registration returning tokens in JSON body
 */
export async function registerMobile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!assertDB(next)) return;
  try {
    const { role, fullName, email, password, location, companyName, phone, deviceLabel } =
      req.body as {
        role?: string;
        fullName?: string;
        email?: string;
        password?: string;
        location?: string;
        companyName?: string;
        phone?: string;
        deviceLabel?: string;
      };

    if (!fullName || !email || !password || !location) {
      next(new AppError(400, "All fields are required"));
      return;
    }
    const assignedRole = normalizeRole(role) || "seeker";
    if (role !== undefined && role !== null && role !== "" && !normalizeRole(role)) {
      next(new AppError(400, "Invalid role"));
      return;
    }
    if (password.length < 8) {
      next(new AppError(400, "Password must be at least 8 characters"));
      return;
    }

    const normalizedEmail = normalizeEmail(email);

    // Disposable email check
    if (isDisposable(normalizedEmail)) {
      next(
        new AppError(
          400,
          "Temporary or disposable email addresses are not permitted. Please use a valid personal or work email.",
          "DISPOSABLE_EMAIL_REJECTED"
        )
      );
      return;
    }

    // Reject blocked identities (ADMIN-001 §5.4)
    const emailHash = hashIdentityForBlocklist(normalizedEmail);
    const isBlocked = await BlockedIdentityModel.findOne({ emailHash });
    if (isBlocked) {
      next(
        new AppError(
          403,
          "This identity is not permitted to register on the platform. Contact appeals@ethye.com for assistance.",
          "IDENTITY_BLOCKED"
        )
      );
      return;
    }

    const existing = await UserModel.findOne({ email: normalizedEmail });
    if (existing) {
      next(new AppError(400, "Email already in use", "EMAIL_IN_USE"));
      return;
    }

    const salt = await bcrypt.genSalt(12);
    const hashedPassword = await bcrypt.hash(password, salt);

    const verificationToken = generateToken();
    const verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const user = await UserModel.create({
      roles: [assignedRole],
      activeRole: assignedRole,
      fullName: fullName.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      location: location.trim(),
      authProvider: "local",
      emailVerified: false,
      verificationToken,
      verificationExpires,
      tokenVersion: 0,
      status: "active",
      ...(assignedRole === "recruiter" && companyName
        ? { companyName: companyName.trim() }
        : {}),
      ...(phone ? { phone: phone.trim() } : {}),
    });

    geocodeLocation(location.trim())
      .then(async (geo) => {
        if (geo) {
          await UserModel.updateOne(
            { _id: user._id },
            { $set: { geoLocation: { type: "Point", coordinates: [geo.lng, geo.lat] } } }
          );
        }
      })
      .catch(() => {});

    // Send verification email
    const baseUrl = process.env["CLIENT_URL"] || "http://localhost:5173";
    const reqLang = (req.headers["accept-language"]?.slice(0, 2) as SupportedEmailLang) || "en";
    const emailContent = getVerificationEmail(verificationToken, baseUrl, ["en", "hi", "mr"].includes(reqLang) ? reqLang : "en");
    sendEmail({
      to: user.email,
      ...emailContent,
    }).catch((err) => console.error("Error sending verification email:", err));

    const accessToken = signAccessToken(
      String(user._id),
      user.tokenVersion ?? 0,
      user.activeRole,
      user.email,
      user.emailVerified
    );

    const { refreshToken, expiresAt } = await createMobileSession({
      userId: user._id,
      req,
      platform: "android",
      deviceLabel,
    });

    res.status(201).json({
      accessToken,
      refreshToken,
      expiresAt,
      user: serializeUser(user),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/mobile/login
 * Mobile login returning tokens in JSON body
 */
export async function loginMobile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!assertDB(next)) return;
  try {
    const { email, password, deviceLabel } = req.body as {
      email?: string;
      password?: string;
      deviceLabel?: string;
    };

    if (!email || !password) {
      next(new AppError(400, "Email and password are required"));
      return;
    }

    const normalizedEmail = normalizeEmail(email);
    const user = await UserModel.findOne({ email: normalizedEmail });
    if (!user) {
      next(new AppError(401, "Invalid email or password", "INVALID_CREDENTIALS"));
      return;
    }

    if (!user.password && user.authProvider === "google") {
      next(new AppError(400, "This account uses Google Sign-In. Please sign in with Google."));
      return;
    }

    const valid = user.password ? await bcrypt.compare(password, user.password) : false;
    if (!valid) {
      next(new AppError(401, "Invalid email or password", "INVALID_CREDENTIALS"));
      return;
    }

    if (user.status === "banned" || user.status === "suspended") {
      next(new AppError(403, "Account is suspended. Contact appeals@ethye.com for assistance.", "ACCOUNT_SUSPENDED"));
      return;
    }

    const accessToken = signAccessToken(
      String(user._id),
      user.tokenVersion ?? 0,
      user.activeRole,
      user.email,
      user.emailVerified
    );

    const { refreshToken, expiresAt } = await createMobileSession({
      userId: user._id,
      req,
      platform: "android",
      deviceLabel,
    });

    res.json({
      accessToken,
      refreshToken,
      expiresAt,
      user: serializeUser(user),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/mobile/google
 * Mobile Google Sign-In returning tokens in JSON body
 */
export async function googleMobile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!assertDB(next)) return;
  try {
    const { credential, email, fullName, googleId, role, location, companyName, deviceLabel } = req.body as {
      credential?: string;
      email?: string;
      fullName?: string;
      googleId?: string;
      role?: "seeker" | "recruiter";
      location?: string;
      companyName?: string;
      deviceLabel?: string;
    };

    let resolvedEmail = email;
    let resolvedName = fullName;
    let resolvedGoogleId = googleId;

    if (credential) {
      try {
        const parts = credential.split(".");
        if (parts.length === 3) {
          const payload = JSON.parse(Buffer.from(parts[1]!, "base64").toString("utf-8"));
          if (payload.email) resolvedEmail = payload.email;
          if (payload.name) resolvedName = payload.name;
          if (payload.sub) resolvedGoogleId = payload.sub;
        }
      } catch {
        // Fallback to direct fields
      }
    }

    if (!resolvedEmail) {
      next(new AppError(400, "Valid email or Google credential is required"));
      return;
    }

    const normalizedEmail = resolvedEmail.toLowerCase().trim();
    let user = await UserModel.findOne({
      $or: [
        { email: normalizedEmail },
        ...(resolvedGoogleId ? [{ googleId: resolvedGoogleId }] : []),
      ],
    });

    if (user) {
      let updated = false;
      if (!user.emailVerified) {
        user.emailVerified = true;
        updated = true;
      }
      if (resolvedGoogleId && !user.googleId) {
        user.googleId = resolvedGoogleId;
        updated = true;
      }
      if (updated) {
        await user.save();
      }
    } else {
      const assignedRole = normalizeRole(role) || "seeker";
      const assignedLocation = location?.trim() || "Mumbai, Maharashtra";
      const assignedName = resolvedName?.trim() || "Google User";

      user = await UserModel.create({
        roles: [assignedRole],
        activeRole: assignedRole,
        fullName: assignedName,
        email: normalizedEmail,
        googleId: resolvedGoogleId,
        authProvider: "google",
        emailVerified: true,
        location: assignedLocation,
        tokenVersion: 0,
        status: "active",
        ...(assignedRole === "recruiter" && companyName ? { companyName } : {}),
      });

      geocodeLocation(assignedLocation)
        .then(async (geo) => {
          if (geo && user) {
            await UserModel.updateOne(
              { _id: user._id },
              { $set: { geoLocation: { type: "Point", coordinates: [geo.lng, geo.lat] } } }
            );
          }
        })
        .catch(() => {});
    }

    if (!user) {
      next(new AppError(500, "Failed to authenticate with Google"));
      return;
    }

    const accessToken = signAccessToken(
      String(user._id),
      user.tokenVersion ?? 0,
      user.activeRole,
      user.email,
      user.emailVerified
    );

    const { refreshToken, expiresAt } = await createMobileSession({
      userId: user._id,
      req,
      platform: "android",
      deviceLabel,
    });

    res.json({
      accessToken,
      refreshToken,
      expiresAt,
      user: serializeUser(user),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/mobile/refresh
 * Refresh mobile access token using body refresh token
 */
export async function refreshMobile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!assertDB(next)) return;
  try {
    const { refreshToken, deviceLabel } = req.body as {
      refreshToken?: string;
      deviceLabel?: string;
    };

    if (!refreshToken) {
      next(new AppError(400, "refreshToken is required in request body"));
      return;
    }

    const { newAccessToken, user, newRefreshToken, expiresAt } =
      await rotateMobileSession(refreshToken, req, deviceLabel);

    res.json({
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      expiresAt,
      user: serializeUser(user),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/mobile/logout
 * Revoke single mobile refresh token
 */
export async function logoutMobile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { refreshToken } = req.body as { refreshToken?: string };
    if (refreshToken) {
      await revokeMobileSession(refreshToken);
    }
    res.json({ success: true, message: "Logged out successfully" });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/mobile/logout-all
 * Revoke all sessions for the authenticated user
 */
export async function logoutAllMobile(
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

    await revokeAllMobileUserSessions(userId);
    res.json({ success: true, message: "All sessions terminated successfully" });
  } catch (err) {
    next(err);
  }
}
