import mongoose, { type Document, type Model } from "mongoose";

export interface IRefreshToken extends Document {
  userId: mongoose.Types.ObjectId;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  createdByIp?: string;
  userAgent?: string;
  platform?: string;
  deviceLabel?: string;
  lastUsedAt?: Date;
  revokedAt?: Date;
  replacedByTokenHash?: string;
  createdAt: Date;
  updatedAt: Date;
}

const refreshTokenSchema = new mongoose.Schema<IRefreshToken>(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    familyId: {
      type: String,
      required: true,
      index: true,
      default: () => new mongoose.Types.ObjectId().toString(),
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    platform: {
      type: String,
      default: "web",
    },
    deviceLabel: {
      type: String,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 }, // MongoDB TTL index to auto-delete after expiration
    },
    createdByIp: {
      type: String,
    },
    userAgent: {
      type: String,
    },
    lastUsedAt: {
      type: Date,
      default: Date.now,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    replacedByTokenHash: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

refreshTokenSchema.index({ userId: 1, revokedAt: 1 });

export const RefreshTokenModel: Model<IRefreshToken> =
  mongoose.models["RefreshToken"] ||
  mongoose.model<IRefreshToken>("RefreshToken", refreshTokenSchema);
