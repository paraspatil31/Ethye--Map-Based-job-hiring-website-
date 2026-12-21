import express, { type Express } from "express";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import pinoHttp from "pino-http";
import cookieParser from "cookie-parser";
import crypto from "node:crypto";
import path from "node:path";
import router from "./routes/index.js";
import shareRouter from "./routes/share.routes.js";
import { logger } from "./lib/logger.js";
import { errorMiddleware, AppError } from "./middlewares/error.middleware.js";
import { abuseConfig } from "./config/abuse.js";
import { isOriginAllowed } from "./config/origins.js";

const app: Express = express();

// Parse trust proxy hop count or boolean
const rawTrustProxy = process.env["TRUST_PROXY"] ?? abuseConfig.trustProxy;
const parsedTrustProxy =
  typeof rawTrustProxy === "boolean"
    ? rawTrustProxy
    : !isNaN(Number(rawTrustProxy))
      ? Number(rawTrustProxy)
      : rawTrustProxy === "true"
        ? true
        : rawTrustProxy === "false"
          ? false
          : rawTrustProxy;

app.set("trust proxy", parsedTrustProxy);

// Request correlation ID middleware: generates or forwards X-Request-Id
app.use((req, res, next) => {
  const incomingId = req.headers["x-request-id"];
  const reqId =
    typeof incomingId === "string" && incomingId.trim()
      ? incomingId.trim()
      : crypto.randomUUID();
  req.id = reqId;
  res.setHeader("X-Request-Id", reqId);
  next();
});

app.use(
  pinoHttp({
    logger,
    genReqId: (req) => req.id || crypto.randomUUID(),
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  })
);

// Standard HTTP security response headers
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-XSS-Protection", "0");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)");
  res.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'self' https://accounts.google.com https://challenges.cloudflare.com",
      "style-src 'self' 'unsafe-inline' https://accounts.google.com",
      "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://*.basemaps.cartocdn.com https://*.googleusercontent.com",
      "font-src 'self' data:",
      "connect-src 'self' https://accounts.google.com https://oauth2.googleapis.com https://challenges.cloudflare.com https://nominatim.openstreetmap.org",
      "frame-src 'self' https://accounts.google.com https://challenges.cloudflare.com",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
    ].join("; ")
  );

  // HSTS in staging & production environments
  const isLive =
    process.env["NODE_ENV"] === "production" ||
    process.env["APP_ENV"] === "staging" ||
    process.env["APP_ENV"] === "production";
  if (isLive) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  }

  next();
});

app.use(
  cors({
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }
      return callback(new AppError(403, "CORS origin not allowed", "FORBIDDEN_ORIGIN"), false);
    },
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));

const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => abuseConfig.rateLimitsDisabled,
  message: {
    status: "error",
    message: "Too many requests. Please try again later.",
    error: {
      code: "RATE_LIMITED",
      message: "Too many requests. Please try again later.",
    },
  },
});

app.use("/api", apiRateLimiter, router);

// Short links & WhatsApp OG previews (BIZ-008) + EXIF-stripped WebP media serving (BIZ-007)
app.use("/b", apiRateLimiter, shareRouter);
app.use(
  "/media",
  express.static(path.resolve(process.cwd(), ".uploads", "media"), {
    maxAge: "365d",
    immutable: true,
  })
);

// Catch unmatched /api routes and return consistent JSON error matching AUTH-006 contract
app.use("/api", (req, _res, next) => {
  next(new AppError(404, `Route ${req.method} ${req.originalUrl} not found`, "NOT_FOUND"));
});

app.use(errorMiddleware);

export default app;
