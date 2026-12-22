let inMemoryAccessToken: string | null = null;
let inMemoryReauthToken: string | null = null;

export function setAccessToken(token: string | null) {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setReauthToken(token: string | null) {
  inMemoryReauthToken = token;
}

export function getReauthToken(): string | null {
  return inMemoryReauthToken;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set("Content-Type", "application/json");

  if (inMemoryAccessToken) {
    headers.set("Authorization", `Bearer ${inMemoryAccessToken}`);
  }

  if (inMemoryReauthToken) {
    headers.set("X-Admin-Reauth", inMemoryReauthToken);
  }

  const res = await fetch(`/api${endpoint}`, {
    ...options,
    headers,
    credentials: "include",
  });

  if (res.status === 401 && !endpoint.includes("/admin/auth/")) {
    // Attempt silent session refresh
    try {
      const refreshRes = await fetch("/api/admin/auth/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });
      if (refreshRes.ok) {
        const refreshData = await refreshRes.json();
        setAccessToken(refreshData.accessToken);
        headers.set("Authorization", `Bearer ${refreshData.accessToken}`);
        const retryRes = await fetch(`/api${endpoint}`, {
          ...options,
          headers,
          credentials: "include",
        });
        if (retryRes.ok) return (await retryRes.json()) as T;
      }
    } catch {
      // Refresh failed, proceed to handle error
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errorMsg =
      (typeof data?.error === "string" ? data.error : data?.error?.message) ||
      data?.message ||
      `HTTP Error ${res.status}`;
    const code = data?.code || data?.error?.code;
    throw new ApiError(res.status, errorMsg, code);
  }

  return data as T;
}

// --- Admin Auth API ---
export const authApi = {
  login: (email: string, password: string) =>
    apiRequest<{
      requiresTotp?: boolean;
      requiresTotpSetup?: boolean;
      tempToken: string;
      totpSecret?: string;
      qrUrl?: string;
    }>("/admin/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  verifyTotp: (tempToken: string, code: string) =>
    apiRequest<{
      accessToken: string;
      reauthToken?: string;
      user: any;
    }>("/admin/auth/verify-totp", {
      method: "POST",
      body: JSON.stringify({ tempToken, code }),
    }),

  reauth: (password: string, code: string) =>
    apiRequest<{ reauthToken: string }>("/admin/auth/reauth", {
      method: "POST",
      body: JSON.stringify({ password, code }),
    }),

  logout: () =>
    apiRequest<{ success: boolean }>("/admin/auth/logout", {
      method: "POST",
    }),

  getMe: () => apiRequest<{ user: any }>("/admin/auth/me"),
};

// --- Metrics API ---
export const metricsApi = {
  get: () => apiRequest<any>("/admin/metrics"),
};

// --- Reports API ---
export const reportsApi = {
  list: (params: { status?: string; reason?: string; page?: number; limit?: number }) => {
    const query = new URLSearchParams();
    if (params.status) query.set("status", params.status);
    if (params.reason) query.set("reason", params.reason);
    if (params.page) query.set("page", String(params.page));
    if (params.limit) query.set("limit", String(params.limit));
    return apiRequest<{ reports: any[]; total: number; page: number; limit: number }>(
      `/admin/reports?${query.toString()}`
    );
  },

  get: (id: string) => apiRequest<{ report: any; job: any }>(`/admin/reports/${id}`),

  claim: (id: string) =>
    apiRequest<{ success: boolean; report: any }>(`/admin/reports/${id}/claim`, {
      method: "POST",
    }),

  resolve: (id: string, action: string, reasonCode: string, note?: string) =>
    apiRequest<{ success: boolean; report: any }>(`/admin/reports/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ action, reasonCode, note }),
    }),
};

// --- Jobs API ---
export const jobsApi = {
  list: (params: { moderationStatus?: string; status?: string; page?: number; limit?: number }) => {
    const query = new URLSearchParams();
    if (params.moderationStatus) query.set("moderationStatus", params.moderationStatus);
    if (params.status) query.set("status", params.status);
    if (params.page) query.set("page", String(params.page));
    if (params.limit) query.set("limit", String(params.limit));
    return apiRequest<{ jobs: any[]; total: number; page: number; limit: number }>(
      `/admin/jobs?${query.toString()}`
    );
  },

  moderate: (id: string, action: string, reasonCode: string, note?: string) =>
    apiRequest<{ success: boolean; job: any }>(`/admin/jobs/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ action, reasonCode, note }),
    }),
};

// --- Users API ---
export const usersApi = {
  search: (query: string) =>
    apiRequest<{ users: any[] }>(`/admin/users?query=${encodeURIComponent(query)}`),

  get: (id: string) =>
    apiRequest<{ user: any; jobCount: number; reportCount: number }>(`/admin/users/${id}`),

  suspend: (id: string, reasonCode: string, note?: string, until?: string) =>
    apiRequest<{ success: boolean; user: any }>(`/admin/users/${id}/suspend`, {
      method: "POST",
      body: JSON.stringify({ reasonCode, note, until }),
    }),

  ban: (id: string, reasonCode: string, note?: string) =>
    apiRequest<{ success: boolean; steps: Record<string, boolean>; user: any }>(
      `/admin/users/${id}/ban`,
      {
        method: "POST",
        body: JSON.stringify({ reasonCode, note }),
      }
    ),

  unban: (id: string, reasonCode: string, note?: string) =>
    apiRequest<{ success: boolean; user: any }>(`/admin/users/${id}/unban`, {
      method: "POST",
      body: JSON.stringify({ reasonCode, note }),
    }),
};

// --- Audit Log API ---
export const auditApi = {
  list: (params: { targetType?: string; action?: string; page?: number; limit?: number }) => {
    const query = new URLSearchParams();
    if (params.targetType) query.set("targetType", params.targetType);
    if (params.action) query.set("action", params.action);
    if (params.page) query.set("page", String(params.page));
    if (params.limit) query.set("limit", String(params.limit));
    return apiRequest<{ logs: any[]; total: number; page: number; limit: number }>(
      `/admin/audit-log?${query.toString()}`
    );
  },
};

// --- Campaigns API (BIZ-011 Manual UPI Pilot) ---
export const campaignsApi = {
  list: (status?: string) => {
    const query = new URLSearchParams();
    if (status) query.set("status", status);
    return apiRequest<{ campaigns: any[] }>(`/admin/campaigns?${query.toString()}`);
  },
  recordPayment: (id: string, upiRef: string, notes?: string) =>
    apiRequest<{ campaign: any }>(`/admin/campaigns/${id}/record-payment`, {
      method: "POST",
      body: JSON.stringify({ upiRef, notes }),
    }),
};

// --- Offers & Businesses Moderation API (BIZ-010 / UX-014) ---
export const offersAdminApi = {
  list: (moderationStatus?: string) => {
    const query = new URLSearchParams();
    if (moderationStatus) query.set("moderationStatus", moderationStatus);
    return apiRequest<{ offers: any[] }>(`/admin/offers?${query.toString()}`);
  },
  moderate: (id: string, action: "claim" | "clear" | "remove" | "restore", reasonCode: string, note?: string) =>
    apiRequest<{ offer: any }>(`/admin/offers/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ action, reasonCode, note }),
    }),
};

export const businessesAdminApi = {
  list: (moderationStatus?: string) => {
    const query = new URLSearchParams();
    if (moderationStatus) query.set("moderationStatus", moderationStatus);
    return apiRequest<{ businesses: any[] }>(`/admin/businesses?${query.toString()}`);
  },
  moderate: (id: string, action: "suspend" | "restore", reasonCode: string, note?: string) =>
    apiRequest<{ business: any }>(`/admin/businesses/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ action, reasonCode, note }),
    }),
};
