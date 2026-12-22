import { type CategorySlug } from "./categories.js";

export type Role = "seeker" | "recruiter";

export interface GeoLocation {
  type: "Point";
  coordinates: [number, number]; // [longitude, latitude]
}

export interface PayRange {
  min: number;
  max: number;
  period: "hour" | "day" | "week" | "month" | "year";
  currency: string;
}

export interface JobListItem {
  id: string;
  _id?: string;
  title: string;
  company: string;
  geoLocation?: GeoLocation;
  location: string;
  category: CategorySlug | string;
  type?: string;
  salary?: string;
  pay?: PayRange;
  skills?: string[];
  verified?: boolean;
  distance?: number; // In meters
  createdAt: string;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  roles: Role[];
  activeRole: Role;
  emailVerified: boolean;
  location?: string;
  companyName?: string;
  phone?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  user: AuthUser;
}

export interface AppConfig {
  minSupportedVersion: string;
  latestVersion: string;
  maintenance: boolean;
  features: {
    quickApply: boolean;
    jobAlerts: boolean;
    resumeUpload: boolean;
    googleSignIn: boolean;
    whatsappShare: boolean;
  };
}

export interface DeviceRegistration {
  id: string;
  token: string;
  platform: "android" | "ios";
  appVersion?: string;
  locale?: string;
  createdAt: string;
}
