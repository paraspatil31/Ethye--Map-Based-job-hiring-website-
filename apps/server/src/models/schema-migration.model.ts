import mongoose, { Schema, Document } from "mongoose";

export interface ISchemaMigration extends Document {
  name: string;
  batch: number;
  checksum: string;
  appliedAt: Date;
}

const schemaMigrationSchema = new Schema<ISchemaMigration>(
  {
    name: { type: String, required: true, unique: true },
    batch: { type: Number, required: true },
    checksum: { type: String, required: true },
    appliedAt: { type: Date, default: Date.now },
  },
  { collection: "schema_migrations", timestamps: false }
);

export const SchemaMigrationModel =
  mongoose.models["SchemaMigration"] ||
  mongoose.model<ISchemaMigration>("SchemaMigration", schemaMigrationSchema);
