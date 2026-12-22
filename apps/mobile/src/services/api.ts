import { StorageService } from "./storage";

// Default backend API URL. On Android emulator: 10.0.2.2. On physical device / dev server: LAN IP or remote.
let apiBaseUrl = "http://10.0.2.2:5000/api";

// Access token is held in-memory only (Decision D4 / AUTH-003)
let inMemoryAccessToken: string | null = null;

// Single-flight refresh lock to serialize concurrent 401 recovery
let activeRefreshPromise: Promise<string | null> | null = null;

// Callbacks for auth state changes (e.g. session expired)
type AuthExpiredListener = () => void;
const authExpiredListeners = new Set<AuthExpiredListener>();

export function setApiBaseUrl(url: string): void {
  apiBaseUrl = url.replace(/\/+$/, "");
}

export function getApiBaseUrl(): string {
  return apiBaseUrl;
}

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function onAuthExpired(listener: AuthExpiredListener): () => void {
  authExpiredListeners.add(listener);
  return () => authExpiredListeners.delete(listener);
}

function notifyAuthExpired(): void {
  inMemoryAccessToken = null;
  authExpiredListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Ignore listener error
    }
  });
}

/**
 * Execute a single-flight refresh operation.
 * If multiple requests fail with 401 concurrently, they will all share the exact
 * same in-flight refresh promise instead of sending multiple refresh requests to the backend.
 */
export async function refreshAccessTokenSingleFlight(): Promise<string | null> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    try {
      const storedRefreshToken = await StorageService.getRefreshToken();
      if (!storedRefreshToken) {
        notifyAuthExpired();
        return null;
      }

      const res = await fetch(`${apiBaseUrl}/auth/mobile/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: storedRefreshToken }),
      });

      if (!res.ok) {
        // Refresh token was invalid, expired, or reused
        await StorageService.clearRefreshToken();
        notifyAuthExpired();
        return null;
      }

      const data = (await res.json()) as { accessToken: string; refreshToken: string };
      inMemoryAccessToken = data.accessToken;
      if (data.refreshToken) {
        await StorageService.saveRefreshToken(data.refreshToken);
      }
      return data.accessToken;
    } catch {
      notifyAuthExpired();
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

export interface RequestOptions extends RequestInit {
  skipAuth?: boolean;
}

export interface ApiResponse<T = any> {
  data: T;
  status: number;
  ok: boolean;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: any;

  constructor(status: number, message: string, code?: string, details?: any) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Core authenticated fetch with automatic single-flight token rotation and 401 retry.
 */
export async function apiClient<T = any>(
  path: string,
  options: RequestOptions = {}
): Promise<ApiResponse<T>> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const fullUrl = `${apiBaseUrl}${normalizedPath}`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (!options.skipAuth && inMemoryAccessToken) {
    headers["Authorization"] = `Bearer ${inMemoryAccessToken}`;
  }

  let response: Response;
  try {
    response = await fetch(fullUrl, {
      ...options,
      headers,
    });
  } catch (err: any) {
    throw new ApiError(0, err?.message || "Network request failed");
  }

  // Handle 401 Unauthorized for authenticated endpoints
  if (response.status === 401 && !options.skipAuth && !path.includes("/auth/mobile/")) {
    const newToken = await refreshAccessTokenSingleFlight();
    if (newToken) {
      // Retry original request with newly issued access token
      headers["Authorization"] = `Bearer ${newToken}`;
      response = await fetch(fullUrl, {
        ...options,
        headers,
      });
    } else {
      throw new ApiError(401, "Session expired, please sign in again.", "UNAUTHORIZED");
    }
  }

  let responseData: any = null;
  const contentType = response.headers.get("content-type");
  if (contentType && contentType.includes("application/json")) {
    try {
      responseData = await response.json();
    } catch {
      responseData = null;
    }
  }

  if (!response.ok) {
    const message =
      (typeof responseData?.error === "string" ? responseData.error : undefined) ||
      responseData?.message ||
      responseData?.error?.message ||
      response.statusText;
    const code = responseData?.code || responseData?.error?.code;
    throw new ApiError(response.status, message, code, responseData);
  }

  return {
    data: responseData as T,
    status: response.status,
    ok: response.ok,
  };
}
