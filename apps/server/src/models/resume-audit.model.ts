import mongoose, { Schema, type Document, type Types } from "mongoose";

export interface IResumeAudit extends Document {
  actorId: Types.ObjectId;
  action: "upload" | "delete" | "download" | "attach";
  applicationId?: Types.ObjectId;
  at: Date;
  ip?: string;
  createdAt: Date;
  updatedAt: Date;
}

const resumeAuditSchema = new Schema<IResumeAudit>(
  {
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    action: {
      type: String,
      enum: ["upload", "delete", "download", "attach"],
      required: true,
      index: true,
    },
    applicationId: { type: Schema.Types.ObjectId, ref: "Application", index: true },
    at: { type: Date, default: Date.now, index: true },
    ip: { type: String, trim: true },
  },
  { timestamps: true }
);

resumeAuditSchema.index({ actorId: 1, action: 1, at: -1 });

export const ResumeAuditModel =
  (mongoose.models["ResumeAudit"] as mongoose.Model<IResumeAudit>) ||
  mongoose.model<IResumeAudit>("ResumeAudit", resumeAuditSchema);
