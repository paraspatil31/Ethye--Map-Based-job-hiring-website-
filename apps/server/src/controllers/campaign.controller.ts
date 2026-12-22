import { type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { CAMPAIGN_PACKS, CAMPAIGN_PACK_IDS } from "@workspace/shared";
import {
  BusinessModel,
  CampaignModel,
  DailyCounterModel,
  AdminAuditLogModel,
} from "../models/index.js";
import { AppError } from "../middlewares/error.middleware.js";

const COUNTER_PRIVACY_THRESHOLD = 5;

function toIstDateString(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

const createCampaignSchema = z
  .object({
    packId: z.enum(CAMPAIGN_PACK_IDS),
    notes: z.string().trim().max(200).optional(),
  })
  .strict();

const recordPaymentSchema = z
  .object({
    upiRef: z.string().trim().min(4).max(80),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();

/**
 * GET /api/campaign-packs
 */
export async function listCampaignPacks(
  _req: Request,
  res: Response
): Promise<void> {
  res.json({ packs: Object.values(CAMPAIGN_PACKS) });
}

/**
 * GET /api/me/campaigns
 * Lists owner campaigns and computes totals-only 7-day results from DailyCounterModel.
 */
export async function listMyCampaigns(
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

    const business = await BusinessModel.findOne({ ownerUserId: userId }).lean();
    if (!business) {
      res.json({ campaigns: [] });
      return;
    }

    const now = new Date();
    const docs = await CampaignModel.find({ businessId: business._id })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    const campaigns = await Promise.all(
      docs.map(async (c) => {
        // Auto-mark expired in response if endsAt passed
        const effectiveStatus =
          c.status === "active" && c.endsAt && c.endsAt < now ? "expired" : c.status;

        let results:
          | {
              views: number;
              calls: number;
              directions: number;
              whatsappTaps: number;
              qrScans: number;
              hiddenBelowThreshold: boolean;
            }
          | undefined;

        if (c.startsAt) {
          const startDateIst = toIstDateString(c.startsAt);
          const endDateIst = toIstDateString(c.endsAt || now);
          const rows = await DailyCounterModel.find({
            businessId: business._id,
            dateIst: { $gte: startDateIst, $lte: endDateIst },
          }).lean();

          let views = 0;
          let calls = 0;
          let directions = 0;
          let whatsappTaps = 0;
          let qrScans = 0;
          for (const r of rows) {
            views += r.views || 0;
            calls += r.calls || 0;
            directions += r.directions || 0;
            whatsappTaps += r.whatsappTaps || 0;
            qrScans += r.qrScans || 0;
          }
          const apply = (val: number) =>
            val > 0 && val < COUNTER_PRIVACY_THRESHOLD
              ? { value: 0, hidden: true }
              : { value: val, hidden: false };
          const v = apply(views);
          const ca = apply(calls);
          const d = apply(directions);
          const w = apply(whatsappTaps);
          const q = apply(qrScans);
          results = {
            views: v.value,
            calls: ca.value,
            directions: d.value,
            whatsappTaps: w.value,
            qrScans: q.value,
            hiddenBelowThreshold: v.hidden || ca.hidden || d.hidden || w.hidden || q.hidden,
          };
        }

        return {
          ...c,
          status: effectiveStatus,
          ...(results ? { results } : {}),
        };
      })
    );

    res.json({ campaigns });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/me/campaigns
 * Creates a pending_payment campaign request (manual UPI pilot; no gateway).
 */
export async function createMyCampaign(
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

    const parsed = createCampaignSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          400,
          parsed.error.issues[0]?.message || "Invalid campaign request",
          "VALIDATION_ERROR"
        )
      );
      return;
    }

    const business = await BusinessModel.findOne({ ownerUserId: userId });
    if (!business) {
      next(
        new AppError(
          404,
          "Create your business profile before requesting a featured pack",
          "BUSINESS_NOT_FOUND"
        )
      );
      return;
    }

    const pack = CAMPAIGN_PACKS[parsed.data.packId];
    const campaign = await CampaignModel.create({
      businessId: business._id,
      ownerUserId: userId,
      packId: pack.id,
      priceInr: pack.priceInr,
      durationDays: pack.durationDays,
      status: "pending_payment",
      paymentMethod: "manual_upi",
      notes: parsed.data.notes,
    });

    res.status(201).json({ campaign });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/admin/campaigns
 */
export async function listAdminCampaigns(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const statusParam = typeof req.query["status"] === "string" ? req.query["status"] : undefined;
    const limitRaw = Number(req.query["limit"] ?? 30);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(1, limitRaw), 100) : 30;

    const filter: Record<string, unknown> = {};
    if (statusParam) filter["status"] = statusParam;

    const docs = await CampaignModel.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate("businessId", "name")
      .lean();

    const campaigns = docs.map((c) => {
      const bizObj = c.businessId as unknown as { _id?: unknown; name?: string } | null;
      return {
        ...c,
        businessId: String(bizObj?._id ?? c.businessId),
        businessName: bizObj?.name || undefined,
      };
    });

    res.json({ campaigns });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/admin/campaigns/:id/record-payment
 * Records a manual UPI reference and activates the 7-day featured pack with an audit entry.
 */
export async function recordAdminCampaignPayment(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const idParam = String(req.params["id"] || "").trim();
    if (!idParam || !idParam.match(/^[0-9a-fA-F]{24}$/)) {
      next(new AppError(400, "Invalid campaign ID", "INVALID_ID"));
      return;
    }

    const parsed = recordPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          400,
          parsed.error.issues[0]?.message || "Invalid UPI reference",
          "VALIDATION_ERROR"
        )
      );
      return;
    }

    const campaign = await CampaignModel.findById(idParam);
    if (!campaign) {
      next(new AppError(404, "Campaign not found", "CAMPAIGN_NOT_FOUND"));
      return;
    }

    const beforeStatus = campaign.status;
    const now = new Date();
    const endsAt = new Date(now.getTime() + campaign.durationDays * 24 * 60 * 60 * 1000);

    campaign.status = "active";
    campaign.startsAt = now;
    campaign.endsAt = endsAt;
    campaign.manualUpiRef = parsed.data.upiRef;
    if (parsed.data.notes) campaign.notes = parsed.data.notes;
    campaign.recordedByAdminId = req.user?.id as unknown as typeof campaign.recordedByAdminId;
    campaign.recordedAt = now;

    await campaign.save();

    await AdminAuditLogModel.create({
      actorId: req.user?.id,
      actorEmail: req.user?.email || "admin@ethye.com",
      action: "record_campaign_upi_payment",
      targetType: "campaign",
      targetId: String(campaign._id),
      reasonCode: "MANUAL_UPI_RECORDED",
      note: parsed.data.notes || `UPI Ref: ${parsed.data.upiRef}`,
      before: { status: beforeStatus },
      after: {
        status: campaign.status,
        startsAt: campaign.startsAt,
        endsAt: campaign.endsAt,
        manualUpiRef: campaign.manualUpiRef,
      },
      ip: req.ip,
      userAgent: req.headers["user-agent"] || "unknown",
    });

    res.json({ campaign });
  } catch (err) {
    next(err);
  }
}
