import mongoose, { type Document, type Model, type Types } from "mongoose";

export type AdminAuditAction =
  | "admin.grant"
  | "admin.revoke"
  | "report.claim"
  | "report.resolve"
  | "job.claim"
  | "job.clear"
  | "job.suspend"
  | "job.remove"
  | "job.restore"
  | "user.suspend"
  | "user.ban"
  | "user.unban"
  | "user.lookup_sensitive"
  | "offer.claim"
  | "offer.clear"
  | "offer.remove"
  | "offer.restore"
  | "business.suspend"
  | "business.restore"
  | "campaign.record_payment";

export interface IAdminAuditLog extends Document {
  actorId: Types.ObjectId;
  action: AdminAuditAction | string;
  targetType: "job" | "user" | "report" | "system" | "offer" | "business" | "campaign";
  targetId?: Types.ObjectId;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  reasonCode: string;
  note?: string;
  ip?: string;
  userAgent?: string;
  createdAt: Date;
}

const adminAuditLogSchema = new mongoose.Schema<IAdminAuditLog>(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: false,
      index: true,
    },
    action: {
      type: String,
      required: true,
      index: true,
    },
    targetType: {
      type: String,
      enum: ["job", "user", "report", "system", "offer", "business", "campaign"],
      required: true,
      index: true,
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      index: true,
    },
    before: {
      type: mongoose.Schema.Types.Mixed,
    },
    after: {
      type: mongoose.Schema.Types.Mixed,
    },
    reasonCode: {
      type: String,
      default: "ADMIN_ACTION",
      required: true,
    },
    note: {
      type: String,
      maxlength: 2000,
    },
    ip: {
      type: String,
    },
    userAgent: {
      type: String,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

// Compound indexes for fast audit inquiries
adminAuditLogSchema.index({ targetType: 1, targetId: 1, createdAt: -1 });
adminAuditLogSchema.index({ actorId: 1, createdAt: -1 });

export const AdminAuditLogModel: Model<IAdminAuditLog> =
  mongoose.models["AdminAuditLog"] ??
  mongoose.model<IAdminAuditLog>("AdminAuditLog", adminAuditLogSchema);
