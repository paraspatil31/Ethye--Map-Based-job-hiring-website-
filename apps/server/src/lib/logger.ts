import pino from "pino";

const isProduction = process.env.NODE_ENV === "production";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.headers['x-admin-reauth']",
      "res.headers['set-cookie']",
      "password",
      "passwordHash",
      "totpSecret",
      "tempToken",
      "refreshToken",
      "reauthToken",
      "secret",
      "token",
      "*.password",
      "*.token",
      "*.secret",
      "*.totpSecret",
      "*.coordinates",
      "*.homeLocation",
      "*.geoLocation.coordinates",
    ],
    censor: "[REDACTED]",
  },
  ...(isProduction
    ? {}
    : {
        transport: {
          target: "pino-pretty",
          options: { colorize: true },
        },
      }),
});
