import { defineConfig, devices } from "@playwright/test";
import path from "path";

const CLIENT_PORT = Number(process.env.E2E_CLIENT_PORT || "4178");
const API_PORT = Number(process.env.E2E_API_PORT || "8088");

const CLIENT_URL = process.env.E2E_CLIENT_URL || `http://localhost:${CLIENT_PORT}`;
const API_URL = process.env.E2E_API_URL || `http://localhost:${API_PORT}`;

process.env.E2E_CLIENT_PORT = String(CLIENT_PORT);
process.env.E2E_API_PORT = String(API_PORT);
process.env.E2E_CLIENT_URL = CLIENT_URL;
process.env.E2E_API_URL = API_URL;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "artifacts/playwright-report" }],
  ],

  globalSetup: path.resolve("./tests/e2e/global-setup.ts"),
  globalTeardown: path.resolve("./tests/e2e/global-teardown.ts"),

  use: {
    baseURL: CLIENT_URL,
    locale: "en-IN",
    timezoneId: "Asia/Kolkata",
    serviceWorkers: "block",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },

  projects: [
    {
      name: "desktop",
      testIgnore: /.*pwa\.spec\.ts/,
      use: {
        viewport: { width: 1280, height: 720 },
      },
    },
    {
      name: "mobile",
      testIgnore: /.*pwa\.spec\.ts/,
      use: {
        viewport: { width: 360, height: 800 },
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: "pwa",
      testMatch: /.*pwa\.spec\.ts/,
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        serviceWorkers: "allow",
      },
    },
  ],

  webServer: [
    {
      command: "node apps/server/dist/index.mjs",
      url: `${API_URL}/api/healthz`,
      reuseExistingServer: false,
      timeout: 60000,
      env: {
        PORT: String(API_PORT),
        CLIENT_URL,
        NODE_ENV: "development",
        E2E_MODE: "true",
        ABUSE_PROTECTION_MODE: "enforce",
        RATE_LIMITS_DISABLED: "false",
        RATE_LIMITS_ENABLED: "false", // limits raised for fixtures, auth-abuse test tests real
        RATE_LIMIT_REGISTER_IP_MAX: "1000",
        RATE_LIMIT_LOGIN_IP_MAX: "1000",
        RATE_LIMIT_REGISTER_EMAIL_MAX: "100",
        MONGODB_URI: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/jobnearby_e2e",
      },
    },
    {
      command: `pnpm --filter @workspace/client serve --port ${CLIENT_PORT}`,
      url: CLIENT_URL,
      reuseExistingServer: false,
      timeout: 60000,
      env: {
        PORT: String(CLIENT_PORT),
        VITE_API_URL: API_URL,
      },
    },
  ],
});
