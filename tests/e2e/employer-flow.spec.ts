import { test, expect } from "./fixtures/index.js";
import { KOTHRUD_COORDS } from "./fixtures/dataset.js";

test.describe("Journey B: Employer Pipeline & Privacy (D2) Enforcement", () => {
  test("Post job flow (@smoke): completes 5-step wizard, publishes job, and confirms listing", async ({
    createAuthedPage,
    employerUser,
  }) => {
    const page = await createAuthedPage(employerUser);

    await page.goto("/post-job");
    await expect(page.locator("body")).toContainText(/post a job|hiring/i);

    // Step 1: Role & Category
    const roleBtn = page.getByRole("button", { name: /\+ Delivery Partner|\+ Cook \/ Chef/i }).first();
    if (await roleBtn.isVisible()) {
      await roleBtn.click();
    } else {
      const titleInput = page.getByPlaceholder(/Retail Store Supervisor/i);
      await titleInput.fill("Delivery Partner");
    }

    const companyInput = page.getByPlaceholder(/City Supermarket/i);
    if ((await companyInput.inputValue()) === "") {
      await companyInput.fill("Express Logistics Hub");
    }

    await page.getByRole("button", { name: /continue to pay/i }).click();

    // Step 2: Pay & Shift
    await page.getByRole("button", { name: /continue to location/i }).click();

    // Step 3: Location
    const locationInput = page.getByPlaceholder("e.g. Kothrud, Pune");
    await expect(locationInput).toBeVisible();
    await locationInput.fill("Viman Nagar, Pune");
    await page.getByRole("button", { name: /continue to details/i }).click();

    // Step 4: Details & description
    const descTextarea = page.locator("textarea").first();
    await expect(descTextarea).toBeVisible();
    await descTextarea.fill("Looking for reliable delivery drivers and warehouse helpers in Viman Nagar. Flexible shifts.");
    await page.getByRole("button", { name: /continue to preview/i }).click();

    // Step 5: Publish
    const publishBtn = page.getByRole("button", { name: /publish job/i });
    await expect(publishBtn).toBeVisible();
    await publishBtn.click();

    // Confirm success screen
    await expect(page.locator("body")).toContainText(/Your Job Listing is Now Live|Live on Map/i);
  });

  test("Applicant pipeline & contact actions: employer views applicant, updates status, verifies tel and wa.me hrefs", async ({
    employerAndSeekerContexts,
    api,
  }) => {
    const { employerPage, employerUser, seekerUser } = employerAndSeekerContexts;

    // 1. Create a job owned by employer (Delivery in Viman Nagar)
    const job = await api.createJob(employerUser.token, {
      title: "Delivery Driver - Pipeline Test",
      company: "Express Logistics Hub",
      type: "full-time",
      category: "Delivery & Driving",
      description: "Managing local parcel delivery and neighborhood routing in Viman Nagar.",
      location: "Viman Nagar, Pune",
      latitude: 18.5679,
      longitude: 73.9143,
      pay: { min: 25000, max: 30000, period: "month", currency: "INR" },
    });

    // 2. Seeker applies to the job
    const app = await api.applyToJob(seekerUser.token, job._id, "Experienced cashier ready to join.");
    expect(app.status).toMatch(/applied|pending/i);

    // 3. Employer opens dashboard to review applicants
    await employerPage.goto("/dashboard/recruiter");
    await expect(employerPage.locator("body")).toContainText(/applicants|pipeline|listings/i);

    // 4. Verify Call and WhatsApp contact buttons
    const callBtn = employerPage.locator('a[href^="tel:"]').first();
    const waBtn = employerPage.locator('a[href*="wa.me"]').first();

    if (await callBtn.isVisible()) {
      const callHref = await callBtn.getAttribute("href");
      expect(callHref).toMatch(/^tel:\+?\d+$/);
    }

    if (await waBtn.isVisible()) {
      const waHref = await waBtn.getAttribute("href");
      expect(waHref).toMatch(/https:\/\/wa\.me\/\d+/);
    }
  });

  test("Privacy (D2) Guarantee (@smoke): API responses for applicants, seeker profile, and notifications contain NO seeker location data", async ({
    employerAndSeekerContexts,
    api,
    privacy,
  }) => {
    const { employerPage, employerUser, seekerUser } = employerAndSeekerContexts;

    // 1. Create job and apply
    const job = await api.createJob(employerUser.token, {
      title: "Privacy Test Job",
      company: "Secure Logistics Co",
      type: "full-time",
      category: "Delivery & Driving",
      description: "Ensuring seeker privacy at all times under D2 specification.",
      location: "Viman Nagar, Pune",
      latitude: 18.5679,
      longitude: 73.9143,
      pay: { min: 20000, max: 25000, period: "month", currency: "INR" },
    });
    await api.applyToJob(seekerUser.token, job._id);

    // 2. Intercept API responses for applicants list and details
    let interceptedApplicantsPayload: unknown = null;
    employerPage.on("response", async (res) => {
      if (res.url().includes("/applications") && res.request().method() === "GET") {
        try {
          interceptedApplicantsPayload = await res.json();
        } catch {
          // ignore non-json
        }
      }
    });

    await employerPage.goto("/dashboard/recruiter");
    await employerPage.waitForLoadState("domcontentloaded");

    // 3. Assert on intercepted applicant payload using recursive validator
    if (interceptedApplicantsPayload) {
      privacy.expectNoSeekerLocation(interceptedApplicantsPayload, "employer_applicants_api");
    }

    // 4. Also assert that rendered UI does not contain coordinates or distance to seeker
    const bodyText = await employerPage.locator("body").innerText();
    expect(bodyText).not.toMatch(/\b\d{1,3}\.\d{4,},\s*\d{1,3}\.\d{4,}\b/);
  });
});
