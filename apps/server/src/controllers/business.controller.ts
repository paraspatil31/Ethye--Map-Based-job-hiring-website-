import { type Request, type Response, type NextFunction } from "express";
import { BusinessModel, JobModel } from "../models/index.js";
import { AppError } from "../middlewares/error.middleware.js";

/**
 * GET /api/me/business
 * Returns the authenticated employer's business profile
 */
export async function getMyBusiness(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.auth) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    if (req.auth.role !== "recruiter") {
      next(new AppError(403, "Only employers can access business profile"));
      return;
    }

    const business = await BusinessModel.findOne({
      ownerUserId: req.auth.userId,
    }).lean();

    res.json({ business });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/me/business
 * Creates or updates the authenticated employer's business profile
 */
export async function createOrUpdateMyBusiness(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.auth) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    if (req.auth.role !== "recruiter") {
      next(new AppError(403, "Only employers can manage business profile"));
      return;
    }

    const {
      name,
      category,
      description,
      phone,
      whatsapp,
      email,
      website,
      address,
      latitude,
      longitude,
      photos,
      logo,
      openingHours,
    } = req.body as {
      name?: string;
      category?: string;
      description?: string;
      phone?: string;
      whatsapp?: string;
      email?: string;
      website?: string;
      address?: string;
      latitude?: number;
      longitude?: number;
      photos?: string[];
      logo?: string;
      openingHours?: string;
    };

    if (!name || !name.trim()) {
      next(new AppError(400, "Business name is required"));
      return;
    }

    if (!address || !address.trim()) {
      next(new AppError(400, "Business address is required"));
      return;
    }

    const updateDoc: Record<string, unknown> = {
      name: name.trim(),
      category: category?.trim() || "Retail & Shop Assistant",
      address: address.trim(),
      ownerUserId: req.auth.userId,
    };

    if (description !== undefined) updateDoc["description"] = description.trim();
    if (phone !== undefined) updateDoc["phone"] = phone.trim();
    if (whatsapp !== undefined) updateDoc["whatsapp"] = whatsapp.trim();
    if (email !== undefined) updateDoc["email"] = email.trim().toLowerCase();
    if (website !== undefined) updateDoc["website"] = website.trim();
    if (photos !== undefined) updateDoc["photos"] = photos;
    if (logo !== undefined) updateDoc["logo"] = logo.trim();
    if (openingHours !== undefined) updateDoc["openingHours"] = openingHours.trim();

    if (
      typeof latitude === "number" &&
      typeof longitude === "number" &&
      !isNaN(latitude) &&
      !isNaN(longitude)
    ) {
      updateDoc["latitude"] = latitude;
      updateDoc["longitude"] = longitude;
      updateDoc["location"] = {
        type: "Point",
        coordinates: [longitude, latitude],
      };
    }

    const business = await BusinessModel.findOneAndUpdate(
      { ownerUserId: req.auth.userId },
      { $set: updateDoc },
      { new: true, upsert: true, runValidators: true }
    );

    // Auto-link existing jobs without businessId to this business
    void JobModel.updateMany(
      {
        recruiter: req.auth.userId,
        $or: [{ businessId: { $exists: false } }, { businessId: null }],
      },
      { $set: { businessId: business._id } }
    ).exec();

    res.json({ business });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/businesses/:id
 * Public endpoint to view a business profile and its active job openings
 */
export async function getBusinessById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    if (!id || id === "mine") {
      next(new AppError(400, "Valid business ID required"));
      return;
    }

    const business = await BusinessModel.findById(id).lean();
    if (!business) {
      next(new AppError(404, "Business not found"));
      return;
    }

    // Fetch active public jobs for this business
    const activeJobs = await JobModel.find({
      $or: [{ businessId: business._id }, { recruiter: business.ownerUserId }],
      isActive: true,
      status: { $in: ["active", null, undefined] },
    })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    res.json({
      business,
      activeJobs,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/me/business/verify
 * Request business verification (GST / Shop Act / Photo)
 */
export async function requestVerification(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.auth) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    const { docType, docNumber } = req.body as {
      docType?: string;
      docNumber?: string;
    };

    const business = await BusinessModel.findOne({
      ownerUserId: req.auth.userId,
    });

    if (!business) {
      next(new AppError(404, "Please create a business profile first"));
      return;
    }

    business.verification = {
      status: "pending",
      docs: docNumber ? [`${docType || "DOC"}:${docNumber}`] : business.verification?.docs || [],
      notes: "Verification requested by employer",
    };

    await business.save();

    res.json({
      message: "Verification submitted for review",
      business,
    });
  } catch (err) {
    next(err);
  }
}
