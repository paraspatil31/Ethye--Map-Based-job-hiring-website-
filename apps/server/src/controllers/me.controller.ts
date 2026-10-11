import { type Request, type Response, type NextFunction } from "express";
import { UserModel, AuditLogModel } from "../models/index.js";
import { AppError } from "../middlewares/error.middleware.js";
import { normalizeRole } from "../utils/role.js";
import { checkEmployerProfileComplete } from "../middlewares/auth.middleware.js";
import { getClientIp } from "../middleware/rate-limit.js";

/**
 * Returns current authenticated user payload with profile completeness details.
 */
export async function getMe(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user?.id || req.auth?.userId;
    if (!userId) {
      next(new AppError(401, "Authorisation required"));
      return;
    }

    const user = await UserModel.findById(userId).lean();
    if (!user) {
      next(new AppError(404, "User not found"));
      return;
    }

    const employerStatus = await checkEmployerProfileComplete(req.user || (user as any));

    res.json({
      user: {
        id: String(user._id),
        roles: user.roles || [user.activeRole || "seeker"],
        activeRole: user.activeRole || "seeker",
        role: user.activeRole || "seeker",
        fullName: user.fullName,
        email: user.email,
        emailVerified: user.emailVerified,
        phone: user.phone,
        preferredLanguage: user.preferredLanguage || "en",
        companyName: user.companyName,
        location: user.location,
        seekerProfile: user.seekerProfile,
        employerProfile: user.employerProfile,
        employerProfileComplete: employerStatus.complete,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/me/switch-role
 * Body: { role }
 */
export async function switchRole(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user?.id || req.auth?.userId;
    if (!userId) {
      next(new AppError(401, "Authorisation required"));
      return;
    }

    const { role } = req.body as { role?: unknown };
    const normalized = normalizeRole(role);
    if (!normalized) {
      next(new AppError(400, "Invalid role. Must be 'seeker' or 'recruiter' (or 'employer')"));
      return;
    }

    const user = await UserModel.findById(userId);
    if (!user) {
      next(new AppError(404, "User not found"));
      return;
    }

    const currentRoles = user.roles || [user.activeRole || "seeker"];
    if (!currentRoles.includes(normalized)) {
      next(
        new AppError(
          403,
          `Role '${normalized}' is not enabled on this account. Call add-role first.`,
          "ROLE_NOT_ENABLED"
        )
      );
      return;
    }

    // Idempotent: if already activeRole, return 200 without duplicate audit entry
    if (user.activeRole !== normalized) {
      user.activeRole = normalized;
      await user.save();

      // Write audit entry
      await AuditLogModel.create({
        userId: user._id,
        action: "role_switched",
        role: normalized,
        at: new Date(),
        ip: getClientIp(req),
      });
    }

    const employerStatus = await checkEmployerProfileComplete({
      ...(user.toObject() as any),
      id: String(user._id),
      userId: String(user._id),
    });

    res.json({
      success: true,
      user: {
        id: String(user._id),
        roles: user.roles,
        activeRole: user.activeRole,
        role: user.activeRole,
        fullName: user.fullName,
        email: user.email,
        emailVerified: user.emailVerified,
        phone: user.phone,
        companyName: user.companyName,
        location: user.location,
        seekerProfile: user.seekerProfile,
        employerProfile: user.employerProfile,
        employerProfileComplete: employerStatus.complete,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/me/add-role
 * Body: { role, switchTo?: boolean }
 */
export async function addRole(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user?.id || req.auth?.userId;
    if (!userId) {
      next(new AppError(401, "Authorisation required"));
      return;
    }

    const { role, switchTo } = req.body as { role?: unknown; switchTo?: boolean };
    const normalized = normalizeRole(role);
    if (!normalized) {
      next(new AppError(400, "Invalid role. Must be 'seeker' or 'recruiter' (or 'employer')"));
      return;
    }

    const user = await UserModel.findById(userId);
    if (!user) {
      next(new AppError(404, "User not found"));
      return;
    }

    const currentRoles = user.roles || [user.activeRole || "seeker"];
    const alreadyPresent = currentRoles.includes(normalized);

    if (!alreadyPresent) {
      user.roles = [...currentRoles, normalized];
      if (switchTo) {
        user.activeRole = normalized;
      }
      await user.save();

      // Write audit log
      await AuditLogModel.create({
        userId: user._id,
        action: "role_added",
        role: normalized,
        at: new Date(),
        ip: getClientIp(req),
      });
    } else if (switchTo && user.activeRole !== normalized) {
      user.activeRole = normalized;
      await user.save();

      await AuditLogModel.create({
        userId: user._id,
        action: "role_switched",
        role: normalized,
        at: new Date(),
        ip: getClientIp(req),
      });
    }

    const employerStatus = await checkEmployerProfileComplete({
      ...(user.toObject() as any),
      id: String(user._id),
      userId: String(user._id),
    });

    res.json({
      success: true,
      user: {
        id: String(user._id),
        roles: user.roles,
        activeRole: user.activeRole,
        role: user.activeRole,
        fullName: user.fullName,
        email: user.email,
        emailVerified: user.emailVerified,
        phone: user.phone,
        companyName: user.companyName,
        location: user.location,
        seekerProfile: user.seekerProfile,
        employerProfile: user.employerProfile,
        employerProfileComplete: employerStatus.complete,
      },
      postingRequirements:
        normalized === "recruiter"
          ? {
              emailVerified: user.emailVerified,
              employerProfileComplete: employerStatus.complete,
              missingProfileFields: employerStatus.missingFields,
            }
          : undefined,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/me/profile/:role
 * Updates seekerProfile or employerProfile sub-document.
 */
export async function updateRoleProfile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user?.id || req.auth?.userId;
    if (!userId) {
      next(new AppError(401, "Authorisation required"));
      return;
    }

    const targetRole = normalizeRole(req.params["role"]);
    if (!targetRole) {
      next(new AppError(400, "Role parameter must be 'seeker' or 'recruiter'"));
      return;
    }

    const user = await UserModel.findById(userId);
    if (!user) {
      next(new AppError(404, "User not found"));
      return;
    }

    if (!user.roles?.includes(targetRole)) {
      next(
        new AppError(
          403,
          `Cannot update profile for role '${targetRole}' because it is not enabled on your account`,
          "ROLE_NOT_ENABLED"
        )
      );
      return;
    }

    if (targetRole === "seeker") {
      const { headline, skills, resumeUrl, bio, experienceYears, education, expectedPayMin } =
        req.body as Record<string, any>;

      user.seekerProfile = {
        ...(user.seekerProfile || {}),
        ...(headline !== undefined ? { headline: String(headline).trim() } : {}),
        ...(skills !== undefined
          ? { skills: Array.isArray(skills) ? skills.map((s) => String(s).trim()) : [] }
          : {}),
        ...(resumeUrl !== undefined ? { resumeUrl: String(resumeUrl).trim() } : {}),
        ...(bio !== undefined ? { bio: String(bio).trim() } : {}),
        ...(experienceYears !== undefined ? { experienceYears: Number(experienceYears) } : {}),
        ...(education !== undefined ? { education: String(education).trim() } : {}),
        ...(expectedPayMin !== undefined ? { expectedPayMin: Number(expectedPayMin) } : {}),
      };
    } else {
      // Recruiter / employer profile
      const { businessName, contactPhone, location, address, description } =
        req.body as Record<string, any>;

      user.employerProfile = {
        ...(user.employerProfile || {}),
        ...(businessName !== undefined ? { businessName: String(businessName).trim() } : {}),
        ...(contactPhone !== undefined ? { contactPhone: String(contactPhone).trim() } : {}),
        ...(location !== undefined ? { location } : {}),
        ...(address !== undefined ? { address: String(address).trim() } : {}),
        ...(description !== undefined ? { description: String(description).trim() } : {}),
      };

      if (businessName && !user.companyName) {
        user.companyName = String(businessName).trim();
      }
      if (contactPhone && !user.phone) {
        user.phone = String(contactPhone).trim();
      }
    }

    await user.save();

    const employerStatus = await checkEmployerProfileComplete({
      ...(user.toObject() as any),
      id: String(user._id),
      userId: String(user._id),
    });

    res.json({
      success: true,
      user: {
        id: String(user._id),
        roles: user.roles,
        activeRole: user.activeRole,
        role: user.activeRole,
        fullName: user.fullName,
        email: user.email,
        emailVerified: user.emailVerified,
        phone: user.phone,
        preferredLanguage: user.preferredLanguage || "en",
        companyName: user.companyName,
        location: user.location,
        seekerProfile: user.seekerProfile,
        employerProfile: user.employerProfile,
        employerProfileComplete: employerStatus.complete,
      },
      completeness: {
        seeker: Boolean(user.seekerProfile?.headline && user.seekerProfile?.skills?.length),
        employer: employerStatus.complete,
        missingEmployerFields: employerStatus.missingFields,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/me
 * Body: { preferredLanguage, fullName, phone }
 */
export async function updateMe(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user?.id || req.auth?.userId;
    if (!userId) {
      next(new AppError(401, "Authorisation required"));
      return;
    }

    const { preferredLanguage, fullName, phone } = req.body;
    const update: Record<string, unknown> = {};

    if (preferredLanguage !== undefined) {
      if (!["en", "hi", "mr"].includes(preferredLanguage)) {
        next(new AppError(400, "Invalid language. Supported: en, hi, mr"));
        return;
      }
      update.preferredLanguage = preferredLanguage;
    }

    if (typeof fullName === "string" && fullName.trim()) {
      update.fullName = fullName.trim();
    }
    if (typeof phone === "string") {
      update.phone = phone.trim();
    }

    const updatedUser = await UserModel.findByIdAndUpdate(
      userId,
      { $set: update },
      { new: true, runValidators: true }
    ).lean();

    if (!updatedUser) {
      next(new AppError(404, "User not found"));
      return;
    }

    res.json({
      success: true,
      user: {
        id: String(updatedUser._id),
        roles: updatedUser.roles || [updatedUser.activeRole || "seeker"],
        activeRole: updatedUser.activeRole || "seeker",
        role: updatedUser.activeRole || "seeker",
        fullName: updatedUser.fullName,
        email: updatedUser.email,
        emailVerified: updatedUser.emailVerified,
        phone: updatedUser.phone,
        preferredLanguage: updatedUser.preferredLanguage || "en",
        companyName: updatedUser.companyName,
        location: updatedUser.location,
        seekerProfile: updatedUser.seekerProfile,
        employerProfile: updatedUser.employerProfile,
      },
    });
  } catch (err) {
    next(err);
  }
}

