import { StorageService } from "./storage";
import { apiClient } from "./api";
import type { JobListItem } from "@workspace/shared";

const LOCAL_SAVED_KEY = "jobnearby_saved_job_ids";

export const SavedJobsService = {
  /**
   * Get all locally stored saved job IDs.
   */
  async getLocalSavedJobIds(): Promise<string[]> {
    try {
      const raw = await StorageService.getSecureItem(LOCAL_SAVED_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  /**
   * Save a job ID locally and sync with backend if authenticated.
   */
  async saveJob(jobId: string, isAuthenticated = false): Promise<string[]> {
    const existing = await this.getLocalSavedJobIds();
    if (!existing.includes(jobId)) {
      const updated = [...existing, jobId];
      await StorageService.setSecureItem(LOCAL_SAVED_KEY, JSON.stringify(updated));
    }

    if (isAuthenticated) {
      try {
        await apiClient(`/jobs/${jobId}/save`, {
          method: "POST",
          skipAuth: false,
        });
      } catch {
        // Offline or backend error — local state is preserved
      }
    }

    return this.getLocalSavedJobIds();
  },

  /**
   * Unsave a job ID locally and sync with backend if authenticated.
   */
  async unsaveJob(jobId: string, isAuthenticated = false): Promise<string[]> {
    const existing = await this.getLocalSavedJobIds();
    const updated = existing.filter((id) => id !== jobId);
    await StorageService.setSecureItem(LOCAL_SAVED_KEY, JSON.stringify(updated));

    if (isAuthenticated) {
      try {
        await apiClient(`/jobs/${jobId}/save`, {
          method: "DELETE",
          skipAuth: false,
        });
      } catch {
        // Ignore network errors
      }
    }

    return updated;
  },

  /**
   * Fetch saved jobs list. If authenticated, fetches from backend and merges with local storage.
   */
  async getSavedJobs(isAuthenticated = false): Promise<JobListItem[]> {
    if (isAuthenticated) {
      try {
        const res = await apiClient<{ savedJobs: Array<{ job: JobListItem }> | JobListItem[] }>(
          "/me/saved-jobs"
        );
        const data = res.data;
        if (Array.isArray(data)) {
          return data;
        }
        if (Array.isArray(data?.savedJobs)) {
          return data.savedJobs.map((item: any) => item.job || item);
        }
      } catch {
        // Fallback to local
      }
    }
    return [];
  },

  /**
   * Check if a job ID is currently saved.
   */
  async isJobSaved(jobId: string): Promise<boolean> {
    const ids = await this.getLocalSavedJobIds();
    return ids.includes(jobId);
  },
};
