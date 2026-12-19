import { apiClient } from "./api";
import type { JobListItem } from "@workspace/shared";

export interface ApplicationItem {
  id: string;
  _id?: string;
  jobId: string;
  job?: JobListItem;
  status: "applied" | "reviewing" | "contacted" | "hired" | "rejected" | "withdrawn";
  note?: string;
  createdAt: string;
}

export interface ApplyPayload {
  note?: string;
}

export const ApplicationService = {
  /**
   * Submit 1-tap quick application to a job.
   */
  async applyToJob(
    jobId: string,
    payload: ApplyPayload = {}
  ): Promise<{ success: boolean; application: ApplicationItem }> {
    const res = await apiClient<{ success: boolean; application: ApplicationItem }>(
      `/jobs/${jobId}/apply`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  /**
   * Get all applications submitted by the current seeker.
   */
  async getMyApplications(): Promise<ApplicationItem[]> {
    try {
      const res = await apiClient<{ applications: ApplicationItem[] } | ApplicationItem[]>(
        "/me/applications"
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
   * Withdraw an active application.
   */
  async withdrawApplication(applicationId: string): Promise<boolean> {
    const res = await apiClient<{ success: boolean }>(
      `/applications/${applicationId}/withdraw`,
      { method: "POST" }
    );
    return res.data?.success ?? true;
  },
};
