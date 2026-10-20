import "dotenv/config";
import path from "path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(process.cwd(), "apps/server/.env") });

import app from "./app.js";
import { connectDB } from "./config/database.js";
import { logger } from "./lib/logger.js";
import { loadAbuseConfig } from "./config/abuse.js";
import { validateEnv } from "./config/env.js";

// Validate environment variables strictly before proceeding
const env = validateEnv();

// Validate abuse and security configuration (refuses to start in production if misconfigured)
loadAbuseConfig();

if (process.env["E2E_MODE"] === "true") {
  if (process.env["NODE_ENV"] === "production") {
    throw new Error("FATAL: E2E_MODE cannot be enabled when NODE_ENV=production.");
  }
  logger.warn("E2E_MODE enabled — mock auto-seed disabled, test fixtures and outbox enabled");
}

const rawPort = process.env["PORT"] ?? "8080";
const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function start() {
  try {
    await connectDB();
    const { JobModel } = await import("./models/job.model.js");
    const jobCount = await JobModel.countDocuments();
    if (process.env["E2E_MODE"] !== "true" && jobCount < 20) {
      logger.info({ jobCount }, "Populating database with mock jobs for clustering and map exploration...");
      const { seedDatabase } = await import("./scripts/seed.js");
      await seedDatabase();
    }
    const { sweepPendingJobAlerts } = await import("./services/alert-fanout.service.js");
    void sweepPendingJobAlerts();
  } catch (err) {
    logger.warn(
      { err },
      "MongoDB not connected — auth/job routes unavailable until DB is reachable"
    );
  }

  app.listen(port, (err) => {
    if (err) {
      logger.error({ err }, "Error listening on port");
      process.exit(1);
    }
    logger.info({ port }, "Server listening");
  });
}

void start();
