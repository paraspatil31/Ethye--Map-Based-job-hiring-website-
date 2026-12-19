import mongoose, { type Document, type Model, type Types } from "mongoose";
import crypto from "node:crypto";

export interface IBlockedIdentity extends Document {
  emailHash: string;
  googleIdHash?: string;
  reasonCode: string;
  bannedUserId: Types.ObjectId;
  createdAt: Date;
}

const blockedIdentitySchema = new mongoose.Schema<IBlockedIdentity>(
  {
    emailHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    googleIdHash: {
      type: String,
      sparse: true,
      index: true,
    },
    reasonCode: {
      type: String,
      required: true,
    },
    bannedUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

/**
 * Creates SHA-256 peppered hash of email to block re-registration
 * without storing plain-text PII in the blocklist.
 */
export function hashIdentityForBlocklist(identity: string): string {
  const pepper = process.env["BLOCK_PEPPER"] || process.env["JWT_SECRET"] || "default_pepper_salt";
  const normalized = identity.trim().toLowerCase();
  return crypto.createHmac("sha256", pepper).update(normalized).digest("hex");
}

export const BlockedIdentityModel: Model<IBlockedIdentity> =
  mongoose.models["BlockedIdentity"] ??
  mongoose.model<IBlockedIdentity>("BlockedIdentity", blockedIdentitySchema);
