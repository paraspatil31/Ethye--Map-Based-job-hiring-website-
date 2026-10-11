import { test as base, expect, type Page, type BrowserContext } from "@playwright/test";
import { E2EApiClient, type TestUser } from "./api-client.js";
import { setupNetworkGuardsAndStubs } from "./network.js";
import { expectNoSeekerLocation } from "./privacy.js";

export { expect };

export interface E2EFixtures {
  api: E2EApiClient;
  seekerUser: TestUser;
  employerUser: TestUser;
  createAuthedPage: (user: TestUser) => Promise<Page>;
  authedPage: Page;
  employerAndSeekerContexts: {
    employerContext: BrowserContext;
    employerPage: Page;
    employerUser: TestUser;
    seekerContext: BrowserContext;
    seekerPage: Page;
    seekerUser: TestUser;
  };
  privacy: {
    expectNoSeekerLocation: (payload: unknown) => void;
  };
}

async function configureAuthedPage(
  context: BrowserContext,
  page: Page,
  user: TestUser,
  allowedOrigins: string[],
  clientUrl: string
) {
  await setupNetworkGuardsAndStubs(page, allowedOrigins);

  if (user.refreshToken) {
    await context.addCookies([
      {
        name: "refreshToken",
        value: user.refreshToken,
        url: `${clientUrl.replace(/\/$/, "")}/api/auth`,
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
  }

  const userPayload = {
    id: user.id,
    role: user.role,
    roles: user.roles || [user.role],
    activeRole: user.role,
    fullName: user.fullName,
    email: user.email,
    emailVerified: true,
  };

  await page.addInitScript(
    ({ userObj, token }) => {
      window.localStorage.setItem("jn_user", JSON.stringify(userObj));
      (window as any).__E2E_INITIAL_TOKEN__ = token;
    },
    { userObj: userPayload, token: user.token }
  );
}

export const test = base.extend<E2EFixtures>({
  privacy: async ({}, use) => {
    await use({ expectNoSeekerLocation });
  },

  api: async ({ request, baseURL }, use) => {
    const apiUrl = process.env.E2E_API_URL || "http://localhost:8088";
    const client = new E2EApiClient(request, apiUrl);
    await use(client);
  },

  seekerUser: async ({ api }, use) => {
    const user = await api.createUser({ role: "seeker", verified: true });
    await api.setupSeekerProfile(user.token, {
      headline: "Experienced Retail Assistant & Customer Support",
      skills: ["Billing", "Customer Service", "Stock Checking"],
      experienceYears: 2,
      expectedPayMin: 22000,
      shifts: ["Morning", "Evening"],
      immediateJoiner: true,
    });
    await use(user);
  },

  employerUser: async ({ api }, use) => {
    const user = await api.createUser({ role: "recruiter", verified: true });
    await use(user);
  },

  createAuthedPage: async ({ browser, baseURL, contextOptions }, use) => {
    const clientUrl = baseURL || process.env.E2E_CLIENT_URL || "http://localhost:4178";
    const apiUrl = process.env.E2E_API_URL || "http://localhost:8088";
    const allowedOrigins = [clientUrl, apiUrl];

    const factory = async (user: TestUser): Promise<Page> => {
      const context = await browser.newContext({
        ...contextOptions,
        locale: "en-IN",
        timezoneId: "Asia/Kolkata",
      });

      const page = await context.newPage();
      await configureAuthedPage(context, page, user, allowedOrigins, clientUrl);
      return page;
    };

    await use(factory);
  },

  authedPage: async ({ createAuthedPage, seekerUser }, use) => {
    const page = await createAuthedPage(seekerUser);
    await use(page);
    await page.context().close();
  },

  employerAndSeekerContexts: async ({ browser, api, baseURL, contextOptions }, use) => {
    const clientUrl = baseURL || process.env.E2E_CLIENT_URL || "http://localhost:4178";
    const apiUrl = process.env.E2E_API_URL || "http://localhost:8088";
    const allowedOrigins = [clientUrl, apiUrl];

    // 1. Create employer
    const employerUser = await api.createUser({ role: "recruiter", verified: true });
    const employerContext = await browser.newContext({
      ...contextOptions,
      locale: "en-IN",
      timezoneId: "Asia/Kolkata",
    });
    const employerPage = await employerContext.newPage();
    await configureAuthedPage(employerContext, employerPage, employerUser, allowedOrigins, clientUrl);

    // 2. Create seeker
    const seekerUser = await api.createUser({ role: "seeker", verified: true });
    await api.setupSeekerProfile(seekerUser.token, {
      headline: "Qualified Store Manager",
      skills: ["Billing", "Inventory", "POS"],
      experienceYears: 3,
      expectedPayMin: 25000,
      immediateJoiner: true,
    });
    const seekerContext = await browser.newContext({
      ...contextOptions,
      locale: "en-IN",
      timezoneId: "Asia/Kolkata",
    });
    const seekerPage = await seekerContext.newPage();
    await configureAuthedPage(seekerContext, seekerPage, seekerUser, allowedOrigins, clientUrl);

    await use({
      employerContext,
      employerPage,
      employerUser,
      seekerContext,
      seekerPage,
      seekerUser,
    });

    await employerContext.close();
    await seekerContext.close();
  },

  page: async ({ page, baseURL }, use) => {
    const apiUrl = process.env.E2E_API_URL || "http://localhost:8088";
    const allowedOrigins = [baseURL || process.env.E2E_CLIENT_URL || "http://localhost:4178", apiUrl];
    await setupNetworkGuardsAndStubs(page, allowedOrigins);
    await use(page);
  },
});
