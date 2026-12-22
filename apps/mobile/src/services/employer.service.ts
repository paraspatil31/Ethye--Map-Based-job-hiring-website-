import { apiClient } from "./api";
import type { JobListItem } from "@workspace/shared";

export interface CreateJobPayload {
  title: string;
  company: string;
  category: string;
  type: "full-time" | "part-time" | "contract" | "daily-wage" | "temporary";
  location: string;
  geoLocation?: {
    type: "Point";
    coordinates: [number, number]; // [lng, lat]
  };
  pay?: {
    min?: number;
    max?: number;
    period?: "hour" | "day" | "week" | "month";
    currency?: "INR";
  };
  description?: string;
  requirements?: string[];
  skills?: string[];
  resumePolicy?: "not_needed" | "optional" | "required";
}

export interface ApplicantItem {
  id: string;
  _id?: string;
  jobId: string;
  seekerId: string;
  fullName: string;
  phone?: string;
  email?: string;
  status: "applied" | "reviewing" | "contacted" | "hired" | "rejected" | "withdrawn";
  note?: string;
  skills?: string[];
  immediateJoiner?: boolean;
  resumeUrl?: string;
  createdAt: string;
}

export const EmployerService = {
  /**
   * Fetch all jobs posted by the authenticated recruiter.
   */
  async getMyJobs(): Promise<JobListItem[]> {
    try {
      const res = await apiClient<{ jobs: JobListItem[]; total: number } | JobListItem[]>(
        "/jobs/mine"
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
   * Post a new job listing.
   */
  async postJob(payload: CreateJobPayload): Promise<JobListItem> {
    const res = await apiClient<{ job: JobListItem } | JobListItem>("/jobs", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const data = res.data;
    if ((data as any)?.job) {
      return (data as any).job;
    }
    return data as JobListItem;
  },

  /**
   * Update an existing job listing (or pause/resume/mark filled).
   */
  async updateJob(
    jobId: string,
    updates: Partial<CreateJobPayload & { status: "active" | "paused" | "filled" }>
  ): Promise<JobListItem> {
    const res = await apiClient<{ job: JobListItem } | JobListItem>(`/jobs/${jobId}`, {
      method: "PATCH",
      body: JSON.stringify(updates),
    });
    const data = res.data;
    if ((data as any)?.job) {
      return (data as any).job;
    }
    return data as JobListItem;
  },

  /**
   * Delete a job listing.
   */
  async deleteJob(jobId: string): Promise<boolean> {
    const res = await apiClient<{ message: string }>(`/jobs/${jobId}`, {
      method: "DELETE",
    });
    return res.status === 200;
  },

  /**
   * Fetch candidate pipeline applications for a specific job listing.
   */
  async getJobApplicants(jobId: string): Promise<ApplicantItem[]> {
    try {
      const res = await apiClient<{ applications: ApplicantItem[] } | ApplicantItem[]>(
        `/jobs/${jobId}/applications`
      );
      if (Array.isArray(res.data)) {
        return res.data;
      }
      return res.data?.applications || [];
    } catch {
      return [];
    }
  },

  /**
   * Update candidate status in the hiring pipeline.
   */
  async updateApplicantStatus(
    applicationId: string,
    status: "reviewing" | "contacted" | "hired" | "rejected"
  ): Promise<boolean> {
    try {
      await apiClient(`/applications/${applicationId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      return true;
    } catch {
      return false;
    }
  },
};
