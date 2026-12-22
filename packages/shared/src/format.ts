/**
 * Currency, Distance & Time Formatting Utilities
 * Adheres strictly to Indian numbering grouping and Latin digits across all locales.
 */

const INR_FORMATTER = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const NUMBER_FORMATTER = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 1,
});

/**
 * Format an amount in INR with Indian comma grouping (e.g. ₹25,000, ₹1,50,000).
 */
export function formatMoney(amount: number | null | undefined): string {
  if (amount == null || isNaN(amount)) return "₹0";
  return INR_FORMATTER.format(amount);
}

/**
 * Format a number with Indian grouping (e.g. 10,000).
 */
export function formatNumber(val: number | null | undefined): string {
  if (val == null || isNaN(val)) return "0";
  return NUMBER_FORMATTER.format(val);
}

/**
 * Format distance in km with Latin digits and localized suffix.
 */
export function formatDistance(distanceKm: number | null | undefined, locale: string = "en"): string {
  if (distanceKm == null || isNaN(distanceKm)) return "";
  const numStr = NUMBER_FORMATTER.format(distanceKm);
  const unit = locale === "hi" || locale === "mr" ? "किमी" : "km";
  return `${numStr} ${unit}`;
}

/**
 * Format distance given in meters.
 */
export function formatDistanceMeters(meters: number | null | undefined, locale: string = "en"): string {
  if (meters == null || isNaN(meters)) return "";
  if (meters < 1000) {
    const unit = locale === "hi" || locale === "mr" ? "मीटर" : "m";
    return `${Math.round(meters)} ${unit}`;
  }
  return formatDistance(meters / 1000, locale);
}

/**
 * Format structured salary pay range (e.g. ₹20,000 - ₹25,000 / month)
 */
export function formatSalaryRange(pay?: {
  min?: number;
  max?: number;
  period?: "hour" | "day" | "week" | "month" | "year";
  currency?: string;
}): string {
  if (!pay || (!pay.min && !pay.max)) return "Competitive";
  const periodMap = {
    hour: "/hr",
    day: "/day",
    week: "/wk",
    month: "/mo",
    year: "/yr",
  };
  const periodSuffix = pay.period ? periodMap[pay.period] || "/mo" : "/mo";

  if (pay.min && pay.max && pay.min !== pay.max) {
    return `${formatMoney(pay.min)} - ${formatMoney(pay.max)}${periodSuffix}`;
  }
  return `${formatMoney(pay.min || pay.max)}${periodSuffix}`;
}

export const formatINR = formatMoney;
export const formatDistanceKm = formatDistance;

