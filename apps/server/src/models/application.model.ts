import mongoose, { type Document, type Model, type Types } from "mongoose";

export type ApplicationStatus =
  | "applied"
  | "reviewing"
  | "interview"
  | "offer"
  | "rejected"
  | "withdrawn";

export interface IApplicationStatusHistory {
  status: ApplicationStatus;
  at: Date;
  by?: Types.ObjectId;
  note?: string;
}

export interface IProfileSnapshot {
  headline?: string;
  bio?: string;
  categories?: string[];
  skills: string[];
  experienceYears: number;
  education?: string;
  availability?: {
    type?: string;
    shifts?: string[];
    immediateJoin?: boolean;
  };
  expectedPay?: {
    min?: number;
    max?: number;
    period?: string;
    currency?: string;
  };
  languages?: string[];
  completionPercentage?: number;
}

export interface IResumeAttachment {
  fileKey: string; // applications/{applicationId}/{uuid}.{ext}, internal only
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  submittedAt: Date;
}

export interface IApplication extends Document {
  jobId: Types.ObjectId;
  seekerId: Types.ObjectId;
  forRole?: "seeker" | "recruiter";
  status: ApplicationStatus;
  note?: string;
  profileSnapshot?: IProfileSnapshot;
  resumeAttachment?: IResumeAttachment;
  statusHistory: IApplicationStatusHistory[];
  createdAt: Date;
  updatedAt: Date;
}

const applicationSchema = new mongoose.Schema<IApplication>(
  {
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Job",
      required: true,
      index: true,
    },
    seekerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    forRole: {
      type: String,
      enum: ["seeker", "recruiter"],
      default: "seeker",
      index: true,
    },
    status: {
      type: String,
      enum: ["applied", "reviewing", "interview", "offer", "rejected", "withdrawn"],
      default: "applied",
      required: true,
    },
    note: { type: String, trim: true },
    profileSnapshot: {
      headline: { type: String, trim: true },
      bio: { type: String, trim: true },
      categories: [{ type: String, trim: true }],
      skills: [{ type: String, trim: true }],
      experienceYears: { type: Number, default: 0 },
      education: { type: String },
      availability: {
        type: { type: String },
        shifts: [{ type: String }],
        immediateJoin: { type: Boolean, default: false },
      },
      expectedPay: {
        min: { type: Number },
        max: { type: Number },
        period: { type: String },
        currency: { type: String, default: "INR" },
      },
      languages: [{ type: String }],
      completionPercentage: { type: Number, default: 0 },
    },
    resumeAttachment: {
      fileKey: { type: String, trim: true },
      fileName: { type: String, trim: true },
      fileSizeBytes: { type: Number },
      mimeType: { type: String, trim: true },
      submittedAt: { type: Date },
    },
    statusHistory: [
      {
        status: {
          type: String,
          enum: ["applied", "reviewing", "interview", "offer", "rejected", "withdrawn"],
          required: true,
        },
        at: { type: Date, default: Date.now },
        by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        note: { type: String },
      },
    ],
  },
  { timestamps: true }
);

// Prevent duplicate applications for the same job by the same seeker
applicationSchema.index({ jobId: 1, seekerId: 1 }, { unique: true });
applicationSchema.index({ seekerId: 1, createdAt: -1 });

export function serializeApplicationForEmployer(app: any): Record<string, unknown> {
  const raw = typeof app.toObject === "function" ? app.toObject() : { ...app };
  const hasResume = Boolean(raw.resumeAttachment?.fileKey);
  const resume = raw.resumeAttachment
    ? {
        fileName: raw.resumeAttachment.fileName,
        fileSizeBytes: raw.resumeAttachment.fileSizeBytes,
        mimeType: raw.resumeAttachment.mimeType,
        submittedAt: raw.resumeAttachment.submittedAt,
      }
    : undefined;

  delete raw.resumeAttachment;
  delete raw.__v;

  return {
    ...raw,
    hasResume,
    resume,
  };
}

export const ApplicationModel: Model<IApplication> =
  mongoose.models["Application"] ??
  mongoose.model<IApplication>("Application", applicationSchema);

