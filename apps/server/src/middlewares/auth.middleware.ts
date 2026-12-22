import { type Request, type Response, type NextFunction } from "express";
import jwt from "jsonwebtoken";
import { AppError } from "./error.middleware.js";
import { UserModel } from "../models/user.model.js";
import { BusinessModel } from "../models/business.model.js";
import type { CanonicalRole, StoredRole } from "../utils/role.js";

export interface ReqUser {
  id: string;
  userId: string;
  roles: StoredRole[];
  activeRole: StoredRole;
  email: string;
  emailVerified: boolean;
  tokenVersion: number;
  status: "active" | "suspended" | "banned";
  fullName?: string;
  phone?: string;
  companyName?: string;
  location?: string;
  geoLocation?: { type: "Point"; coordinates: [number, number] };
  seekerProfile?: Record<string, unknown>;
  employerProfile?: {
    businessName?: string;
    contactPhone?: string;
    location?: { type: "Point"; coordinates: [number, number] };
    address?: string;
    description?: string;
  };
}

export interface AuthPayload {
  userId: string;
  role: StoredRole;
  roles?: StoredRole[];
  activeRole?: StoredRole;
  email?: string;
  emailVerified?: boolean;
  tokenVersion?: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: ReqUser;
      auth?: AuthPayload;
    }
  }
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers["authorization"];
  if (!header?.startsWith("Bearer ")) {
    next(new AppError(401, "Authorisation required"));
    return;
  }

  const token = header.slice(7);
  const secret = process.env["JWT_SECRET"];
  if (!secret) {
    next(new AppError(500, "Server misconfiguration: JWT_SECRET not set"));
    return;
  }

  let decoded: { userId?: string; tokenVersion?: number; role?: CanonicalRole };
  try {
    decoded = jwt.verify(token, secret, { algorithms: ["HS256"] }) as {
      userId?: string;
      tokenVersion?: number;
      role?: CanonicalRole;
    };
  } catch {
    next(new AppError(401, "Invalid or expired token"));
    return;
  }

  if (!decoded.userId) {
    next(new AppError(401, "Invalid token payload"));
    return;
  }

  try {
    const userDoc = await UserModel.findById(decoded.userId)
      .select(
        "roles activeRole email emailVerified tokenVersion status fullName phone companyName location geoLocation seekerProfile employerProfile"
      )
      .lean();

    if (!userDoc) {
      next(new AppError(401, "User not found or account removed"));
      return;
    }

    if (userDoc.status === "banned" || userDoc.status === "suspended") {
      next(new AppError(403, "Account is suspended"));
      return;
    }

    // Check token revocation: if tokenVersion in payload is less than DB tokenVersion
    const tokenVersion = decoded.tokenVersion ?? 0;
    const dbTokenVersion = userDoc.tokenVersion ?? 0;
    if (tokenVersion < dbTokenVersion) {
      next(new AppError(401, "Token has been revoked"));
      return;
    }

    const resolvedRoles: StoredRole[] =
      Array.isArray(userDoc.roles) && userDoc.roles.length > 0
        ? (userDoc.roles as StoredRole[])
        : [userDoc.activeRole || "seeker"];

    const resolvedActiveRole: StoredRole =
      userDoc.activeRole && resolvedRoles.includes(userDoc.activeRole)
        ? userDoc.activeRole
        : resolvedRoles[0] || "seeker";

    const reqUser: ReqUser = {
      id: String(userDoc._id),
      userId: String(userDoc._id),
      roles: resolvedRoles,
      activeRole: resolvedActiveRole,
      email: userDoc.email,
      emailVerified: Boolean(userDoc.emailVerified),
      tokenVersion: userDoc.tokenVersion ?? 0,
      status: (userDoc.status as any) || "active",
      fullName: userDoc.fullName,
      phone: userDoc.phone,
      companyName: userDoc.companyName,
      location: userDoc.location,
      geoLocation: userDoc.geoLocation,
      seekerProfile: userDoc.seekerProfile as Record<string, unknown>,
      employerProfile: userDoc.employerProfile as ReqUser["employerProfile"],
    };

    req.user = reqUser;
    // Backward-compatible req.auth
    req.auth = {
      userId: reqUser.id,
      role: reqUser.activeRole,
      roles: reqUser.roles,
      activeRole: reqUser.activeRole,
      email: reqUser.email,
      emailVerified: reqUser.emailVerified,
      tokenVersion: reqUser.tokenVersion,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export const authenticate = requireAuth;

/**
 * Capability-based role check: passes if user's roles array includes the target role.
 * Does not check activeRole so multi-tab use is smooth.
 */
export function requireRole(role: StoredRole | CanonicalRole) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const roles = req.user?.roles || req.auth?.roles;
    if (!roles) {
      next(new AppError(401, "Authorisation required"));
      return;
    }
    if (!roles.includes(role as StoredRole)) {
      next(new AppError(403, `Access restricted to ${role}s`));
      return;
    }
    next();
  };
}

/**
 * Strict admin middleware (ADMIN-001):
 * Loads user from DB per request, requires roles to include 'admin', status === 'active', valid tokenVersion.
 * Non-admins receive 403 Forbidden. Unauthenticated receive 401 Unauthorized.
 */
export async function requireAdmin(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const roles = req.user?.roles || req.auth?.roles;
  if (!roles || !req.user) {
    next(new AppError(401, "Admin authentication required"));
    return;
  }

  if (!roles.includes("admin")) {
    next(new AppError(403, "Access restricted to platform administrators"));
    return;
  }

  if (req.user.status !== "active") {
    next(new AppError(403, "Admin account is not active"));
    return;
  }

  next();
}

/**
 * Re-authentication check for destructive administrative actions (ADMIN-001 §5.1):
 * Verifies that the administrator has authenticated or re-authenticated recently (within 15 minutes).
 * Accepts re-auth token in header `X-Admin-Reauth` or valid recent re-auth cookie.
 */
export function requireRecentReauth(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const reauthToken =
    (req.headers["x-admin-reauth"] as string) || req.cookies?.["admin_reauth"];

  if (!reauthToken) {
    next(
      new AppError(
        403,
        "Recent re-authentication required for destructive action",
        "REAUTH_REQUIRED"
      )
    );
    return;
  }

  const secret = process.env["JWT_SECRET"];
  if (!secret) {
    next(new AppError(500, "Server misconfiguration"));
    return;
  }

  try {
    const decoded = jwt.verify(reauthToken, secret, { algorithms: ["HS256"] }) as {
      userId?: string;
      action?: string;
      iat?: number;
    };

    if (!decoded.userId || decoded.userId !== req.user?.id) {
      next(new AppError(403, "Invalid re-authentication credentials", "REAUTH_REQUIRED"));
      return;
    }

    // Token must be under 15 minutes old
    if (decoded.iat && Date.now() / 1000 - decoded.iat > 15 * 60) {
      next(new AppError(403, "Re-authentication session expired", "REAUTH_REQUIRED"));
      return;
    }

    next();
  } catch {
    next(new AppError(403, "Re-authentication required", "REAUTH_REQUIRED"));
  }
}

/**
 * Checks email verification requirement on posting and applying routes.
 */
export function requireVerifiedEmail(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const isVerified = req.user?.emailVerified ?? req.auth?.emailVerified;
  if (!isVerified) {
    next(new AppError(403, "Email verification required", "EMAIL_NOT_VERIFIED"));
    return;
  }
  next();
}

/**
 * Checks employer profile completeness.
 * Considers employerProfile subdocument, user root fields, or linked Business profile.
 */
export async function checkEmployerProfileComplete(
  user: ReqUser
): Promise<{ complete: boolean; missingFields: string[] }> {
  const missing: string[] = [];
  const prof = user.employerProfile || {};

  // Check business name
  const businessName = prof.businessName?.trim() || user.companyName?.trim();
  if (!businessName) missing.push("businessName");

  // Check contact phone
  const contactPhone = prof.contactPhone?.trim() || user.phone?.trim();
  if (!contactPhone) missing.push("contactPhone");

  // Check description
  const description = prof.description?.trim();
  if (!description) missing.push("description");

  // Check location
  const hasCoordinates =
    (prof.location?.coordinates && prof.location.coordinates.length >= 2) ||
    (user.geoLocation?.coordinates && user.geoLocation.coordinates.length >= 2);
  if (!hasCoordinates) missing.push("location");

  // If missing fields, check if a completed Business profile exists (from JOB-006)
  if (missing.length > 0) {
    try {
      const biz = await BusinessModel.findOne({ ownerUserId: user.id }).lean();
      if (biz) {
        const stillMissing: string[] = [];
        if (!businessName && !biz.name?.trim()) stillMissing.push("businessName");
        if (!contactPhone && !biz.phone?.trim()) stillMissing.push("contactPhone");
        if (!description && !biz.description?.trim()) stillMissing.push("description");
        if (!hasCoordinates && (!biz.location?.coordinates || biz.location.coordinates.length < 2)) {
          stillMissing.push("location");
        }
        return {
          complete: stillMissing.length === 0,
          missingFields: stillMissing,
        };
      }
    } catch {
      // ignore
    }
  }

  return {
    complete: missing.length === 0,
    missingFields: missing,
  };
}

/**
 * Middleware ensuring recruiter has a completed employer profile before posting jobs.
 */
export async function requireEmployerProfile(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.user) {
    next(new AppError(401, "Authorisation required"));
    return;
  }

  const { complete, missingFields } = await checkEmployerProfileComplete(req.user);
  if (!complete) {
    const err = new AppError(
      400,
      `Employer profile incomplete. Missing: ${missingFields.join(", ")}`,
      "EMPLOYER_PROFILE_INCOMPLETE"
    );
    (err as any).missingFields = missingFields;
    next(err);
    return;
  }

  next();
}
