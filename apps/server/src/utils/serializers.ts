/**
 * Explicit allow-list response serializers (DTOs).
 * Enforces strict field allow-listing across User, Profile, Application,
 * Applicant, and Notification responses to prevent data leakage and IDOR.
 *
 * Mandatory per SEC-006 & Decision D2 (no seeker coordinates/addresses to employers).
 */

export function serializeUser(user: any): Record<string, unknown> | null {
  if (!user) return null;
  const raw = typeof user.toObject === "function" ? user.toObject() : { ...user };
  const id = raw._id ? String(raw._id) : raw.id ? String(raw.id) : undefined;

  return {
    id,
    _id: id,
    fullName: raw.fullName || "",
    email: raw.email || "",
    emailVerified: Boolean(raw.emailVerified),
    phone: raw.phone || undefined,
    roles: Array.isArray(raw.roles) ? raw.roles : [raw.activeRole || "seeker"],
    activeRole: raw.activeRole || "seeker",
    role: raw.activeRole || "seeker",
    companyName: raw.companyName || undefined,
    jobTitle: raw.jobTitle || undefined,
    skills: Array.isArray(raw.skills) ? raw.skills : [],
    location: raw.location || undefined,
    preferredRadius: typeof raw.preferredRadius === "number" ? raw.preferredRadius : undefined,
    preferredLanguage: raw.preferredLanguage || "en",
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function serializeSeekerProfile(profile: any): Record<string, unknown> | null {
  if (!profile) return null;
  const raw = typeof profile.toObject === "function" ? profile.toObject() : { ...profile };
  const id = raw._id ? String(raw._id) : raw.id ? String(raw.id) : undefined;

  const resume = raw.resume
    ? {
        fileName: raw.resume.fileName,
        fileSizeBytes: raw.resume.fileSizeBytes,
        mimeType: raw.resume.mimeType,
        uploadedAt: raw.resume.uploadedAt,
        scanStatus: raw.resume.scanStatus,
      }
    : undefined;

  return {
    id,
    _id: id,
    userId: raw.userId ? String(raw.userId) : undefined,
    headline: raw.headline || "",
    bio: raw.bio || "",
    categories: Array.isArray(raw.categories) ? raw.categories : [],
    skills: Array.isArray(raw.skills) ? raw.skills : [],
    experienceYears: typeof raw.experienceYears === "number" ? raw.experienceYears : 0,
    education: raw.education || "",
    availability: raw.availability
      ? {
          type: raw.availability.type,
          shifts: raw.availability.shifts || [],
          immediateJoin: Boolean(raw.availability.immediateJoin),
        }
      : undefined,
    expectedPay: raw.expectedPay
      ? {
          min: raw.expectedPay.min,
          max: raw.expectedPay.max,
          period: raw.expectedPay.period,
          currency: raw.expectedPay.currency || "INR",
        }
      : undefined,
    languages: Array.isArray(raw.languages) ? raw.languages : [],
    completionPercentage: typeof raw.completionPercentage === "number" ? raw.completionPercentage : 0,
    resume,
    updatedAt: raw.updatedAt,
  };
}

/**
 * Employer-facing seeker profile view (PRIV-001 & Decision D2).
 * Strictly omits seeker address, coordinates, and storage fileKey.
 */
export function serializeSeekerProfileForEmployer(profile: any): Record<string, unknown> | null {
  if (!profile) return null;
  const raw = typeof profile.toObject === "function" ? profile.toObject() : { ...profile };
  const id = raw._id ? String(raw._id) : raw.id ? String(raw.id) : undefined;

  return {
    id,
    _id: id,
    userId: raw.userId ? String(raw.userId) : undefined,
    headline: raw.headline || "",
    bio: raw.bio || "",
    categories: Array.isArray(raw.categories) ? raw.categories : [],
    skills: Array.isArray(raw.skills) ? raw.skills : [],
    experienceYears: typeof raw.experienceYears === "number" ? raw.experienceYears : 0,
    education: raw.education || "",
    availability: raw.availability
      ? {
          type: raw.availability.type,
          shifts: raw.availability.shifts || [],
          immediateJoin: Boolean(raw.availability.immediateJoin),
        }
      : undefined,
    expectedPay: raw.expectedPay
      ? {
          min: raw.expectedPay.min,
          max: raw.expectedPay.max,
          period: raw.expectedPay.period,
          currency: raw.expectedPay.currency || "INR",
        }
      : undefined,
    languages: Array.isArray(raw.languages) ? raw.languages : [],
    completionPercentage: typeof raw.completionPercentage === "number" ? raw.completionPercentage : 0,
    hasResume: Boolean(raw.resume?.fileKey || raw.resume?.fileName),
    updatedAt: raw.updatedAt,
  };
}

export function serializeApplicationForSeeker(app: any): Record<string, unknown> | null {
  if (!app) return null;
  const raw = typeof app.toObject === "function" ? app.toObject() : { ...app };
  const id = raw._id ? String(raw._id) : raw.id ? String(raw.id) : undefined;

  const hasResume = Boolean(raw.resumeAttachment?.fileKey || raw.resumeAttachment?.fileName);
  const resume = raw.resumeAttachment
    ? {
        fileName: raw.resumeAttachment.fileName,
        fileSizeBytes: raw.resumeAttachment.fileSizeBytes,
        mimeType: raw.resumeAttachment.mimeType,
        submittedAt: raw.resumeAttachment.submittedAt,
      }
    : undefined;

  let profileSnapshot = undefined;
  if (raw.profileSnapshot) {
    const snap = raw.profileSnapshot;
    profileSnapshot = {
      headline: snap.headline || undefined,
      bio: snap.bio || undefined,
      categories: Array.isArray(snap.categories) ? snap.categories : [],
      skills: Array.isArray(snap.skills) ? snap.skills : [],
      experienceYears: typeof snap.experienceYears === "number" ? snap.experienceYears : 0,
      education: snap.education || undefined,
      availability: snap.availability
        ? {
            type: snap.availability.type,
            shifts: snap.availability.shifts || [],
            immediateJoin: Boolean(snap.availability.immediateJoin),
          }
        : undefined,
      expectedPay: snap.expectedPay
        ? {
            min: snap.expectedPay.min,
            max: snap.expectedPay.max,
            period: snap.expectedPay.period,
            currency: snap.expectedPay.currency || "INR",
          }
        : undefined,
      languages: Array.isArray(snap.languages) ? snap.languages : [],
      completionPercentage: snap.completionPercentage ?? 0,
    };
  }

  return {
    id,
    _id: id,
    jobId: raw.jobId,
    seekerId: raw.seekerId ? String(raw.seekerId) : undefined,
    status: raw.status,
    note: raw.note || "",
    hasResume,
    resume,
    profileSnapshot,
    statusHistory: Array.isArray(raw.statusHistory)
      ? raw.statusHistory.map((sh: any) => ({
          status: sh.status,
          at: sh.at,
          by: sh.by ? String(sh.by) : undefined,
          note: sh.note || "",
        }))
      : [],
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

/**
 * Employer-facing applicant serialization (Decision D2).
 * Strictly contains NO seeker coordinates, distance, address or raw storage keys.
 */
export function serializeApplicationForEmployer(app: any): Record<string, unknown> {
  const raw = typeof app.toObject === "function" ? app.toObject() : { ...app };
  const id = raw._id ? String(raw._id) : raw.id ? String(raw.id) : undefined;

  const hasResume = Boolean(raw.resumeAttachment?.fileKey || raw.resumeAttachment?.fileName);
  const resume = raw.resumeAttachment
    ? {
        fileName: raw.resumeAttachment.fileName,
        fileSizeBytes: raw.resumeAttachment.fileSizeBytes,
        mimeType: raw.resumeAttachment.mimeType,
        submittedAt: raw.resumeAttachment.submittedAt,
      }
    : undefined;

  // Clean seekerId if populated
  let seeker: Record<string, unknown> | string | undefined = raw.seekerId ? String(raw.seekerId) : undefined;
  if (raw.seekerId && typeof raw.seekerId === "object") {
    seeker = {
      id: raw.seekerId._id ? String(raw.seekerId._id) : String(raw.seekerId.id),
      _id: raw.seekerId._id ? String(raw.seekerId._id) : String(raw.seekerId.id),
      fullName: raw.seekerId.fullName || "",
      email: raw.seekerId.email || "",
      phone: raw.seekerId.phone || "",
      companyName: raw.seekerId.companyName || undefined,
      jobTitle: raw.seekerId.jobTitle || undefined,
      skills: Array.isArray(raw.seekerId.skills) ? raw.seekerId.skills : [],
      createdAt: raw.seekerId.createdAt,
    };
  }

  // Clean snapshot (D2: strip any possible location/coordinates)
  let profileSnapshot = undefined;
  if (raw.profileSnapshot) {
    const snap = raw.profileSnapshot;
    profileSnapshot = {
      headline: snap.headline || undefined,
      bio: snap.bio || undefined,
      categories: Array.isArray(snap.categories) ? snap.categories : [],
      skills: Array.isArray(snap.skills) ? snap.skills : [],
      experienceYears: typeof snap.experienceYears === "number" ? snap.experienceYears : 0,
      education: snap.education || undefined,
      availability: snap.availability
        ? {
            type: snap.availability.type,
            shifts: snap.availability.shifts || [],
            immediateJoin: Boolean(snap.availability.immediateJoin),
          }
        : undefined,
      expectedPay: snap.expectedPay
        ? {
            min: snap.expectedPay.min,
            max: snap.expectedPay.max,
            period: snap.expectedPay.period,
            currency: snap.expectedPay.currency || "INR",
          }
        : undefined,
      languages: Array.isArray(snap.languages) ? snap.languages : [],
      completionPercentage: snap.completionPercentage ?? 0,
    };
  }

  return {
    id,
    _id: id,
    jobId: raw.jobId,
    seekerId: seeker,
    status: raw.status,
    note: raw.note || "",
    hasResume,
    resume,
    profileSnapshot,
    statusHistory: Array.isArray(raw.statusHistory)
      ? raw.statusHistory.map((sh: any) => ({
          status: sh.status,
          at: sh.at,
          by: sh.by ? String(sh.by) : undefined,
          note: sh.note || "",
        }))
      : [],
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function serializeNotification(notif: any): Record<string, unknown> | null {
  if (!notif) return null;
  const raw = typeof notif.toObject === "function" ? notif.toObject() : { ...notif };
  const id = raw._id ? String(raw._id) : raw.id ? String(raw.id) : undefined;

  return {
    id,
    _id: id,
    userId: raw.userId ? String(raw.userId) : undefined,
    title: raw.title || "",
    message: raw.message || "",
    type: raw.type || "",
    link: raw.link || undefined,
    metadata: raw.metadata || {},
    read: Boolean(raw.read),
    forRole: raw.forRole || undefined,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

/**
 * ADMIN SERIALIZERS (ADMIN-001 Section 5.6 & 8)
 * Strict allow-listing: NO seeker coordinates/addresses, NO resume text/fileKey,
 * NO password hashes, NO TOTP secrets, NO auth tokens.
 */

export function serializeAdminUser(user: any): Record<string, unknown> | null {
  if (!user) return null;
  const raw = typeof user.toObject === "function" ? user.toObject() : { ...user };
  const id = raw._id ? String(raw._id) : raw.id ? String(raw.id) : undefined;

  return {
    id,
    _id: id,
    fullName: raw.fullName || "",
    email: raw.email || "",
    emailVerified: Boolean(raw.emailVerified),
    phone: raw.phone || undefined,
    roles: Array.isArray(raw.roles) ? raw.roles : [raw.activeRole || "seeker"],
    activeRole: raw.activeRole || "seeker",
    status: raw.status || "active",
    moderation: raw.moderation
      ? {
          reasonCode: raw.moderation.reasonCode,
          note: raw.moderation.note,
          by: raw.moderation.by ? String(raw.moderation.by) : undefined,
          at: raw.moderation.at,
          until: raw.moderation.until,
        }
      : undefined,
    companyName: raw.companyName || undefined,
    jobTitle: raw.jobTitle || undefined,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function serializeAdminJob(job: any): Record<string, unknown> | null {
  if (!job) return null;
  const raw = typeof job.toObject === "function" ? job.toObject() : { ...job };
  const id = raw._id ? String(raw._id) : raw.id ? String(raw.id) : undefined;

  return {
    id,
    _id: id,
    title: raw.title || "",
    description: raw.description || "",
    employerId: raw.employerId ? String(raw.employerId) : undefined,
    companyName: raw.companyName || "",
    businessName: raw.businessName || undefined,
    category: raw.category || "",
    jobType: raw.jobType || "",
    salary: raw.salary || undefined,
    status: raw.status,
    moderationStatus: raw.moderationStatus || "clean",
    moderation: raw.moderation
      ? {
          reasonCode: raw.moderation.reasonCode,
          note: raw.moderation.note,
          by: raw.moderation.by ? String(raw.moderation.by) : undefined,
          at: raw.moderation.at,
          previousStatus: raw.moderation.previousStatus,
        }
      : undefined,
    scamScore: raw.scamScore ?? 0,
    scamFlags: Array.isArray(raw.scamFlags) ? raw.scamFlags : [],
    autoFlaggedReason: raw.autoFlaggedReason || undefined,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function serializeAdminReport(report: any): Record<string, unknown> | null {
  if (!report) return null;
  const raw = typeof report.toObject === "function" ? report.toObject() : { ...report };
  const id = raw._id ? String(raw._id) : raw.id ? String(raw.id) : undefined;

  return {
    id,
    _id: id,
    targetType: raw.targetType || "job",
    targetId: raw.targetId ? String(raw.targetId) : undefined,
    jobId: raw.jobId ? String(raw.jobId) : undefined,
    reason: raw.reason,
    details: raw.details || "",
    status: raw.status || "open",
    reporterId: raw.reporterId ? String(raw.reporterId) : undefined,
    claimedBy: raw.claimedBy ? String(raw.claimedBy) : undefined,
    claimedAt: raw.claimedAt,
    version: raw.version ?? 0,
    resolution: raw.resolution
      ? {
          action: raw.resolution.action,
          reasonCode: raw.resolution.reasonCode,
          note: raw.resolution.note,
          by: raw.resolution.by ? String(raw.resolution.by) : undefined,
          at: raw.resolution.at,
          auditLogId: raw.resolution.auditLogId ? String(raw.resolution.auditLogId) : undefined,
        }
      : undefined,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function serializeAdminAuditLog(entry: any): Record<string, unknown> | null {
  if (!entry) return null;
  const raw = typeof entry.toObject === "function" ? entry.toObject() : { ...entry };
  const id = raw._id ? String(raw._id) : raw.id ? String(raw.id) : undefined;

  return {
    id,
    _id: id,
    actorId: raw.actorId ? String(raw.actorId) : undefined,
    actorEmail: raw.actorEmail,
    action: raw.action,
    targetType: raw.targetType,
    targetId: raw.targetId ? String(raw.targetId) : undefined,
    before: raw.before,
    after: raw.after,
    reasonCode: raw.reasonCode,
    note: raw.note,
    ip: raw.ip,
    userAgent: raw.userAgent,
    createdAt: raw.createdAt,
  };
}
