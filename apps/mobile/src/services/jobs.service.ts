import { apiClient } from "./api";
import type { JobListItem } from "@workspace/shared";

export interface NearbyJobsParams {
  lat: number;
  lng: number;
  radiusKm?: number;
  category?: string;
  q?: string;
  minPay?: number;
  jobType?: string;
}

export interface NearbyJobsResponse {
  jobs: JobListItem[];
  total?: number;
  facets?: {
    categories?: Record<string, number>;
    types?: Record<string, number>;
  };
}

export interface GeoSearchResult {
  placeId: string;
  displayName: string;
  lat: number;
  lng: number;
}

export const JobsService = {
  /**
   * Fetch nearby jobs from /api/jobs/nearby
   */
  async getNearbyJobs(params: NearbyJobsParams): Promise<JobListItem[]> {
    const query = new URLSearchParams({
      lat: String(params.lat),
      lng: String(params.lng),
      radiusKm: String(params.radiusKm || 10),
    });

    if (params.category && params.category !== "all") {
      query.append("category", params.category);
    }
    if (params.q && params.q.trim()) {
      query.append("q", params.q.trim());
    }
    if (params.minPay) {
      query.append("minPay", String(params.minPay));
    }
    if (params.jobType) {
      query.append("type", params.jobType);
    }

    try {
      const res = await apiClient<NearbyJobsResponse | JobListItem[]>(
        `/jobs/nearby?${query.toString()}`,
        { skipAuth: false }
      );

      if (Array.isArray(res.data)) {
        return res.data;
      }
      return res.data?.jobs || [];
    } catch {
      return [];
    }
  },

  /**
   * Fetch a single job by its ID
   */
  async getJobById(id: string): Promise<JobListItem | null> {
    try {
      const res = await apiClient<{ job: JobListItem } | JobListItem>(`/jobs/${id}`);
      if ("job" in res.data) {
        return res.data.job;
      }
      return res.data as JobListItem;
    } catch {
      return null;
    }
  },

  /**
   * Search for locations / areas via geocoding proxy (/api/geo/search)
   */
  async searchAreas(query: string): Promise<GeoSearchResult[]> {
    if (!query || query.trim().length < 2) return [];

    try {
      const res = await apiClient<GeoSearchResult[]>(
        `/geo/search?q=${encodeURIComponent(query.trim())}`
      );
      return Array.isArray(res.data) ? res.data : [];
    } catch {
      return [];
    }
  },

  /**
   * Report a job / recruiter for scam, fee demand, harassment, etc. (TRUST-001)
   */
  async reportJob(
    jobId: string,
    reason: string,
    details?: string
  ): Promise<{ success: boolean; message: string; reportId?: string }> {
    try {
      const res = await apiClient<{ success: boolean; message: string; reportId?: string }>(
        `/jobs/${jobId}/report`,
        {
          method: "POST",
          body: JSON.stringify({ reason, details: details?.trim() || undefined }),
        }
      );
      return res.data;
    } catch (error: any) {
      const message =
        (typeof error?.details?.error === "string" ? error.details.error : undefined) ||
        error?.details?.message ||
        error?.message ||
        "Failed to submit report. Please try again.";
      return { success: false, message };
    }
  },
};
