import { request } from "./client.js";
import { type Job } from "./jobs.js";

export interface BusinessVerification {
  status: "none" | "pending" | "verified" | "rejected";
  docs?: string[];
  verifiedAt?: string;
  notes?: string;
}

export interface Business {
  _id: string;
  ownerUserId: string;
  name: string;
  category: string;
  description?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  website?: string;
  address: string;
  location?: {
    type: "Point";
    coordinates: [number, number]; // [lng, lat]
  };
  latitude?: number;
  longitude?: number;
  photos: string[];
  logo?: string;
  openingHours?: string;
  verification: BusinessVerification;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessInput {
  name: string;
  category: string;
  description?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  website?: string;
  address: string;
  latitude?: number;
  longitude?: number;
  photos?: string[];
  logo?: string;
  openingHours?: string;
}

export const businessApi = {
  getMyBusiness: () =>
    request<{ business: Business | null }>("/me/business"),

  updateMyBusiness: (data: BusinessInput) =>
    request<{ business: Business }>("/me/business", {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  getById: (id: string) =>
    request<{ business: Business; activeJobs: Job[] }>(`/businesses/${id}`),

  requestVerification: (docType: string, docNumber: string) =>
    request<{ business: Business; message: string }>("/me/business/verify", {
      method: "POST",
      body: JSON.stringify({ docType, docNumber }),
    }),
};
