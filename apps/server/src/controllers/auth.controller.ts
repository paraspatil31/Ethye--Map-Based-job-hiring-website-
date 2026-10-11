import { type Request, type Response, type NextFunction } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { UserModel } from "../models/index.js";
import { AppError } from "../middlewares/error.middleware.js";
import { geocodeLocation } from "./geo.controller.js";
import { sendEmail, generateToken, getVerificationEmail, getResetPasswordEmail, type SupportedEmailLang } from "../lib/email.js";
import { verifyTurnstile } from "../lib/turnstile.js";
import { isDisposable } from "../utils/disposable-emails.js";
import { normalizeEmail } from "../utils/email.js";
import { normalizeRole } from "../utils/role.js";
import { recordAbuse } from "../lib/abuse-log.js";
import { abuseConfig } from "../config/abuse.js";
import { getClientIp } from "../middleware/rate-limit.js";
import {
  signAccessToken,
  createSession,
  rotateSession,
  revokeSession,
  revokeAllUserSessions,
  clearRefreshTokenCookie,
  REFRESH_COOKIE_NAME,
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

// 15-minute access token (AUTH-003)
function signToken(
  userId: string,
  tokenVersion = 0,
  role = "seeker",
  email?: string,
  emailVerified = false
): string {
  return signAccessToken(userId, tokenVersion, role, email, emailVerified);
}

// Track consecutive login failures per email+IP to escalate to Turnstile
interface LoginFailureRecord {
  count: number;
  lastFailedAt: number;
}
export const loginFailures = new Map<string, LoginFailureRecord>();

export function getLoginFailures(key: string): number {
  const rec = loginFailures.get(key);
  if (!rec) return 0;
  if (Date.now() - rec.lastFailedAt > 15 * 60 * 1000) {
    loginFailures.delete(key);
    return 0;
  }
  return rec.count;
}

export function recordLoginFailure(key: string): number {
  const current = getLoginFailures(key);
  const newCount = current + 1;
  loginFailures.set(key, { count: newCount, lastFailedAt: Date.now() });
  return newCount;
}

export function resetLoginFailures(key: string): void {
  loginFailures.delete(key);
}

export async function register(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!assertDB(next)) return;
  try {
    const { role, fullName, email, password, location, companyName, phone } =
      req.body as {
        role?: string;
        fullName?: string;
        email?: string;
        password?: string;
        location?: string;
        companyName?: string;
        phone?: string;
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

    // 1. Cloudflare Turnstile Verification
    const turnstileToken =
      req.body?.turnstileToken ||
      (req.headers["cf-turnstile-response"] as string);
    const captchaRes = await verifyTurnstile({
      token: turnstileToken,
      remoteIp: getClientIp(req),
      expectedAction: "register",
    });

    if (captchaRes.status !== "ok") {
      const { blocked } = recordAbuse(
        "captcha",
        { status: captchaRes.status, reason: captchaRes.reason, action: "register" },
        req
      );
      if (blocked) {
        const code =
          captchaRes.status === "unavailable"
            ? "CAPTCHA_UNAVAILABLE"
            : "CAPTCHA_FAILED";
        const msg =
          captchaRes.status === "unavailable"
            ? "Security verification service temporarily unavailable. Please try again."
            : "Security verification failed. Please try again.";
        next(new AppError(400, msg, code));
        return;
      }
    }

    // 2. Disposable Email Check
    if (isDisposable(email)) {
      const { blocked } = recordAbuse("disposable", { email }, req);
      if (blocked) {
        next(
          new AppError(
            400,
            "Please use a personal or business email address (disposable emails are not permitted).",
            "DISPOSABLE_EMAIL"
          )
        );
        return;
      }
    }

    // 3. Email Normalization & Duplicate Prevention
    const normalizedEmail = email.toLowerCase().trim();
    const emailNormalized = normalizeEmail(email);

    const existing = await UserModel.findOne({
      $or: [{ email: normalizedEmail }, { emailNormalized }],
    });
    if (existing) {
      next(new AppError(409, "An account with this email already exists"));
      return;
    }

    const hashed = await bcrypt.hash(password, 12);
    const verificationToken = generateToken();
    const verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    const user = await UserModel.create({
      roles: [assignedRole],
      activeRole: assignedRole,
      fullName,
      email: normalizedEmail,
      emailNormalized,
      phone: phone?.trim() || undefined,
      password: hashed,
      location,
      emailVerified: false,
      verificationToken,
      verificationTokenExpiresAt: verificationExpires,
      authProvider: "local",
      tokenVersion: 0,
      status: "active",
      preferredLanguage: (req.body.preferredLanguage as SupportedEmailLang) || "en",
      ...(assignedRole === "recruiter" && companyName ? { companyName } : {}),
      ...(assignedRole === "recruiter"
        ? {
            employerProfile: {
              businessName: companyName?.trim() || fullName,
              contactPhone: phone?.trim() || undefined,
              address: location,
            },
          }
        : {}),
    });

    const clientUrl = process.env["CLIENT_URL"] || "http://localhost:5173";
    const userLang = (req.body.preferredLanguage as SupportedEmailLang) || "en";
    const emailData = getVerificationEmail(verificationToken, clientUrl, userLang);

    await sendEmail({
      to: normalizedEmail,
      ...emailData,
    });

    const token = signToken(
      String(user._id),
      user.tokenVersion ?? 0,
      user.activeRole,
      user.email,
      user.emailVerified
    );

    // Create session and set httpOnly refresh token cookie (AUTH-003)
    await createSession({ userId: user._id, req, res });

    res.status(201).json({
      token,
      user: {
        id: user._id,
        role: user.activeRole,
        roles: user.roles,
        activeRole: user.activeRole,
        fullName: user.fullName,
        email: user.email,
        emailVerified: user.emailVerified,
      },
      message: "Registration successful. Please check your email to verify your account.",
    });

    // Background geocode
    geocodeLocation(location)
      .then((coords) => {
        if (coords) {
          UserModel.updateOne(
            { _id: user._id },
            { geoLocation: { type: "Point", coordinates: [coords.lng, coords.lat] } }
          ).catch(() => {});
        }
      })
      .catch(() => {});
  } catch (err) {
    next(err);
  }
}

export async function login(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!assertDB(next)) return;
  try {
    const { email, password } = req.body as {
      email?: string;
      password?: string;
    };

    if (!email || !password) {
      next(new AppError(400, "Email and password are required"));
      return;
    }

    const normalizedEmail = email.toLowerCase().trim();
    const clientIp = getClientIp(req);
    const failureKey = `${normalizeEmail(email)}:${clientIp}`;
    const pastFailures = getLoginFailures(failureKey);

    // If failures meet or exceed threshold, require Turnstile
    if (pastFailures >= abuseConfig.turnstile.loginFailuresThreshold) {
      const turnstileToken =
        req.body?.turnstileToken ||
        (req.headers["cf-turnstile-response"] as string);
      const captchaRes = await verifyTurnstile({
        token: turnstileToken,
        remoteIp: clientIp,
        expectedAction: "login",
      });

      if (captchaRes.status !== "ok") {
        const { blocked } = recordAbuse(
          "captcha",
          { action: "login", reason: captchaRes.reason },
          req
        );
        if (blocked) {
          next(
            new AppError(
              400,
              "Security verification required due to multiple failed attempts. Please complete the CAPTCHA.",
              "CAPTCHA_REQUIRED"
            )
          );
          return;
        }
      }
    }

    const user = await UserModel.findOne({ email: normalizedEmail });
    if (!user) {
      const newFailures = recordLoginFailure(failureKey);
      const code =
        newFailures >= abuseConfig.turnstile.loginFailuresThreshold
          ? "CAPTCHA_REQUIRED"
          : "INVALID_CREDENTIALS";
      next(new AppError(401, "Invalid email or password", code));
      return;
    }

    if (!user.password && user.authProvider === "google") {
      next(new AppError(400, "This account uses Google Sign-In. Please sign in with Google."));
      return;
    }

    const valid = user.password ? await bcrypt.compare(password, user.password) : false;
    if (!valid) {
      const newFailures = recordLoginFailure(failureKey);
      const code =
        newFailures >= abuseConfig.turnstile.loginFailuresThreshold
          ? "CAPTCHA_REQUIRED"
          : "INVALID_CREDENTIALS";
      next(new AppError(401, "Invalid email or password", code));
      return;
    }

    // Reset login failures on success
    resetLoginFailures(failureKey);

    const token = signToken(
      String(user._id),
      user.tokenVersion ?? 0,
      user.activeRole,
      user.email,
      user.emailVerified
    );

    // Create session and set httpOnly refresh token cookie (AUTH-003)
    await createSession({ userId: user._id, req, res });

    res.json({
      token,
      user: {
        id: user._id,
        role: user.activeRole,
        roles: user.roles || [user.activeRole || "seeker"],
        activeRole: user.activeRole || "seeker",
        fullName: user.fullName,
        email: user.email,
        emailVerified: user.emailVerified,
        companyName: user.companyName,
        location: user.location,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function googleAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!assertDB(next)) return;
  try {
    const { credential, email, fullName, googleId, role, location, companyName } = req.body as {
      credential?: string;
      email?: string;
      fullName?: string;
      googleId?: string;
      role?: "seeker" | "recruiter";
      location?: string;
      companyName?: string;
    };

    let resolvedEmail = email;
    let resolvedName = fullName;
    let resolvedGoogleId = googleId;

    // Decode Google JWT credential if provided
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
      // Existing user — ensure email is verified and googleId linked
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
      // Never overwrite existing user's roles or activeRole
    } else {
      // New user creation via Google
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
        emailVerified: true, // Google accounts come with pre-verified emails
        location: assignedLocation,
        tokenVersion: 0,
        status: "active",
        ...(assignedRole === "recruiter" && companyName ? { companyName } : {}),
      });

      geocodeLocation(assignedLocation)
        .then((coords) => {
          if (coords) {
            UserModel.updateOne(
              { _id: user!._id },
              { geoLocation: { type: "Point", coordinates: [coords.lng, coords.lat] } }
            ).catch(() => {});
          }
        })
        .catch(() => {});
    }

    const token = signToken(
      String(user._id),
      user.tokenVersion ?? 0,
      user.activeRole,
      user.email,
      user.emailVerified
    );

    // Create session and set httpOnly refresh token cookie (AUTH-003)
    await createSession({ userId: user._id, req, res });

    res.json({
      token,
      user: {
        id: user._id,
        role: user.activeRole,
        roles: user.roles || [user.activeRole || "seeker"],
        activeRole: user.activeRole || "seeker",
        fullName: user.fullName,
        email: user.email,
        emailVerified: user.emailVerified,
        companyName: user.companyName,
        location: user.location,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function verifyEmail(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!assertDB(next)) return;
  try {
    const token = (req.body.token || req.query["token"]) as string;
    if (!token) {
      next(new AppError(400, "Verification token is required"));
      return;
    }

    const user = await UserModel.findOne({
      verificationToken: token,
      verificationTokenExpiresAt: { $gt: new Date() },
    });

    if (!user) {
      next(new AppError(400, "Invalid or expired verification token"));
      return;
    }

    user.emailVerified = true;
    user.verificationToken = undefined;
    user.verificationTokenExpiresAt = undefined;
    await user.save();

    res.json({
      success: true,
      message: "Email verified successfully! You can now access all features.",
    });
  } catch (err) {
    next(err);
  }
}

export async function resendVerification(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!assertDB(next)) return;
  try {
    const { email } = req.body as { email?: string };
    if (!email) {
      next(new AppError(400, "Email is required"));
      return;
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await UserModel.findOne({ email: normalizedEmail });

    if (user && !user.emailVerified) {
      const verificationToken = generateToken();
      user.verificationToken = verificationToken;
      user.verificationTokenExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await user.save();

      const clientUrl = process.env["CLIENT_URL"] || "http://localhost:5173";
      const userLang = (user.preferredLanguage as SupportedEmailLang) || "en";
      const emailData = getVerificationEmail(verificationToken, clientUrl, userLang);

      await sendEmail({
        to: normalizedEmail,
        ...emailData,
      });
    }

    // Always return generic response to prevent email enumeration
    res.json({
      message: "If an account with that email exists, verification instructions have been sent.",
    });
  } catch (err) {
    next(err);
  }
}

export async function forgotPassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!assertDB(next)) return;
  try {
    const { email } = req.body as { email?: string };
    if (!email) {
      next(new AppError(400, "Email is required"));
      return;
    }

    // 1. Cloudflare Turnstile Verification
    const turnstileToken =
      req.body?.turnstileToken ||
      (req.headers["cf-turnstile-response"] as string);
    const captchaRes = await verifyTurnstile({
      token: turnstileToken,
      remoteIp: getClientIp(req),
      expectedAction: "forgot_password",
    });

    if (captchaRes.status !== "ok") {
      const { blocked } = recordAbuse(
        "captcha",
        { action: "forgot_password", reason: captchaRes.reason },
        req
      );
      if (blocked) {
        const code =
          captchaRes.status === "unavailable"
            ? "CAPTCHA_UNAVAILABLE"
            : "CAPTCHA_FAILED";
        const msg =
          captchaRes.status === "unavailable"
            ? "Security verification service temporarily unavailable. Please try again."
            : "Security verification failed. Please try again.";
        next(new AppError(400, msg, code));
        return;
      }
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await UserModel.findOne({ email: normalizedEmail });

    if (user && user.authProvider === "local") {
      const resetToken = generateToken();
      user.resetPasswordToken = resetToken;
      user.resetPasswordExpiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
      await user.save();

      const clientUrl = process.env["CLIENT_URL"] || "http://localhost:5173";
      const userLang = (user.preferredLanguage as SupportedEmailLang) || "en";
      const emailData = getResetPasswordEmail(resetToken, clientUrl, userLang);

      await sendEmail({
        to: normalizedEmail,
        ...emailData,
      });
    } else {
      // Timing equalizer dummy operation
      generateToken();
    }

    // Generic response to avoid email enumeration
    res.json({
      message: "If an account with that email exists, password reset instructions have been sent.",
    });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!assertDB(next)) return;
  try {
    const { token, newPassword } = req.body as {
      token?: string;
      newPassword?: string;
    };

    if (!token || !newPassword) {
      next(new AppError(400, "Token and new password are required"));
      return;
    }
    if (newPassword.length < 8) {
      next(new AppError(400, "Password must be at least 8 characters"));
      return;
    }

    const user = await UserModel.findOne({
      resetPasswordToken: token,
      resetPasswordExpiresAt: { $gt: new Date() },
    });

    if (!user) {
      next(new AppError(400, "Invalid or expired reset token"));
      return;
    }

    user.password = await bcrypt.hash(newPassword, 12);
    user.resetPasswordToken = undefined;
    user.resetPasswordExpiresAt = undefined;
    await user.save();

    res.json({
      success: true,
      message: "Password reset successfully. You can now log in with your new password.",
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Rotates the refresh token, sets a new httpOnly cookie, and issues a fresh 15-minute access token.
 * Detects token reuse (stolen refresh token) and automatically invalidates all user sessions.
 */
export async function refresh(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!assertDB(next)) return;
  try {
    const refreshToken =
      (req.cookies?.[REFRESH_COOKIE_NAME] as string) ||
      (req.body?.refreshToken as string);

    if (!refreshToken) {
      clearRefreshTokenCookie(res);
      next(new AppError(401, "No refresh token provided", "NO_REFRESH_TOKEN"));
      return;
    }

    const { newAccessToken, user } = await rotateSession(refreshToken, req, res);

    res.json({
      token: newAccessToken,
      user: {
        id: user._id,
        role: user.activeRole,
        roles: user.roles || [user.activeRole || "seeker"],
        activeRole: user.activeRole || "seeker",
        fullName: user.fullName,
        email: user.email,
        emailVerified: user.emailVerified,
        companyName: user.companyName,
        location: user.location,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Revokes the current session's refresh token and clears the httpOnly cookie.
 */
export async function logout(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const refreshToken =
      (req.cookies?.[REFRESH_COOKIE_NAME] as string) ||
      (req.body?.refreshToken as string);

    if (refreshToken) {
      await revokeSession(refreshToken, res);
    } else {
      clearRefreshTokenCookie(res);
    }

    res.json({
      success: true,
      message: "Logged out successfully",
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Revokes all sessions for the authenticated user and increments tokenVersion,
 * invalidating all active access tokens and refresh tokens.
 */
export async function logoutAll(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!assertDB(next)) return;
  try {
    const userId = req.user?.id || req.auth?.userId;
    if (!userId) {
      next(new AppError(401, "Authorisation required"));
      return;
    }

    await revokeAllUserSessions(userId, res);

    res.json({
      success: true,
      message: "All sessions revoked successfully",
    });
  } catch (err) {
    next(err);
  }
}

