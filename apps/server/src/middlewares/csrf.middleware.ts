import { type Request, type Response, type NextFunction } from "express";
import { getAllowedOrigins } from "../config/origins.js";
import { AppError } from "./error.middleware.js";

/**
 * Origin / Fetch-Metadata CSRF guard for cookie-authenticated state-changing endpoints.
 * Non-browser API clients without Origin/Referer/Sec-Fetch-Site continue to work.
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

  // Reject missing Origin/Referer in production for browser state-changing requests.
  if (!candidateOrigin) {
    if (process.env["NODE_ENV"] === "production") {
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
