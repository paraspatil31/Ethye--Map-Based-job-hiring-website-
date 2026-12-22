import { Schema, model, type Document, type Types } from "mongoose";
import { BUSINESS_TYPE_SLUGS, type BusinessTypeSlug } from "@workspace/shared";
import type { WeeklyHoursSlot } from "../utils/ist-time.js";

export interface IBusinessVerification {
  status: "none" | "pending" | "verified" | "rejected";
  docs?: string[];
  verifiedAt?: Date;
  notes?: string;
}

export interface IBusiness extends Document {
  ownerUserId: Types.ObjectId;
  name: string;
  shortCode?: string;
  businessType?: BusinessTypeSlug;
  category: string;
  description?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  website?: string;
  address: string;
  location?: {
    type: "Point";
    coordinates: [number, number]; // [lng, lat]
  };
  latitude?: number;
  longitude?: number;
  photos: string[];
  logo?: string;
  bannerImage?: string;
  brandId?: Types.ObjectId;
  branchName?: string;
  openingHours?: string;
  weeklyHours?: WeeklyHoursSlot[];
  verification: IBusinessVerification;
  moderationStatus: "clean" | "flagged" | "under_review" | "actioned";
  moderationReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const BusinessSchema = new Schema<IBusiness>(
  {
    ownerUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    shortCode: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      default: "Retail & Shop Assistant",
    },
    businessType: {
      type: String,
      enum: BUSINESS_TYPE_SLUGS,
      index: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
    phone: {
      type: String,
      trim: true,
    },
    whatsapp: {
      type: String,
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
    },
    website: {
      type: String,
      trim: true,
    },
    address: {
      type: String,
      required: true,
      trim: true,
    },
    location: {
      type: {
        type: String,
        enum: ["Point"],
        default: "Point",
      },
      coordinates: {
        type: [Number], // [lng, lat]
        default: [73.8567, 18.5204],
      },
    },
    latitude: {
      type: Number,
    },
    longitude: {
      type: Number,
    },
    photos: {
      type: [String],
      default: [],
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
    brandId: {
      type: Schema.Types.ObjectId,
      ref: "Brand",
      index: true,
    },
    branchName: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    openingHours: {
      type: String,
      trim: true,
      default: "Mon – Sat: 9:00 AM – 8:00 PM",
    },
    weeklyHours: {
      type: [
        {
          _id: false,
          day: { type: String, enum: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"], required: true },
          open: { type: String, required: true },
          close: { type: String, required: true },
          closed: { type: Boolean, default: false },
        },
      ],
      default: undefined,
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
    verification: {
      status: {
        type: String,
        enum: ["none", "pending", "verified", "rejected"],
        default: "none",
        index: true,
      },
      docs: {
        type: [String],
        default: [],
      },
      verifiedAt: {
        type: Date,
      },
      notes: {
        type: String,
      },
    },
  },
  {
    timestamps: true,
  }
);

BusinessSchema.index({ location: "2dsphere" });
BusinessSchema.index({ moderationStatus: 1, businessType: 1 });
BusinessSchema.index(
  { name: "text", address: "text", category: "text" },
  { default_language: "none", name: "business_text_search" }
);

export const BusinessModel = model<IBusiness>("Business", BusinessSchema);
