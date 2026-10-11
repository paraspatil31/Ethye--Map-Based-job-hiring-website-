import { request } from "./client.js";

export interface AuthUser {
  id: string;
  role: "seeker" | "recruiter";
  fullName: string;
  email: string;
  emailVerified?: boolean;
  phone?: string;
  companyName?: string;
  location?: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
  message?: string;
}

export interface RegisterInput {
  role: "seeker" | "recruiter";
  fullName: string;
  email: string;
  password: string;
  location: string;
  companyName?: string;
  phone?: string;
}

export const authApi = {
  register: (data: RegisterInput) =>
    request<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  login: (data: { email: string; password: string }) =>
    request<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  googleAuth: (data: {
    credential?: string;
    email?: string;
    fullName?: string;
    googleId?: string;
    role?: "seeker" | "recruiter";
    location?: string;
    companyName?: string;
  }) =>
    request<AuthResponse>("/auth/google", {
      method: "POST",
      body: JSON.stringify(data),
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

  forgotPassword: (email: string) =>
    request<{ message: string }>("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),

  resetPassword: (data: { token: string; newPassword: string }) =>
    request<{ success: boolean; message: string }>("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(data),
    }),
};

export { saveSession, clearSession, getUser, getToken } from "../lib/api.js";
