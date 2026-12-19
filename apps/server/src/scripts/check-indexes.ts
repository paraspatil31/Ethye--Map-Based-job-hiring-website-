import mongoose from "mongoose";
import {
  UserModel,
  JobModel,
  ApplicationModel,
  SavedJobModel,
  SeekerProfileModel,
  BusinessModel,
  NotificationModel,
  ActivityCapModel,
  AuditLogModel,
  ResumeAuditModel,
  RefreshTokenModel,
  JobAlertModel,
  DeviceModel,
  ReportModel,
  BlockedIdentityModel,
  AdminAuditLogModel,
  SchemaMigrationModel,
} from "../models/index.js";
import { connectDB } from "../config/database.js";

export interface ModelIndexReport {
  modelName: string;
  collectionName: string;
  existingIndexes: string[];
  expectedIndexCount: number;
  status: "ok" | "synced" | "missing" | "error";
  details?: string;
}

export interface CheckIndexesResult {
  allPassed: boolean;
  applied: boolean;
  reports: ModelIndexReport[];
}

const MODELS_TO_VERIFY: Array<{ name: string; model: mongoose.Model<any> }> = [
  { name: "User", model: UserModel },
  { name: "Job", model: JobModel },
  { name: "Application", model: ApplicationModel },
  { name: "SavedJob", model: SavedJobModel },
  { name: "SeekerProfile", model: SeekerProfileModel },
  { name: "Business", model: BusinessModel },
  { name: "Notification", model: NotificationModel },
  { name: "ActivityCap", model: ActivityCapModel },
  { name: "AuditLog", model: AuditLogModel },
  { name: "ResumeAudit", model: ResumeAuditModel },
  { name: "RefreshToken", model: RefreshTokenModel },
  { name: "JobAlert", model: JobAlertModel },
  { name: "Device", model: DeviceModel },
  { name: "Report", model: ReportModel },
  { name: "BlockedIdentity", model: BlockedIdentityModel },
  { name: "AdminAuditLog", model: AdminAuditLogModel },
  { name: "SchemaMigration", model: SchemaMigrationModel },
];

export async function checkAndVerifyIndexes(options: { apply?: boolean } = {}): Promise<CheckIndexesResult> {
  const apply = Boolean(options.apply);
  const reports: ModelIndexReport[] = [];
  let allPassed = true;

  for (const { name, model } of MODELS_TO_VERIFY) {
    try {
      if (apply) {
        // Sync indexes automatically
        await model.syncIndexes();
      }

      const collection = model.collection;
      const rawIndexes = await collection.indexes().catch(() => []);
      const existingNames = rawIndexes.map((idx: any) => idx.name || JSON.stringify(idx.key));
      const schemaIndexes = model.schema.indexes();

      // Check critical index requirements
      let modelOk = true;
      let details: string | undefined;

      if (name === "Job") {
        const has2dsphere = rawIndexes.some((idx: any) => idx.key?.geoLocation === "2dsphere");
        if (!has2dsphere) {
          modelOk = false;
          details = "Missing 2dsphere index on geoLocation";
        }
      } else if (name === "BlockedIdentity") {
        const hasHashedVal = rawIndexes.some((idx: any) => idx.key?.hashedValue === 1 && idx.unique);
        if (!hasHashedVal) {
          modelOk = false;
          details = "Missing unique index on hashedValue";
        }
      } else if (name === "User") {
        const hasEmail = rawIndexes.some((idx: any) => idx.key?.email === 1);
        if (!hasEmail) {
          modelOk = false;
          details = "Missing index on email";
        }
      }

      if (!modelOk) {
        allPassed = false;
      }

      reports.push({
        modelName: name,
        collectionName: collection.name,
        existingIndexes: existingNames,
        expectedIndexCount: schemaIndexes.length + 1, // +1 for _id_
        status: modelOk ? (apply ? "synced" : "ok") : "missing",
        details,
      });
    } catch (err: any) {
      allPassed = false;
      reports.push({
        modelName: name,
        collectionName: model.collection.name,
        existingIndexes: [],
        expectedIndexCount: 0,
        status: "error",
        details: err.message,
      });
    }
  }

  return {
    allPassed,
    applied: apply,
    reports,
  };
}

// CLI runner
if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, "/")}`) {
  const shouldApply = process.argv.includes("--apply") || process.argv.includes("--sync");

  (async () => {
    try {
      await connectDB();
      console.log(`\n--- Checking Database Indexes (Apply: ${shouldApply}) ---`);
      const result = await checkAndVerifyIndexes({ apply: shouldApply });

      console.table(
        result.reports.map((r) => ({
          Model: r.modelName,
          Collection: r.collectionName,
          Status: r.status.toUpperCase(),
          IndexCount: r.existingIndexes.length,
          Details: r.details || "All required indexes present",
        }))
      );

      if (!result.allPassed) {
        console.warn("\n[WARNING] Some models have missing or unverified indexes. Run with --apply to synchronize.");
        process.exitCode = 1;
      } else {
        console.log("\n[SUCCESS] All model indexes verified.");
      }
    } catch (err) {
      console.error("[check-indexes] Error:", err);
      process.exitCode = 1;
    } finally {
      await mongoose.disconnect();
    }
  })();
}
