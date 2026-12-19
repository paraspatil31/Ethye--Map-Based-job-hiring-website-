import { Schema, model, type Document, type Types } from "mongoose";

export interface IMedia extends Document {
  businessId?: Types.ObjectId;
  ownerUserId: Types.ObjectId;
  key: string;
  url: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  exifStripped: boolean;
  moderationStatus: "clean" | "flagged" | "under_review" | "actioned";
  createdAt: Date;
  updatedAt: Date;
}

const MediaSchema = new Schema<IMedia>(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "Business",
      required: false,
      index: true,
    },
    ownerUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    key: {
      type: String,
      required: true,
      trim: true,
    },
    url: {
      type: String,
      required: true,
      trim: true,
    },
    mimeType: {
      type: String,
      required: true,
      default: "image/webp",
    },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    sizeBytes: { type: Number, required: true },
    exifStripped: { type: Boolean, default: true },
    moderationStatus: {
      type: String,
      enum: ["clean", "flagged", "under_review", "actioned"],
      default: "clean",
      index: true,
    },
  },
  { timestamps: true }
);

export const MediaModel = model<IMedia>("Media", MediaSchema);
