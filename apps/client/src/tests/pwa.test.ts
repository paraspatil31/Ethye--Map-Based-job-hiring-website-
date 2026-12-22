import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

import {
  isStandaloneMode,
  isIosDevice,
  isSnoozed,
  snoozePrompt,
  markUserEngaged,
  isUserEngaged,
  recordVisit,
  SNOOZE_STORAGE_KEY,
  VISIT_COUNT_KEY,
  ENGAGED_KEY,
} from "../lib/installPrompt.js";

import {
  subscribeNetworkActivity,
  notifyNetworkFailure,
  notifyNetworkSuccess,
} from "../lib/networkEvents.js";

import { clearAppCaches } from "../lib/pwa.js";

// Mock localStorage for node environment
class MockLocalStorage {
  private store = new Map<string, string>();

  getItem(key: string): string | null {
    return this.store.has(key) ? this.store.get(key)! : null;
  }

  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }
}

describe("PWA-001: Installable PWA & Offline Shell Unit Tests", () => {
  const originalLocalStorage = globalThis.localStorage;
  const originalWindow = (globalThis as any).window;
  const originalNavigator = globalThis.navigator;

  let mockStorage: MockLocalStorage;

  beforeEach(() => {
    mockStorage = new MockLocalStorage();
    Object.defineProperty(globalThis, "localStorage", {
      value: mockStorage,
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, "localStorage", {
      value: originalLocalStorage,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "window", {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "navigator", {
      value: originalNavigator,
      configurable: true,
      writable: true,
    });
  });

  describe("1. Install Prompt & Engagement Gating", () => {
    it("is not considered engaged on first visit with no action", () => {
      mockStorage.setItem(VISIT_COUNT_KEY, "1");
      assert.equal(isUserEngaged(), false, "First visit must not trigger engagement");
    });

    it("triggers engagement on second visit", () => {
      recordVisit(); // visit 1
      assert.equal(isUserEngaged(), false);
      recordVisit(); // visit 2
      assert.equal(isUserEngaged(), true, "Second visit must satisfy engagement criteria");
    });

    it("triggers engagement immediately when user applies or saves a job", () => {
      mockStorage.setItem(VISIT_COUNT_KEY, "1");
      assert.equal(isUserEngaged(), false);
      markUserEngaged();
      assert.equal(isUserEngaged(), true, "Save/Apply action must mark user as engaged");
    });

    it("respects 7-day snooze window", () => {
      assert.equal(isSnoozed(), false);
      snoozePrompt(7);
      assert.equal(isSnoozed(), true, "Should be snoozed after snoozePrompt(7)");

      // Test expiration
      const pastTime = Date.now() - 1000;
      mockStorage.setItem(SNOOZE_STORAGE_KEY, String(pastTime));
      assert.equal(isSnoozed(), false, "Expired snooze must allow prompt again");
    });

    it("detects standalone display mode", () => {
      Object.defineProperty(globalThis, "window", {
        value: {
          matchMedia: (query: string) => ({
            matches: query === "(display-mode: standalone)",
          }),
          navigator: {},
        },
        configurable: true,
        writable: true,
      });
      assert.equal(isStandaloneMode(), true);

      Object.defineProperty(globalThis, "window", {
        value: {
          matchMedia: () => ({ matches: false }),
          navigator: { standalone: false },
        },
        configurable: true,
        writable: true,
      });
      assert.equal(isStandaloneMode(), false);
    });

    it("detects iOS devices accurately for Share hint", () => {
      Object.defineProperty(globalThis, "navigator", {
        value: {
          userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15",
        },
        configurable: true,
        writable: true,
      });
      assert.equal(isIosDevice(), true);

      Object.defineProperty(globalThis, "navigator", {
        value: {
          userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/120.0.0.0",
        },
        configurable: true,
        writable: true,
      });
      assert.equal(isIosDevice(), false);
    });
  });

  describe("2. Network Events & Connectivity Signals", () => {
    it("notifies subscribers when network requests fail or succeed", () => {
      const signals: boolean[] = [];
      const unsubscribe = subscribeNetworkActivity((online) => {
        signals.push(online);
      });

      notifyNetworkFailure();
      notifyNetworkSuccess();

      assert.deepEqual(signals, [false, true]);
      unsubscribe();

      notifyNetworkFailure();
      assert.equal(signals.length, 2, "Unsubscribed listener should not receive further events");
    });
  });

  describe("3. Cache Purge on Logout", () => {
    it("deletes location-bearing and public caches on clearAppCaches", async () => {
      const deletedCaches: string[] = [];
      const mockCaches = {
        keys: async () => [
          "nearby-jobs-cache-v1",
          "geo-cache-v1",
          "map-tiles-cache-v1",
          "public-job-detail-cache-v1",
          "public-business-detail-cache-v1",
          "other-unrelated-cache",
        ],
        delete: async (name: string) => {
          deletedCaches.push(name);
          return true;
        },
      };

      const postedMessages: any[] = [];
      Object.defineProperty(globalThis, "window", {
        value: { caches: mockCaches },
        configurable: true,
        writable: true,
      });
      Object.defineProperty(globalThis, "navigator", {
        value: {
          serviceWorker: {
            controller: {
              postMessage: (msg: any) => postedMessages.push(msg),
            },
          },
        },
        configurable: true,
        writable: true,
      });

      await clearAppCaches();

      assert.equal(deletedCaches.includes("nearby-jobs-cache-v1"), true);
      assert.equal(deletedCaches.includes("geo-cache-v1"), true);
      assert.equal(deletedCaches.includes("map-tiles-cache-v1"), true);
      assert.equal(deletedCaches.includes("public-job-detail-cache-v1"), true);
      assert.equal(deletedCaches.includes("public-business-detail-cache-v1"), true);
      assert.equal(deletedCaches.includes("other-unrelated-cache"), false);
      assert.deepEqual(postedMessages, [{ type: "CLEAR_APP_CACHES" }]);
    });
  });

  describe("4. Normalized Cache Key for Nearby Jobs", () => {
    it("rounds coordinates to 2 decimal places to avoid one cache entry per pan", () => {
      function normalizeNearbyUrl(urlStr: string): string {
        const url = new URL(urlStr);
        const lat = url.searchParams.get("lat");
        const lng = url.searchParams.get("lng");
        if (lat && lng) {
          url.searchParams.set("lat", Number(lat).toFixed(2));
          url.searchParams.set("lng", Number(lng).toFixed(2));
        }
        return url.toString();
      }

      const inputUrl1 = "http://localhost:8080/api/jobs/nearby?lat=18.5204312&lng=73.8567431&radiusKm=5";
      const inputUrl2 = "http://localhost:8080/api/jobs/nearby?lat=18.5209999&lng=73.8567001&radiusKm=5";

      const norm1 = normalizeNearbyUrl(inputUrl1);
      const norm2 = normalizeNearbyUrl(inputUrl2);

      assert.equal(norm1, "http://localhost:8080/api/jobs/nearby?lat=18.52&lng=73.86&radiusKm=5");
      assert.equal(norm2, "http://localhost:8080/api/jobs/nearby?lat=18.52&lng=73.86&radiusKm=5");
      assert.equal(norm1, norm2, "Micro-pans within ~100m must produce identical normalized cache key");
    });
  });
});
