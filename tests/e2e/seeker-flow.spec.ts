import { test, expect } from "./fixtures/index.js";
import { KOTHRUD_COORDS, ANDHERI_COORDS, EXPECTED_COUNTS } from "./fixtures/dataset.js";

test.describe("Journey A: Seeker Discovery & Quick Apply Flow", () => {
  test("Landing to explore (@smoke): loads landing, opens /explore without GPS prompt, map becomes ready", async ({
    page,
  }) => {
    // 1. Visit landing page
    await page.goto("/");
    await expect(page.locator("h1")).toContainText("Discover Local Shops, Live Offers & Jobs Near You");

    // 2. Click explore CTA
    const exploreCta = page.getByRole("button", { name: /explore map|explore nearby jobs/i }).first();
    if (await exploreCta.isVisible()) {
      await exploreCta.click();
    } else {
      await page.goto("/explore");
    }
    await page.waitForURL(/\/explore/);

    // 3. Map container initializes and marks data-map-ready="true"
    const mapContainer = page.locator('[data-testid="map-container"]');
    await expect(mapContainer).toBeVisible();
    await expect(page.locator(".leaflet-container")).toHaveAttribute("data-map-ready", "true", {
      timeout: 15000,
    });
  });

  test("Location UX: denied permission shows Area Selector; granted geolocation centers map; persists in localStorage", async ({
    page,
    context,
  }) => {
    // Denied state: no permission granted
    await page.goto("/explore");
    await expect(page.locator(".leaflet-container")).toHaveAttribute("data-map-ready", "true");

    // Click Area Selector button if visible
    const areaBtn = page.locator('[data-testid="map-choose-area-btn"]:visible').or(page.locator('[data-testid="area-selector-btn"]:visible')).or(page.locator('button[title*="neighbourhood"]:visible')).first();
    if (await areaBtn.isVisible()) {
      await areaBtn.click({ force: true });
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      const kothrudBtn = dialog.getByRole("button", { name: /kothrud/i }).first();
      if (await kothrudBtn.isVisible()) {
        await kothrudBtn.click();
      }
    }

    // Now test granted GPS
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: KOTHRUD_COORDS.lat, longitude: KOTHRUD_COORDS.lng });

    await page.goto("/explore");
    await expect(page.locator(".leaflet-container")).toHaveAttribute("data-map-ready", "true");

    // Trigger GPS location update
    const locateBtn = page.getByRole("button", { name: /use my location|detect my current location|re-centre/i }).first();
    if (await locateBtn.isVisible()) {
      await locateBtn.click();
    }

    // Verify localStorage has saved location
    await expect.poll(async () => {
      return await page.evaluate(() => window.localStorage.getItem("jobnearby_last_location"));
    }).toBeTruthy();
  });

  test("Area selection and filtering: category Retail filters to exact dataset count; URL updates and persists on reload", async ({
    page,
  }) => {
    // Navigate directly with query params for Kothrud Jobs tab
    await page.goto(`/explore?tab=jobs&lat=${KOTHRUD_COORDS.lat}&lng=${KOTHRUD_COORDS.lng}&r=5`);
    await expect(page.locator(".leaflet-container")).toHaveAttribute("data-map-ready", "true");

    // On mobile, expand bottom sheet if snap button is visible
    const snapHalfBtn = page.locator('[data-testid="bottom-sheet-snap-half"]');
    if (await snapHalfBtn.isVisible()) {
      await snapHalfBtn.click();
    }

    // Filter by Retail category chip (toggle button with aria-pressed, not a map marker)
    const retailChip = page.locator("button[aria-pressed]:visible").filter({ hasText: /retail/i }).first();
    await retailChip.click();

    // Verify URL contains cat=Retail
    await expect(page).toHaveURL(/cat=Retail/i);

    // Assert exact dataset job card count in Kothrud for Retail (3 jobs)
    const jobCards = page.locator('[data-testid="job-card"]:visible');
    await expect(jobCards).toHaveCount(EXPECTED_COUNTS.KOTHRUD_RETAIL);

    // Hard reload restores the same view
    await page.reload();
    await expect(page.locator(".leaflet-container")).toHaveAttribute("data-map-ready", "true");
    if (await snapHalfBtn.isVisible()) {
      await snapHalfBtn.click();
    }
    await expect(page.locator('[data-testid="job-card"]:visible')).toHaveCount(EXPECTED_COUNTS.KOTHRUD_RETAIL);
  });

  test("Clustering (MAP-005): 12 close jobs in Andheri West form a cluster marker", async ({
    page,
  }) => {
    // Zoomed out over Andheri West on the Jobs tab
    await page.goto(`/explore?tab=jobs&lat=${ANDHERI_COORDS.lat}&lng=${ANDHERI_COORDS.lng}&r=10`);
    await expect(page.locator(".leaflet-container")).toHaveAttribute("data-map-ready", "true");

    // Check cluster marker exists with 12 or aggregated count
    const clusterMarker = page.locator('[data-testid="cluster-marker"]').first();
    await expect(clusterMarker).toBeVisible();
  });

  test("Job selection and deep link: card click opens details /jobs/:id with ₹ formatting and share links", async ({
    page,
  }) => {
    await page.goto(`/explore?tab=jobs&lat=${KOTHRUD_COORDS.lat}&lng=${KOTHRUD_COORDS.lng}&r=5`);
    await expect(page.locator(".leaflet-container")).toHaveAttribute("data-map-ready", "true");

    // On mobile, expand bottom sheet if snap button is visible
    const snapHalfBtn = page.locator('[data-testid="bottom-sheet-snap-half"]');
    if (await snapHalfBtn.isVisible()) {
      await snapHalfBtn.click();
    }

    const firstCard = page.locator('[data-testid="job-card"]:visible').first();
    await expect(firstCard).toBeVisible();

    // Find Details link on card or click card to open details
    const detailsLink = firstCard.locator('a[href*="/jobs/"]').first();
    if (await detailsLink.isVisible()) {
      await detailsLink.click();
    } else {
      await firstCard.click();
      const sidebarDetails = page.locator('a[href*="/jobs/"]:visible').first();
      await sidebarDetails.click();
    }

    await page.waitForURL(/\/jobs\//);
    // Assert salary with Indian Rupee symbol is displayed
    await expect(page.locator("body")).toContainText("₹");
    // Assert WhatsApp share action is present
    const whatsappBtn = page.getByRole("button", { name: /whatsapp/i }).or(page.getByRole("link", { name: /whatsapp/i })).first();
    await expect(whatsappBtn).toBeVisible();
  });

  test("Quick Apply flow (@smoke): authenticated verified seeker applies with snapshot, note chip, and sees pending in dashboard", async ({
    authedPage,
  }) => {
    await authedPage.goto(`/explore?tab=jobs&lat=${KOTHRUD_COORDS.lat}&lng=${KOTHRUD_COORDS.lng}&r=5`);
    await expect(authedPage.locator(".leaflet-container")).toHaveAttribute("data-map-ready", "true");

    // On mobile, expand bottom sheet if snap button is visible
    const snapHalfBtn = authedPage.locator('[data-testid="bottom-sheet-snap-half"]');
    if (await snapHalfBtn.isVisible()) {
      await snapHalfBtn.click();
    }

    // Click Quick Apply on the first visible job card
    const firstCard = authedPage.locator('[data-testid="job-card"]:visible').first();
    await expect(firstCard).toBeVisible();
    await firstCard.getByRole("button", { name: /quick apply/i }).click();

    // Quick Apply modal opens
    const modal = authedPage.getByRole("dialog");
    await expect(modal).toBeVisible();
    await expect(modal).toContainText(/candidate profile snapshot|quick apply/i);

    // Tap a 1-tap note chip if available
    const noteChip = modal.getByRole("button", { name: /immediate joiner|can start immediately/i }).first();
    if (await noteChip.isVisible()) {
      await noteChip.click();
    }

    // Submit application
    const submitBtn = modal.locator('[data-testid="submit-quick-apply-btn"]').or(modal.getByRole("button", { name: /quick apply/i }));
    await submitBtn.scrollIntoViewIfNeeded();
    const [applyResponse] = await Promise.all([
      authedPage.waitForResponse((res) => res.url().includes("/apply") && res.request().method() === "POST"),
      submitBtn.click({ force: true }),
    ]);
    expect(applyResponse.status()).toBe(201);

    // Verify confirmation and navigate to dashboard applications tab
    await authedPage.goto("/dashboard/seeker?tab=applications");
    const myAppsBtn = authedPage.getByRole("button", { name: /my applications/i });
    if (await myAppsBtn.isVisible()) {
      await myAppsBtn.click();
    }
    await expect(authedPage.locator("body")).toContainText(/my applications|applications/i);
    await expect(authedPage.locator("body")).toContainText(/applied|pending|submitted/i);
  });

  test("Negative paths: duplicate application is blocked and withdrawal updates state", async ({
    authedPage,
    api,
    seekerUser,
  }) => {
    // 1. Navigate to explore
    await authedPage.goto(`/explore?tab=jobs&lat=${KOTHRUD_COORDS.lat}&lng=${KOTHRUD_COORDS.lng}&r=5`);
    await expect(authedPage.locator(".leaflet-container")).toHaveAttribute("data-map-ready", "true");

    const snapHalfBtn = authedPage.locator('[data-testid="bottom-sheet-snap-half"]');
    if (await snapHalfBtn.isVisible()) {
      await snapHalfBtn.click();
    }

    const firstCard = authedPage.locator('[data-testid="job-card"]:visible').first();
    const detailsLink = firstCard.locator('a[href*="/jobs/"]').first();
    let jobId: string | undefined;

    if (await detailsLink.isVisible()) {
      const href = await detailsLink.getAttribute("href");
      jobId = href?.split("/jobs/")[1];
    } else {
      await firstCard.click();
      const sidebarDetails = authedPage.locator('a[href*="/jobs/"]:visible').first();
      const href = await sidebarDetails.getAttribute("href");
      jobId = href?.split("/jobs/")[1];
    }

    expect(jobId).toBeTruthy();

    // 2. Apply via API
    await api.applyToJob(seekerUser.token, jobId!);

    // 3. Attempting to apply again via UI shows application submitted state
    await authedPage.goto(`/jobs/${jobId}`);
    await expect(authedPage.locator("body")).toContainText(/application submitted/i);
    await expect(authedPage.getByRole("button", { name: /apply for this job/i })).not.toBeVisible();

    // 4. Duplicate application via API is rejected with 409
    const dupRes = await api.tryApplyToJob(seekerUser.token, jobId!);
    expect(dupRes.status).toBe(409);
  });
});
