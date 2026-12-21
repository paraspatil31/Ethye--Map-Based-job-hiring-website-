import { test, expect } from "@playwright/test";

test.describe("PWA-001: Installable PWA with Offline Shell", () => {
  test("1. Manifest linked, valid, and meets installability criteria", async ({ page, baseURL }) => {
    await page.goto("/explore");

    // Check link tag in HTML
    const manifestLink = page.locator('link[rel="manifest"]');
    await expect(manifestLink).toHaveAttribute("href", "/manifest.webmanifest");

    // Fetch and validate manifest content
    const res = await page.request.get(`${baseURL}/manifest.webmanifest`);
    expect(res.status()).toBe(200);

    const manifest = await res.json();
    expect(manifest.name).toBe("Ethye — Local Shops, Offers & Jobs");
    expect(manifest.short_name).toBe("Ethye");
    expect(manifest.start_url).toBe("/?source=pwa");
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toBe("#F59E0B");
    expect(manifest.background_color).toBe("#0F172A");

    // Validate standard & maskable icons
    expect(Array.isArray(manifest.icons)).toBe(true);
    const standardIcon = manifest.icons.find((i: any) => i.sizes === "192x192" && i.purpose === "any");
    const maskableIcon = manifest.icons.find((i: any) => i.sizes === "512x512" && i.purpose === "maskable");
    expect(standardIcon).toBeDefined();
    expect(maskableIcon).toBeDefined();
  });

  test("2. Service Worker registers and controls the page", async ({ page }) => {
    await page.goto("/explore");

    // Wait for service worker to register and become active
    const swActive = await page.evaluate(async () => {
      if (!("serviceWorker" in navigator)) return false;
      const reg = await navigator.serviceWorker.ready;
      return !!reg && !!reg.active;
    });

    expect(swActive).toBe(true);
  });

  test("3. Offline exploration shows shell, saved jobs with timestamp, offline banner & map message", async ({
    page,
    context,
  }) => {
    // A. Online warm-up to populate caches & register SW
    await page.goto("/explore?tab=jobs");
    await page.waitForLoadState("networkidle");
    await page.evaluate(async () => {
      if ("serviceWorker" in navigator) {
        await navigator.serviceWorker.ready;
      }
    });

    // On mobile viewport (pwa project: 390x844), expand bottom sheet so job cards are visible
    const warmUpExpandBtn = page.locator('[data-testid="bottom-sheet-snap-half"]');
    if (await warmUpExpandBtn.isVisible()) {
      await warmUpExpandBtn.click();
    }

    // Wait for jobs to render (eliminates the wasted 15s timeout on the default Businesses tab)
    const jobCard = page.locator('[data-testid="job-card"]:visible').first();
    await expect(jobCard).toBeVisible({ timeout: 15000 });

    // B. Switch to offline mode
    await context.setOffline(true);

    // Reload page while offline
    await page.reload({ waitUntil: "domcontentloaded" });

    // Verify offline banner appears immediately without white screen
    const offlineBanner = page.locator('[data-testid="offline-banner"]');
    await expect(offlineBanner).toBeVisible({ timeout: 10000 });
    await expect(offlineBanner).toContainText("offline");

    // Verify offline map overlay notice appears
    const offlineMapOverlay = page.locator('[data-testid="offline-map-overlay"]');
    await expect(offlineMapOverlay).toBeVisible();

    // If bottom sheet is in peek mode on mobile, expand to see job list
    const expandBtn = page.locator('[data-testid="bottom-sheet-snap-half"]');
    if (await expandBtn.isVisible()) {
      await expandBtn.click();
    }

    // Verify timestamp label on saved results (match visible one)
    const timestampLabel = page
      .locator('[data-testid="saved-results-timestamp"]:visible, [data-testid="saved-results-timestamp-mobile"]:visible')
      .first();
    await expect(timestampLabel).toBeVisible();

    // C. Reconnect back online
    await context.setOffline(false);

    // Offline banner disappears after recovery
    await expect(offlineBanner).not.toBeVisible({ timeout: 10000 });
  });

  test("4. Private authenticated endpoints are NEVER stored in Cache Storage", async ({ page }) => {
    await page.goto("/explore");
    await page.waitForLoadState("networkidle");

    const cachedPrivateUrls = await page.evaluate(async () => {
      if (!("caches" in window)) return [];
      const cacheNames = await window.caches.keys();
      const privateUrls: string[] = [];
      const privatePattern = /\/api\/(auth|me|applications|notifications|saved-jobs|storage)/;

      for (const name of cacheNames) {
        const cache = await window.caches.open(name);
        const requests = await cache.keys();
        for (const req of requests) {
          if (privatePattern.test(req.url)) {
            privateUrls.push(req.url);
          }
        }
      }
      return privateUrls;
    });

    expect(cachedPrivateUrls).toEqual([]);
  });

  test("5. Action guards: Quick Apply submit is disabled when offline", async ({ page, context }) => {
    await page.goto("/explore");
    await page.waitForLoadState("networkidle");

    // Open Quick Apply modal
    const applyBtn = page.locator('button:has-text("1-Tap Apply"), button:has-text("Quick Apply")').first();
    if (await applyBtn.isVisible()) {
      await applyBtn.click();

      // Go offline while modal is open
      await context.setOffline(true);

      const submitBtn = page.locator('[data-testid="submit-quick-apply-btn"]');
      await expect(submitBtn).toBeDisabled();
      await expect(submitBtn).toContainText("Connection required to submit");

      await context.setOffline(false);
    }
  });

  test("6. Shared uncached job link displays offline fallback screen", async ({ page, context }) => {
    // A. Warm up PWA shell & register Service Worker
    await page.goto("/explore");
    await page.evaluate(async () => {
      if ("serviceWorker" in navigator) {
        await navigator.serviceWorker.ready;
      }
    });

    // B. Go offline before opening uncached job
    await context.setOffline(true);

    await page.goto("/jobs/6ad100000000000000000000");

    const offlineFallback = page.locator('[data-testid="job-detail-offline-fallback"]');
    await expect(offlineFallback).toBeVisible({ timeout: 10000 });
    await expect(offlineFallback).toContainText("offline");

    await context.setOffline(false);
  });
});
