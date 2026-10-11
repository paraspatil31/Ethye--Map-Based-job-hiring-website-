import { ActivityCapModel } from "../models/activity-cap.model.js";
import { abuseConfig } from "../config/abuse.js";
import { recordAbuse } from "./abuse-log.js";

export function getUtcDayString(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export interface DailyCapResult {
  allowed: boolean;
  count: number;
  limit: number;
  day: string;
}

/**
 * Atomically consumes 1 slot of a daily activity cap.
 * Uses MongoDB findOneAndUpdate with unique compound index on { userId, action, day }.
 */
export async function consumeDailyCap(
  userId: string,
  action: "apply" | "job_post",
  limit: number
): Promise<DailyCapResult> {
  const day = getUtcDayString();
  const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48h TTL

  // 1. Try atomic increment if under limit
  let doc: { count: number } | null = null;
  try {
    doc = await ActivityCapModel.findOneAndUpdate(
      { userId, action, day, count: { $lt: limit } },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
      { upsert: true, new: true }
    );
  } catch (err: unknown) {
    // A duplicate key error (code 11000) occurs if count >= limit and upsert tries to insert
    if ((err as { code?: number })?.code === 11000) {
      doc = null;
    } else {
      throw err;
    }
  }

  if (!doc) {
    // Limit reached
    const { blocked } = recordAbuse("daily_cap", { userId, action, day, limit });
    if (!blocked) {
      // In log mode, allow through
      return { allowed: true, count: limit + 1, limit, day };
    }
    return { allowed: false, count: limit, limit, day };
  }

  return { allowed: true, count: doc.count, limit, day };
}

/**
 * Refunds a slot if subsequent operation (e.g. database insert) fails.
 */
export async function refundDailyCap(
  userId: string,
  action: "apply" | "job_post",
  day = getUtcDayString()
): Promise<void> {
  try {
    await ActivityCapModel.updateOne(
      { userId, action, day, count: { $gt: 0 } },
      { $inc: { count: -1 } }
    ).exec();
  } catch {
    // Ignore refund failures non-blocking
  }
}

/**
 * Returns current usage for a user without modifying it.
 */
export async function getDailyUsage(
  userId: string,
  action: "apply" | "job_post",
  day = getUtcDayString()
): Promise<number> {
  const doc = await ActivityCapModel.findOne({ userId, action, day }).lean();
  return doc?.count ?? 0;
}
