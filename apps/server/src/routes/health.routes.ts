import { Router } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";
import { checkDBHealth } from "../config/database.js";
import { getWorkerHealth } from "../services/alert-fanout.service.js";

const router = Router();

// Liveness probe: checks process is alive
router.get("/healthz", (_req, res) => {
  const data = HealthCheckResponse.parse({ status: "ok" });
  res.json({ ...data, uptime: Math.floor(process.uptime()) });
});

// Readiness probe: checks dependencies (database, worker) are functional
router.get("/readyz", async (_req, res) => {
  const isDbHealthy = await checkDBHealth();
  const workerStatus = getWorkerHealth();

  if (!isDbHealthy) {
    res.status(503).json({
      status: "unready",
      ready: false,
      error: "Database not connected or ping failed",
      buildId: process.env["BUILD_ID"] || "development",
      uptime: Math.floor(process.uptime()),
    });
    return;
  }

  res.status(200).json({
    status: "ok",
    ready: true,
    buildId: process.env["BUILD_ID"] || "development",
    worker: workerStatus,
    uptime: Math.floor(process.uptime()),
  });
});

export default router;
