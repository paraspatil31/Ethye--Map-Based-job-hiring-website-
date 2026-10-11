/**
 * Internationalization & Formatting Utilities
 *
 * Rules (from I18N-001):
 * - Always use Latin digits (0-9) across all locales for clear Indian readability.
 * - Indian number grouping (1,25,000) via 'en-IN' NumberFormat.
 * - Dates and relative time via standard Intl APIs.
 */

const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const NUMBER_FORMATTER = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 1,
});

/**
 * Format an amount in INR with Indian comma grouping (e.g. ₹25,000, ₹1,50,000).
 */
export function formatMoney(amount: number | null | undefined): string {
  if (amount == null || isNaN(amount)) return '₹0';
  return INR_FORMATTER.format(amount);
}

/**
 * Format a pure number with Indian grouping (e.g. 10,000).
 */
export function formatNumber(val: number | null | undefined): string {
  if (val == null || isNaN(val)) return '0';
  return NUMBER_FORMATTER.format(val);
}

/**
 * Format distance in km or meters with Latin digits and localized suffix.
 */
export function formatDistance(distanceKm: number | null | undefined, locale: string = 'en'): string {
  if (distanceKm == null || isNaN(distanceKm)) return '';
  const numStr = NUMBER_FORMATTER.format(distanceKm);
  const unit = locale === 'hi' || locale === 'mr' ? 'किमी' : 'km';
  return `${numStr} ${unit}`;
}

/**
 * Format distance given in meters.
 */
export function formatDistanceMeters(meters: number | null | undefined, locale: string = 'en'): string {
  if (meters == null || isNaN(meters)) return '';
  if (meters < 1000) {
    const unit = locale === 'hi' || locale === 'mr' ? 'मीटर' : 'm';
    return `${Math.round(meters)} ${unit}`;
  }
  return formatDistance(meters / 1000, locale);
}

/**
 * Format relative time (e.g. "2 hours ago", "कल", "२ दिवसांपूर्वी" -> with Latin digits: "2 days ago", "2 दिन पहले", "2 दिवसांपूर्वी")
 */
export function formatRelativeTime(dateInput: Date | string | number | null | undefined, locale: string = 'en'): string {
  if (!dateInput) return '';
  const date = typeof dateInput === 'string' || typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
  if (isNaN(date.getTime())) return '';

  const now = Date.now();
  const diffSec = Math.round((date.getTime() - now) / 1000);
  const diffMin = Math.round(diffSec / 60);
  const diffHours = Math.round(diffMin / 60);
  const diffDays = Math.round(diffHours / 24);

  // Normalize locale for Intl
  const intlLocale = locale === 'hi' ? 'hi-IN' : locale === 'mr' ? 'mr-IN' : 'en-IN';

  try {
    const rtf = new Intl.RelativeTimeFormat(intlLocale, { numeric: 'auto' });
    if (Math.abs(diffSec) < 60) return rtf.format(diffSec, 'second');
    if (Math.abs(diffMin) < 60) return rtf.format(diffMin, 'minute');
    if (Math.abs(diffHours) < 24) return rtf.format(diffHours, 'hour');
    if (Math.abs(diffDays) < 30) return rtf.format(diffDays, 'day');
    return rtf.format(Math.round(diffDays / 30), 'month');
  } catch {
    // Fallback if Intl is not available
    const absHours = Math.abs(diffHours);
    if (absHours < 24) return `${absHours}h ago`;
    return `${Math.abs(diffDays)}d ago`;
  }
}
