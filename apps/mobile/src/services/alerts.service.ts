import { apiClient } from "./api";

export interface JobAlert {
  id: string;
  _id?: string;
  title: string;
  locationName: string;
  coords: {
    lat: number;
    lng: number;
  };
  radiusKm: number;
  categories: string[];
  jobTypes?: string[];
  minSalaryMonthly?: number;
  isEnabled: boolean;
  matchCount?: number;
  createdAt: string;
}

export interface CreateJobAlertPayload {
  locationName: string;
  coords: {
    lat: number;
    lng: number;
  };
  radiusKm: number;
  categories: string[];
  jobTypes?: string[];
  minSalaryMonthly?: number;
}

export interface NotificationItem {
  id: string;
  _id?: string;
  title: string;
  message: string;
  type: string;
  read: boolean;
  link?: string;
  data?: {
    jobId?: string;
    applicationId?: string;
  };
  createdAt: string;
}

export const AlertsService = {
  /**
   * Fetch all job alerts configured by the authenticated seeker.
   */
  async getJobAlerts(): Promise<JobAlert[]> {
    try {
      const res = await apiClient<{ alerts: JobAlert[] } | JobAlert[]>("/me/job-alerts");
      if (Array.isArray(res.data)) {
        return res.data;
      }
      return res.data?.alerts || [];
    } catch {
      return [];
    }
  },

  /**
   * Create a new job alert.
   */
  async createJobAlert(payload: CreateJobAlertPayload): Promise<JobAlert> {
    const res = await apiClient<JobAlert>("/me/job-alerts", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  /**
   * Toggle or update an existing job alert.
   */
  async updateJobAlert(
    alertId: string,
    updates: Partial<{ isEnabled: boolean; radiusKm: number; categories: string[] }>
  ): Promise<JobAlert> {
    const res = await apiClient<JobAlert>(`/me/job-alerts/${alertId}`, {
      method: "PATCH",
      body: JSON.stringify(updates),
    });
    return res.data;
  },

  /**
   * Delete an existing job alert.
   */
  async deleteJobAlert(alertId: string): Promise<boolean> {
    const res = await apiClient<{ success: boolean }>(`/me/job-alerts/${alertId}`, {
      method: "DELETE",
    });
    return res.data?.success ?? true;
  },

  /**
   * Fetch notifications from user's persistent inbox.
   */
  async getNotifications(): Promise<NotificationItem[]> {
    try {
      const res = await apiClient<{ notifications: NotificationItem[] } | NotificationItem[]>(
        "/notifications"
      );
      if (Array.isArray(res.data)) {
        return res.data;
      }
      return res.data?.notifications || [];
    } catch {
      return [];
    }
  },

  /**
   * Mark a notification as read.
   */
  async markNotificationRead(notificationId: string): Promise<boolean> {
    try {
      await apiClient(`/notifications/${notificationId}/read`, {
        method: "PATCH",
      });
      return true;
    } catch {
      return false;
    }
  },

  /**
   * Mark all notifications as read.
   */
  async markAllNotificationsRead(): Promise<boolean> {
    try {
      await apiClient("/notifications/read-all", {
        method: "POST",
      });
      return true;
    } catch {
      return false;
    }
  },
};
