import mongoose, { Schema, type Document, type Types } from "mongoose";

export interface IAuditLog extends Document {
  userId: Types.ObjectId;
  action: "role_added" | "role_switched";
  role: "seeker" | "recruiter";
  at: Date;
  ip?: string;
  metadata?: Record<string, unknown>;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    action: {
      type: String,
      enum: ["role_added", "role_switched"],
      required: true,
      index: true,
    },
    role: { type: String, enum: ["seeker", "recruiter"], required: true },
    at: { type: Date, default: Date.now, index: true },
    ip: { type: String, trim: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

auditLogSchema.index({ userId: 1, action: 1, at: -1 });

export const AuditLogModel =
  (mongoose.models["AuditLog"] as mongoose.Model<IAuditLog>) ||
  mongoose.model<IAuditLog>("AuditLog", auditLogSchema);
