import mongoose, { Schema, Document, Types } from "mongoose";

export type NotificationType =
  | "application_status"
  | "new_applicant"
  | "contact_request"
  | "job_alert"
  | "system";

export interface INotification extends Document {
  userId: Types.ObjectId;
  forRole: "seeker" | "recruiter";
  jobId?: Types.ObjectId;
  alertId?: Types.ObjectId;
  title: string;
  message: string;
  type: NotificationType;
  link?: string;
  read: boolean;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    forRole: {
      type: String,
      enum: ["seeker", "recruiter"],
      default: "seeker",
      index: true,
    },
    jobId: { type: Schema.Types.ObjectId, ref: "Job" },
    alertId: { type: Schema.Types.ObjectId, ref: "JobAlert" },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ["application_status", "new_applicant", "contact_request", "job_alert", "system"],
      default: "system",
      index: true,
    },
    link: { type: String, trim: true },
    read: { type: Boolean, default: false, index: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  {
    timestamps: true,
  }
);

NotificationSchema.index({ userId: 1, createdAt: -1 });
NotificationSchema.index({ userId: 1, read: 1 });
NotificationSchema.index({ userId: 1, forRole: 1, createdAt: -1 });
NotificationSchema.index(
  { userId: 1, jobId: 1, type: 1 },
  { unique: true, partialFilterExpression: { jobId: { $exists: true } } }
);

export const NotificationModel =
  (mongoose.models["Notification"] as mongoose.Model<INotification>) ||
  mongoose.model<INotification>("Notification", NotificationSchema);
