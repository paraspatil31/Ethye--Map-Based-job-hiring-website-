import { request } from "./client.js";

export type NotificationType =
  | "application_status"
  | "new_applicant"
  | "contact_request"
  | "job_alert"
  | "system";

export interface ApiNotification {
  _id: string;
  userId: string;
  title: string;
  message: string;
  type: NotificationType;
  link?: string;
  read: boolean;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationsResponse {
  notifications: ApiNotification[];
  unreadCount: number;
  total: number;
  page: number;
  pages: number;
}

export const notificationsApi = {
  list: (params?: { page?: number; limit?: number; unreadOnly?: boolean }) => {
    const p = new URLSearchParams();
    if (params?.page) p.set("page", String(params.page));
    if (params?.limit) p.set("limit", String(params.limit));
    if (params?.unreadOnly) p.set("unreadOnly", "true");
    const qs = p.toString() ? `?${p.toString()}` : "";
    return request<NotificationsResponse>(`/notifications${qs}`);
  },

  markRead: (id: string) =>
    request<{ message: string; notification: ApiNotification }>(`/notifications/${id}/read`, {
      method: "PATCH",
    }),

  markAllRead: () =>
    request<{ message: string; count: number }>("/notifications/read-all", {
      method: "POST",
    }),

  delete: (id: string) =>
    request<{ message: string }>(`/notifications/${id}`, {
      method: "DELETE",
    }),
};
