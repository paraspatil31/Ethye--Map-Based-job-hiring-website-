import mongoose, { type Document, type Model, type Types } from "mongoose";

export const REPORT_REASONS = [
  "asking_for_money", // Demanding registration fee / deposit / payment
  "fake_job_or_employer", // Fake company / Scam / Not hiring
  "incorrect_details", // Wrong location / inaccurate salary / expired listing
  "harassment_or_offensive", // Inappropriate / discriminatory
  "other",
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

export interface IReportResolution {
  action: "reviewed" | "dismissed" | "actioned";
  reasonCode: string;
  note?: string;
  by?: Types.ObjectId;
  at?: Date;
  auditLogId?: Types.ObjectId;
}

export interface IReport extends Document {
  reporterId?: Types.ObjectId;
  targetType: "job" | "employer" | "user";
  targetId: Types.ObjectId;
  jobId?: Types.ObjectId;
  reason: ReportReason;
  details?: string;
  status: "open" | "pending" | "reviewed" | "dismissed" | "actioned";
  claimedBy?: Types.ObjectId;
  claimedAt?: Date;
  version: number;
  resolution?: IReportResolution;
  adminNotes?: string;
  reviewedBy?: Types.ObjectId;
  reviewedAt?: Date;
  ipAddress?: string;
  userAgent?: string;
  createdAt: Date;
  updatedAt: Date;
}

const reportSchema = new mongoose.Schema<IReport>(
  {
    reporterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      index: true,
    },
    targetType: {
      type: String,
      enum: ["job", "employer", "user"],
      default: "job",
      required: true,
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Job",
      index: true,
    },
    reason: {
      type: String,
      enum: REPORT_REASONS,
      required: true,
    },
    details: {
      type: String,
      maxlength: 1000,
      trim: true,
    },
    status: {
      type: String,
      enum: ["open", "pending", "reviewed", "dismissed", "actioned"],
      default: "open",
      index: true,
    },
    claimedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    claimedAt: {
      type: Date,
    },
    version: {
      type: Number,
      default: 1,
    },
    resolution: {
      action: { type: String, enum: ["reviewed", "dismissed", "actioned"] },
      reasonCode: { type: String },
      note: { type: String },
      by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      at: { type: Date },
      auditLogId: { type: mongoose.Schema.Types.ObjectId, ref: "AdminAuditLog" },
    },
    adminNotes: {
      type: String,
      maxlength: 1000,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    reviewedAt: {
      type: Date,
    },
    ipAddress: {
      type: String,
    },
    userAgent: {
      type: String,
    },
  },
  { timestamps: true }
);

reportSchema.index({ targetId: 1, reporterId: 1 });
reportSchema.index({ status: 1, createdAt: -1 });

export const ReportModel: Model<IReport> =
  mongoose.models["Report"] ?? mongoose.model<IReport>("Report", reportSchema);
