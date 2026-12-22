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
  OfferModel,
  type IOffer,
  type OfferStatus,
  type OfferModerationStatus,
} from "./offer.model.js";
export {
  CampaignModel,
  type ICampaign,
} from "./campaign.model.js";
export {
  BrandModel,
  type IBrand,
} from "./brand.model.js";
export {
  BrandMemberModel,
  type IBrandMember,
} from "./brand-member.model.js";
export {
  DailyCounterModel,
  type IDailyCounter,
} from "./daily-counter.model.js";
export {
  MediaModel,
  type IMedia,
} from "./media.model.js";
export {
  NotificationModel,
  type INotification,
  type NotificationType,
} from "./notification.model.js";
export { ActivityCapModel, type IActivityCap } from "./activity-cap.model.js";
export { AuditLogModel, type IAuditLog } from "./audit-log.model.js";
export { ResumeAuditModel, type IResumeAudit } from "./resume-audit.model.js";
export { RefreshTokenModel, type IRefreshToken } from "./refresh-token.model.js";
export {
  LoginActivityModel,
  type ILoginActivity,
  type SecurityEventType,
} from "./login-activity.model.js";
export { JobAlertModel, type IJobAlert } from "./job-alert.model.js";
export { DeviceModel, type IDevice } from "./device.model.js";
export {
  ReportModel,
  type IReport,
  type ReportReason,
  REPORT_REASONS,
} from "./report.model.js";
export {
  BlockedIdentityModel,
  type IBlockedIdentity,
  hashIdentityForBlocklist,
} from "./blocked-identity.model.js";
export {
  AdminAuditLogModel,
  type IAdminAuditLog,
  type AdminAuditAction,
} from "./admin-audit-log.model.js";
export {
  SchemaMigrationModel,
  type ISchemaMigration,
} from "./schema-migration.model.js";

