import { type Request, type Response, type NextFunction } from "express";
import { abuseConfig } from "../config/abuse.js";
import { recordAbuse } from "../lib/abuse-log.js";

export interface RateLimitEntry {
  count: number;
  resetAt: number; // Unix ms
}

export interface IRateLimitStore {
  increment(key: string, windowMs: number): Promise<RateLimitEntry>;
  decrement?(key: string): Promise<void>;
  reset(): Promise<void>;
}

export class MemoryRateLimitStore implements IRateLimitStore {
  private hits = new Map<string, RateLimitEntry>();

  async increment(key: string, windowMs: number): Promise<RateLimitEntry> {
    const now = Date.now();
    const entry = this.hits.get(key);

    if (!entry || entry.resetAt <= now) {
      const newEntry: RateLimitEntry = {
        count: 1,
        resetAt: now + windowMs,
      };
      this.hits.set(key, newEntry);
      return newEntry;
    }

    entry.count += 1;
    return entry;
  }

  async decrement(key: string): Promise<void> {
    const entry = this.hits.get(key);
    if (entry && entry.count > 0) {
      entry.count -= 1;
    }
  }

  async reset(): Promise<void> {
    this.hits.clear();
  }
}

export const defaultRateLimitStore = new MemoryRateLimitStore();

export interface LimiterOptions {
  keyGenerator: (req: Request) => string;
  windowMs: number;
  max: number;
  store?: IRateLimitStore;
  skipSuccessfulRequests?: boolean;
}

export function createLimiter(options: LimiterOptions) {
  const store = options.store || defaultRateLimitStore;

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (abuseConfig.rateLimitsDisabled) {
      return next();
    }

    const key = options.keyGenerator(req);
    const entry = await store.increment(key, options.windowMs);
    const now = Date.now();
    const remainingMs = Math.max(0, entry.resetAt - now);
    const retryAfterSeconds = Math.ceil(remainingMs / 1000);

    const remaining = Math.max(0, options.max - entry.count);
    res.setHeader("X-RateLimit-Limit", options.max);
    res.setHeader("X-RateLimit-Remaining", remaining);
    res.setHeader("X-RateLimit-Reset", Math.ceil(entry.resetAt / 1000));

    if (entry.count > options.max) {
      res.setHeader("Retry-After", retryAfterSeconds);

      const { blocked } = recordAbuse(
        "rate_limit",
        {
          key,
          count: entry.count,
          max: options.max,
          retryAfterSeconds,
        },
        req
      );

      if (blocked) {
        res.status(429).json({
          status: "error",
          message: "Too many attempts.",
          error: {
            code: "RATE_LIMITED",
            message: "Too many attempts.",
            retryAfterSeconds,
          },
        });
        return;
      }
    }

    if (options.skipSuccessfulRequests && store.decrement) {
      res.on("finish", () => {
        if (res.statusCode < 400) {
          void store.decrement!(key);
        }
      });
    }

    next();
  };
}

export function getClientIp(req: Request): string {
  // Trust proxy is handled by Express req.ip
  return req.ip || (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || "127.0.0.1";
}

/**
 * Reusable rate-limiter factories for Express routes (applied before requireAuth / DB access).
 */
export function createIpLimiter(
  prefix: string,
  max: number,
  windowMs: number,
  options?: { store?: IRateLimitStore; skipSuccessfulRequests?: boolean }
) {
  return createLimiter({
    keyGenerator: (req) => `${prefix}:${getClientIp(req)}`,
    max,
    windowMs,
    store: options?.store,
    skipSuccessfulRequests: options?.skipSuccessfulRequests,
  });
}

// Shared production-tuned defaults (generous for reads, strict for writes/auth)
export const apiReadLimiter = createIpLimiter("api:read", 300, 15 * 60 * 1000);
export const sensitiveWriteLimiter = createIpLimiter("api:write", 60, 15 * 60 * 1000);
export const authSensitiveLimiter = createIpLimiter("auth:sensitive", 30, 15 * 60 * 1000);
export const geoSearchLimiter = createIpLimiter("geo:search", 60, 60 * 1000);
export const uploadWriteLimiter = createIpLimiter("upload:write", 20, 15 * 60 * 1000);
