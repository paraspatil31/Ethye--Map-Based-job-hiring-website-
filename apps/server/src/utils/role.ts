export type CanonicalRole = "seeker" | "recruiter";
export type StoredRole = "seeker" | "recruiter" | "admin";

export const PUBLIC_ROLES: readonly CanonicalRole[] = ["seeker", "recruiter"] as const;
export const STORED_ROLES: readonly StoredRole[] = ["seeker", "recruiter", "admin"] as const;

/**
 * Normalizes input role string to canonical "seeker" | "recruiter".
 * Accepts "employer" as a user-facing alias for "recruiter".
 * Strictly rejects "admin" and any non-public role with null.
 */
export function normalizeRole(role: unknown): CanonicalRole | null {
  if (typeof role !== "string") return null;
  const lower = role.trim().toLowerCase();
  if (lower === "seeker") return "seeker";
  if (lower === "recruiter" || lower === "employer") return "recruiter";
  return null;
}
