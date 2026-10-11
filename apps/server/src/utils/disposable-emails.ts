/**
 * Curated list of popular disposable and temporary email domains.
 * Case-insensitive, subdomain-aware.
 */
export const DISPOSABLE_EMAIL_DOMAINS = new Set<string>([
  "mailinator.com",
  "tempmail.com",
  "temp-mail.org",
  "10minutemail.com",
  "10minutemail.net",
  "guerrillamail.com",
  "guerrillamailblock.com",
  "sharklasers.com",
  "grr.la",
  "guerrillamail.info",
  "guerrillamail.biz",
  "guerrillamail.de",
  "guerrillamail.net",
  "guerrillamail.org",
  "throwawaymail.com",
  "yopmail.com",
  "yopmail.net",
  "yopmail.fr",
  "cool.fr.nf",
  "jetable.fr.nf",
  "dispostable.com",
  "trashmail.com",
  "trashmail.net",
  "trashmail.org",
  "getairmail.com",
  "mohmal.com",
  "mytemp.email",
  "tempail.com",
  "burnermail.io",
  "fakeinbox.com",
  "crazymailing.com",
  "generator.email",
  "dropmail.me",
  "nada.ltd",
  "getnada.com",
  "inboxkitten.com",
  "tempr.email",
  "discard.email",
  "discardmail.com",
  "spambog.com",
  "mailcatch.com",
  "maildrop.cc",
  "mailnesia.com",
  "mintemail.com",
  "trashmail.me",
  "mytempemail.com",
  "emailondeck.com",
  "fastmail.fm",
  "fake-box.com",
  "tmail.ws",
  "mohmal.in",
  "mailpoof.com",
  "internxt.com",
  "inboxbear.com",
]);

/**
 * Checks whether an email belongs to a disposable or throwaway domain.
 * Supports exact domain matching and subdomain checks (e.g., sub.mailinator.com).
 */
export function isDisposable(email: string): boolean {
  if (!email || typeof email !== "string") return false;

  const parts = email.trim().toLowerCase().split("@");
  if (parts.length !== 2) return false;

  const fullDomain = parts[1]!.trim();
  if (!fullDomain) return false;

  // Exact match
  if (DISPOSABLE_EMAIL_DOMAINS.has(fullDomain)) return true;

  // Subdomain match: foo.bar.mailinator.com -> checks bar.mailinator.com, mailinator.com
  const domainSegments = fullDomain.split(".");
  for (let i = 1; i < domainSegments.length - 1; i++) {
    const parentDomain = domainSegments.slice(i).join(".");
    if (DISPOSABLE_EMAIL_DOMAINS.has(parentDomain)) {
      return true;
    }
  }

  return false;
}
