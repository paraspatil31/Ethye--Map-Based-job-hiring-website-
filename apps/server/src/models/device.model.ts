import mongoose, { type Document, type Model } from "mongoose";

export interface IDevice extends Document {
  userId: mongoose.Types.ObjectId;
  token: string;
  platform: "android" | "ios";
  appVersion?: string;
  locale?: string;
  createdAt: Date;
  updatedAt: Date;
}

const deviceSchema = new mongoose.Schema<IDevice>(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    token: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    platform: {
      type: String,
      enum: ["android", "ios"],
      default: "android",
      required: true,
    },
    appVersion: {
      type: String,
      trim: true,
    },
    locale: {
      type: String,
      default: "en",
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

deviceSchema.index({ userId: 1, createdAt: -1 });

export const DeviceModel: Model<IDevice> =
  mongoose.models["Device"] ||
  mongoose.model<IDevice>("Device", deviceSchema);
