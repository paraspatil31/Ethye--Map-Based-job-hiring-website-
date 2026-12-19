import * as Sentry from "@sentry/node";
import type { ErrorEvent } from "@sentry/node";

const SENSITIVE_KEY_PATTERN =
  /^(authorization|cookie|set-cookie|x-admin-reauth|x-api-key|password|passwordhash|token|accesstoken|refreshtoken|secret|coordinates|lat|lng|latitude|longitude|homelocation|geolocation)$/i;

const QUERY_PARAM_REDACT_PATTERN =
  /(^|[?&])((?:token|access_token|refresh_token|lat|lng|latitude|longitude)=)[^&#]*/gi;

function scrubString(val: string): string {
  return val.replace(QUERY_PARAM_REDACT_PATTERN, "$1$2[Filtered]");
}

function scrubRecord(obj: unknown, depth = 0): unknown {
  if (depth > 6 || obj === null || obj === undefined) return obj;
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
 * OPS-007: Scrubs tokens, cookies, request bodies, query tokens, emails, IPs,
 * and coordinates before any event leaves the server.
 */
export function scrubSentryEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    delete event.request.cookies;
    delete event.request.data;
    if (typeof event.request.url === "string") {
      event.request.url = scrubString(event.request.url);
    }
    if (typeof event.request.query_string === "string") {
      event.request.query_string = scrubString(event.request.query_string);
    } else if (event.request.query_string && typeof event.request.query_string === "object") {
      event.request.query_string = scrubRecord(event.request.query_string) as Record<
        string,
        string
      >;
    }
    if (event.request.headers) {
      event.request.headers = scrubRecord(event.request.headers) as Record<string, string>;
    }
  }

  if (event.user) {
    delete event.user.email;
    delete event.user.ip_address;
    delete event.user.username;
    event.user = scrubRecord(event.user) as typeof event.user;
  }

  if (event.extra) {
    event.extra = scrubRecord(event.extra) as Record<string, unknown>;
  }

  if (event.contexts) {
    event.contexts = scrubRecord(event.contexts) as typeof event.contexts;
  }

  if (Array.isArray(event.breadcrumbs)) {
    event.breadcrumbs = event.breadcrumbs.map((b) => ({
      ...b,
      data: b.data ? (scrubRecord(b.data) as Record<string, unknown>) : undefined,
    }));
  }

  return event;
}

let initialized = false;

export function initServerSentry(): void {
  const dsn = process.env["SENTRY_DSN"];
  if (!dsn || initialized) return;

  Sentry.init({
    dsn,
    environment: process.env["APP_ENV"] || process.env["NODE_ENV"] || "local",
    release: process.env["BUILD_ID"] || "development",
    tracesSampleRate: 0,
    beforeSend(event) {
      return scrubSentryEvent(event);
    },
  });
  initialized = true;
}

export function captureServerException(err: unknown): void {
  if (!initialized) return;
  Sentry.captureException(err);
}
