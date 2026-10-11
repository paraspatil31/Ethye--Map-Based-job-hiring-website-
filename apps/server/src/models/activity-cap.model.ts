import mongoose, { type Document, type Model } from "mongoose";

export interface IActivityCap extends Document {
  userId: string;
  action: "apply" | "job_post";
  day: string; // "YYYY-MM-DD"
  count: number;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const activityCapSchema = new mongoose.Schema<IActivityCap>(
  {
    userId: { type: String, required: true },
    action: { type: String, enum: ["apply", "job_post"], required: true },
    day: { type: String, required: true },
    count: { type: Number, default: 0, min: 0 },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

// Unique index: one document per user, per action, per UTC day
activityCapSchema.index({ userId: 1, action: 1, day: 1 }, { unique: true });

// TTL index to automatically purge documents after expiresAt
activityCapSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const ActivityCapModel: Model<IActivityCap> =
  (mongoose.models["ActivityCap"] as Model<IActivityCap>) ||
  mongoose.model<IActivityCap>("ActivityCap", activityCapSchema);
