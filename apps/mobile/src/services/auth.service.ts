import { StorageService } from "./storage";
import {
  apiClient,
  setAccessToken,
  getAccessToken,
  refreshAccessTokenSingleFlight,
  ApiError,
} from "./api";

export interface MobileUser {
  id: string;
  email: string;
  fullName: string;
  role: "seeker" | "recruiter";
  phone?: string;
  location?: string;
  company?: string;
  emailVerified?: boolean;
  avatarUrl?: string;
}

export interface AuthResponse {
  user: MobileUser;
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
}

export interface RegisterPayload {
  email: string;
  password: string;
  fullName: string;
  role?: "seeker" | "recruiter";
  phone?: string;
  location?: string;
  deviceLabel?: string;
}

export interface GoogleAuthPayload {
  email: string;
  fullName: string;
  googleId: string;
  avatarUrl?: string;
  role?: "seeker" | "recruiter";
  deviceLabel?: string;
}

export const AuthService = {
  /**
   * Log in with email and password, storing refresh token securely and access token in memory.
   */
  async login(
    email: string,
    password: string,
    deviceLabel = "Android Device"
  ): Promise<MobileUser> {
    const res = await apiClient<AuthResponse>("/auth/mobile/login", {
      method: "POST",
      skipAuth: true,
      body: JSON.stringify({ email, password, deviceLabel }),
    });

    const { user, accessToken, refreshToken } = res.data;
    setAccessToken(accessToken);
    await StorageService.saveRefreshToken(refreshToken);
    await StorageService.saveActiveRole(user.role);

    return user;
  },

  /**
   * Register a new seeker or recruiter account.
   */
  async register(payload: RegisterPayload): Promise<MobileUser> {
    const res = await apiClient<AuthResponse>("/auth/mobile/register", {
      method: "POST",
      skipAuth: true,
      body: JSON.stringify({
        ...payload,
        deviceLabel: payload.deviceLabel || "Android Device",
      }),
    });

    const { user, accessToken, refreshToken } = res.data;
    setAccessToken(accessToken);
    await StorageService.saveRefreshToken(refreshToken);
    await StorageService.saveActiveRole(user.role);

    return user;
  },

  /**
   * Sign in or register via Google.
   */
  async googleLogin(payload: GoogleAuthPayload): Promise<MobileUser> {
    const res = await apiClient<AuthResponse>("/auth/mobile/google", {
      method: "POST",
      skipAuth: true,
      body: JSON.stringify({
        ...payload,
        deviceLabel: payload.deviceLabel || "Android Device",
      }),
    });

    const { user, accessToken, refreshToken } = res.data;
    setAccessToken(accessToken);
    await StorageService.saveRefreshToken(refreshToken);
    await StorageService.saveActiveRole(user.role);

    return user;
  },

  /**
   * Attempt to restore the authenticated session on cold app launch.
   */
  async restoreSession(): Promise<MobileUser | null> {
    const storedRefreshToken = await StorageService.getRefreshToken();
    if (!storedRefreshToken) {
      return null;
    }

    try {
      const newToken = await refreshAccessTokenSingleFlight();
      if (!newToken) {
        return null;
      }

      // Fetch the authenticated user profile using the new access token
      const profileRes = await apiClient<{ user: MobileUser }>("/me");
      return profileRes.data.user;
    } catch {
      await StorageService.clearRefreshToken();
      setAccessToken(null);
      return null;
    }
  },

  /**
   * Log out from this device, revoking the active refresh token.
   */
  async logout(): Promise<void> {
    try {
      const storedRefreshToken = await StorageService.getRefreshToken();
      if (storedRefreshToken) {
        await apiClient("/auth/mobile/logout", {
          method: "POST",
          skipAuth: true,
          body: JSON.stringify({ refreshToken: storedRefreshToken }),
        });
      }
    } catch {
      // Ignore network errors on logout
    } finally {
      await StorageService.clearRefreshToken();
      setAccessToken(null);
    }
  },

  /**
   * Log out from all devices, revoking all active refresh tokens for this user.
   */
  async logoutAll(): Promise<void> {
    try {
      await apiClient("/auth/mobile/logout-all", {
        method: "POST",
      });
    } catch {
      // Ignore network errors
    } finally {
      await StorageService.clearRefreshToken();
      setAccessToken(null);
    }
  },

  /**
   * Get the current user profile from the server.
   */
  async getCurrentUser(): Promise<MobileUser> {
    const res = await apiClient<{ user: MobileUser }>("/me");
    return res.data.user;
  },
};
