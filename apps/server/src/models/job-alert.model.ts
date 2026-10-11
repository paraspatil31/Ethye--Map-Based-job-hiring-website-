import mongoose, { Schema, Document, Types } from "mongoose";
import { JOB_CATEGORIES, JOB_TYPES, type JobCategory, type JobType } from "./job.model.js";

export interface IJobAlert extends Document {
  userId: Types.ObjectId;
  title: string;
  locationName: string;
  geoLocation: {
    type: "Point";
    coordinates: [number, number]; // [lng, lat]
  };
  radiusKm: number;
  categories: JobCategory[];
  jobTypes: JobType[];
  minSalaryMonthly?: number;
  isEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const jobAlertSchema = new Schema<IJobAlert>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    locationName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    geoLocation: {
      type: {
        type: String,
        enum: ["Point"],
        required: true,
        default: "Point",
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        required: true,
        validate: {
          validator: (coords: number[]) =>
            Array.isArray(coords) &&
            coords.length === 2 &&
            coords[0]! >= -180 &&
            coords[0]! <= 180 &&
            coords[1]! >= -90 &&
            coords[1]! <= 90,
          message: "Coordinates must be [longitude, latitude] with valid ranges",
        },
      },
    },
    radiusKm: {
      type: Number,
      required: true,
      min: 1,
      max: 50,
      default: 10,
    },
    categories: {
      type: [String],
      enum: JOB_CATEGORIES,
      default: [],
    },
    jobTypes: {
      type: [String],
      enum: JOB_TYPES,
      default: [],
    },
    minSalaryMonthly: {
      type: Number,
      min: 0,
    },
    isEnabled: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
// 1. Compound index for background geospatial fan-out
jobAlertSchema.index({ isEnabled: 1, geoLocation: "2dsphere" });

// 2. Index for listing caller's alerts ordered by creation
jobAlertSchema.index({ userId: 1, createdAt: -1 });

export const JobAlertModel =
  (mongoose.models["JobAlert"] as mongoose.Model<IJobAlert>) ||
  mongoose.model<IJobAlert>("JobAlert", jobAlertSchema);
