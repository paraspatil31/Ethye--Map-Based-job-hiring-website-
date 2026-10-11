import { logger } from "../lib/logger.js";

export type AbuseMode = "log" | "enforce";

export interface AbuseConfig {
  mode: AbuseMode;
  trustProxy: boolean | string | number;
  rateLimitsDisabled: boolean;

  // Cloudflare Turnstile
  turnstile: {
    siteKey: string;
    secretKey: string;
    verifyUrl: string;
    timeoutMs: number;
    loginFailuresThreshold: number;
  };

  // Limits
  limits: {
    registerPerIp: { max: number; windowMs: number };
    registerPerEmail: { max: number; windowMs: number };
    loginPerIp: { max: number; windowMs: number };
    loginPerEmailIp: { max: number; windowMs: number };
    forgotPasswordPerEmail: { max: number; windowMs: number };
    forgotPasswordPerIp: { max: number; windowMs: number };
  };

  // Daily Caps
  caps: {
    seekerApplicationsDaily: number;
    recruiterJobsDailyUnverified: number;
    recruiterJobsDailyVerified: number;
    duplicateJobWindowHours: number;
  };
}

// Cloudflare official test keys for dev/testing
export const CLOUDFLARE_TEST_SITE_KEY = "1x00000000000000000000AA";
export const CLOUDFLARE_TEST_SECRET_KEY = "1x0000000000000000000000000000000AA";

export function loadAbuseConfig(): AbuseConfig {
  const isProd = process.env["NODE_ENV"] === "production";
  const mode = (process.env["ABUSE_PROTECTION_MODE"] === "log" ? "log" : "enforce") as AbuseMode;

  const siteKey = process.env["TURNSTILE_SITE_KEY"] || CLOUDFLARE_TEST_SITE_KEY;
  const secretKey = process.env["TURNSTILE_SECRET_KEY"] || CLOUDFLARE_TEST_SECRET_KEY;

  // Production guard: refuse to start if NODE_ENV=production and real secret is missing or is test key
  if (isProd) {
    if (!process.env["TURNSTILE_SECRET_KEY"] || process.env["TURNSTILE_SECRET_KEY"] === CLOUDFLARE_TEST_SECRET_KEY) {
      throw new Error(
        "FATAL: In production (NODE_ENV=production), TURNSTILE_SECRET_KEY must be set to a valid Cloudflare Turnstile secret key."
      );
    }
    if (process.env["BYPASS_ABUSE_PROTECTION"] === "true") {
      throw new Error("FATAL: BYPASS_ABUSE_PROTECTION cannot be enabled in production.");
    }
  }

  const isTest = process.env["NODE_ENV"] === "test" || !process.env["NODE_ENV"] || process.env["TSX_TEST"] === "true";
  const rateLimitsDisabled =
    !isProd &&
    (process.env["RATE_LIMITS_DISABLED"] === "true" ||
      (isTest && process.env["RATE_LIMITS_ENABLED"] !== "true"));

  return {
    mode,
    trustProxy: process.env["TRUST_PROXY"] ? (isNaN(Number(process.env["TRUST_PROXY"])) ? process.env["TRUST_PROXY"] : Number(process.env["TRUST_PROXY"])) : 1,
    rateLimitsDisabled,
    turnstile: {
      siteKey,
      secretKey,
      verifyUrl: "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      timeoutMs: Number(process.env["TURNSTILE_TIMEOUT_MS"] ?? "3000"),
      loginFailuresThreshold: Number(process.env["LOGIN_FAILURES_THRESHOLD"] ?? "3"),
    },
    limits: {
      registerPerIp: {
        max: Number(process.env["RATE_LIMIT_REGISTER_IP_MAX"] ?? "10"),
        windowMs: Number(process.env["RATE_LIMIT_REGISTER_IP_WINDOW_MS"] ?? 15 * 60 * 1000), // 15 min
      },
      registerPerEmail: {
        max: Number(process.env["RATE_LIMIT_REGISTER_EMAIL_MAX"] ?? "3"),
        windowMs: Number(process.env["RATE_LIMIT_REGISTER_EMAIL_WINDOW_MS"] ?? 60 * 60 * 1000), // 1 hour
      },
      loginPerIp: {
        max: Number(process.env["RATE_LIMIT_LOGIN_IP_MAX"] ?? "30"),
        windowMs: Number(process.env["RATE_LIMIT_LOGIN_IP_WINDOW_MS"] ?? 15 * 60 * 1000), // 15 min
      },
      loginPerEmailIp: {
        max: Number(process.env["RATE_LIMIT_LOGIN_EMAIL_IP_MAX"] ?? "10"),
        windowMs: Number(process.env["RATE_LIMIT_LOGIN_EMAIL_IP_WINDOW_MS"] ?? 15 * 60 * 1000), // 15 min
      },
      forgotPasswordPerEmail: {
        max: Number(process.env["RATE_LIMIT_FORGOT_EMAIL_MAX"] ?? "3"),
        windowMs: Number(process.env["RATE_LIMIT_FORGOT_EMAIL_WINDOW_MS"] ?? 60 * 60 * 1000), // 1 hour
      },
      forgotPasswordPerIp: {
        max: Number(process.env["RATE_LIMIT_FORGOT_IP_MAX"] ?? "10"),
        windowMs: Number(process.env["RATE_LIMIT_FORGOT_IP_WINDOW_MS"] ?? 60 * 60 * 1000), // 1 hour
      },
    },
    caps: {
      seekerApplicationsDaily: Number(process.env["CAP_SEEKER_APPLICATIONS_DAILY"] ?? "30"),
      recruiterJobsDailyUnverified: Number(process.env["CAP_RECRUITER_JOBS_UNVERIFIED_DAILY"] ?? "3"),
      recruiterJobsDailyVerified: Number(process.env["CAP_RECRUITER_JOBS_VERIFIED_DAILY"] ?? "10"),
      duplicateJobWindowHours: Number(process.env["DUPLICATE_JOB_WINDOW_HOURS"] ?? "24"),
    },
  };
}

export let abuseConfig = loadAbuseConfig();

export function refreshAbuseConfig(): AbuseConfig {
  abuseConfig = loadAbuseConfig();
  return abuseConfig;
}
