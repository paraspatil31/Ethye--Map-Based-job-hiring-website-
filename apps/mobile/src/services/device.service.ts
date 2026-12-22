import { apiClient } from "./api";
import { StorageService } from "./storage";

const getPlatformOS = (): "android" | "ios" => {
  const g = globalThis as any;
  if (typeof g.process !== "undefined" && g.process.versions?.node) {
    return "android";
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const rn = require("react-native");
    return rn.Platform?.OS === "ios" ? "ios" : "android";
  } catch {
    return "android";
  }
};

const DEVICE_TOKEN_KEY = "jobnearby_device_token";

export interface DeviceInfo {
  id?: string;
  token: string;
  platform: "android" | "ios";
  appVersion?: string;
  locale?: string;
}

export const DeviceService = {
  /**
   * Get cached device push token from local storage.
   */
  async getStoredDeviceToken(): Promise<string | null> {
    return StorageService.getSecureItem(DEVICE_TOKEN_KEY);
  },

  /**
   * Store device token locally.
   */
  async saveDeviceToken(token: string): Promise<void> {
    await StorageService.setSecureItem(DEVICE_TOKEN_KEY, token);
  },

  /**
   * Register push notification token with the backend.
   * Safe to call multiple times (backend upserts by token).
   */
  async registerPushToken(
    token: string,
    options: {
      platform?: "android" | "ios";
      appVersion?: string;
      locale?: string;
    } = {}
  ): Promise<boolean> {
    if (!token || !token.trim()) return false;

    const currentPlatform = options.platform || getPlatformOS();
    const appVersion = options.appVersion || "1.0.0";
    const locale = options.locale || "en";

    try {
      await apiClient("/me/devices", {
        method: "POST",
        body: JSON.stringify({
          token: token.trim(),
          platform: currentPlatform,
          appVersion,
          locale,
        }),
      });
      await this.saveDeviceToken(token.trim());
      return true;
    } catch {
      // Backend may be offline or unauthenticated; token remains cached locally
      return false;
    }
  },

  /**
   * Unregister device push token upon user sign-out.
   */
  async unregisterDeviceToken(): Promise<boolean> {
    const token = await this.getStoredDeviceToken();
    if (!token) return true;

    try {
      await apiClient(`/me/devices/${encodeURIComponent(token)}`, {
        method: "DELETE",
      });
    } catch {
      // Ignore network errors on logout
    }

    await StorageService.deleteSecureItem(DEVICE_TOKEN_KEY);
    return true;
  },
};
