/**
 * Single source of truth for public job visibility (ADMIN-001 §6.1).
 * Strictly excludes jobs that are:
 * - status !== 'active' (e.g. paused, draft, filled, expired, removed)
 * - isActive === false
 * - moderationStatus is 'under_review' or 'actioned'
 */
export function publicJobFilter(
  additionalFilter: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    ...additionalFilter,
    isActive: { $ne: false },
    status: "active",
    moderationStatus: { $nin: ["under_review", "actioned"] },
  };
}

/**
 * Validates if an already loaded job is publicly visible.
 */
export function isJobPubliclyVisible(
  job:
    | {
        status?: string;
        isActive?: boolean;
        moderationStatus?: string;
      }
    | null
    | undefined
): boolean {
  if (!job) return false;
  if (job.status !== "active") return false;
  if (job.isActive === false) return false;
  if (
    job.moderationStatus === "under_review" ||
    job.moderationStatus === "actioned"
  ) {
    return false;
  }
  return true;
}
