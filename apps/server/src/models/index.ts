export { UserModel, type IUser, type ISeekerProfile as IUserSeekerProfile, type IEmployerProfile as IUserEmployerProfile } from "./user.model.js";
export {
  JobModel,
  type IJob,
  type JobType,
  type JobCategory,
  type ResumePolicy,
  JOB_CATEGORIES,
  JOB_TYPES,
} from "./job.model.js";
export {
  ApplicationModel,
  type IApplication,
  type ApplicationStatus,
  type IApplicationStatusHistory,
  type IResumeAttachment,
  serializeApplicationForEmployer,
} from "./application.model.js";
export { SavedJobModel, type ISavedJob } from "./saved-job.model.js";
export {
  SeekerProfileModel,
  type ISeekerProfile,
  type ISeekerProfile as ISeekerProfileDocument,
  type IResumeMetadata,
  computeProfileCompletion,
  serializeSeekerProfile,
} from "./seeker-profile.model.js";
export {
  BusinessModel,
  type IBusiness,
  type IBusinessVerification,
} from "./business.model.js";
export {
  NotificationModel,
  type INotification,
  type NotificationType,
} from "./notification.model.js";
export { ActivityCapModel, type IActivityCap } from "./activity-cap.model.js";
export { AuditLogModel, type IAuditLog } from "./audit-log.model.js";
export { ResumeAuditModel, type IResumeAudit } from "./resume-audit.model.js";
export { RefreshTokenModel, type IRefreshToken } from "./refresh-token.model.js";
export { JobAlertModel, type IJobAlert } from "./job-alert.model.js";
