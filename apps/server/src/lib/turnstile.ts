import { abuseConfig } from "../config/abuse.js";
import { recordAbuse } from "./abuse-log.js";
import { logger } from "./logger.js";

export type TurnstileStatus = "ok" | "invalid" | "missing" | "unavailable";

export interface TurnstileResult {
  status: TurnstileStatus;
  reason?: string;
  hostname?: string;
  action?: string;
}

export interface VerifyTurnstileOptions {
  token?: string;
  remoteIp?: string;
  expectedAction?: string;
  expectedHostname?: string;
}

export async function verifyTurnstile(
  options: VerifyTurnstileOptions
): Promise<TurnstileResult> {
  const { token, remoteIp, expectedAction, expectedHostname } = options;

  if (!token || typeof token !== "string" || !token.trim()) {
    if (abuseConfig.rateLimitsDisabled) {
      return { status: "ok" };
    }
    return { status: "missing", reason: "Turnstile token is missing" };
  }

  const trimmedToken = token.trim();
  const secretKey = abuseConfig.turnstile.secretKey;

  // Cloudflare test keys handling
  // "1x0000000000000000000000000000000AA" always passes
  // "2x0000000000000000000000000000000AA" always fails
  if (secretKey === "1x0000000000000000000000000000000AA" && trimmedToken.startsWith("1x")) {
    return { status: "ok" };
  }
  if (secretKey === "2x0000000000000000000000000000000AA" || trimmedToken.startsWith("2x")) {
    return { status: "invalid", reason: "Test secret configured to always fail" };
  }

  const formData = new URLSearchParams();
  formData.append("secret", secretKey);
  formData.append("response", trimmedToken);
  if (remoteIp) {
    formData.append("remoteip", remoteIp);
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), abuseConfig.turnstile.timeoutMs);

    const response = await fetch(abuseConfig.turnstile.verifyUrl, {
      method: "POST",
      body: formData,
      signal: controller.signal,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    }).finally(() => clearTimeout(timeout));

    if (!response.ok) {
      logger.error({ status: response.status }, "Turnstile verification service returned non-200");
      return { status: "unavailable", reason: `HTTP ${response.status} from verification service` };
    }

    const data = (await response.json()) as {
      success: boolean;
      "error-codes"?: string[];
      hostname?: string;
      action?: string;
    };

    if (!data.success) {
      const errorCodes = data["error-codes"]?.join(", ") || "verification_failed";
      return { status: "invalid", reason: errorCodes };
    }

    if (expectedHostname && data.hostname && data.hostname !== expectedHostname) {
      return { status: "invalid", reason: `Hostname mismatch: ${data.hostname}` };
    }

    if (expectedAction && data.action && data.action !== expectedAction) {
      return { status: "invalid", reason: `Action mismatch: ${data.action}` };
    }

    return {
      status: "ok",
      hostname: data.hostname,
      action: data.action,
    };
  } catch (err: unknown) {
    const isAbort = (err as Error)?.name === "AbortError";
    logger.error(
      { isTimeout: isAbort, errName: (err as Error)?.name },
      "Turnstile verification request failed or timed out"
    );
    return { status: "unavailable", reason: isAbort ? "Timeout connecting to Cloudflare" : "Network error" };
  }
}
