export const SNOOZE_STORAGE_KEY = "pwa_install_snoozed_until";
export const VISIT_COUNT_KEY = "jn_visit_count";
export const ENGAGED_KEY = "jn_user_engaged";
export const SNOOZE_DAYS = 7;

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function isIosDevice(): boolean {
  if (typeof navigator === "undefined" || !navigator.userAgent) return false;
  return /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export function isSnoozed(): boolean {
  try {
    const snoozedUntil = localStorage.getItem(SNOOZE_STORAGE_KEY);
    if (!snoozedUntil) return false;
    return Date.now() < Number(snoozedUntil);
  } catch {
    return false;
  }
}

export function snoozePrompt(days = SNOOZE_DAYS): void {
  try {
    const until = Date.now() + days * 24 * 60 * 60 * 1000;
    localStorage.setItem(SNOOZE_STORAGE_KEY, String(until));
  } catch {}
}

export function markUserEngaged(): void {
  try {
    localStorage.setItem(ENGAGED_KEY, "true");
  } catch {}
}

export function isUserEngaged(): boolean {
  try {
    const engaged = localStorage.getItem(ENGAGED_KEY) === "true";
    const visits = Number(localStorage.getItem(VISIT_COUNT_KEY) || "1");
    return engaged || visits >= 2;
  } catch {
    return false;
  }
}

export function recordVisit(): number {
  try {
    const current = Number(localStorage.getItem(VISIT_COUNT_KEY) || "0");
    const next = current + 1;
    localStorage.setItem(VISIT_COUNT_KEY, String(next));
    return next;
  } catch {
    return 1;
  }
}
