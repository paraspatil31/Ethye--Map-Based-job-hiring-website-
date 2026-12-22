import { apiClient } from "./api";

export interface SeekerProfile {
  id?: string;
  _id?: string;
  userId?: string;
  preferredCategories: string[];
  skills: string[];
  experienceYears?: number;
  expectedSalaryMonthly?: number;
  immediateJoiner: boolean;
  shifts?: ("morning" | "evening" | "night" | "flexible")[];
  bio?: string;
  languages?: string[];
  completenessPercent?: number;
  missingFields?: string[];
}

export const ProfileService = {
  /**
   * Fetch seeker profile for the authenticated user.
   */
  async getProfile(): Promise<SeekerProfile | null> {
    try {
      const res = await apiClient<{ profile: SeekerProfile } | SeekerProfile>(
        "/me/seeker-profile"
      );
      const data = res.data;
      if ((data as any)?.profile) {
        return (data as any).profile;
      }
      return data as SeekerProfile;
    } catch {
      return null;
    }
  },

  /**
   * Update seeker profile details.
   */
  async updateProfile(updates: Partial<SeekerProfile>): Promise<SeekerProfile> {
    const res = await apiClient<{ profile: SeekerProfile } | SeekerProfile>(
      "/me/seeker-profile",
      {
        method: "PUT",
        body: JSON.stringify(updates),
      }
    );
    const data = res.data;
    if ((data as any)?.profile) {
      return (data as any).profile;
    }
    return data as SeekerProfile;
  },

  /**
   * Compute dynamic profile completion percentage client-side as fallback.
   */
  computeCompleteness(profile: Partial<SeekerProfile> | null): number {
    if (!profile) return 20; // Basic account created
    let score = 20; // Base score for account

    if (profile.preferredCategories && profile.preferredCategories.length > 0) score += 25;
    if (profile.skills && profile.skills.length > 0) score += 25;
    if (profile.immediateJoiner !== undefined) score += 10;
    if (profile.expectedSalaryMonthly && profile.expectedSalaryMonthly > 0) score += 10;
    if (profile.bio && profile.bio.trim().length > 10) score += 10;

    return Math.min(score, 100);
  },

  /**
   * Export all account data as JSON (DPDP Act compliance).
   */
  async exportAccountData(): Promise<Record<string, unknown>> {
    const res = await apiClient<Record<string, unknown>>("/me/export");
    return res.data;
  },

  /**
   * Permanently delete user account and associated personal data (DPDP Act compliance).
   */
  async deleteAccount(params?: {
    password?: string;
    confirmation?: string;
  }): Promise<{ success: boolean; message: string }> {
    const res = await apiClient<{ success: boolean; message: string }>("/me", {
      method: "DELETE",
      body: JSON.stringify(params || { confirmation: "DELETE_MY_ACCOUNT" }),
    });
    return res.data;
  },
};
