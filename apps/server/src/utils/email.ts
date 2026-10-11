/**
 * Normalizes an email address for consistent comparison and deduplication.
 * - Trims leading and trailing whitespace
 * - Converts to lowercase
 * - For Gmail/Googlemail: removes dots in username and ignores anything after '+'
 */
export function normalizeEmail(email: string, options: { normalizeGmail?: boolean } = { normalizeGmail: true }): string {
  if (!email || typeof email !== "string") return "";

  const trimmed = email.trim().toLowerCase();
  const parts = trimmed.split("@");
  if (parts.length !== 2) return trimmed;

  let [user, domain] = parts as [string, string];

  if (options.normalizeGmail && (domain === "gmail.com" || domain === "googlemail.com")) {
    domain = "gmail.com";
    // Strip dots
    user = user.replace(/\./g, "");
    // Strip plus addressing
    const plusIndex = user.indexOf("+");
    if (plusIndex !== -1) {
      user = user.slice(0, plusIndex);
    }
  }

  return `${user}@${domain}`;
}
