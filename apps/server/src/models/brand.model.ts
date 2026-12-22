import mongoose, { Schema, type Document, type Types } from "mongoose";
import { BUSINESS_TYPE_SLUGS, type BusinessTypeSlug } from "@workspace/shared";

export interface IBrand extends Document {
  name: string;
  businessType?: BusinessTypeSlug;
  logo?: string;
  bannerImage?: string;
  description?: string;
  ownerUserId: Types.ObjectId;
  verificationStatus: "none" | "pending" | "verified" | "rejected";
  moderationStatus: "clean" | "flagged" | "under_review" | "actioned";
  createdAt: Date;
  updatedAt: Date;
}

const brandSchema = new Schema<IBrand>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    businessType: {
      type: String,
      enum: BUSINESS_TYPE_SLUGS,
    },
    logo: {
      type: String,
      trim: true,
    },
    bannerImage: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    ownerUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: ["none", "pending", "verified", "rejected"],
      default: "none",
    },
    moderationStatus: {
      type: String,
      enum: ["clean", "flagged", "under_review", "actioned"],
      default: "clean",
      index: true,
    },
  },
  { timestamps: true }
);

export const BrandModel = mongoose.model<IBrand>("Brand", brandSchema);
