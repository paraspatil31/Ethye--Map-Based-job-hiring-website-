import { type Request } from "express";
import { logger } from "./logger.js";
import { abuseConfig } from "../config/abuse.js";

export type BlockReason =
  | "rate_limit"
  | "captcha"
  | "disposable"
  | "daily_cap"
  | "unverified"
  | "duplicate_job";

const counters: Record<BlockReason, number> = {
  rate_limit: 0,
  captcha: 0,
  disposable: 0,
  daily_cap: 0,
  unverified: 0,
  duplicate_job: 0,
};

export function recordAbuse(
  reason: BlockReason,
  metadata: Record<string, unknown>,
  req?: Request
): { blocked: boolean; mode: string } {
  counters[reason] = (counters[reason] ?? 0) + 1;
  const mode = abuseConfig.mode;
  const isEnforced = mode === "enforce";

  const clientIp = req?.ip || req?.headers["x-forwarded-for"] || "unknown";
  const path = req?.originalUrl || req?.url || "unknown";
  const method = req?.method || "unknown";

  logger.warn(
    {
      abuseReason: reason,
      mode,
      blocked: isEnforced,
      count: counters[reason],
      clientIp,
      method,
      path,
      ...metadata,
    },
    `[AbuseProtection] ${reason.toUpperCase()} ${isEnforced ? "BLOCKED" : "LOGGED (log-only)"}`
  );

  return { blocked: isEnforced, mode };
}

export function getAbuseCounters(): Record<BlockReason, number> {
  return { ...counters };
}

export function resetAbuseCounters(): void {
  for (const k of Object.keys(counters) as BlockReason[]) {
    counters[k] = 0;
  }
}

export function getAbuseSummary(): { total: number; byReason: Record<BlockReason, number> } {
  const byReason = { ...counters };
  const total = Object.values(counters).reduce((sum, c) => sum + c, 0);
  return { total, byReason };
}

export const resetAbuseStats = resetAbuseCounters;

