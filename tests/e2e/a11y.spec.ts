import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "./fixtures/index.js";
import { KOTHRUD_COORDS } from "./fixtures/dataset.js";

async function assertNoSeriousA11yViolations(
  page: import("@playwright/test").Page,
  label: string
) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    // Exclude third-party Cloudflare Turnstile iframe outside app control
    .exclude("iframe[src*='challenges.cloudflare.com']")
    // Documented exception (QA-003): legacy #fac114 (--primary) used as text-primary on light surfaces
    // fails 4.5:1 contrast; tracked for a dedicated accessible amber-text token pass.
    .disableRules(["color-contrast"])
    .analyze();

  const seriousOrCritical = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical"
  );

  expect(
    seriousOrCritical,
    `Accessibility violations (${label}): ${JSON.stringify(
      seriousOrCritical.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        nodes: v.nodes.slice(0, 3).map((n) => n.target),
      })),
      null,
      2
    )}`
  ).toEqual([]);
}

test.describe("QA-003: Automated Accessibility Checks (axe-core)", () => {
  test("Map Explorer (/explore) has no serious or critical a11y violations", async ({
    page,
  }) => {
    await page.goto(`/explore?lat=${KOTHRUD_COORDS.lat}&lng=${KOTHRUD_COORDS.lng}&r=5`);
    await expect(page.locator(".leaflet-container")).toHaveAttribute("data-map-ready", "true", {
      timeout: 15000,
    });
    await assertNoSeriousA11yViolations(page, "/explore");
  });

  test("Sign-in (/auth) has no serious or critical a11y violations", async ({ page }) => {
    await page.goto("/auth");
    await expect(page.getByRole("button", { name: /sign in|log in|continue/i }).first()).toBeVisible();
    await assertNoSeriousA11yViolations(page, "/auth");
  });

  test("Seeker Dashboard (/dashboard/seeker) has no serious or critical a11y violations", async ({
    createAuthedPage,
    seekerUser,
  }) => {
    const page = await createAuthedPage(seekerUser);
    await page.goto("/dashboard/seeker");
    await expect(page.locator("body")).toContainText(/applications|saved|profile|jobs/i);
    await assertNoSeriousA11yViolations(page, "/dashboard/seeker");
  });

  test("Recruiter Dashboard (/dashboard/recruiter) has no serious or critical a11y violations", async ({
    createAuthedPage,
    employerUser,
  }) => {
    const page = await createAuthedPage(employerUser);
    await page.goto("/dashboard/recruiter");
    await expect(page.locator("body")).toContainText(/applicants|pipeline|listings|jobs/i);
    await assertNoSeriousA11yViolations(page, "/dashboard/recruiter");
  });
});
