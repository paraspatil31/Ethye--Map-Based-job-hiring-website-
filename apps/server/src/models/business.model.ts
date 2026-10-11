import { Schema, model, type Document, type Types } from "mongoose";

export interface IBusinessVerification {
  status: "none" | "pending" | "verified" | "rejected";
  docs?: string[];
  verifiedAt?: Date;
  notes?: string;
}

export interface IBusiness extends Document {
  ownerUserId: Types.ObjectId;
  name: string;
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
  openingHours?: string;
  verification: IBusinessVerification;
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
    category: {
      type: String,
      required: true,
      trim: true,
      default: "Retail & Shop Assistant",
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
    openingHours: {
      type: String,
      trim: true,
      default: "Mon – Sat: 9:00 AM – 8:00 PM",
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

export const BusinessModel = model<IBusiness>("Business", BusinessSchema);
