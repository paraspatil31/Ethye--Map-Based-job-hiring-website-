import mongoose, { type Document, type Model } from "mongoose";

export interface IResumeMetadata {
  fileKey: string;
  fileName: string;
  fileSizeBytes: number;
  mimeType: "application/pdf" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  uploadedAt: Date;
  scanStatus: "pending" | "clean" | "infected" | "error";
}

export interface ISeekerProfile extends Document {
  userId: mongoose.Types.ObjectId;
  headline?: string;
  bio?: string;
  categories: string[];
  skills: string[];
  experienceYears: number;
  education: "none" | "10th" | "12th" | "diploma" | "graduate" | "postgraduate";
  availability: {
    type: "full-time" | "part-time" | "weekend" | "daily-wage" | "any";
    shifts: string[];
    immediateJoin: boolean;
  };
  expectedPay: {
    min: number;
    max?: number;
    period: "hour" | "day" | "month";
    currency: "INR";
  };
  languages: string[];
  resume?: IResumeMetadata;
  completionPercentage: number;
  createdAt: Date;
  updatedAt: Date;
}

export function computeProfileCompletion(profile: Partial<ISeekerProfile>): number {
  let score = 0;
  if (profile.headline && profile.headline.trim().length >= 3) score += 15;
  if (profile.categories && profile.categories.length > 0) score += 15;
  if (profile.skills && profile.skills.length >= 2) score += 20;
  else if (profile.skills && profile.skills.length === 1) score += 10;
  if (typeof profile.experienceYears === "number" && profile.education) score += 15;
  if (profile.availability?.type && profile.availability?.shifts?.length) score += 15;
  if (profile.expectedPay?.min && profile.expectedPay.min > 0) score += 10;
  if (profile.languages && profile.languages.length > 0) score += 10;
  return Math.min(100, score);
}

const seekerProfileSchema = new mongoose.Schema<ISeekerProfile>(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    headline: { type: String, trim: true, maxlength: 120 },
    bio: { type: String, trim: true, maxlength: 500 },
    categories: [{ type: String, trim: true }],
    skills: [{ type: String, trim: true }],
    experienceYears: { type: Number, default: 0, min: 0, max: 50 },
    education: {
      type: String,
      enum: ["none", "10th", "12th", "diploma", "graduate", "postgraduate"],
      default: "none",
    },
    availability: {
      type: {
        type: String,
        enum: ["full-time", "part-time", "weekend", "daily-wage", "any"],
        default: "full-time",
      },
      shifts: [{ type: String }],
      immediateJoin: { type: Boolean, default: true },
    },
    expectedPay: {
      min: { type: Number, default: 0, min: 0 },
      max: { type: Number, min: 0 },
      period: {
        type: String,
        enum: ["hour", "day", "month"],
        default: "month",
      },
      currency: { type: String, default: "INR" },
    },
    languages: [{ type: String, trim: true }],
    resume: {
      fileKey: { type: String, trim: true },
      fileName: { type: String, trim: true },
      fileSizeBytes: { type: Number },
      mimeType: {
        type: String,
        enum: [
          "application/pdf",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ],
      },
      uploadedAt: { type: Date },
      scanStatus: {
        type: String,
        enum: ["pending", "clean", "infected", "error"],
        default: "clean",
      },
    },
    completionPercentage: { type: Number, default: 0, min: 0, max: 100 },
  },
  { timestamps: true }
);

seekerProfileSchema.pre("save", function (next) {
  this.completionPercentage = computeProfileCompletion(this);
  next();
});

export function serializeSeekerProfile(
  profile: any
): Record<string, unknown> | null {
  if (!profile) return null;
  const raw = typeof (profile as any).toObject === "function" ? (profile as any).toObject() : { ...profile };

  if (raw.resume) {
    const { fileKey: _fileKey, ...safeResume } = raw.resume;
    raw.resume = safeResume;
  }

  delete raw.__v;
  return raw;
}

export const SeekerProfileModel: Model<ISeekerProfile> =
  mongoose.models["SeekerProfile"] ??
  mongoose.model<ISeekerProfile>("SeekerProfile", seekerProfileSchema);

