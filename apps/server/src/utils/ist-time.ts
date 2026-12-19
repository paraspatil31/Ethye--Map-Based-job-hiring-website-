export type WeekDayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface WeeklyHoursSlot {
  day: WeekDayKey;
  open: string; // "HH:MM" 24-hour
  close: string; // "HH:MM" 24-hour
  closed: boolean;
}

const WEEKDAY_MAP: Record<string, WeekDayKey> = {
  Mon: "mon",
  Tue: "tue",
  Wed: "wed",
  Thu: "thu",
  Fri: "fri",
  Sat: "sat",
  Sun: "sun",
};

/**
 * Evaluates whether a business is currently open in IST (Asia/Kolkata).
 * Returns null if structured weeklyHours are not configured.
 */
export function isOpenNowIst(
  weeklyHours?: WeeklyHoursSlot[] | null,
  now: Date = new Date()
): boolean | null {
  if (!Array.isArray(weeklyHours) || weeklyHours.length === 0) {
    return null;
  }

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const weekdayRaw = parts.find((p) => p.type === "weekday")?.value ?? "";
  const hourRaw = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minuteRaw = parts.find((p) => p.type === "minute")?.value ?? "00";

  const dayKey = WEEKDAY_MAP[weekdayRaw];
  if (!dayKey) return null;

  const slot = weeklyHours.find((s) => s.day === dayKey);
  if (!slot) return null;
  if (slot.closed) return false;

  const hh = hourRaw === "24" ? "00" : hourRaw.padStart(2, "0");
  const currentHm = `${hh}:${minuteRaw.padStart(2, "0")}`;

  if (slot.open <= slot.close) {
    return currentHm >= slot.open && currentHm < slot.close;
  }
  // Overnight shift (e.g. 18:00 to 02:00)
  return currentHm >= slot.open || currentHm < slot.close;
}

/**
 * BIZ-002 / BIZ-010: Public cutoff filter for businesses.
 */
export function publicBusinessFilter(): Record<string, unknown> {
  return {
    moderationStatus: { $nin: ["under_review", "actioned"] },
  };
}

/**
 * BIZ-003: Public cutoff filter for active, non-expired offers (IST/UTC instant comparison).
 */
export function publicOfferFilter(now: Date = new Date()): Record<string, unknown> {
  return {
    status: "active",
    moderationStatus: { $nin: ["under_review", "actioned"] },
    startsAt: { $lte: now },
    endsAt: { $gt: now },
  };
}
