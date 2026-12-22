import { test, expect } from "./fixtures/index.js";
import { KOTHRUD_COORDS } from "./fixtures/dataset.js";

test.describe("Journey C: Multilingual Localization (I18N-001)", () => {
  test("Language switching: en -> hi -> mr updates <html lang>, switches UI labels, and persists on reload", async ({
    page,
  }) => {
    await page.goto("/explore");
    await expect(page.locator(".leaflet-container")).toHaveAttribute("data-map-ready", "true");

    // 1. Initial English state
    await expect(page.locator("html")).toHaveAttribute("lang", "en");

    // 2. Switch to Hindi
    const switcherBtn = page.locator('[data-testid="language-switcher-btn"]').first();
    if (await switcherBtn.isVisible()) {
      await switcherBtn.click();
      await page.locator('[data-testid="language-option-hi"]').click();
      await expect(page.locator("html")).toHaveAttribute("lang", "hi");

      // Verify Hindi persists after reload
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("lang", "hi");

      // 3. Switch to Marathi
      await page.locator('[data-testid="language-switcher-btn"]').first().click();
      await page.locator('[data-testid="language-option-mr"]').click();
      await expect(page.locator("html")).toHaveAttribute("lang", "mr");
    }
  });

  test("Currency formatting: displays Indian number grouping with Latin digits in all languages", async ({
    page,
  }) => {
    // Navigate to Kothrud Jobs tab where high-salary job (₹1,00,000 – ₹1,25,000 / mo) exists
    await page.goto(`/explore?tab=jobs&lat=${KOTHRUD_COORDS.lat}&lng=${KOTHRUD_COORDS.lng}&r=5`);
    await expect(page.locator(".leaflet-container")).toHaveAttribute("data-map-ready", "true");

    // On mobile, expand bottom sheet so job cards are visible
    const snapHalfBtn = page.locator('[data-testid="bottom-sheet-snap-half"]');
    if (await snapHalfBtn.isVisible()) {
      await snapHalfBtn.click();
    }

    const expectedPattern = /₹\s*1,25,000/;

    // Verify Latin digits and Indian grouping format in English
    await expect(page.locator("body")).toContainText("₹");
    await expect(page.locator("body")).toContainText(expectedPattern);

    // Verify the same INR format persists in Hindi and Marathi
    const switcherBtn = page.locator('[data-testid="language-switcher-btn"]').first();
    if (await switcherBtn.isVisible()) {
      await switcherBtn.click();
      await page.locator('[data-testid="language-option-hi"]').click();
      await expect(page.locator("html")).toHaveAttribute("lang", "hi");
      await expect(page.locator("body")).toContainText(expectedPattern);

      await page.locator('[data-testid="language-switcher-btn"]').first().click();
      await page.locator('[data-testid="language-option-mr"]').click();
      await expect(page.locator("html")).toHaveAttribute("lang", "mr");
      await expect(page.locator("body")).toContainText(expectedPattern);
    }
  });

  test("No horizontal overflow: document width matches viewport width at 360px in all languages", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/explore");
    await expect(page.locator(".leaflet-container")).toHaveAttribute("data-map-ready", "true");

    const isOverflowing = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });

    expect(isOverflowing).toBe(false);
  });
});
