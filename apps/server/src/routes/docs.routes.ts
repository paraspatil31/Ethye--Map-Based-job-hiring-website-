import fs from "node:fs";
import path from "node:path";
import { Router, type Request, type Response, type NextFunction } from "express";
import swaggerUi from "swagger-ui-express";
import { requireAuth, requireAdmin } from "../middlewares/auth.middleware.js";
import { AppError } from "../middlewares/error.middleware.js";

const router: Router = Router();

/**
 * OPS-006: Swagger UI is strictly disabled in production.
 * Only enabled in local, ci, test, or staging environments.
 */
export function isSwaggerDocsEnabled(): boolean {
  if (process.env["NODE_ENV"] === "production" || process.env["APP_ENV"] === "production") {
    return false;
  }
  if (process.env["SWAGGER_ENABLED"] === "false") {
    return false;
  }
  return true;
}

export function getSwaggerUiOptions(specUrl: string) {
  return {
    explorer: false,
    swaggerOptions: {
      url: specUrl,
      // OPS-006: "Try it out" never uses production credentials
      supportedSubmitMethods: [],
      tryItOutEnabled: false,
      persistAuthorization: false,
    },
  };
}

function resolveSpecPath(filename: "openapi.yaml" | "openapi.admin.yaml"): string {
  const candidates = [
    path.resolve(process.cwd(), "packages/api-spec", filename),
    path.resolve(process.cwd(), "../../packages/api-spec", filename),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new AppError(500, `OpenAPI spec ${filename} not found`, "SPEC_NOT_FOUND");
}

function swaggerEnvGate(_req: Request, _res: Response, next: NextFunction): void {
  if (!isSwaggerDocsEnabled()) {
    next(new AppError(404, "API documentation is disabled in production", "NOT_FOUND"));
    return;
  }
  next();
}

router.use(swaggerEnvGate);

// Public API spec (requires sign-in)
router.get("/openapi.yaml", requireAuth, (_req: Request, res: Response, next: NextFunction) => {
  try {
    const specPath = resolveSpecPath("openapi.yaml");
    res.type("text/yaml").sendFile(specPath);
  } catch (err) {
    next(err);
  }
});

// Admin API spec (requires sign-in + admin role)
router.get(
  "/openapi.admin.yaml",
  requireAuth,
  requireAdmin,
  (_req: Request, res: Response, next: NextFunction) => {
    try {
      const specPath = resolveSpecPath("openapi.admin.yaml");
      res.type("text/yaml").sendFile(specPath);
    } catch (err) {
      next(err);
    }
  }
);

// Admin Swagger UI (must be mounted before public "/" catch-all)
router.use(
  "/admin",
  requireAuth,
  requireAdmin,
  swaggerUi.serveFiles(undefined, getSwaggerUiOptions("/api/docs/openapi.admin.yaml")),
  swaggerUi.setup(undefined, getSwaggerUiOptions("/api/docs/openapi.admin.yaml"))
);

// Public Swagger UI (requires sign-in)
router.use(
  "/",
  requireAuth,
  swaggerUi.serveFiles(undefined, getSwaggerUiOptions("/api/docs/openapi.yaml")),
  swaggerUi.setup(undefined, getSwaggerUiOptions("/api/docs/openapi.yaml"))
);

export default router;
