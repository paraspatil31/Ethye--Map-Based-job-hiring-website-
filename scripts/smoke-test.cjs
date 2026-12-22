#!/usr/bin/env node
/**
 * OPS-002: Production & Staging Post-Deploy Smoke Test Script
 * Verifies that the deployed instance is live and deeply ready.
 *
 * Usage:
 *   node scripts/smoke-test.cjs https://api.ethye.com
 *   node scripts/smoke-test.cjs http://localhost:8080
 */

const targetUrl = process.argv[2] || process.env.DEPLOY_TARGET_URL || "http://localhost:8080";
const cleanBaseUrl = targetUrl.replace(/\/+$/, "");

async function checkEndpoint(path, expectedStatus = 200) {
  const url = `${cleanBaseUrl}${path}`;
  console.log(`[smoke-test] Pinging ${url}...`);

  try {
    const res = await fetch(url, {
      headers: { "X-Smoke-Test": "ops-002" },
      signal: AbortSignal.timeout(10000),
    });

    const body = await res.json().catch(() => ({}));
    if (res.status !== expectedStatus) {
      console.error(`[FAIL] ${url} returned HTTP ${res.status} (expected ${expectedStatus}):`, body);
      return false;
    }

    console.log(`[PASS] ${url} returned HTTP ${res.status}:`, JSON.stringify(body));
    return true;
  } catch (err) {
    console.error(`[FAIL] ${url} error:`, err.message);
    return false;
  }
}

async function run() {
  console.log(`\n========================================`);
  console.log(`  JobNearby Post-Deployment Smoke Test   `);
  console.log(`  Target: ${cleanBaseUrl}                `);
  console.log(`========================================\n`);

  // 1. Check Liveness
  const liveOk = await checkEndpoint("/api/healthz", 200);
  if (!liveOk) {
    console.error("[ERROR] Liveness probe failed. Instance may be down or unhealthy.");
    process.exit(1);
  }

  // 2. Check Deep Readiness (Database, Alert Worker, Build Metadata)
  const readyOk = await checkEndpoint("/api/readyz", 200);
  if (!readyOk) {
    console.error("[ERROR] Readiness probe failed. Database or worker loop not healthy.");
    process.exit(1);
  }

  console.log(`\n[SUCCESS] All post-deploy smoke tests passed for ${cleanBaseUrl}.\n`);
  process.exit(0);
}

run();
