import mongoose from "mongoose";

export interface MigrationContext {
  connection: mongoose.Connection;
  dryRun?: boolean;
}

export const migration = {
  name: "001_backfill_user_status_and_roles",
  description: "Backfills missing user status to 'active', ensures roles array is present, and sets tokenVersion to 0 if missing.",
  up: async (ctx: MigrationContext) => {
    const usersCollection = ctx.connection.collection("users");
    
    // Find users with missing or null status, roles, or tokenVersion
    const filter = {
      $or: [
        { status: { $exists: false } },
        { status: null },
        { roles: { $exists: false } },
        { roles: { $size: 0 } },
        { tokenVersion: { $exists: false } },
      ],
    };

    const count = await usersCollection.countDocuments(filter);

    if (ctx.dryRun) {
      return {
        modifiedCount: 0,
        candidatesCount: count,
        message: `[Dry Run] Would update up to ${count} user document(s).`,
      };
    }

    // Apply updates idempotently:
    // 1. Set status to "active" if missing
    const statusRes = await usersCollection.updateMany(
      { $or: [{ status: { $exists: false } }, { status: null }] },
      { $set: { status: "active" } }
    );

    // 2. Set tokenVersion to 0 if missing
    const tokenRes = await usersCollection.updateMany(
      { tokenVersion: { $exists: false } },
      { $set: { tokenVersion: 0 } }
    );

    // 3. For users where roles is missing, set roles = ["seeker"] and activeRole = "seeker" if not present
    const rolesRes = await usersCollection.updateMany(
      { $or: [{ roles: { $exists: false } }, { roles: { $size: 0 } }] },
      { $set: { roles: ["seeker"], activeRole: "seeker" } }
    );

    return {
      modifiedCount: statusRes.modifiedCount + tokenRes.modifiedCount + rolesRes.modifiedCount,
      details: `Updated status: ${statusRes.modifiedCount}, tokenVersion: ${tokenRes.modifiedCount}, roles: ${rolesRes.modifiedCount}`,
    };
  },
};

export default migration;
