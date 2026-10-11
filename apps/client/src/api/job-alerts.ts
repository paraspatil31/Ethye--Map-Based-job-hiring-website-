import { request } from "./client.js";

export interface JobAlert {
  _id: string;
  userId: string;
  title: string;
  locationName: string;
  geoLocation: {
    type: "Point";
    coordinates: [number, number]; // [lng, lat]
  };
  radiusKm: number;
  categories: string[];
  jobTypes: string[];
  minSalaryMonthly?: number;
  isEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface JobAlertsResponse {
  alerts: JobAlert[];
  count: number;
  max: number;
}

export interface CreateJobAlertInput {
  locationName: string;
  lat: number;
  lng: number;
  radiusKm?: number;
  categories?: string[];
  jobTypes?: string[];
  minSalaryMonthly?: number;
  isEnabled?: boolean;
}

export interface UpdateJobAlertInput {
  locationName?: string;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  categories?: string[];
  jobTypes?: string[];
  minSalaryMonthly?: number | null;
  isEnabled?: boolean;
}

export const jobAlertsApi = {
  getJobAlerts: () => request<JobAlertsResponse>("/me/job-alerts"),
  createJobAlert: (data: CreateJobAlertInput) =>
    request<JobAlert>("/me/job-alerts", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateJobAlert: (id: string, data: UpdateJobAlertInput) =>
    request<JobAlert>(`/me/job-alerts/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  deleteJobAlert: (id: string) =>
    request<{ message: string }>(`/me/job-alerts/${id}`, {
      method: "DELETE",
    }),
};
