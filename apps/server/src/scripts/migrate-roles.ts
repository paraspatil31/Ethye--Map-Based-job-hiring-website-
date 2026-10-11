import mongoose from "mongoose";
import { UserModel } from "../models/user.model.js";
import { normalizeRole } from "../utils/role.js";

export interface MigrationResult {
  totalUsers: number;
  migrated: number;
  skipped: number;
  anomalies: Array<{ userId: string; email: string; rawRole: unknown }>;
  dryRun: boolean;
}

export async function migrateUserRoles(options: { dryRun?: boolean } = {}): Promise<MigrationResult> {
  const dryRun = options.dryRun ?? false;
  const result: MigrationResult = {
    totalUsers: 0,
    migrated: 0,
    skipped: 0,
    anomalies: [],
    dryRun,
  };

  // Find users using lean/collection to inspect raw document fields
  const collection = mongoose.connection.collection("users");
  const cursor = collection.find({});

  while (await cursor.hasNext()) {
    const rawUser = await cursor.next();
    if (!rawUser) continue;
    result.totalUsers++;

    const userId = rawUser._id.toString();
    const email = rawUser.email || "unknown";
    const existingRoles = rawUser.roles;
    const existingActiveRole = rawUser.activeRole;
    const legacyRole = rawUser.role;

    // Check if already correctly migrated
    if (
      Array.isArray(existingRoles) &&
      existingRoles.length > 0 &&
      existingActiveRole &&
      existingRoles.includes(existingActiveRole)
    ) {
      result.skipped++;
      continue;
    }

    // Inspect legacy role
    const normalized = normalizeRole(legacyRole);
    if (!normalized) {
      result.anomalies.push({
        userId,
        email,
        rawRole: legacyRole,
      });
      continue;
    }

    // Prepare migration update
    const targetRoles = [normalized];
    const targetActiveRole = normalized;

    if (!dryRun) {
      await collection.updateOne(
        { _id: rawUser._id },
        {
          $set: {
            roles: targetRoles,
            activeRole: targetActiveRole,
            tokenVersion: rawUser.tokenVersion ?? 0,
            status: rawUser.status ?? "active",
          },
        }
      );
    }

    result.migrated++;
  }

  return result;
}

// Allow direct CLI execution: tsx src/scripts/migrate-roles.ts [--dry-run]
if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, "/")}`) {
  const isDryRun = process.argv.includes("--dry-run");
  const mongoUri = process.env["MONGODB_URI"] || "mongodb://127.0.0.1:27017/jobnearby_dev";

  console.log(`[migrate-roles] Connecting to ${mongoUri}... (dryRun: ${isDryRun})`);
  mongoose.connect(mongoUri)
    .then(async () => {
      const summary = await migrateUserRoles({ dryRun: isDryRun });
      console.log("[migrate-roles] Migration completed:", JSON.stringify(summary, null, 2));
      await mongoose.disconnect();
      process.exit(0);
    })
    .catch((err) => {
      console.error("[migrate-roles] Error:", err);
      process.exit(1);
    });
}
