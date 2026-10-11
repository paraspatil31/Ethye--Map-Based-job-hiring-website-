import { request } from "./client.js";

export interface SeekerResume {
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  uploadedAt: string;
  scanStatus?: "clean" | "infected" | "error";
}

export interface SeekerProfile {
  _id?: string;
  userId: string;
  headline?: string;
  bio?: string;
  categories: string[];
  skills: string[];
  experienceYears: number;
  education: "none" | "10th" | "12th" | "diploma" | "graduate" | "postgraduate";
  availability: {
    type: "full-time" | "part-time" | "weekend" | "daily-wage" | "any";
    shifts: string[];
    immediateJoin: boolean;
  };
  expectedPay: {
    min: number;
    max?: number;
    period: "hour" | "day" | "month";
    currency: "INR";
  };
  languages: string[];
  resume?: SeekerResume;
  completionPercentage: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface SeekerProfileResponse {
  profile: SeekerProfile;
  suggestions: string[];
}

export const seekerProfileApi = {
  getMine(): Promise<SeekerProfileResponse> {
    return request<SeekerProfileResponse>("/me/seeker-profile");
  },

  updateMine(data: Partial<SeekerProfile>): Promise<{
    message: string;
    profile: SeekerProfile;
    suggestions: string[];
  }> {
    return request("/me/seeker-profile", {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },

  getForEmployer(userId: string): Promise<{ profile: SeekerProfile }> {
    return request(`/seeker-profiles/${userId}`);
  },

  getResumeUploadUrl(data: {
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
  }): Promise<{
    uploadUrl: string;
    fields: Record<string, string>;
    key: string;
    maxBytes: number;
  }> {
    return request("/me/seeker-profile/resume/upload-url", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  confirmResume(data: {
    key: string;
    fileName: string;
  }): Promise<{
    message: string;
    profile: SeekerProfile;
  }> {
    return request("/me/seeker-profile/resume/confirm", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  getResumeDownloadUrl(): Promise<{
    downloadUrl: string;
    fileName: string;
    fileSizeBytes: number;
  }> {
    return request("/me/seeker-profile/resume/download-url");
  },

  deleteResume(): Promise<{ message: string }> {
    return request("/me/seeker-profile/resume", {
      method: "DELETE",
    });
  },
};
