import { Schema, model, type Document, type Types } from "mongoose";

export type OfferStatus = "active" | "paused" | "removed";
export type OfferModerationStatus = "clean" | "flagged" | "under_review" | "actioned";

export interface IOffer extends Document {
  businessId: Types.ObjectId;
  ownerUserId: Types.ObjectId;
  title: string;
  description?: string;
  imageUrl?: string;
  startsAt: Date;
  endsAt: Date;
  status: OfferStatus;
  moderationStatus: OfferModerationStatus;
  moderationReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const OfferSchema = new Schema<IOffer>(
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
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    imageUrl: {
      type: String,
      trim: true,
    },
    startsAt: {
      type: Date,
      required: true,
      index: true,
    },
    endsAt: {
      type: Date,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["active", "paused", "removed"],
      default: "active",
      index: true,
    },
    moderationStatus: {
      type: String,
      enum: ["clean", "flagged", "under_review", "actioned"],
      default: "clean",
      index: true,
    },
    moderationReason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
  },
  {
    timestamps: true,
  }
);

OfferSchema.index({ businessId: 1, status: 1, moderationStatus: 1, startsAt: 1, endsAt: 1 });

export const OfferModel = model<IOffer>("Offer", OfferSchema);
