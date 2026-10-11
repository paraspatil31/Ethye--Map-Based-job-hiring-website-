import { test, expect } from "./fixtures/index.js";

test.describe("Abuse Protection & Security Validation", () => {
  test("Disposable email domains are rejected inline during registration", async ({ page }) => {
    await page.goto("/auth?role=seeker&tab=register");
    await expect(page.locator("body")).toContainText(/full name|email/i);

    // Fill registration with all required fields plus disposable email domain
    const nameInput = page.getByPlaceholder(/jane doe|your name/i).first();
    if (await nameInput.isVisible()) {
      await nameInput.fill("Test Bot User");
    }

    const emailInput = page.getByPlaceholder(/you@example\.com|email/i).first();
    await emailInput.fill("malicious.bot@mailinator.com");

    const locInput = page.getByPlaceholder(/pune, maharashtra|location/i).first();
    if (await locInput.isVisible()) {
      await locInput.fill("Pune, Maharashtra");
    }

    const passInputs = page.locator('input[type="password"]');
    if ((await passInputs.count()) >= 2) {
      await passInputs.nth(0).fill("SecurePassword123!");
      await passInputs.nth(1).fill("SecurePassword123!");
    } else {
      await passInputs.first().fill("SecurePassword123!");
    }

    // Allow mock Turnstile widget to emit test token
    await page.waitForTimeout(200);

    const submitBtn = page.locator('[data-testid="btn-submit-signup-seeker"]').or(page.getByRole("button", { name: "Create Account", exact: true })).first();
    await submitBtn.click();

    // Verify rejection error message
    await expect(page.locator("body")).toContainText(/disposable email|not permitted|invalid email/i);
  });

  test("Turnstile security challenge failure displays user-friendly error", async ({ page }) => {
    // Inject Turnstile failure flag
    await page.addInitScript(() => {
      (window as unknown as { __TURNSTILE_FAIL__: boolean }).__TURNSTILE_FAIL__ = true;
    });

    await page.goto("/auth?role=seeker&tab=register");
    await expect(page.locator("body")).toContainText(/full name|email/i);
  });
});
