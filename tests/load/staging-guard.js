/**
 * QA-004: Staging-only safety guard for k6 load tests.
 * Refuses to run against production (ethye.com / api.ethye.com / TARGET_ENV=production).
 */

const PRODUCTION_HOSTS = new Set([
  "ethye.com",
  "www.ethye.com",
  "api.ethye.com",
  "admin.ethye.com",
]);

export function getValidatedStagingBaseUrl() {
  const targetEnv = (__ENV.TARGET_ENV || "staging").toLowerCase();
  if (targetEnv === "production" || targetEnv === "prod") {
    throw new Error(
      "ABORTED (QA-004): k6 load tests refuse to run when TARGET_ENV=production."
    );
  }

  const baseUrl = (__ENV.BASE_URL || "http://127.0.0.1:8080").replace(/\/+$/, "");
  const match = baseUrl.match(/^https?:\/\/([^/:?#]+)/i);
  const host = match ? match[1].toLowerCase() : "";

  if (!host || PRODUCTION_HOSTS.has(host)) {
    throw new Error(
      `ABORTED (QA-004): Refusing to run load test against production host '${host || baseUrl}'. Use staging or local.`
    );
  }

  return baseUrl;
}
