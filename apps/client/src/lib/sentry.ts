import * as Sentry from "@sentry/react";
import type { ErrorEvent } from "@sentry/react";

const SENSITIVE_KEY_PATTERN =
  /^(authorization|cookie|set-cookie|password|token|accesstoken|refreshtoken|coordinates|lat|lng|latitude|longitude|homelocation|geolocation)$/i;

const QUERY_PARAM_REDACT_PATTERN =
  /(^|[?&])((?:token|access_token|refresh_token|lat|lng|latitude|longitude)=)[^&#]*/gi;

function scrubString(val: string): string {
  return val.replace(QUERY_PARAM_REDACT_PATTERN, "$1$2[Filtered]");
}

function scrubRecord(obj: unknown, depth = 0): unknown {
  if (depth > 5 || obj === null || obj === undefined) return obj;
  if (typeof obj === "string") return scrubString(obj);
  if (Array.isArray(obj)) return obj.map((item) => scrubRecord(item, depth + 1));
  if (typeof obj !== "object") return obj;

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(k)) {
      out[k] = "[Filtered]";
    } else {
      out[k] = scrubRecord(v, depth + 1);
    }
  }
  return out;
}

/**
 * OPS-007: Scrubs tokens, cookies, request bodies, query tokens, and coordinates
 * from client Sentry error events and breadcrumbs.
 */
export function scrubClientSentryEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    delete event.request.cookies;
    delete event.request.data;
    if (typeof event.request.url === "string") {
      event.request.url = scrubString(event.request.url);
    }
    if (typeof event.request.query_string === "string") {
      event.request.query_string = scrubString(event.request.query_string);
    }
    if (event.request.headers) {
      event.request.headers = scrubRecord(event.request.headers) as Record<string, string>;
    }
  }

  if (event.user) {
    delete event.user.email;
    delete event.user.ip_address;
    delete event.user.username;
  }

  if (event.extra) {
    event.extra = scrubRecord(event.extra) as Record<string, unknown>;
  }

  if (Array.isArray(event.breadcrumbs)) {
    event.breadcrumbs = event.breadcrumbs.map((b) => ({
      ...b,
      message: typeof b.message === "string" ? scrubString(b.message) : b.message,
      data: b.data ? (scrubRecord(b.data) as Record<string, unknown>) : undefined,
    }));
  }

  return event;
}

let initialized = false;

export function initClientSentry(): void {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env;
  const dsn = env?.VITE_SENTRY_DSN;
  if (!dsn || initialized) return;

  Sentry.init({
    dsn,
    environment: env?.MODE || "production",
    tracesSampleRate: 0,
    beforeSend(event) {
      return scrubClientSentryEvent(event);
    },
  });
  initialized = true;
}
