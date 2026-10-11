export { request, ApiError } from "./client.js";
export { usersApi, type User, type CreateUserInput, type UpdateUserInput } from "./users.js";
export { jobsApi, type Job, type JobsListResponse, type CreateJobInput } from "./jobs.js";
export { authApi, saveSession, clearSession, getUser, type AuthUser, type AuthResponse, type RegisterInput } from "./auth.js";
export {
  applicationsApi,
  type Application,
  type ApplicationStatus,
  type StatusHistoryItem,
  type ApplicationJob,
  type ApplicationSeeker,
  type SavedJob,
} from "./applications.js";
export {
  seekerProfileApi,
  type SeekerProfile,
  type SeekerProfileResponse,
} from "./seeker-profile.js";
export {
  businessApi,
  type Business,
  type BusinessInput,
  type BusinessVerification,
} from "./business.js";
export {
  notificationsApi,
  type ApiNotification,
  type NotificationType,
  type NotificationsResponse,
} from "./notifications.js";
export {
  jobAlertsApi,
  type JobAlert,
  type JobAlertsResponse,
  type CreateJobAlertInput,
  type UpdateJobAlertInput,
} from "./job-alerts.js";

