import {
  THEME_COLORS,
  THEME_RADII,
  THEME_SPACING,
  THEME_FONTS,
} from "@workspace/shared";

export { THEME_COLORS, THEME_RADII, THEME_SPACING, THEME_FONTS };

export const tokens = {
  colors: {
    ...THEME_COLORS,
    ink: THEME_COLORS.primaryForeground,
    slate50: "#F8FAFC",
    slate100: "#F1F5F9",
    slate200: "#E2E8F0",
    slate300: "#CBD5E1",
    slate400: "#94A3B8",
    slate500: "#64748B",
    slate600: "#475569",
    slate700: "#334155",
    slate800: "#1E293B",
    slate900: "#0F172A",
  },
  radii: THEME_RADII,
  spacing: {
    1: 4,
    1.5: 6,
    2: 8,
    2.5: 10,
    3: 12,
    3.5: 14,
    4: 16,
    5: 20,
    6: 24,
    8: 32,
    10: 40,
    12: 48,
    ...THEME_SPACING,
  },
  typography: {
    fonts: THEME_FONTS,
    sizes: {
      xs: 12,
      sm: 14,
      base: 16,
      lg: 18,
      xl: 20,
      "2xl": 24,
      "3xl": 30,
    },
  },
  shadows: {
    sm: {
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 2,
      elevation: 2,
    },
    md: {
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 4,
    },
    lg: {
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.15,
      shadowRadius: 8,
      elevation: 8,
    },
  },
};

export const styles = {
  container: {
    flex: 1,
    backgroundColor: THEME_COLORS.background,
  },
  card: {
    backgroundColor: THEME_COLORS.card,
    borderRadius: THEME_RADII.lg,
    padding: THEME_SPACING.lg,
    borderColor: THEME_COLORS.border,
    borderWidth: 1,
  },
  primaryButton: {
    backgroundColor: THEME_COLORS.primary,
    borderRadius: THEME_RADII.lg,
    paddingVertical: THEME_SPACING.md,
    paddingHorizontal: THEME_SPACING.xl,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  primaryButtonText: {
    color: THEME_COLORS.primaryForeground,
    fontWeight: "700" as const,
    fontSize: 16,
  },
};
