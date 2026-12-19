import mongoose, { type Document, type Model, type Types } from "mongoose";

export type SecurityEventType =
  | "login_success"
  | "login_failed"
  | "google_login"
  | "password_changed"
  | "password_reset"
  | "session_revoked"
  | "logout_all"
  | "totp_enabled"
  | "totp_disabled"
  | "recovery_code_used"
  | "token_reuse_detected";

export interface ILoginActivity extends Document {
  userId: Types.ObjectId;
  eventType: SecurityEventType;
  success: boolean;
  ip?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const loginActivitySchema = new mongoose.Schema<ILoginActivity>(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    eventType: {
      type: String,
      required: true,
      enum: [
        "login_success",
        "login_failed",
        "google_login",
        "password_changed",
        "password_reset",
        "session_revoked",
        "logout_all",
        "totp_enabled",
        "totp_disabled",
        "recovery_code_used",
        "token_reuse_detected",
      ],
      index: true,
    },
    success: {
      type: Boolean,
      default: true,
    },
    ip: {
      type: String,
      trim: true,
    },
    userAgent: {
      type: String,
      trim: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

loginActivitySchema.index({ userId: 1, createdAt: -1 });
// Auto-expire activity logs after 90 days
loginActivitySchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export const LoginActivityModel: Model<ILoginActivity> =
  mongoose.models["LoginActivity"] ||
  mongoose.model<ILoginActivity>("LoginActivity", loginActivitySchema);
