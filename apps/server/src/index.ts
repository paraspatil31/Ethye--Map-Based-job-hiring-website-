import "dotenv/config";
import path from "path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(process.cwd(), "apps/server/.env") });

import type { Server } from "http";
import app from "./app.js";
import { connectDB, disconnectDB } from "./config/database.js";
import { logger } from "./lib/logger.js";
import { loadAbuseConfig } from "./config/abuse.js";
import { validateEnv } from "./config/env.js";
import { initServerSentry } from "./lib/sentry.js";
import {
  sweepPendingJobAlerts,
  startAlertWorker,
  stopAlertWorker,
} from "./services/alert-fanout.service.js";

// Validate environment variables strictly before proceeding
const env = validateEnv();
initServerSentry();

// Validate abuse and security configuration (refuses to start in production if misconfigured)
loadAbuseConfig();

const isLive =
  env.APP_ENV === "production" ||
  env.APP_ENV === "staging" ||
  process.env["NODE_ENV"] === "production";

if (process.env["E2E_MODE"] === "true") {
  if (isLive) {
    throw new Error("FATAL: E2E_MODE cannot be enabled in staging or production.");
  }
  logger.warn("E2E_MODE enabled — mock auto-seed disabled, test fixtures and outbox enabled");
}

const rawPort = process.env["PORT"] ?? "8080";
const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

let server: Server | null = null;
let isShuttingDown = false;

async function start() {
  try {
    await connectDB();
    const { JobModel } = await import("./models/job.model.js");
    const jobCount = await JobModel.countDocuments();

    // Auto-seeding is allowed strictly in local development with empty DB
    if (!isLive && process.env["E2E_MODE"] !== "true" && jobCount < 20) {
      logger.info({ jobCount }, "Populating database with mock jobs for clustering and map exploration...");
      const { seedDatabase } = await import("./scripts/seed.js");
      await seedDatabase();
    }

    // Startup sweep for any interrupted pending jobs
    void sweepPendingJobAlerts();

    // Start background alert fanout worker (runs every 30 seconds)
    startAlertWorker(30000);
  } catch (err) {
    logger.warn(
      { err },
      "MongoDB not connected — auth/job routes unavailable until DB is reachable"
    );
  }

  server = app.listen(port, () => {
    logger.info({ port, env: env.APP_ENV, buildId: env.BUILD_ID }, "Server listening");
  });
}

// Graceful shutdown protocol
export async function handleGracefulShutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info({ signal }, "Graceful shutdown initiated. Draining in-flight requests...");

  // Force exit safety timeout after 10 seconds
  const forceExitTimer = setTimeout(() => {
    logger.error("Forceful shutdown triggered after timeout window (10s)");
    process.exit(1);
  }, 10000);
  if (forceExitTimer.unref) forceExitTimer.unref();

  try {
    // 1. Stop background workers
    stopAlertWorker();

    // 2. Stop accepting new connections on HTTP server
    if (server) {
      await new Promise<void>((resolve) => {
        server?.close(() => {
          logger.info("HTTP server closed to new connections");
          resolve();
        });
      });
    }

    // 3. Disconnect database cleanly
    await disconnectDB();
    logger.info("Database connection cleanly closed");

    clearTimeout(forceExitTimer);
    logger.info("Graceful shutdown completed successfully");
    process.exit(0);
  } catch (err) {
    logger.error({ err }, "Error during graceful shutdown");
    process.exit(1);
  }
}

process.on("SIGTERM", () => void handleGracefulShutdown("SIGTERM"));
process.on("SIGINT", () => void handleGracefulShutdown("SIGINT"));

void start();
