import { type Request, type Response, type NextFunction } from "express";
import { getAllowedOrigins } from "../config/origins.js";
import { AppError } from "./error.middleware.js";

/**
 * Origin / Fetch-Metadata CSRF guard for cookie-authenticated state-changing endpoints.
 * - Unconditionally blocks Sec-Fetch-Site: cross-site requests.
 * - Validates Origin (or Referer fallback) against getAllowedOrigins() whenever present.
 * - In production, rejects a missing Origin/Referer only when the request carries a Cookie header,
 *   so cookieless mobile/native and non-browser API clients continue to work.
 */
export function requireTrustedOriginForCookieAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  // Block cross-site browser requests unconditionally via Fetch Metadata header.
  const fetchSite = req.headers["sec-fetch-site"];
  if (typeof fetchSite === "string" && fetchSite.toLowerCase() === "cross-site") {
    next(new AppError(403, "Cross-site cookie request blocked", "FORBIDDEN_ORIGIN"));
    return;
  }

  const originHeader = req.headers["origin"];
  const refererHeader = req.headers["referer"];
  let candidateOrigin: string | undefined;

  if (typeof originHeader === "string" && originHeader.trim()) {
    candidateOrigin = originHeader.trim();
  } else if (typeof refererHeader === "string" && refererHeader.trim()) {
    try {
      candidateOrigin = new URL(refererHeader).origin;
    } catch {
      next(new AppError(403, "Invalid referer header", "FORBIDDEN_ORIGIN"));
      return;
    }
  }

  // In production, require Origin/Referer when the request includes a Cookie header.
  if (!candidateOrigin) {
    const hasCookie =
      typeof req.headers["cookie"] === "string" && req.headers["cookie"].trim().length > 0;
    if (process.env["NODE_ENV"] === "production" && hasCookie) {
      next(new AppError(403, "Origin or Referer header required", "FORBIDDEN_ORIGIN"));
      return;
    }
    next();
    return;
  }

  // Always validate Origin/Referer when present (not only in production).
  if (!getAllowedOrigins().includes(candidateOrigin)) {
    next(new AppError(403, "Untrusted request origin", "FORBIDDEN_ORIGIN"));
    return;
  }

  next();
}
