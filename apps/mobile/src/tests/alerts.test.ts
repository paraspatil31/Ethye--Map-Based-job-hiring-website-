import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { StorageService } from "../services/storage.js";
import { DeviceService } from "../services/device.service.js";
import { AlertsService } from "../services/alerts.service.js";
import { setAccessToken } from "../services/api.js";

describe("MOB-009: Job Alerts & FCM Push Notification Tests", () => {
  beforeEach(() => {
    StorageService._resetMemoryStore();
    setAccessToken("test_auth_token_seeker");
  });

  /* ─────────────────────────────────────────────────────────────
   * 1. Device Token & Push Notification Management
   * ───────────────────────────────────────────────────────────── */
  describe("1. DeviceService Push Token Lifecycle", () => {
    it("stores and retrieves push token locally", async () => {
      await DeviceService.saveDeviceToken("fcm_token_sample_12345");
      const token = await DeviceService.getStoredDeviceToken();
      assert.equal(token, "fcm_token_sample_12345");
    });

    it("registers push token with backend /api/me/devices", async () => {
      let registeredBody: any = null;
      let endpointUrl = "";

      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any, options: any) => {
        if (String(url).includes("/me/devices")) {
          endpointUrl = String(url);
          registeredBody = JSON.parse(options.body);
          return new Response(
            JSON.stringify({
              success: true,
              device: {
                id: "dev_987",
                token: registeredBody.token,
                platform: registeredBody.platform,
              },
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            }
          );
        }
        return originalFetch(url, options);
      };

      try {
        const success = await DeviceService.registerPushToken("fcm_test_token_live", {
          platform: "android",
          appVersion: "1.0.0",
          locale: "en",
        });

        assert.equal(success, true);
        assert.ok(endpointUrl.includes("/me/devices"));
        assert.equal(registeredBody.token, "fcm_test_token_live");
        assert.equal(registeredBody.platform, "android");
        assert.equal(registeredBody.appVersion, "1.0.0");

        const cached = await DeviceService.getStoredDeviceToken();
        assert.equal(cached, "fcm_test_token_live");
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it("unregisters push token on logout", async () => {
      await DeviceService.saveDeviceToken("fcm_token_to_purge");
      let deleteCalled = false;

      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any, options: any) => {
        if (String(url).includes("/me/devices/fcm_token_to_purge")) {
          deleteCalled = true;
          assert.equal(options.method, "DELETE");
          return new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return originalFetch(url, options);
      };

      try {
        const success = await DeviceService.unregisterDeviceToken();
        assert.equal(success, true);
        assert.equal(deleteCalled, true);
        const cached = await DeviceService.getStoredDeviceToken();
        assert.equal(cached, null);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 2. Job Alerts CRUD
   * ───────────────────────────────────────────────────────────── */
  describe("2. AlertsService Job Alerts CRUD", () => {
    it("fetches job alerts list for authenticated user", async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any) => {
        if (String(url).includes("/me/job-alerts")) {
          return new Response(
            JSON.stringify({
              alerts: [
                {
                  id: "alert_001",
                  title: "Retail in Kothrud, Pune",
                  locationName: "Kothrud, Pune",
                  radiusKm: 10,
                  categories: ["Retail & Shop Assistant"],
                  isEnabled: true,
                },
              ],
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            }
          );
        }
        throw new Error(`Unexpected fetch: ${url}`);
      };

      try {
        const alerts = await AlertsService.getJobAlerts();
        assert.equal(alerts.length, 1);
        assert.equal(alerts[0].title, "Retail in Kothrud, Pune");
        assert.equal(alerts[0].radiusKm, 10);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it("creates a new job alert", async () => {
      let createdPayload: any = null;

      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any, options: any) => {
        if (String(url).includes("/me/job-alerts") && options.method === "POST") {
          createdPayload = JSON.parse(options.body);
          return new Response(
            JSON.stringify({
              id: "alert_created_99",
              title: "Delivery Driver in Hinjawadi, Pune",
              locationName: createdPayload.locationName,
              radiusKm: createdPayload.radiusKm,
              categories: createdPayload.categories,
              isEnabled: true,
              createdAt: new Date().toISOString(),
            }),
            {
              status: 201,
              headers: { "Content-Type": "application/json" },
            }
          );
        }
        return originalFetch(url, options);
      };

      try {
        const alert = await AlertsService.createJobAlert({
          locationName: "Hinjawadi, Pune",
          coords: { lat: 18.5913, lng: 73.7389 },
          radiusKm: 5,
          categories: ["Delivery Driver"],
          minSalaryMonthly: 20000,
        });

        assert.equal(alert.id, "alert_created_99");
        assert.equal(createdPayload.locationName, "Hinjawadi, Pune");
        assert.equal(createdPayload.radiusKm, 5);
        assert.deepEqual(createdPayload.categories, ["Delivery Driver"]);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it("toggles and updates an existing job alert", async () => {
      let patchPayload: any = null;

      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any, options: any) => {
        if (String(url).includes("/me/job-alerts/alert_001") && options.method === "PATCH") {
          patchPayload = JSON.parse(options.body);
          return new Response(
            JSON.stringify({
              id: "alert_001",
              isEnabled: patchPayload.isEnabled,
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            }
          );
        }
        return originalFetch(url, options);
      };

      try {
        const updated = await AlertsService.updateJobAlert("alert_001", {
          isEnabled: false,
        });
        assert.equal(updated.isEnabled, false);
        assert.equal(patchPayload.isEnabled, false);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it("deletes a job alert", async () => {
      let deleteCalled = false;

      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any, options: any) => {
        if (String(url).includes("/me/job-alerts/alert_001") && options.method === "DELETE") {
          deleteCalled = true;
          return new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return originalFetch(url, options);
      };

      try {
        const success = await AlertsService.deleteJobAlert("alert_001");
        assert.equal(success, true);
        assert.equal(deleteCalled, true);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 3. Notifications Inbox
   * ───────────────────────────────────────────────────────────── */
  describe("3. AlertsService Notifications Inbox", () => {
    it("fetches notifications inbox", async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any) => {
        if (String(url).includes("/notifications")) {
          return new Response(
            JSON.stringify({
              notifications: [
                {
                  id: "notif_1",
                  title: "New Job Alert: Warehouse Staff",
                  message: "A new job was posted 2 km from your saved location.",
                  read: false,
                  createdAt: new Date().toISOString(),
                },
              ],
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            }
          );
        }
        throw new Error(`Unexpected fetch: ${url}`);
      };

      try {
        const list = await AlertsService.getNotifications();
        assert.equal(list.length, 1);
        assert.equal(list[0].id, "notif_1");
        assert.equal(list[0].read, false);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it("marks single notification as read", async () => {
      let patchUrl = "";
      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any, options: any) => {
        if (String(url).includes("/notifications/notif_1/read")) {
          patchUrl = String(url);
          assert.equal(options.method, "PATCH");
          return new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return originalFetch(url, options);
      };

      try {
        const success = await AlertsService.markNotificationRead("notif_1");
        assert.equal(success, true);
        assert.ok(patchUrl.includes("/notifications/notif_1/read"));
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it("marks all notifications as read", async () => {
      let postCalled = false;
      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any, options: any) => {
        if (String(url).includes("/notifications/read-all")) {
          postCalled = true;
          assert.equal(options.method, "POST");
          return new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return originalFetch(url, options);
      };

      try {
        const success = await AlertsService.markAllNotificationsRead();
        assert.equal(success, true);
        assert.equal(postCalled, true);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });
});
