import { type Request, type Response, type NextFunction } from "express";
import { logger } from "../lib/logger.js";
import { captureServerException } from "../lib/sentry.js";

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly code?: string,
    public readonly retryAfterSeconds?: number,
    public readonly isOperational = true,
    public readonly missingFields?: string[]
  ) {
    super(message);
    this.name = "AppError";
    Error.captureStackTrace(this, this.constructor);
  }
}

interface MongoError {
  code?: number;
  keyValue?: Record<string, unknown>;
}

export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    const errorObj: Record<string, unknown> = {
      code: err.code || (err.statusCode === 429 ? "RATE_LIMITED" : "APP_ERROR"),
      message: err.message,
    };
    if (err.retryAfterSeconds !== undefined) {
      errorObj["retryAfterSeconds"] = err.retryAfterSeconds;
      res.setHeader("Retry-After", err.retryAfterSeconds);
    }
    if (err.missingFields !== undefined) {
      errorObj["missingFields"] = err.missingFields;
    }
    res.status(err.statusCode).json({
      status: "error",
      message: err.message,
      error: errorObj,
    });
    return;
  }

  if (err instanceof Error) {
    const bodyErr = err as Error & { type?: string; status?: number };
    if (bodyErr.type === "entity.parse.failed" || (err instanceof SyntaxError && bodyErr.status === 400)) {
      res.status(400).json({ status: "error", message: "Invalid JSON payload" });
      return;
    }

    if (bodyErr.type === "entity.too.large" || bodyErr.status === 413) {
      res.status(413).json({ status: "error", message: "Request payload too large" });
      return;
    }

    if (err.name === "ValidationError") {
      res.status(400).json({ status: "error", message: err.message });
      return;
    }

    if (err.name === "CastError") {
      res.status(400).json({ status: "error", message: "Invalid ID format" });
      return;
    }

    if (err.name === "JsonWebTokenError") {
      res.status(401).json({ status: "error", message: "Invalid token" });
      return;
    }

    if (err.name === "TokenExpiredError") {
      res.status(401).json({ status: "error", message: "Token expired" });
      return;
    }
  }

  const mongoErr = err as MongoError;
  if (mongoErr?.code === 11000) {
    const field = Object.keys(mongoErr.keyValue ?? {})[0] ?? "field";
    res.status(409).json({
      status: "error",
      message: `A record with this ${field} already exists`,
    });
    return;
  }

  logger.error({ err }, "Unhandled error");
  captureServerException(err);
  res.status(500).json({
    status: "error",
    message:
      process.env.NODE_ENV === "production"
        ? "Internal server error"
        : err instanceof Error
          ? err.message
          : "Internal server error",
  });
}
