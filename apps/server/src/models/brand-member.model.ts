import mongoose, { Schema, type Document, type Types } from "mongoose";
import { BRAND_MEMBER_ROLES, type BrandMemberRole } from "@workspace/shared";

export interface IBrandMember extends Document {
  brandId: Types.ObjectId;
  userId: Types.ObjectId;
  role: BrandMemberRole;
  createdAt: Date;
  updatedAt: Date;
}

const brandMemberSchema = new Schema<IBrandMember>(
  {
    brandId: {
      type: Schema.Types.ObjectId,
      ref: "Brand",
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: BRAND_MEMBER_ROLES,
      required: true,
      default: "staff",
    },
  },
  { timestamps: true }
);

brandMemberSchema.index({ brandId: 1, userId: 1 }, { unique: true });

export const BrandMemberModel = mongoose.model<IBrandMember>("BrandMember", brandMemberSchema);
