/**
 * JobNearby Design System Tokens
 * Matched 1:1 with apps/client/src/index.css
 */

export const THEME_COLORS = {
  primary: "#F59E0B", // Golden Amber (HSL 45 96% 53%)
  primaryForeground: "#0F172A", // Dark Slate (HSL 222 47% 11%)
  primaryLight: "#FEF9C3", // Light Amber Tint
  secondary: "#F1F5F9",
  secondaryForeground: "#1E293B",
  background: "#F8F8F8",
  foreground: "#0F172A",
  card: "#FFFFFF",
  cardForeground: "#0F172A",
  border: "#E2E8F0",
  muted: "#F1F5F9",
  mutedForeground: "#64748B",
  accent: "#FEF3C7",
  accentForeground: "#78350F",
  destructive: "#EF4444",
  destructiveForeground: "#FFFFFF",
  success: "#10B981",
  successForeground: "#FFFFFF",
} as const;

export const THEME_RADII = {
  none: 0,
  sm: 6,
  md: 8,
  lg: 10, // Default card/button radius (0.625rem)
  xl: 14,
  full: 9999,
} as const;

export const THEME_SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  "2xl": 24,
  "3xl": 32,
} as const;

export const THEME_FONTS = {
  heading: "Sora",
  body: "Inter",
  devanagari: "NotoSansDevanagari",
} as const;
