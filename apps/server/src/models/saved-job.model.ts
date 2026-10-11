import mongoose, { type Document, type Model, type Types } from "mongoose";

export interface ISavedJob extends Document {
  userId: Types.ObjectId;
  jobId: Types.ObjectId;
  createdAt: Date;
}

const savedJobSchema = new mongoose.Schema<ISavedJob>(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Job",
      required: true,
      index: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// Prevent saving the same job multiple times
savedJobSchema.index({ userId: 1, jobId: 1 }, { unique: true });

export const SavedJobModel: Model<ISavedJob> =
  mongoose.models["SavedJob"] ??
  mongoose.model<ISavedJob>("SavedJob", savedJobSchema);
