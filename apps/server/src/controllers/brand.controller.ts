import { type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import {
  BUSINESS_TYPE_SLUGS,
  BRAND_MEMBER_ROLES,
  type BrandMemberRole,
} from "@workspace/shared";
import {
  BrandModel,
  BrandMemberModel,
  BusinessModel,
  UserModel,
} from "../models/index.js";
import { AppError } from "../middlewares/error.middleware.js";
import { isOpenNowIst, publicBusinessFilter } from "../utils/ist-time.js";

const createBrandSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    businessType: z.enum(BUSINESS_TYPE_SLUGS).optional(),
    logo: z.string().trim().max(500).optional(),
    bannerImage: z.string().trim().max(500).optional(),
    description: z.string().trim().max(500).optional(),
  })
  .strict();

const addBranchSchema = z
  .object({
    branchName: z.string().trim().min(2).max(100),
    address: z.string().trim().min(3).max(250),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    phone: z.string().trim().max(30).optional(),
    whatsapp: z.string().trim().max(30).optional(),
  })
  .strict();

const addMemberSchema = z
  .object({
    email: z.string().trim().email(),
    role: z.enum(BRAND_MEMBER_ROLES),
  })
  .strict();

function isValidObjectId(id: string): boolean {
  return /^[0-9a-fA-F]{24}$/.test(id);
}

async function requireBrandRole(
  brandId: string,
  userId: string,
  allowedRoles: BrandMemberRole[]
) {
  const member = await BrandMemberModel.findOne({ brandId, userId }).lean();
  if (!member || !allowedRoles.includes(member.role)) {
    return null;
  }
  return member;
}

function serializeBranchSummary(
  b: {
    _id: unknown;
    name: string;
    branchName?: string;
    address: string;
    verification?: { status?: string };
    weeklyHours?: Parameters<typeof isOpenNowIst>[0];
  },
  now: Date
) {
  return {
    _id: String(b._id),
    name: b.name,
    ...(b.branchName ? { branchName: b.branchName } : {}),
    address: b.address,
    isVerified: b.verification?.status === "verified",
    isOpenNow: isOpenNowIst(b.weeklyHours, now),
  };
}

/**
 * GET /api/brands/:id
 */
export async function getPublicBrandById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const idParam = String(req.params["id"] || "").trim();
    if (!isValidObjectId(idParam)) {
      next(new AppError(400, "Invalid brand ID", "INVALID_ID"));
      return;
    }

    const brand = await BrandModel.findOne({
      _id: idParam,
      moderationStatus: { $nin: ["under_review", "actioned"] },
    }).lean();
    if (!brand) {
      next(new AppError(404, "Brand not found", "BRAND_NOT_FOUND"));
      return;
    }

    const now = new Date();
    const branches = await BusinessModel.find({
      brandId: brand._id,
      ...publicBusinessFilter(),
    })
      .select({ name: 1, branchName: 1, address: 1, "verification.status": 1, weeklyHours: 1 })
      .sort({ createdAt: 1 })
      .lean();

    res.json({
      brand,
      branches: branches.map((b) => serializeBranchSummary(b, now)),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/me/brands
 */
export async function listMyBrands(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      next(new AppError(401, "Authentication required", "UNAUTHORIZED"));
      return;
    }

    const memberships = await BrandMemberModel.find({ userId }).lean();
    if (memberships.length === 0) {
      res.json({ brands: [] });
      return;
    }

    const brandIds = memberships.map((m) => m.brandId);
    const [brands, allBranches] = await Promise.all([
      BrandModel.find({ _id: { $in: brandIds } }).sort({ createdAt: -1 }).lean(),
      BusinessModel.find({ brandId: { $in: brandIds } })
        .select({
          brandId: 1,
          name: 1,
          branchName: 1,
          address: 1,
          "verification.status": 1,
          weeklyHours: 1,
        })
        .sort({ createdAt: 1 })
        .lean(),
    ]);

    const roleByBrand = new Map<string, BrandMemberRole>();
    for (const m of memberships) {
      roleByBrand.set(String(m.brandId), m.role);
    }

    const now = new Date();
    const result = brands.map((brand) => {
      const bId = String(brand._id);
      const branches = allBranches
        .filter((br) => String(br.brandId) === bId)
        .map((br) => serializeBranchSummary(br, now));
      return {
        brand,
        myRole: roleByBrand.get(bId) || "staff",
        branches,
      };
    });

    res.json({ brands: result });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/me/brands
 */
export async function createMyBrand(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      next(new AppError(401, "Authentication required", "UNAUTHORIZED"));
      return;
    }

    const parsed = createBrandSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          400,
          parsed.error.issues[0]?.message || "Invalid brand data",
          "VALIDATION_ERROR"
        )
      );
      return;
    }

    const brand = await BrandModel.create({
      ...parsed.data,
      ownerUserId: userId,
    });

    await BrandMemberModel.create({
      brandId: brand._id,
      userId,
      role: "owner",
    });

    res.status(201).json({ brand });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/me/brands/:id/branches
 */
export async function createBrandBranch(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      next(new AppError(401, "Authentication required", "UNAUTHORIZED"));
      return;
    }

    const brandId = String(req.params["id"] || "").trim();
    if (!isValidObjectId(brandId)) {
      next(new AppError(400, "Invalid brand ID", "INVALID_ID"));
      return;
    }

    const brand = await BrandModel.findById(brandId);
    if (!brand) {
      next(new AppError(404, "Brand not found", "BRAND_NOT_FOUND"));
      return;
    }

    const membership = await requireBrandRole(brandId, userId, ["owner", "manager"]);
    if (!membership) {
      next(
        new AppError(
          403,
          "Only brand owners or managers can add branches",
          "FORBIDDEN"
        )
      );
      return;
    }

    const parsed = addBranchSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          400,
          parsed.error.issues[0]?.message || "Invalid branch payload",
          "VALIDATION_ERROR"
        )
      );
      return;
    }

    const { branchName, address, latitude, longitude, phone, whatsapp } = parsed.data;
    const branch = await BusinessModel.create({
      ownerUserId: brand.ownerUserId,
      brandId: brand._id,
      name: `${brand.name} — ${branchName}`,
      branchName,
      businessType: brand.businessType || "other_business",
      category: brand.businessType || "Local Business",
      description: brand.description,
      logo: brand.logo,
      bannerImage: brand.bannerImage,
      address,
      ...(phone ? { phone } : {}),
      ...(whatsapp ? { whatsapp } : {}),
      ...(typeof latitude === "number" && typeof longitude === "number"
        ? {
            latitude,
            longitude,
            location: { type: "Point", coordinates: [longitude, latitude] },
          }
        : {}),
      verification:
        brand.verificationStatus === "verified"
          ? {
              status: "verified",
              verifiedAt: new Date(),
              notes: "Inherited from verified brand",
            }
          : { status: "none" },
    });

    res.status(201).json({
      branch: serializeBranchSummary(branch, new Date()),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/me/brands/:id/members
 */
export async function listBrandMembers(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      next(new AppError(401, "Authentication required", "UNAUTHORIZED"));
      return;
    }

    const brandId = String(req.params["id"] || "").trim();
    if (!isValidObjectId(brandId)) {
      next(new AppError(400, "Invalid brand ID", "INVALID_ID"));
      return;
    }

    const membership = await requireBrandRole(brandId, userId, ["owner", "manager"]);
    if (!membership) {
      next(new AppError(403, "Forbidden", "FORBIDDEN"));
      return;
    }

    const members = await BrandMemberModel.find({ brandId })
      .populate("userId", "fullName email")
      .sort({ createdAt: 1 })
      .lean();

    res.json({
      members: members.map((m) => {
        const u = m.userId as unknown as { _id?: unknown; fullName?: string; email?: string } | null;
        return {
          _id: String(m._id),
          brandId: String(m.brandId),
          userId: String(u?._id ?? m.userId),
          userEmail: u?.email || "",
          userName: u?.fullName || "",
          role: m.role,
          createdAt: m.createdAt,
        };
      }),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/me/brands/:id/members
 */
export async function addBrandMember(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      next(new AppError(401, "Authentication required", "UNAUTHORIZED"));
      return;
    }

    const brandId = String(req.params["id"] || "").trim();
    if (!isValidObjectId(brandId)) {
      next(new AppError(400, "Invalid brand ID", "INVALID_ID"));
      return;
    }

    const membership = await requireBrandRole(brandId, userId, ["owner"]);
    if (!membership) {
      next(new AppError(403, "Only brand owners can manage team members", "FORBIDDEN"));
      return;
    }

    const parsed = addMemberSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          400,
          parsed.error.issues[0]?.message || "Invalid member payload",
          "VALIDATION_ERROR"
        )
      );
      return;
    }

    const targetUser = await UserModel.findOne({
      email: parsed.data.email.toLowerCase(),
      status: "active",
    }).lean();
    if (!targetUser) {
      next(new AppError(404, "User account not found for that email", "USER_NOT_FOUND"));
      return;
    }

    const updated = await BrandMemberModel.findOneAndUpdate(
      { brandId, userId: targetUser._id },
      { $set: { role: parsed.data.role } },
      { new: true, upsert: true }
    );

    res.status(201).json({
      member: {
        _id: String(updated._id),
        brandId: String(updated.brandId),
        userId: String(targetUser._id),
        userEmail: targetUser.email,
        userName: targetUser.fullName,
        role: updated.role,
        createdAt: updated.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/me/brands/:id/members/:userId
 */
export async function removeBrandMember(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const callerId = req.user?.id;
    if (!callerId) {
      next(new AppError(401, "Authentication required", "UNAUTHORIZED"));
      return;
    }

    const brandId = String(req.params["id"] || "").trim();
    const targetUserId = String(req.params["userId"] || "").trim();
    if (!isValidObjectId(brandId) || !isValidObjectId(targetUserId)) {
      next(new AppError(400, "Invalid ID", "INVALID_ID"));
      return;
    }

    const membership = await requireBrandRole(brandId, callerId, ["owner"]);
    if (!membership) {
      next(new AppError(403, "Only brand owners can remove team members", "FORBIDDEN"));
      return;
    }

    const targetMember = await BrandMemberModel.findOne({ brandId, userId: targetUserId });
    if (!targetMember) {
      res.json({ success: true });
      return;
    }

    if (targetMember.role === "owner") {
      const ownerCount = await BrandMemberModel.countDocuments({ brandId, role: "owner" });
      if (ownerCount <= 1) {
        next(new AppError(400, "Cannot remove the last brand owner", "LAST_OWNER"));
        return;
      }
    }

    await targetMember.deleteOne();
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
