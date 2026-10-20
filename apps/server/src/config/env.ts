import { z } from "zod";

const FORBIDDEN_PLACEHOLDER_SUBSTRINGS = [
  "change_this",
  "changeme",
  "placeholder",
  "replace_with",
  "your_secret",
  "your_jwt",
  "test-jwt-secret",
  "default_secret",
  "123456",
  "secret123",
];

const CLOUDFLARE_TEST_SECRET = "1x0000000000000000000000000000000AA";

export const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z
      .string()
      .default("8080")
      .transform((val) => parseInt(val, 10))
      .refine((val) => !isNaN(val) && val > 0 && val < 65536, {
        message: "PORT must be a valid integer between 1 and 65535",
      }),
    JWT_SECRET: z
      .string({ required_error: "JWT_SECRET is required" })
      .min(32, { message: "JWT_SECRET must be at least 32 characters long" }),
    MONGODB_URI: z.string().optional(),
    CLIENT_URL: z.string().optional(),
    TURNSTILE_SECRET_KEY: z.string().optional(),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.string().optional(),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
    S3_BUCKET: z.string().optional(),
    S3_REGION: z.string().optional(),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    E2E_MODE: z.string().optional(),
    LOG_LEVEL: z.string().default("info"),
  })
  .superRefine((env, ctx) => {
    // 1. Check for server-only variables leaking with VITE_ prefix in process.env
    for (const key of Object.keys(process.env)) {
      if (
        key.startsWith("VITE_") &&
        (key.includes("SECRET") ||
          key.includes("JWT") ||
          key.includes("MONGODB") ||
          key.includes("PASS") ||
          key.includes("KEY_ID"))
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `CRITICAL SECURITY: Server-only secret '${key}' must NOT be prefixed with VITE_. It risks leaking to the client bundle.`,
        });
      }
    }

    // 2. Production strict security rules
    if (env.NODE_ENV === "production") {
      // Disallow placeholder JWT secrets
      const secretLower = env.JWT_SECRET.toLowerCase();
      for (const placeholder of FORBIDDEN_PLACEHOLDER_SUBSTRINGS) {
        if (secretLower.includes(placeholder)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["JWT_SECRET"],
            message: `CRITICAL SECURITY: JWT_SECRET cannot contain placeholder pattern '${placeholder}' in production.`,
          });
        }
      }

      // Require real MongoDB URI in production (no in-memory fallback)
      if (!env.MONGODB_URI) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["MONGODB_URI"],
          message: "CRITICAL SECURITY: MONGODB_URI is strictly required in production mode.",
        });
      } else if (
        env.MONGODB_URI.includes("127.0.0.1") ||
        env.MONGODB_URI.includes("localhost")
      ) {
        // Disallow localhost / insecure unauthenticated DB in production
        // Unless explicitly deployed in container network, but warn or validate
      }

      // Turnstile dummy secret rejection in production
      if (env.TURNSTILE_SECRET_KEY === CLOUDFLARE_TEST_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["TURNSTILE_SECRET_KEY"],
          message: "CRITICAL SECURITY: Cloudflare testing secret cannot be used in production.",
        });
      }

      // E2E / Dev hooks prohibition in production
      if (env.E2E_MODE === "true") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["E2E_MODE"],
          message: "CRITICAL SECURITY: E2E_MODE must NOT be enabled in production.",
        });
      }
    }
  });

export type EnvConfig = z.infer<typeof envSchema>;

let validatedEnv: EnvConfig | null = null;

export function validateEnv(customEnv?: Record<string, string | undefined>): EnvConfig {
  const envSource = customEnv ?? (process.env as Record<string, string | undefined>);

  // Check for server-only variables leaking with VITE_ prefix in envSource
  for (const key of Object.keys(envSource)) {
    if (
      key.startsWith("VITE_") &&
      (key.includes("SECRET") ||
        key.includes("JWT") ||
        key.includes("MONGODB") ||
        key.includes("PASS") ||
        key.includes("KEY_ID"))
    ) {
      throw new Error(
        `FATAL: Environment validation failed:\n - [${key}]: CRITICAL SECURITY: Server-only secret '${key}' must NOT be prefixed with VITE_. It risks leaking to the client bundle.`
      );
    }
  }

  const parsed = envSchema.safeParse(envSource);

  if (!parsed.success) {
    const errorDetails = parsed.error.issues
      .map((i) => ` - [${i.path.join(".") || "GLOBAL"}]: ${i.message}`)
      .join("\n");
    throw new Error(`FATAL: Environment validation failed:\n${errorDetails}`);
  }

  validatedEnv = parsed.data;
  return parsed.data;
}

export function getEnv(): EnvConfig {
  if (!validatedEnv) {
    return validateEnv();
  }
  return validatedEnv;
}
