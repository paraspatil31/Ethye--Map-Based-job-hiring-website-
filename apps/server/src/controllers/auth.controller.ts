import { type Request, type Response, type NextFunction } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import QRCode from "qrcode";
import {
  UserModel,
  BlockedIdentityModel,
  RefreshTokenModel,
  LoginActivityModel,
  hashIdentityForBlocklist,
} from "../models/index.js";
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
  hashToken,
  REFRESH_COOKIE_NAME,
} from "../lib/session.js";
import { recordSecurityEvent } from "../lib/security-activity.js";
import {
  generateTotpSecret,
  buildOtpAuthUri,
  verifyTotpCodeWithStep,
  encryptTotpSecret,
  decryptTotpSecret,
  generateRecoveryCodes,
  hashRecoveryCode,
} from "../lib/totp.js";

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
    const {
      role,
      fullName: rawFullName,
      email: rawEmail,
      password,
      location: rawLocation,
      companyName: rawCompanyName,
      phone: rawPhone,
    } = req.body as {
      role?: string;
      fullName?: string;
      email?: string;
      password?: string;
      location?: string;
      companyName?: string;
      phone?: string;
    };

    const fullName = rawFullName?.trim() || "";
    const email = rawEmail?.trim() || "";
    const location = rawLocation?.trim() || "";
    const companyName = rawCompanyName?.trim() || undefined;
    const phone = rawPhone?.trim() || undefined;

    if (!fullName || !email || !password || !location) {
      next(new AppError(400, "All fields are required"));
      return;
    }
    if (fullName.length < 2) {
      next(new AppError(400, "Full name must be at least 2 characters"));
      return;
    }
    if (location.length < 2) {
      next(new AppError(400, "Location must be at least 2 characters"));
      return;
    }
    if (
      email.length > 254 ||
      /\s/.test(email) ||
      email.indexOf("@") <= 0 ||
      email.indexOf("@") !== email.lastIndexOf("@") ||
      email.indexOf(".", email.indexOf("@") + 2) === -1 ||
      email.endsWith(".")
    ) {
      next(new AppError(400, "Invalid email address"));
      return;
    }
    if (phone && !/^\+?[\d\s\-()]{7,15}$/.test(phone)) {
      next(new AppError(400, "Invalid phone number"));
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

    // Reject blocked/banned identities (ADMIN-001 §5.4)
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

    const existing = await UserModel.findOne({
      $or: [{ email: normalizedEmail }, { emailNormalized }],
    });
    if (existing) {
      next(new AppError(409, "An account with this email already exists"));
      return;
    }

    const hashed = await bcrypt.hash(password, 12);
    const verificationToken = generateToken();
    const verificationTokenHash = hashToken(verificationToken);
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
      verificationToken: verificationTokenHash,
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
    await recordSecurityEvent({
      userId: user._id,
      eventType: "google_login",
      success: true,
      req,
      forRole: user.activeRole === "recruiter" ? "recruiter" : "seeker",
    });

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
          ).catch(() => { });
        }
      })
      .catch(() => { });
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

    if (user.status === "suspended" || user.status === "banned") {
      next(
        new AppError(
          403,
          "Account is suspended. Please contact appeals@ethye.com for assistance.",
          "ACCOUNT_SUSPENDED"
        )
      );
      return;
    }

    if (!user.password && user.authProvider === "google") {
      next(new AppError(400, "This account uses Google Sign-In. Please sign in with Google."));
      return;
    }

    const valid = user.password ? await bcrypt.compare(password, user.password) : false;
    if (!valid) {
      const newFailures = recordLoginFailure(failureKey);
      await recordSecurityEvent({
        userId: user._id,
        eventType: "login_failed",
        success: false,
        req,
        forRole: user.activeRole === "recruiter" ? "recruiter" : "seeker",
      });
      const code =
        newFailures >= abuseConfig.turnstile.loginFailuresThreshold
          ? "CAPTCHA_REQUIRED"
          : "INVALID_CREDENTIALS";
      next(new AppError(401, "Invalid email or password", code));
      return;
    }

    // Reset login failures on success
    resetLoginFailures(failureKey);

    // If TOTP 2FA is enabled, issue a short-lived challenge token instead of logging in immediately
    if (user.totpEnabled) {
      const secret = process.env["JWT_SECRET"];
      if (!secret) {
        next(new AppError(500, "Server misconfiguration: JWT_SECRET not set"));
        return;
      }
      const twoFactorToken = jwt.sign(
        { userId: String(user._id), purpose: "2fa_challenge" },
        secret,
        { expiresIn: "5m", algorithm: "HS256" }
      );
      res.json({
        requiresTwoFactor: true,
        twoFactorToken,
      });
      return;
    }

    await recordSecurityEvent({
      userId: user._id,
      eventType: "login_success",
      success: true,
      req,
      forRole: user.activeRole === "recruiter" ? "recruiter" : "seeker",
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

    let resolvedEmail: string | undefined;
    let resolvedName: string | undefined;
    let resolvedGoogleId: string | undefined;

    const googleClientId = process.env["GOOGLE_CLIENT_ID"];
    const isProduction = process.env["NODE_ENV"] === "production";
    const allowUnverified =
      !isProduction && process.env["ALLOW_UNVERIFIED_GOOGLE_AUTH"] === "true";

    if (credential) {
      if (allowUnverified && !googleClientId) {
        resolvedEmail = email;
        resolvedName = fullName;
        resolvedGoogleId = googleId;
        // Explicit opt-in non-production dev/test fallback: decode JWT payload without signature check
        try {
          const parts = credential.split(".");
          if (parts.length === 3) {
            const payload = JSON.parse(Buffer.from(parts[1]!, "base64").toString("utf-8"));
            if (payload.email) resolvedEmail = payload.email;
            if (payload.name) resolvedName = payload.name;
            if (payload.sub) resolvedGoogleId = payload.sub;
          }
        } catch {
          // Fallback to direct fields only when ALLOW_UNVERIFIED_GOOGLE_AUTH=true
        }
      } else if (!googleClientId) {
        next(new AppError(503, "Google Sign-In is not configured on this server", "GOOGLE_NOT_CONFIGURED"));
        return;
      } else {
        const verifyRes = await fetch(
          `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
        );
        if (!verifyRes.ok) {
          next(new AppError(401, "Invalid Google credential", "INVALID_GOOGLE_TOKEN"));
          return;
        }
        const tokenInfo = (await verifyRes.json()) as {
          aud?: string;
          iss?: string;
          email?: string;
          email_verified?: string;
          name?: string;
          sub?: string;
        };
        const validIssuer =
          !tokenInfo.iss ||
          tokenInfo.iss === "accounts.google.com" ||
          tokenInfo.iss === "https://accounts.google.com";
        if (
          !validIssuer ||
          tokenInfo.aud !== googleClientId ||
          tokenInfo.email_verified !== "true" ||
          !tokenInfo.email
        ) {
          next(new AppError(401, "Google token verification failed", "INVALID_GOOGLE_TOKEN"));
          return;
        }
        resolvedEmail = tokenInfo.email;
        resolvedName = tokenInfo.name || fullName;
        resolvedGoogleId = tokenInfo.sub || googleId;
      }
    } else if (allowUnverified) {
      resolvedEmail = email;
      resolvedName = fullName;
      resolvedGoogleId = googleId;
    } else {
      next(new AppError(400, "Verified Google credential is required", "GOOGLE_CREDENTIAL_REQUIRED"));
      return;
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
      if (user.status === "suspended" || user.status === "banned") {
        next(
          new AppError(
            403,
            "Account is suspended. Please contact appeals@ethye.com for assistance.",
            "ACCOUNT_SUSPENDED"
          )
        );
        return;
      }
      // Existing user — ensure email is verified and googleId linked
      let updated = false;
      if (!user.emailVerified) {
        // Prevent pre-account takeover: strip attacker-set password, 2FA, and tokens,
        // and revoke all existing sessions before linking the verified Google account.
        user.password = undefined;
        user.totpEnabled = false;
        user.totpSecret = undefined;
        user.totpRecoveryCodes = [];
        user.verificationToken = undefined;
        user.verificationTokenExpiresAt = undefined;
        user.resetPasswordToken = undefined;
        user.resetPasswordExpiresAt = undefined;
        user.emailVerified = true;
        await revokeAllUserSessions(user._id, res);
        const refreshed = await UserModel.findById(user._id).select("tokenVersion").lean();
        user.tokenVersion = refreshed?.tokenVersion ?? (user.tokenVersion ?? 0) + 1;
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

      // Require 2FA challenge if TOTP is enabled on this account
      if (user.totpEnabled) {
        const secret = process.env["JWT_SECRET"];
        if (!secret) {
          next(new AppError(500, "Server misconfiguration: JWT_SECRET not set"));
          return;
        }
        const twoFactorToken = jwt.sign(
          { userId: String(user._id), purpose: "2fa_challenge" },
          secret,
          { expiresIn: "5m", algorithm: "HS256" }
        );
        res.json({
          requiresTwoFactor: true,
          twoFactorToken,
        });
        return;
      }
    } else {
      // Reject blocked/banned identities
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
            ).catch(() => { });
          }
        })
        .catch(() => { });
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
    await recordSecurityEvent({
      userId: user._id,
      eventType: "google_login",
      success: true,
      req,
      forRole: user.activeRole === "recruiter" ? "recruiter" : "seeker",
    });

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
      verificationToken: hashToken(token),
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
      user.verificationToken = hashToken(verificationToken);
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
      user.resetPasswordToken = hashToken(resetToken);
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
      resetPasswordToken: hashToken(token),
      resetPasswordExpiresAt: { $gt: new Date() },
    });

    if (!user) {
      next(new AppError(400, "Invalid or expired reset token"));
      return;
    }

    if (user.status === "suspended" || user.status === "banned") {
      next(new AppError(403, "Account is suspended. Contact appeals@ethye.com for assistance.", "ACCOUNT_SUSPENDED"));
      return;
    }

    user.password = await bcrypt.hash(newPassword, 12);
    user.resetPasswordToken = undefined;
    user.resetPasswordExpiresAt = undefined;
    await user.save();

    // Revoke all existing sessions and invalidate active access tokens
    await revokeAllUserSessions(user._id, res);
    await recordSecurityEvent({
      userId: user._id,
      eventType: "password_reset",
      success: true,
      req,
      forRole: user.activeRole === "recruiter" ? "recruiter" : "seeker",
      notify: true,
    });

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
    await recordSecurityEvent({
      userId,
      eventType: "logout_all",
      success: true,
      req,
      forRole: req.user?.activeRole === "recruiter" ? "recruiter" : "seeker",
      notify: true,
    });

    res.json({
      success: true,
      message: "All sessions revoked successfully",
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Lists active (non-revoked, unexpired) refresh-token sessions for the authenticated user.
 */
export async function getSessions(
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

    const currentCookie = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const currentHash = currentCookie ? hashToken(currentCookie) : null;

    const sessions = await RefreshTokenModel.find({
      userId,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    })
      .sort({ lastUsedAt: -1, createdAt: -1 })
      .select("_id familyId platform deviceLabel createdByIp userAgent lastUsedAt createdAt expiresAt tokenHash")
      .lean();

    res.json({
      sessions: sessions.map((s) => ({
        id: String(s._id),
        familyId: s.familyId,
        platform: s.platform || "web",
        deviceLabel: s.deviceLabel || null,
        ip: s.createdByIp || null,
        userAgent: s.userAgent || null,
        lastUsedAt: s.lastUsedAt || s.createdAt,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
        isCurrent: Boolean(currentHash && s.tokenHash === currentHash),
      })),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Revokes a single active session belonging to the authenticated user.
 */
export async function revokeSessionById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!assertDB(next)) return;
  try {
    const userId = req.user?.id || req.auth?.userId;
    const rawId = req.params["id"];
    const sessionId = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!userId) {
      next(new AppError(401, "Authorisation required"));
      return;
    }
    if (!sessionId || !mongoose.Types.ObjectId.isValid(sessionId)) {
      next(new AppError(400, "Invalid session ID"));
      return;
    }

    const session = await RefreshTokenModel.findOne({
      _id: sessionId,
      userId,
    });
    if (!session) {
      next(new AppError(404, "Session not found"));
      return;
    }

    const now = new Date();
    if (session.familyId) {
      await RefreshTokenModel.updateMany(
        { userId, familyId: session.familyId, revokedAt: null },
        { revokedAt: now }
      );
    } else {
      session.revokedAt = now;
      await session.save();
    }

    const currentCookie = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    if (currentCookie && hashToken(currentCookie) === session.tokenHash) {
      clearRefreshTokenCookie(res);
    }

    await recordSecurityEvent({
      userId,
      eventType: "session_revoked",
      success: true,
      req,
      forRole: req.user?.activeRole === "recruiter" ? "recruiter" : "seeker",
      metadata: { sessionId, familyId: session.familyId },
    });

    res.json({ success: true, message: "Session revoked" });
  } catch (err) {
    next(err);
  }
}

/**
 * Changes password for an authenticated user, revoking all other sessions
 * and issuing a fresh session & access token for the current device.
 */
export async function changePassword(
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

    const { currentPassword, newPassword } = req.body as {
      currentPassword?: string;
      newPassword?: string;
    };

    if (!newPassword || newPassword.length < 8) {
      next(new AppError(400, "New password must be at least 8 characters"));
      return;
    }

    const user = await UserModel.findById(userId);
    if (!user) {
      next(new AppError(404, "User not found"));
      return;
    }

    if (user.password) {
      if (!currentPassword) {
        next(new AppError(400, "Current password is required"));
        return;
      }
      const matches = await bcrypt.compare(currentPassword, user.password);
      if (!matches) {
        next(new AppError(401, "Current password is incorrect", "INVALID_CREDENTIALS"));
        return;
      }
      const sameAsOld = await bcrypt.compare(newPassword, user.password);
      if (sameAsOld) {
        next(new AppError(400, "New password must be different from current password"));
        return;
      }
    }

    user.password = await bcrypt.hash(newPassword, 12);
    await user.save();

    // Revoke all old sessions + increment tokenVersion
    await revokeAllUserSessions(user._id, res);
    const updatedUser = await UserModel.findById(user._id);
    const newVersion = updatedUser?.tokenVersion ?? (user.tokenVersion ?? 0) + 1;

    // Issue fresh session and access token for current device
    await createSession({ userId: user._id, req, res });
    const token = signToken(
      String(user._id),
      newVersion,
      user.activeRole,
      user.email,
      user.emailVerified
    );

    await recordSecurityEvent({
      userId: user._id,
      eventType: "password_changed",
      success: true,
      req,
      forRole: user.activeRole === "recruiter" ? "recruiter" : "seeker",
      notify: true,
    });

    res.json({
      success: true,
      message: "Password updated successfully. Other devices have been signed out.",
      token,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Returns recent login & security activity events for the authenticated user.
 */
export async function getLoginActivity(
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

    const rawLimit = Number(req.query["limit"] ?? 25);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(1, rawLimit), 50) : 25;

    const events = await LoginActivityModel.find({ userId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .select("_id eventType success ip userAgent metadata createdAt")
      .lean();

    res.json({
      events: events.map((ev) => ({
        id: String(ev._id),
        eventType: ev.eventType,
        success: ev.success,
        ip: ev.ip || null,
        userAgent: ev.userAgent || null,
        metadata: ev.metadata || {},
        createdAt: ev.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Returns TOTP 2FA status and remaining recovery code count for the authenticated user.
 */
export async function getTwoFactorStatus(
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

    const user = await UserModel.findById(userId)
      .select("totpEnabled +totpRecoveryCodes authProvider")
      .lean();
    if (!user) {
      next(new AppError(404, "User not found"));
      return;
    }

    res.json({
      totpEnabled: Boolean(user.totpEnabled),
      recoveryCodesRemaining: Array.isArray(user.totpRecoveryCodes)
        ? user.totpRecoveryCodes.length
        : 0,
      hasPassword: user.authProvider === "local",
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Begins TOTP 2FA setup by generating a new secret and QR code data URL.
 */
export async function setupTwoFactor(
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

    const user = await UserModel.findById(userId).select("+totpSecret");
    if (!user) {
      next(new AppError(404, "User not found"));
      return;
    }
    if (user.totpEnabled) {
      next(new AppError(400, "Two-factor authentication is already enabled"));
      return;
    }

    const secret = generateTotpSecret();
    user.totpSecret = encryptTotpSecret(secret);
    await user.save();

    const otpauthUrl = buildOtpAuthUri({ secret, email: user.email });
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);

    res.json({
      secret,
      otpauthUrl,
      qrCodeDataUrl,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Verifies the initial TOTP code, enables 2FA, and returns single-use recovery codes.
 */
export async function verifyTwoFactorSetup(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!assertDB(next)) return;
  try {
    const userId = req.user?.id || req.auth?.userId;
    const { code } = req.body as { code?: string };
    if (!userId) {
      next(new AppError(401, "Authorisation required"));
      return;
    }
    if (!code) {
      next(new AppError(400, "Verification code is required"));
      return;
    }

    const user = await UserModel.findById(userId).select(
      "+totpSecret +totpRecoveryCodes +totpLastUsedStep"
    );
    if (!user || !user.totpSecret) {
      next(new AppError(400, "2FA setup has not been initiated"));
      return;
    }

    const plainSecret = decryptTotpSecret(user.totpSecret);
    const matchedStep = verifyTotpCodeWithStep(plainSecret, code);
    if (matchedStep === null) {
      next(new AppError(400, "Invalid authenticator code", "INVALID_TOTP_CODE"));
      return;
    }

    const { plainCodes, hashedCodes } = generateRecoveryCodes(8);
    user.totpEnabled = true;
    user.totpRecoveryCodes = hashedCodes;
    user.totpLastUsedStep = matchedStep;
    await user.save();

    await recordSecurityEvent({
      userId: user._id,
      eventType: "totp_enabled",
      success: true,
      req,
      forRole: user.activeRole === "recruiter" ? "recruiter" : "seeker",
      notify: true,
    });

    res.json({
      success: true,
      totpEnabled: true,
      recoveryCodes: plainCodes,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Disables TOTP 2FA after verifying current password or a valid TOTP/recovery code.
 */
export async function disableTwoFactor(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!assertDB(next)) return;
  try {
    const userId = req.user?.id || req.auth?.userId;
    const { password, code } = req.body as { password?: string; code?: string };
    if (!userId) {
      next(new AppError(401, "Authorisation required"));
      return;
    }

    const user = await UserModel.findById(userId).select(
      "+totpSecret +totpRecoveryCodes +totpLastUsedStep"
    );
    if (!user) {
      next(new AppError(404, "User not found"));
      return;
    }
    if (!user.totpEnabled) {
      next(new AppError(400, "Two-factor authentication is not enabled"));
      return;
    }

    let authorized = false;
    if (password && user.password) {
      authorized = await bcrypt.compare(password, user.password);
    }
    if (!authorized && code && user.totpSecret) {
      const plainSecret = decryptTotpSecret(user.totpSecret);
      const matchedStep = verifyTotpCodeWithStep(plainSecret, code);
      if (matchedStep !== null && user.totpLastUsedStep !== matchedStep) {
        authorized = true;
      }
      if (!authorized && Array.isArray(user.totpRecoveryCodes)) {
        const hashed = hashRecoveryCode(code);
        authorized = user.totpRecoveryCodes.includes(hashed);
      }
    }

    if (!authorized) {
      next(new AppError(401, "Valid password or 2FA code is required to disable 2FA"));
      return;
    }

    user.totpEnabled = false;
    user.totpSecret = undefined;
    user.totpRecoveryCodes = [];
    await user.save();

    await recordSecurityEvent({
      userId: user._id,
      eventType: "totp_disabled",
      success: true,
      req,
      forRole: user.activeRole === "recruiter" ? "recruiter" : "seeker",
      notify: true,
    });

    res.json({ success: true, totpEnabled: false });
  } catch (err) {
    next(err);
  }
}

/**
 * Regenerates single-use recovery codes for an enabled 2FA account.
 */
export async function regenerateRecoveryCodes(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!assertDB(next)) return;
  try {
    const userId = req.user?.id || req.auth?.userId;
    const { code } = req.body as { code?: string };
    if (!userId) {
      next(new AppError(401, "Authorisation required"));
      return;
    }

    const user = await UserModel.findById(userId).select(
      "+totpSecret +totpRecoveryCodes +totpLastUsedStep"
    );
    if (!user || !user.totpEnabled || !user.totpSecret) {
      next(new AppError(400, "Two-factor authentication is not enabled"));
      return;
    }
    const plainSecret = decryptTotpSecret(user.totpSecret);
    const matchedStep = code ? verifyTotpCodeWithStep(plainSecret, code) : null;
    if (matchedStep === null || user.totpLastUsedStep === matchedStep) {
      next(new AppError(401, "Valid authenticator code is required", "INVALID_TOTP_CODE"));
      return;
    }
    user.totpLastUsedStep = matchedStep;

    const { plainCodes, hashedCodes } = generateRecoveryCodes(8);
    user.totpRecoveryCodes = hashedCodes;
    await user.save();

    res.json({
      success: true,
      recoveryCodes: plainCodes,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Completes login when 2FA is enabled by validating a TOTP or single-use recovery code.
 */
export async function verifyTwoFactorLogin(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!assertDB(next)) return;
  try {
    const { twoFactorToken, code } = req.body as {
      twoFactorToken?: string;
      code?: string;
    };

    if (!twoFactorToken || !code) {
      next(new AppError(400, "Two-factor token and verification code are required"));
      return;
    }

    const secret = process.env["JWT_SECRET"];
    if (!secret) {
      next(new AppError(500, "Server misconfiguration: JWT_SECRET not set"));
      return;
    }

    let decoded: { userId?: string; purpose?: string };
    try {
      decoded = jwt.verify(twoFactorToken, secret, { algorithms: ["HS256"] }) as {
        userId?: string;
        purpose?: string;
      };
    } catch {
      next(new AppError(401, "Two-factor session expired. Please sign in again.", "TWO_FACTOR_EXPIRED"));
      return;
    }

    if (!decoded.userId || decoded.purpose !== "2fa_challenge") {
      next(new AppError(401, "Invalid two-factor token", "INVALID_TWO_FACTOR_TOKEN"));
      return;
    }

    const user = await UserModel.findById(decoded.userId).select(
      "+totpSecret +totpRecoveryCodes +totpLastUsedStep"
    );
    if (!user || !user.totpEnabled || !user.totpSecret) {
      next(new AppError(401, "Two-factor authentication is not active for this account"));
      return;
    }

    if (user.status === "suspended" || user.status === "banned") {
      next(new AppError(403, "Account is suspended", "ACCOUNT_SUSPENDED"));
      return;
    }

    let usedRecoveryCode = false;
    const plainSecret = decryptTotpSecret(user.totpSecret);
    const matchedStep = verifyTotpCodeWithStep(plainSecret, code);
    let verified = matchedStep !== null && user.totpLastUsedStep !== matchedStep;

    if (verified && matchedStep !== null) {
      user.totpLastUsedStep = matchedStep;
      await user.save();
    }

    if (!verified && Array.isArray(user.totpRecoveryCodes) && user.totpRecoveryCodes.length > 0) {
      const hashed = hashRecoveryCode(code);
      const idx = user.totpRecoveryCodes.indexOf(hashed);
      if (idx !== -1) {
        verified = true;
        usedRecoveryCode = true;
        user.totpRecoveryCodes.splice(idx, 1);
        await user.save();
      }
    }

    if (!verified) {
      await recordSecurityEvent({
        userId: user._id,
        eventType: "login_failed",
        success: false,
        req,
        forRole: user.activeRole === "recruiter" ? "recruiter" : "seeker",
        metadata: { reason: "invalid_2fa_code" },
      });
      next(new AppError(401, "Invalid authentication or recovery code", "INVALID_TOTP_CODE"));
      return;
    }

    await recordSecurityEvent({
      userId: user._id,
      eventType: usedRecoveryCode ? "recovery_code_used" : "login_success",
      success: true,
      req,
      forRole: user.activeRole === "recruiter" ? "recruiter" : "seeker",
      notify: usedRecoveryCode,
    });

    const token = signToken(
      String(user._id),
      user.tokenVersion ?? 0,
      user.activeRole,
      user.email,
      user.emailVerified
    );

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
      usedRecoveryCode,
    });
  } catch (err) {
    next(err);
  }
}

