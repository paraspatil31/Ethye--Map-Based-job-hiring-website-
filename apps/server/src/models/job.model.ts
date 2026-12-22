import mongoose, { type Document, type Model, type Types } from "mongoose";

export const JOB_CATEGORIES = [
  "Retail & Shop Assistant",
  "Salon & Beauty",
  "Restaurant & Café",
  "Delivery & Driving",
  "Security Guard",
  "Housekeeping & Cleaning",
  "Warehouse & Packing",
  "Construction & Helper",
  "Electrician & Technician",
  "Sales & Telecalling",
  "Office & Data Entry",
  "Teaching & Tutoring",
  "Healthcare & Care",
  "IT & Software",
  "Marketing & Design",
  "Other",
] as const;

export type JobCategory = (typeof JOB_CATEGORIES)[number];

export const JOB_TYPES = [
  "full-time",
  "part-time",
  "contract",
  "freelance",
  "internship",
  "daily-wage",
] as const;

export type JobType = (typeof JOB_TYPES)[number];

export interface IJobPay {
  min?: number;
  max?: number;
  period: "hour" | "day" | "month" | "year";
  currency: string;
  negotiable?: boolean;
}

export type ResumePolicy = "none" | "optional" | "required";

export interface IJobModeration {
  reasonCode?: string;
  note?: string;
  by?: Types.ObjectId;
  at?: Date;
  previousStatus?: string;
}

export interface IJob extends Document {
  title: string;
  company: string;
  category: string;
  subcategory?: string;
  audience: "local" | "professional";
  type: JobType;
  location: string;
  address?: string;
  pay?: IJobPay;
  salary?: string;
  description: string;
  skills: string[];
  openings: number;
  recruiter: Types.ObjectId;
  businessId?: Types.ObjectId;
  geoLocation?: {
    type: "Point";
    coordinates: [number, number]; // [lng, lat]
  };
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
  contactPreference: "in-app" | "call" | "whatsapp";
  resumePolicy?: ResumePolicy;
  status: "draft" | "active" | "paused" | "filled" | "expired" | "removed";
  isActive: boolean;
  viewsCount: number;
  applicationsCount: number;
  reportCount?: number;
  moderationStatus?: "clean" | "flagged" | "under_review" | "actioned";
  moderationReason?: string;
  moderation?: IJobModeration;
  fanoutStatus?: "pending" | "processing" | "done" | "skipped" | "failed";
  fanoutAttempts?: number;
  fanoutAt?: Date;
  expiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const jobSchema = new mongoose.Schema<IJob>(
  {
    title: { type: String, required: true, trim: true },
    company: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true, default: "Other" },
    subcategory: { type: String, trim: true },
    audience: {
      type: String,
      enum: ["local", "professional"],
      default: "local",
    },
    type: {
      type: String,
      enum: JOB_TYPES,
      required: true,
      default: "full-time",
    },
    location: { type: String, required: true, trim: true },
    address: { type: String, trim: true },
    pay: {
      min: { type: Number },
      max: { type: Number },
      period: {
        type: String,
        enum: ["hour", "day", "month", "year"],
        default: "month",
      },
      currency: { type: String, default: "INR" },
      negotiable: { type: Boolean, default: false },
    },
    salary: { type: String, trim: true },
    description: { type: String, required: true },
    skills: [{ type: String }],
    openings: { type: Number, default: 1, min: 1 },
    recruiter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
    },
    geoLocation: {
      type: {
        type: String,
        enum: ["Point"],
      },
      coordinates: {
        type: [Number],
      },
    },
    latitude: { type: Number },
    longitude: { type: Number },
    radiusKm: { type: Number, default: 25 },
    contactPreference: {
      type: String,
      enum: ["in-app", "call", "whatsapp"],
      default: "in-app",
    },
    resumePolicy: {
      type: String,
      enum: ["none", "optional", "required"],
      default: "none",
    },
    status: {
      type: String,
      enum: ["draft", "active", "paused", "filled", "expired", "removed"],
      default: "active",
    },
    isActive: { type: Boolean, default: true },
    viewsCount: { type: Number, default: 0 },
    applicationsCount: { type: Number, default: 0 },
    reportCount: { type: Number, default: 0 },
    moderationStatus: {
      type: String,
      enum: ["clean", "flagged", "under_review", "actioned"],
      default: "clean",
      index: true,
    },
    moderationReason: { type: String, trim: true },
    moderation: {
      reasonCode: { type: String },
      note: { type: String },
      by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      at: { type: Date },
      previousStatus: { type: String },
    },
    fanoutStatus: {
      type: String,
      enum: ["pending", "processing", "done", "skipped", "failed"],
    },
    fanoutAttempts: { type: Number, default: 0 },
    fanoutAt: { type: Date },
    expiresAt: { type: Date },
  },
  { timestamps: true }
);

jobSchema.index({ location: "text", title: "text", description: "text" });
jobSchema.index({ geoLocation: "2dsphere" });
jobSchema.index({ status: 1, category: 1, createdAt: -1 });
jobSchema.index({ recruiter: 1, createdAt: -1 });
jobSchema.index({ fanoutStatus: 1 });

export const JobModel: Model<IJob> =
  mongoose.models["Job"] ?? mongoose.model<IJob>("Job", jobSchema);
