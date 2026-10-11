import { request } from "./client.js";

export interface JobPay {
  min?: number;
  max?: number;
  period: "hour" | "day" | "month" | "year";
  currency: string;
  negotiable?: boolean;
}

export interface Job {
  _id: string;
  title: string;
  company: string;
  category: string;
  subcategory?: string;
  audience?: "local" | "professional";
  type: "full-time" | "part-time" | "contract" | "freelance" | "internship" | "daily-wage";
  location: string;
  address?: string;
  pay?: JobPay;
  salary?: string;
  description: string;
  skills: string[];
  openings?: number;
  recruiter: string;
  businessId?: string;
  geoLocation?: {
    type: "Point";
    coordinates: [number, number]; // [lng, lat]
  };
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
  distance?: number; // In metres from search centre
  contactPreference?: "in-app" | "call" | "whatsapp";
  resumePolicy?: "none" | "optional" | "required";
  status?: "draft" | "active" | "paused" | "filled" | "expired" | "removed";
  isActive: boolean;
  viewsCount?: number;
  applicationsCount?: number;
  expiresAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface JobsListResponse {
  jobs: Job[];
  total: number;
  page: number;
  pages: number;
}

export interface CategoryCount {
  name: string;
  count: number;
}

export interface NearbyJobsResponse {
  totalJobs: number;
  truncated?: boolean;
  categories: CategoryCount[];
  types?: CategoryCount[];
  jobs: Job[];
}

export interface NearbyJobsParams {
  lat?: number;
  lng?: number;
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
  bounds?: string;
  category?: string;
  type?: string;
  payMin?: number;
  days?: number;
  search?: string;
}

export interface CreateJobInput {
  title: string;
  company: string;
  category?: string;
  subcategory?: string;
  audience?: "local" | "professional";
  type: string;
  location: string;
  address?: string;
  description: string;
  pay?: JobPay;
  salary?: string;
  skills?: string[];
  openings?: number;
  radiusKm?: number;
  latitude?: number;
  longitude?: number;
  contactPreference?: "in-app" | "call" | "whatsapp";
  resumePolicy?: "none" | "optional" | "required";
  status?: "draft" | "active" | "paused" | "filled" | "closed" | "expired" | "removed";
  isActive?: boolean;
}

/** Formats pay or fallback salary in INR (₹) using Indian numbering system */
export function formatJobSalary(job: { pay?: JobPay; salary?: string }): string {
  if (job.pay && (job.pay.min || job.pay.max)) {
    const periodLabel = job.pay.period === "month" ? "mo" : job.pay.period;
    const fmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
    if (job.pay.min && job.pay.max) {
      return `₹${fmt.format(job.pay.min)} – ₹${fmt.format(job.pay.max)} / ${periodLabel}`;
    }
    if (job.pay.min) {
      return `₹${fmt.format(job.pay.min)}+ / ${periodLabel}`;
    }
    if (job.pay.max) {
      return `Up to ₹${fmt.format(job.pay.max)} / ${periodLabel}`;
    }
  }
  if (job.salary) {
    // If salary was stored with $, replace with ₹ for display
    return job.salary.replace(/\$/g, "₹");
  }
  return "Competitive";
}

export const jobsApi = {
  list: (params?: { type?: string; category?: string; search?: string; page?: number }) => {
    const qs = new URLSearchParams();
    if (params?.type && params.type !== "all") qs.set("type", params.type);
    if (params?.category && params.category !== "all") qs.set("category", params.category);
    if (params?.search) qs.set("search", params.search);
    if (params?.page) qs.set("page", String(params.page));
    const query = qs.toString() ? `?${qs.toString()}` : "";
    return request<JobsListResponse>(`/jobs${query}`);
  },

  nearby: (params: NearbyJobsParams, options?: { signal?: AbortSignal }) => {
    const lat = params.lat ?? params.latitude;
    const lng = params.lng ?? params.longitude;
    const qs = new URLSearchParams();
    if (params.bounds) {
      qs.set("bounds", params.bounds);
    } else {
      if (lat !== undefined) qs.set("lat", String(lat));
      if (lng !== undefined) qs.set("lng", String(lng));
      if (params.radiusKm) qs.set("radiusKm", String(params.radiusKm));
    }
    if (params.category && params.category !== "all") qs.set("category", params.category);
    if (params.type && params.type !== "all") qs.set("type", params.type);
    if (params.payMin) qs.set("payMin", String(params.payMin));
    if (params.days) qs.set("days", String(params.days));
    if (params.search) qs.set("search", params.search);

    return request<NearbyJobsResponse>(`/jobs/nearby?${qs.toString()}`, {
      signal: options?.signal,
    });
  },

  getMyJobs: () => request<{ jobs: Job[]; total: number }>("/jobs/mine"),

  get: (id: string) => request<Job>(`/jobs/${id}`),

  create: (data: CreateJobInput) =>
    request<Job>("/jobs", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  update: (id: string, data: Partial<CreateJobInput>) =>
    request<Job>(`/jobs/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    request<{ message: string }>(`/jobs/${id}`, {
      method: "DELETE",
    }),
};
