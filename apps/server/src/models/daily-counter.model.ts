import { Schema, model, type Document, type Types } from "mongoose";

/**
 * BIZ-009: Totals-only daily counters per business (IST date).
 * Strictly stores NO userId, IP address, user-agent, or location (Decision D2).
 */
export interface IDailyCounter extends Document {
  businessId: Types.ObjectId;
  dateIst: string; // "YYYY-MM-DD" in Asia/Kolkata
  views: number;
  calls: number;
  directions: number;
  whatsappTaps: number;
  qrScans: number;
}

const DailyCounterSchema = new Schema<IDailyCounter>(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "Business",
      required: true,
    },
    dateIst: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    views: { type: Number, default: 0, min: 0 },
    calls: { type: Number, default: 0, min: 0 },
    directions: { type: Number, default: 0, min: 0 },
    whatsappTaps: { type: Number, default: 0, min: 0 },
    qrScans: { type: Number, default: 0, min: 0 },
  },
  {
    timestamps: false,
  }
);

DailyCounterSchema.index({ businessId: 1, dateIst: 1 }, { unique: true });

export const DailyCounterModel = model<IDailyCounter>("DailyCounter", DailyCounterSchema);
