import crypto from "node:crypto";
import mongoose from "mongoose";
import { SchemaMigrationModel } from "../models/schema-migration.model.js";
import { registeredMigrations, type Migration } from "../migrations/index.js";
import { connectDB } from "../config/database.js";

export interface MigrationStatusItem {
  name: string;
  description: string;
  status: "applied" | "pending";
  batch?: number;
  appliedAt?: Date;
  checksum?: string;
}

export interface RunMigrationsOptions {
  dryRun?: boolean;
  approvalNote?: string;
}

export interface RunMigrationsResult {
  appliedCount: number;
  batch: number;
  dryRun: boolean;
  results: Array<{
    name: string;
    details?: string;
    candidatesCount?: number;
    modifiedCount: number;
  }>;
}

function calculateChecksum(m: Migration): string {
  return crypto.createHash("sha256").update(`${m.name}:${m.description}`).digest("hex").slice(0, 16);
}

export async function getMigrationStatus(): Promise<MigrationStatusItem[]> {
  const applied = (await SchemaMigrationModel.find().lean()) as unknown as Array<{
    name: string;
    batch: number;
    appliedAt: Date;
    checksum: string;
  }>;
  const appliedMap = new Map<string, { batch: number; appliedAt: Date; checksum: string }>();
  for (const item of applied) {
    appliedMap.set(item.name, {
      batch: item.batch,
      appliedAt: item.appliedAt,
      checksum: item.checksum,
    });
  }

  return registeredMigrations.map((m) => {
    const record = appliedMap.get(m.name);
    if (record) {
      return {
        name: m.name,
        description: m.description,
        status: "applied",
        batch: record.batch,
        appliedAt: record.appliedAt,
        checksum: record.checksum,
      };
    }
    return {
      name: m.name,
      description: m.description,
      status: "pending",
    };
  });
}

export async function runMigrationsUp(options: RunMigrationsOptions = {}): Promise<RunMigrationsResult> {
  const dryRun = Boolean(options.dryRun);
  const statusList = await getMigrationStatus();
  const pending = statusList.filter((s) => s.status === "pending");

  if (pending.length === 0) {
    return { appliedCount: 0, batch: 0, dryRun, results: [] };
  }

  // Get current max batch
  const latest = (await SchemaMigrationModel.findOne().sort({ batch: -1 }).lean()) as unknown as { batch?: number } | null;
  const nextBatch = (latest?.batch ?? 0) + 1;

  const results: RunMigrationsResult["results"] = [];

  for (const p of pending) {
    const migration = registeredMigrations.find((m) => m.name === p.name);
    if (!migration) continue;

    console.log(`[migrate] Executing migration: ${migration.name} (${dryRun ? "DRY RUN" : "APPLY"})...`);
    const execRes = await migration.up({
      connection: mongoose.connection,
      dryRun,
    });

    results.push({
      name: migration.name,
      details: execRes.details || execRes.message,
      candidatesCount: execRes.candidatesCount,
      modifiedCount: execRes.modifiedCount,
    });

    if (!dryRun) {
      const checksum = calculateChecksum(migration);
      await SchemaMigrationModel.create({
        name: migration.name,
        batch: nextBatch,
        checksum,
        appliedAt: new Date(),
      });
      console.log(`[migrate] Recorded migration ${migration.name} (batch ${nextBatch}, checksum ${checksum}).`);
    }
  }

  return {
    appliedCount: results.length,
    batch: nextBatch,
    dryRun,
    results,
  };
}

// CLI runner
if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, "/")}`) {
  const command = process.argv[2] || "status";
  const isDryRun = process.argv.includes("--dry-run");

  (async () => {
    try {
      await connectDB();

      if (command === "status") {
        const statuses = await getMigrationStatus();
        console.log("\n--- Database Schema Migrations Status ---");
        console.table(
          statuses.map((s) => ({
            Name: s.name,
            Status: s.status.toUpperCase(),
            Batch: s.batch ?? "-",
            AppliedAt: s.appliedAt ? s.appliedAt.toISOString() : "-",
            Description: s.description,
          }))
        );
      } else if (command === "up") {
        console.log(`\n--- Running Migrations (DryRun: ${isDryRun}) ---`);
        const result = await runMigrationsUp({ dryRun: isDryRun });
        console.log(`\nResult: Processed ${result.appliedCount} migration(s). Batch: ${result.batch}`);
        for (const r of result.results) {
          console.log(` - ${r.name}: ${r.details || `${r.modifiedCount} documents modified`}`);
        }
      } else {
        console.error(`Unknown command: ${command}. Use 'status' or 'up'.`);
        process.exitCode = 1;
      }
    } catch (err) {
      console.error("[migrate] Fatal error:", err);
      process.exitCode = 1;
    } finally {
      await mongoose.disconnect();
    }
  })();
}
