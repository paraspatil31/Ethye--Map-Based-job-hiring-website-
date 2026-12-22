import app from "../apps/server/src/app.js";

export interface RouteEndpoint {
  method: string;
  path: string;
}

const EXCLUDED_PATHS = [
  "/api/dev/seed",
  "/api/test/outbox",
  "/api/test/reset-outbox",
];

const CANDIDATE_PREFIXES = [
  "/api",
  "/admin",
  "/docs",
  "/storage",
  "/auth",
  "/me",
  "/jobs",
  "/users",
  "/applications",
  "/notifications",
  "/geo",
  "/reports",
  "/b",
];

function getLayerPrefix(layer: any): string {
  if (layer.path && typeof layer.path === "string") return layer.path;
  if (Array.isArray(layer.matchers) && typeof layer.matchers[0] === "function") {
    for (const candidate of CANDIDATE_PREFIXES) {
      const res = layer.matchers[0](`${candidate}/test_probe`);
      if (res && res.path && res.path !== "/") {
        return res.path;
      }
    }
  }
  return "";
}

export function extractRoutes(appInstance: any = app): RouteEndpoint[] {
  const routes: RouteEndpoint[] = [];

  function processStack(stack: any[], prefix = "") {
    if (!Array.isArray(stack)) return;

    for (const layer of stack) {
      if (layer.route) {
        // Individual route layer
        const routePath = layer.route.path === "/" ? "" : layer.route.path;
        const fullPath = (prefix + routePath).replace(/\/+/g, "/");
        const methods = Object.keys(layer.route.methods || {}).filter((m) => layer.route.methods[m]);
        for (const method of methods) {
          routes.push({
            method: method.toUpperCase(),
            path: fullPath,
          });
        }
      } else if (layer.handle?.stack) {
        // Nested router
        const subPrefix = getLayerPrefix(layer);
        const nextPrefix = (prefix + (subPrefix ? "/" + subPrefix : "")).replace(/\/+/g, "/");
        processStack(layer.handle.stack, nextPrefix);
      }
    }
  }

  const routerStack = appInstance._router?.stack || (appInstance as any).router?.stack || [];
  processStack(routerStack, "");

  const normalized: RouteEndpoint[] = [];
  const seen = new Set<string>();

  for (const r of routes) {
    let p = r.path;
    if (p === "/b" || p.startsWith("/b/")) continue;
    // Replace duplicate /api/api
    p = p.replace(/^\/api\/api\//, "/api/");
    if (!p.startsWith("/api")) {
      p = `/api${p}`.replace(/\/+/g, "/");
    }
    p = p.replace(/\/+$/, "") || "/";
    if (EXCLUDED_PATHS.includes(p) || p.startsWith("/api/docs")) continue;

    const key = `${r.method} ${p}`;
    if (!seen.has(key)) {
      seen.add(key);
      normalized.push({ method: r.method, path: p });
    }
  }

  return normalized.sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, "/")}`) {
  const allRoutes = extractRoutes();
  const publicRoutes = allRoutes.filter((r) => !r.path.startsWith("/api/admin"));
  const adminRoutes = allRoutes.filter((r) => r.path.startsWith("/api/admin"));

  console.log(`\n==============================================`);
  console.log(`     JobNearby API Route Inventory Summary    `);
  console.log(`==============================================`);
  console.log(`Total Active Endpoints:  ${allRoutes.length}`);
  console.log(`Public & User Endpoints: ${publicRoutes.length}`);
  console.log(`Admin Endpoints:         ${adminRoutes.length}\n`);

  console.log(`--- Public & User Endpoints (${publicRoutes.length}) ---`);
  console.table(publicRoutes);

  console.log(`--- Admin Endpoints (${adminRoutes.length}) ---`);
  console.table(adminRoutes);
}
