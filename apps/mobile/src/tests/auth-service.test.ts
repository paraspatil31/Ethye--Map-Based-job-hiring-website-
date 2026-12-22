import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { StorageService } from "../services/storage.js";
import {
  setApiBaseUrl,
  setAccessToken,
  getAccessToken,
  refreshAccessTokenSingleFlight,
  onAuthExpired,
  apiClient,
} from "../services/api.js";
import { AuthService } from "../services/auth.service.js";

describe("MOB-005: Auth & Secure Session Unit Tests", () => {
  beforeEach(() => {
    StorageService._resetMemoryStore();
    setAccessToken(null);
  });

  /* ─────────────────────────────────────────────────────────────
   * 1. StorageService Secure Storage
   * ───────────────────────────────────────────────────────────── */
  describe("1. StorageService Refresh Token Management", () => {
    it("persists and retrieves the refresh token", async () => {
      await StorageService.saveRefreshToken("rt_sample_test_token_123");
      const retrieved = await StorageService.getRefreshToken();
      assert.equal(retrieved, "rt_sample_test_token_123");
    });

    it("clears the refresh token", async () => {
      await StorageService.saveRefreshToken("rt_to_be_cleared");
      await StorageService.clearRefreshToken();
      const retrieved = await StorageService.getRefreshToken();
      assert.equal(retrieved, null);
    });

    it("persists active role", async () => {
      await StorageService.saveActiveRole("recruiter");
      const role = await StorageService.getActiveRole();
      assert.equal(role, "recruiter");
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 2. Single-Flight Refresh Mutex Lock
   * ───────────────────────────────────────────────────────────── */
  describe("2. Single-Flight Refresh Concurrency", () => {
    it("coalesces concurrent refresh calls into exactly 1 network request", async () => {
      let networkCallsCount = 0;
      await StorageService.saveRefreshToken("rt_valid_concurrency_token");

      // Mock global fetch for this test
      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any, options: any) => {
        if (String(url).includes("/auth/mobile/refresh")) {
          networkCallsCount++;
          // Simulate network latency
          await new Promise((resolve) => setTimeout(resolve, 50));
          return new Response(
            JSON.stringify({
              accessToken: "new_rotated_access_token_999",
              refreshToken: "new_rotated_refresh_token_888",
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
        // Trigger 5 concurrent refresh attempts simultaneously
        const promises = [
          refreshAccessTokenSingleFlight(),
          refreshAccessTokenSingleFlight(),
          refreshAccessTokenSingleFlight(),
          refreshAccessTokenSingleFlight(),
          refreshAccessTokenSingleFlight(),
        ];

        const results = await Promise.all(promises);

        // All 5 calls should resolve to the exact same new access token
        for (const token of results) {
          assert.equal(token, "new_rotated_access_token_999");
        }

        // Must have called the network exactly 1 time
        assert.equal(networkCallsCount, 1, "Expected exactly 1 network call across 5 concurrent requests");

        // The in-memory access token and storage refresh token must be updated
        assert.equal(getAccessToken(), "new_rotated_access_token_999");
        const storedRt = await StorageService.getRefreshToken();
        assert.equal(storedRt, "new_rotated_refresh_token_888");
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it("triggers onAuthExpired and clears tokens when refresh is rejected with 401", async () => {
      let expiredNotified = false;
      const unsubscribe = onAuthExpired(() => {
        expiredNotified = true;
      });

      await StorageService.saveRefreshToken("rt_invalid_token");
      setAccessToken("stale_access_token");

      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any, options: any) => {
        if (String(url).includes("/auth/mobile/refresh")) {
          return new Response(
            JSON.stringify({
              message: "Invalid refresh token",
              code: "UNAUTHORIZED",
            }),
            {
              status: 401,
              headers: { "Content-Type": "application/json" },
            }
          );
        }
        return originalFetch(url, options);
      };

      try {
        const result = await refreshAccessTokenSingleFlight();
        assert.equal(result, null);
        assert.equal(expiredNotified, true, "onAuthExpired callback must be invoked");
        assert.equal(getAccessToken(), null, "Access token must be cleared");
        const storedRt = await StorageService.getRefreshToken();
        assert.equal(storedRt, null, "Refresh token must be cleared from storage");
      } finally {
        unsubscribe();
        globalThis.fetch = originalFetch;
      }
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 3. AuthService High-Level Lifecycle
   * ───────────────────────────────────────────────────────────── */
  describe("3. AuthService Login & Logout Flow", () => {
    it("saves tokens and active role on login", async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any) => {
        if (String(url).includes("/auth/mobile/login")) {
          return new Response(
            JSON.stringify({
              user: {
                id: "user_123",
                email: "test.seeker@example.com",
                fullName: "Kavita Deshmukh",
                role: "seeker",
              },
              accessToken: "at_login_test_123",
              refreshToken: "rt_login_test_456",
              expiresAt: new Date(Date.now() + 900000).toISOString(),
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            }
          );
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
      };

      try {
        const user = await AuthService.login("test.seeker@example.com", "Password123!");
        assert.equal(user.email, "test.seeker@example.com");
        assert.equal(user.role, "seeker");

        assert.equal(getAccessToken(), "at_login_test_123");
        const storedRt = await StorageService.getRefreshToken();
        assert.equal(storedRt, "rt_login_test_456");
        const storedRole = await StorageService.getActiveRole();
        assert.equal(storedRole, "seeker");
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it("clears storage and memory tokens on logout", async () => {
      setAccessToken("sample_active_token");
      await StorageService.saveRefreshToken("sample_refresh_token");

      const originalFetch = globalThis.fetch;
      globalThis.fetch = async () => {
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      };

      try {
        await AuthService.logout();
        assert.equal(getAccessToken(), null);
        const storedRt = await StorageService.getRefreshToken();
        assert.equal(storedRt, null);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });
});
