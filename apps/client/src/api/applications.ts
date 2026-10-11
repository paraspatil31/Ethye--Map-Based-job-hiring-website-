import { request } from "./client.js";

export type ApplicationStatus =
  | "applied"
  | "reviewing"
  | "interview"
  | "offer"
  | "rejected"
  | "withdrawn";

export interface StatusHistoryItem {
  status: ApplicationStatus;
  at: string;
  note?: string;
}

export interface ApplicationJob {
  _id: string;
  title: string;
  company: string;
  location: string;
  category: string;
  type: string;
  salary?: string;
  isActive: boolean;
}

export interface ApplicationSeeker {
  _id: string;
  fullName: string;
  email: string;
  phone?: string;
  companyName?: string;
  jobTitle?: string;
  skills: string[];
  createdAt: string;
}

export interface IProfileSnapshot {
  headline?: string;
  bio?: string;
  categories?: string[];
  skills: string[];
  experienceYears: number;
  education?: string;
  availability?: {
    type?: string;
    shifts?: string[];
    immediateJoin?: boolean;
  };
  expectedPay?: {
    min?: number;
    max?: number;
    period?: string;
    currency?: string;
  };
  languages?: string[];
  completionPercentage?: number;
}

export interface ApplicationResume {
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  submittedAt: string;
}

export interface Application {
  _id: string;
  jobId: ApplicationJob | string;
  seekerId: ApplicationSeeker | string;
  status: ApplicationStatus;
  note?: string;
  profileSnapshot?: IProfileSnapshot;
  hasResume?: boolean;
  resume?: ApplicationResume;
  statusHistory: StatusHistoryItem[];
  createdAt: string;
  updatedAt: string;
}

export interface SavedJob {
  _id: string;
  userId: string;
  jobId: ApplicationJob;
  createdAt: string;
}

export const applicationsApi = {
  apply: (jobId: string, note?: string, includeResume?: boolean) =>
    request<{ message: string; application: Application }>(`/jobs/${jobId}/apply`, {
      method: "POST",
      body: JSON.stringify({ note, includeResume }),
    }),

  getMyApplications: () =>
    request<{ applications: Application[]; total: number }>("/me/applications"),

  withdraw: (applicationId: string) =>
    request<{ message: string; application: Application }>(
      `/applications/${applicationId}/withdraw`,
      { method: "POST" }
    ),

  getJobApplicants: (jobId: string) =>
    request<{ applicants: Application[]; total: number }>(`/jobs/${jobId}/applications`),

  getApplicantResumeDownloadUrl: (applicationId: string) =>
    request<{
      downloadUrl: string;
      fileName: string;
      fileSizeBytes: number;
    }>(`/applications/${applicationId}/resume/download-url`),

  updateStatus: (applicationId: string, status: ApplicationStatus, note?: string) =>
    request<{ message: string; application: Application }>(
      `/applications/${applicationId}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ status, note }),
      }
    ),

  getMySavedJobs: () =>
    request<{ savedJobs: SavedJob[]; total: number }>("/me/saved-jobs"),

  saveJob: (jobId: string) =>
    request<{ message: string; saved: SavedJob }>(`/jobs/${jobId}/save`, {
      method: "POST",
    }),

  unsaveJob: (jobId: string) =>
    request<{ message: string }>(`/jobs/${jobId}/save`, {
      method: "DELETE",
    }),
};
