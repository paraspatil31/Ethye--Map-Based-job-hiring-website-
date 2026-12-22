declare const process: any;

const REFRESH_TOKEN_KEY = "jobnearby_refresh_token";
const ACTIVE_ROLE_KEY = "jobnearby_active_role";
const USER_LOCALE_KEY = "jobnearby_user_locale";

// In-memory fallback for non-native test environments (e.g. node:test or web SSR)
const memoryStore = new Map<string, string>();

let secureStoreModule: typeof import("expo-secure-store") | null | undefined = undefined;

async function getSecureStore(): Promise<typeof import("expo-secure-store") | null> {
  if (secureStoreModule !== undefined) return secureStoreModule;

  // In headless Node test environments, return null to use memory store
  if (typeof process !== "undefined" && process.versions?.node && !process.env["EXPO_RUNTIME"]) {
    secureStoreModule = null;
    return null;
  }

  try {
    secureStoreModule = await import("expo-secure-store");
    return secureStoreModule;
  } catch {
    secureStoreModule = null;
    return null;
  }
}

export const StorageService = {
  async setSecureItem(key: string, value: string): Promise<void> {
    try {
      const secureStore = await getSecureStore();
      if (secureStore && typeof secureStore.setItemAsync === "function") {
        await secureStore.setItemAsync(key, value, {
          keychainAccessible: secureStore.AFTER_FIRST_UNLOCK,
        });
        return;
      }
    } catch {
      // Fallback to memoryStore
    }
    memoryStore.set(key, value);
  },

  async getSecureItem(key: string): Promise<string | null> {
    try {
      const secureStore = await getSecureStore();
      if (secureStore && typeof secureStore.getItemAsync === "function") {
        return await secureStore.getItemAsync(key);
      }
    } catch {
      // Fallback to memoryStore
    }
    return memoryStore.get(key) ?? null;
  },

  async deleteSecureItem(key: string): Promise<void> {
    try {
      const secureStore = await getSecureStore();
      if (secureStore && typeof secureStore.deleteItemAsync === "function") {
        await secureStore.deleteItemAsync(key);
        return;
      }
    } catch {
      // Fallback
    }
    memoryStore.delete(key);
  },

  // Specialized Auth Token Methods
  async saveRefreshToken(token: string): Promise<void> {
    await this.setSecureItem(REFRESH_TOKEN_KEY, token);
  },

  async getRefreshToken(): Promise<string | null> {
    return await this.getSecureItem(REFRESH_TOKEN_KEY);
  },

  async clearRefreshToken(): Promise<void> {
    await this.deleteSecureItem(REFRESH_TOKEN_KEY);
  },

  // Active Role Persistence
  async saveActiveRole(role: "seeker" | "recruiter"): Promise<void> {
    await this.setSecureItem(ACTIVE_ROLE_KEY, role);
  },

  async getActiveRole(): Promise<"seeker" | "recruiter" | null> {
    const role = await this.getSecureItem(ACTIVE_ROLE_KEY);
    return role === "seeker" || role === "recruiter" ? role : null;
  },

  // Reset for tests
  _resetMemoryStore(): void {
    memoryStore.clear();
  },
};
