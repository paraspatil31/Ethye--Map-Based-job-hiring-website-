import type { BusinessTypeSlug, BrandMemberRole } from "@workspace/shared";
import { request } from "./client.js";
import { type Job } from "./jobs.js";

export interface WeeklyHoursSlot {
  day: "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
  open: string;
  close: string;
  closed: boolean;
}

export interface Offer {
  _id: string;
  businessId: string;
  title: string;
  description?: string;
  imageUrl?: string;
  startsAt: string;
  endsAt: string;
  status: "active" | "paused" | "removed";
  moderationStatus: "clean" | "flagged" | "under_review" | "actioned";
  createdAt: string;
}

export interface CreateOfferInput {
  title: string;
  description?: string;
  imageUrl?: string;
  startsAt: string;
  endsAt: string;
}

export interface UpdateOfferInput {
  title?: string;
  description?: string;
  imageUrl?: string;
  startsAt?: string;
  endsAt?: string;
  status?: "active" | "paused";
}

export interface BusinessQrResponse {
  shortCode?: string;
  shortUrl: string;
  targetPath: string;
  qrSvg: string;
}

export interface MediaAsset {
  _id: string;
  businessId: string;
  url: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  exifStripped: boolean;
  createdAt: string;
}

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
  businessType?: BusinessTypeSlug;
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
  bannerImage?: string;
  openingHours?: string;
  weeklyHours?: WeeklyHoursSlot[];
  isOpenNow?: boolean | null;
  verification: BusinessVerification;
  createdAt: string;
  updatedAt: string;
}

export type BusinessEventType = "view" | "call" | "directions" | "whatsapp" | "qr_scan";

export interface DailyCounterTotals {
  views: number;
  calls: number;
  directions: number;
  whatsappTaps: number;
  qrScans: number;
  hiddenBelowThreshold: boolean;
}

export interface BusinessMapPin {
  _id: string;
  name: string;
  businessType?: BusinessTypeSlug;
  category: string;
  address: string;
  coordinates: [number, number] | null;
  logo?: string;
  bannerImage?: string;
  isVerified: boolean;
  isOpenNow?: boolean | null;
  hasActiveOffer: boolean;
  activeOfferTitle?: string;
  isFeatured?: boolean;
}

export interface BusinessMapResponse {
  businesses: BusinessMapPin[];
  total: number;
  truncated: boolean;
}

export interface BusinessInput {
  name: string;
  category: string;
  businessType?: BusinessTypeSlug;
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
  bannerImage?: string;
  openingHours?: string;
  weeklyHours?: WeeklyHoursSlot[];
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
    request<{
      business: Business;
      activeOffers?: Offer[];
      activeJobs: Job[];
      brand?: Brand;
      siblingBranches?: BrandBranchSummary[];
    }>(`/businesses/${id}`),

  getMapBusinesses: (params: {
    swLat?: number;
    swLng?: number;
    neLat?: number;
    neLng?: number;
    zoom?: number;
    businessType?: BusinessTypeSlug;
    openNow?: boolean;
    hasOffer?: boolean;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined) qs.set(k, String(v));
    }
    return request<BusinessMapResponse>(`/map/businesses?${qs.toString()}`);
  },

  search: (params: {
    q: string;
    businessType?: BusinessTypeSlug;
    swLat?: number;
    swLng?: number;
    neLat?: number;
    neLng?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined) qs.set(k, String(v));
    }
    return request<BusinessMapResponse>(`/businesses/search?${qs.toString()}`);
  },

  getMyCounters: () =>
    request<{ days: number; totals: DailyCounterTotals }>("/me/business/counters"),

  recordEvent: (id: string, eventType: BusinessEventType) =>
    request<{ success: boolean }>(`/businesses/${id}/events`, {
      method: "POST",
      body: JSON.stringify({ eventType }),
    }),

  requestVerification: (docType: string, docNumber: string) =>
    request<{ business: Business; message: string }>("/me/business/verify", {
      method: "POST",
      body: JSON.stringify({ docType, docNumber }),
    }),

  getQr: (id: string) => request<BusinessQrResponse>(`/businesses/${id}/qr`),

  listMedia: () => request<{ media: MediaAsset[] }>("/me/media"),

  uploadMedia: async (file: File) => {
    const buffer = await file.arrayBuffer();
    return request<{ media: MediaAsset }>("/me/media", {
      method: "POST",
      headers: {
        "Content-Type": file.type || "application/octet-stream",
      },
      body: buffer,
    });
  },

  deleteMedia: (id: string) =>
    request<{ success: boolean }>(`/me/media/${id}`, {
      method: "DELETE",
    }),
};

export interface CampaignPack {
  id: "featured_7d";
  name: string;
  priceInr: number;
  durationDays: number;
  summary: string;
  features: string[];
  gstStatus: string;
}

export interface Campaign {
  _id: string;
  businessId: string;
  packId: "featured_7d";
  priceInr: number;
  durationDays: number;
  status: "pending_payment" | "active" | "expired" | "cancelled";
  startsAt?: string;
  endsAt?: string;
  manualUpiRef?: string;
  results?: DailyCounterTotals;
  createdAt: string;
}

export const offersApi = {
  listMine: () => request<{ offers: Offer[] }>("/me/offers"),
  create: (data: CreateOfferInput) =>
    request<{ offer: Offer }>("/me/offers", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  update: (id: string, data: UpdateOfferInput) =>
    request<{ offer: Offer }>(`/me/offers/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  remove: (id: string) =>
    request<{ success: boolean }>(`/me/offers/${id}`, {
      method: "DELETE",
    }),
};

export const campaignsApi = {
  listPacks: () => request<{ packs: CampaignPack[] }>("/campaign-packs"),
  listMine: () => request<{ campaigns: Campaign[] }>("/me/campaigns"),
  create: (packId: "featured_7d", notes?: string) =>
    request<{ campaign: Campaign }>("/me/campaigns", {
      method: "POST",
      body: JSON.stringify({ packId, notes }),
    }),
};

export interface Brand {
  _id: string;
  name: string;
  businessType?: BusinessTypeSlug;
  logo?: string;
  bannerImage?: string;
  description?: string;
  verificationStatus: "none" | "pending" | "verified" | "rejected";
  createdAt: string;
}

export interface BrandBranchSummary {
  _id: string;
  name: string;
  branchName?: string;
  address: string;
  isVerified: boolean;
  isOpenNow?: boolean | null;
}

export interface BrandWithRole {
  brand: Brand;
  myRole: BrandMemberRole;
  branches: BrandBranchSummary[];
}

export interface BrandMember {
  _id: string;
  brandId: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  role: BrandMemberRole;
  createdAt: string;
}

export const brandsApi = {
  getById: (id: string) => request<{ brand: Brand; branches: BrandBranchSummary[] }>(`/brands/${id}`),
  listMine: () => request<{ brands: BrandWithRole[] }>("/me/brands"),
  create: (data: {
    name: string;
    businessType?: BusinessTypeSlug;
    logo?: string;
    bannerImage?: string;
    description?: string;
  }) =>
    request<{ brand: Brand }>("/me/brands", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  createBranch: (
    brandId: string,
    data: { branchName: string; address: string; phone?: string; whatsapp?: string }
  ) =>
    request<{ branch: BrandBranchSummary }>(`/me/brands/${brandId}/branches`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  listMembers: (brandId: string) =>
    request<{ members: BrandMember[] }>(`/me/brands/${brandId}/members`),
  addMember: (brandId: string, email: string, role: BrandMemberRole) =>
    request<{ member: BrandMember }>(`/me/brands/${brandId}/members`, {
      method: "POST",
      body: JSON.stringify({ email, role }),
    }),
  removeMember: (brandId: string, userId: string) =>
    request<{ success: boolean }>(`/me/brands/${brandId}/members/${userId}`, {
      method: "DELETE",
    }),
};
