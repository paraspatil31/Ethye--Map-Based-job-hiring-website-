import mongoose, { Schema, type Document } from "mongoose";
import {
  CAMPAIGN_PACK_IDS,
  CAMPAIGN_STATUSES,
  type CampaignPackId,
  type CampaignStatus,
} from "@workspace/shared";

export interface ICampaign extends Document {
  businessId: mongoose.Types.ObjectId;
  ownerUserId: mongoose.Types.ObjectId;
  packId: CampaignPackId;
  priceInr: number;
  durationDays: number;
  status: CampaignStatus;
  startsAt?: Date;
  endsAt?: Date;
  paymentMethod: "manual_upi";
  manualUpiRef?: string;
  notes?: string;
  recordedByAdminId?: mongoose.Types.ObjectId;
  recordedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const campaignSchema = new Schema<ICampaign>(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "Business",
      required: true,
      index: true,
    },
    ownerUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    packId: {
      type: String,
      enum: CAMPAIGN_PACK_IDS,
      required: true,
      default: "featured_7d",
    },
    priceInr: {
      type: Number,
      required: true,
      min: 0,
    },
    durationDays: {
      type: Number,
      required: true,
      min: 1,
      max: 90,
    },
    status: {
      type: String,
      enum: CAMPAIGN_STATUSES,
      required: true,
      default: "pending_payment",
      index: true,
    },
    startsAt: {
      type: Date,
    },
    endsAt: {
      type: Date,
    },
    paymentMethod: {
      type: String,
      enum: ["manual_upi"],
      default: "manual_upi",
    },
    manualUpiRef: {
      type: String,
      trim: true,
      maxlength: 80,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    recordedByAdminId: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    recordedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

campaignSchema.index({ businessId: 1, status: 1, startsAt: 1, endsAt: 1 });

export const CampaignModel = mongoose.model<ICampaign>("Campaign", campaignSchema);
