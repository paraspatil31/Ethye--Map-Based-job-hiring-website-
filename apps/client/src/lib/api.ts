const BASE = "/api";

export interface AuthUser {
  id: string;
  role: "seeker" | "recruiter";
  roles?: ("seeker" | "recruiter")[];
  activeRole?: "seeker" | "recruiter";
  fullName: string;
  email: string;
  emailVerified?: boolean;
  phone?: string;
  companyName?: string;
  location?: string;
  employerProfileComplete?: boolean;
  seekerProfile?: {
    headline?: string;
    skills?: string[];
    resumeUrl?: string;
    bio?: string;
    experienceYears?: number;
    education?: string;
    expectedPayMin?: number;
  };
  employerProfile?: {
    businessName?: string;
    contactPhone?: string;
    address?: string;
    description?: string;
    location?: {
      type: "Point";
      coordinates: [number, number];
    };
  };
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
  message?: string;
  requiresTwoFactor?: boolean;
  twoFactorToken?: string;
  usedRecoveryCode?: boolean;
}

export interface SessionInfo {
  id: string;
  familyId: string;
  platform: string;
  deviceLabel: string | null;
  ip: string | null;
  userAgent: string | null;
  lastUsedAt: string;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface SecurityEventInfo {
  id: string;
  eventType: string;
  success: boolean;
  ip: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface TwoFactorStatus {
  totpEnabled: boolean;
  recoveryCodesRemaining: number;
  hasPassword: boolean;
}

export class ApiRequestError extends Error {
  code?: string;
  retryAfterSeconds?: number;
  statusCode: number;

  constructor(message: string, statusCode: number, code?: string, retryAfterSeconds?: number) {
    super(message);
    this.name = "ApiRequestError";
    this.statusCode = statusCode;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

let inMemoryToken: string | null = null;
let isRefreshing = false;
let refreshSubscribers: ((token: string | null) => void)[] = [];

function onRefreshed(token: string | null) {
  refreshSubscribers.forEach((cb) => cb(token));
  refreshSubscribers = [];
}

function addRefreshSubscriber(cb: (token: string | null) => void) {
  refreshSubscribers.push(cb);
}

export function getToken(): string | null {
  return (
    inMemoryToken ||
    (typeof window !== "undefined" ? (window as any).__E2E_INITIAL_TOKEN__ : null)
  );
}

import { clearAppCaches } from "./pwa.js";
import { notifyNetworkFailure, notifyNetworkSuccess } from "./networkEvents.js";

export function setToken(token: string | null): void {
  inMemoryToken = token;
}

async function request<T>(path: string, init?: RequestInit, isRetry = false): Promise<T> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init?.headers,
      },
      ...init,
    });
    notifyNetworkSuccess();
  } catch (netErr) {
    notifyNetworkFailure();
    throw netErr;
  }

  // Handle 401 and attempt automatic token refresh
  if (
    res.status === 401 &&
    !isRetry &&
    !path.startsWith("/auth/login") &&
    !path.startsWith("/auth/register") &&
    !path.startsWith("/auth/refresh") &&
    !path.startsWith("/auth/forgot-password") &&
    !path.startsWith("/auth/reset-password")
  ) {
    if (!isRefreshing) {
      isRefreshing = true;
      try {
        const refreshRes = await auth.refresh();
        saveSession(refreshRes);
        onRefreshed(refreshRes.token);
        return await request<T>(path, init, true);
      } catch (refreshErr) {
        clearSession();
        onRefreshed(null);
        throw refreshErr;
      } finally {
        isRefreshing = false;
      }
    } else {
      return new Promise<T>((resolve, reject) => {
        addRefreshSubscriber((newToken) => {
          if (newToken) {
            resolve(request<T>(path, init, true));
          } else {
            reject(new ApiRequestError("Session expired", 401, "UNAUTHORIZED"));
          }
        });
      });
    }
  }

  const text = await res.text();
  let body: any;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    if (!res.ok) throw new ApiRequestError(`Request failed (${res.status})`, res.status);
    return {} as T;
  }
  if (!res.ok) {
    const errObj = body?.error;
    const code = typeof errObj === "object" ? errObj?.code : undefined;
    const retryAfterSeconds = typeof errObj === "object" ? errObj?.retryAfterSeconds : undefined;
    const msg =
      (typeof errObj === "object" ? errObj?.message : null) ??
      body?.message ??
      body?.error ??
      `Request failed (${res.status})`;
    throw new ApiRequestError(msg, res.status, code, retryAfterSeconds);
  }
  return body as T;
}

export const auth = {
  register: (payload: {
    role?: "seeker" | "recruiter" | "employer";
    fullName: string;
    email: string;
    password: string;
    location: string;
    companyName?: string;
    phone?: string;
    turnstileToken?: string;
  }) =>
    request<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string; turnstileToken?: string; role?: "seeker" | "recruiter" }) =>
    request<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  googleAuth: (payload: {
    credential?: string;
    email?: string;
    fullName?: string;
    googleId?: string;
    role?: "seeker" | "recruiter" | "employer";
    location?: string;
    companyName?: string;
  }) =>
    request<AuthResponse>("/auth/google", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  verifyEmail: (token: string) =>
    request<{ success: boolean; message: string }>("/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token }),
    }),

  resendVerification: (email: string) =>
    request<{ message: string }>("/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),

  forgotPassword: (email: string, turnstileToken?: string) =>
    request<{ message: string }>("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email, turnstileToken }),
    }),

  resetPassword: (payload: { token: string; newPassword: string }) =>
    request<{ success: boolean; message: string }>("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getMe: () =>
    request<{
      user: AuthUser;
      activeRole: "seeker" | "recruiter";
      roles: ("seeker" | "recruiter")[];
      postingRequirements?: {
        emailVerified: boolean;
        employerProfileComplete: boolean;
        missingFields: string[];
      };
    }>("/me"),

  switchRole: (role: "seeker" | "recruiter" | "employer") =>
    request<{
      success: boolean;
      user: AuthUser;
      activeRole: "seeker" | "recruiter";
    }>("/me/switch-role", {
      method: "POST",
      body: JSON.stringify({ role }),
    }),

  addRole: (role: "seeker" | "recruiter" | "employer", switchTo = true) =>
    request<{
      success: boolean;
      user: AuthUser;
      postingRequirements?: {
        emailVerified: boolean;
        employerProfileComplete: boolean;
        missingFields: string[];
      };
    }>("/me/add-role", {
      method: "POST",
      body: JSON.stringify({ role, switchTo }),
    }),

  updateProfile: (
    role: "seeker" | "employer" | "recruiter",
    profile: Record<string, unknown>
  ) =>
    request<{
      success: boolean;
      user: AuthUser;
      completeness?: {
        complete: boolean;
        missingFields: string[];
      };
    }>(`/me/profile/${role === "employer" ? "recruiter" : role}`, {
      method: "PATCH",
      body: JSON.stringify(profile),
    }),

  refresh: () =>
    request<AuthResponse>("/auth/refresh", {
      method: "POST",
    }),

  logout: () =>
    request<{ success: boolean; message: string }>("/auth/logout", {
      method: "POST",
    }).finally(() => {
      clearSession();
    }),

  logoutAll: () =>
    request<{ success: boolean; message: string }>("/auth/logout-all", {
      method: "POST",
    }).finally(() => {
      clearSession();
    }),

  getSessions: () =>
    request<{ sessions: SessionInfo[] }>("/auth/sessions"),

  revokeSession: (id: string) =>
    request<{ success: boolean; message: string }>(`/auth/sessions/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  changePassword: (payload: { currentPassword?: string; newPassword: string }) =>
    request<{ success: boolean; message: string; token: string }>("/auth/change-password", {
      method: "POST",
      body: JSON.stringify(payload),
    }).then((res) => {
      if (res.token) setToken(res.token);
      return res;
    }),

  getActivity: (limit = 25) =>
    request<{ events: SecurityEventInfo[] }>(`/auth/activity?limit=${limit}`),

  getTwoFactorStatus: () =>
    request<TwoFactorStatus>("/auth/2fa/status"),

  setupTwoFactor: () =>
    request<{ secret: string; otpauthUrl: string; qrCodeDataUrl: string }>("/auth/2fa/setup", {
      method: "POST",
    }),

  verifyTwoFactorSetup: (code: string) =>
    request<{ success: boolean; totpEnabled: boolean; recoveryCodes: string[] }>("/auth/2fa/verify-setup", {
      method: "POST",
      body: JSON.stringify({ code }),
    }),

  disableTwoFactor: (payload: { password?: string; code?: string }) =>
    request<{ success: boolean; totpEnabled: boolean }>("/auth/2fa/disable", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  regenerateRecoveryCodes: (code: string) =>
    request<{ success: boolean; recoveryCodes: string[] }>("/auth/2fa/recovery-codes", {
      method: "POST",
      body: JSON.stringify({ code }),
    }),

  verifyTwoFactorLogin: (payload: { twoFactorToken: string; code: string }) =>
    request<AuthResponse>("/auth/2fa/verify-login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

export function saveSession(data: AuthResponse) {
  setToken(data.token);
  // Security Hardening (AUTH-003): Token is held in memory, NEVER stored in localStorage
  localStorage.removeItem("jn_token");
  localStorage.setItem("jn_user", JSON.stringify(data.user));
}

export function clearSession() {
  setToken(null);
  localStorage.removeItem("jn_token");
  localStorage.removeItem("jn_user");
  void clearAppCaches();
}

export function getUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem("jn_user");
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export async function bootstrapSession(): Promise<AuthUser | null> {
  try {
    const res = await auth.refresh();
    saveSession(res);
    return res.user;
  } catch {
    if (typeof window === "undefined" || !(window as any).__E2E_INITIAL_TOKEN__) {
      clearSession();
    }
    return null;
  }
}
