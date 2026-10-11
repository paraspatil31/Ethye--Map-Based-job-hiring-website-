export type CanonicalRole = "seeker" | "recruiter";

/**
 * Normalizes input role string to canonical "seeker" | "recruiter".
 * Accepts "employer" as a user-facing alias for "recruiter".
 * Returns null if input is invalid.
 */
export function normalizeRole(role: unknown): CanonicalRole | null {
  if (typeof role !== "string") return null;
  const lower = role.trim().toLowerCase();
  if (lower === "seeker") return "seeker";
  if (lower === "recruiter" || lower === "employer") return "recruiter";
  return null;
}
