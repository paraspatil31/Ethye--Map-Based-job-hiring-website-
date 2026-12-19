import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { THEME_COLORS } from "@workspace/shared";
import { tokens } from "../theme/tokens";
import { markHeroSeenInSession } from "../services/linking";

export default function HeroScreen() {
  const router = useRouter();
  const { t, i18n } = useTranslation(["common", "nav", "auth"]);

  const handleExplore = () => {
    markHeroSeenInSession();
    router.replace("/(tabs)");
  };

  const handleSignIn = () => {
    router.push("/(auth)/login");
  };

  const changeLanguage = (lang: string) => {
    i18n.changeLanguage(lang);
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Bar with Language Selector */}
        <View style={styles.topBar}>
          <View style={styles.langPills}>
            <TouchableOpacity
              style={[
                styles.langPill,
                i18n.language === "en" && styles.langPillActive,
              ]}
              onPress={() => changeLanguage("en")}
            >
              <Text
                style={[
                  styles.langPillText,
                  i18n.language === "en" && styles.langPillTextActive,
                ]}
              >
                EN
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.langPill,
                i18n.language === "hi" && styles.langPillActive,
              ]}
              onPress={() => changeLanguage("hi")}
            >
              <Text
                style={[
                  styles.langPillText,
                  i18n.language === "hi" && styles.langPillTextActive,
                ]}
              >
                हिन्दी
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.langPill,
                i18n.language === "mr" && styles.langPillActive,
              ]}
              onPress={() => changeLanguage("mr")}
            >
              <Text
                style={[
                  styles.langPillText,
                  i18n.language === "mr" && styles.langPillTextActive,
                ]}
              >
                मराठी
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Hero Illustration / Brand Badge */}
        <View style={styles.heroCenter}>
          <View style={styles.logoBadge}>
            <Text style={styles.logoIcon}>📍</Text>
          </View>

          <Text style={styles.brandTitle}>JobNearby</Text>

          <Text style={styles.headline}>
            {t("common:heroTitle", "Local Jobs Within Walking Distance")}
          </Text>

          <Text style={styles.subheadline}>
            {t(
              "common:heroSubtitle",
              "Discover open positions around your neighborhood in Pune & Mumbai. Connect directly with shop owners and managers over WhatsApp or Call."
            )}
          </Text>
        </View>

        {/* Key Feature Cards */}
        <View style={styles.featuresList}>
          <View style={styles.featureCard}>
            <View style={styles.featureIconBox}>
              <Text style={styles.featureIcon}>🗺️</Text>
            </View>
            <View style={styles.featureTextCol}>
              <Text style={styles.featureTitle}>
                {t("common:mapFirstTitle", "Interactive Map View")}
              </Text>
              <Text style={styles.featureDesc}>
                {t(
                  "common:mapFirstDesc",
                  "See retail, salon, delivery, and restaurant jobs plotted right on the neighbourhood map."
                )}
              </Text>
            </View>
          </View>

          <View style={styles.featureCard}>
            <View style={styles.featureIconBox}>
              <Text style={styles.featureIcon}>💬</Text>
            </View>
            <View style={styles.featureTextCol}>
              <Text style={styles.featureTitle}>
                {t("common:directContactTitle", "Direct Call & WhatsApp")}
              </Text>
              <Text style={styles.featureDesc}>
                {t(
                  "common:directContactDesc",
                  "No corporate middlemen. Reach hiring managers directly for fast walk-in interviews."
                )}
              </Text>
            </View>
          </View>

          <View style={styles.featureCard}>
            <View style={styles.featureIconBox}>
              <Text style={styles.featureIcon}>⚡</Text>
            </View>
            <View style={styles.featureTextCol}>
              <Text style={styles.featureTitle}>
                {t("common:noResumeTitle", "No Résumé Needed")}
              </Text>
              <Text style={styles.featureDesc}>
                {t(
                  "common:noResumeDesc",
                  "Apply in 1 tap using your simple local skills snapshot. Completely free."
                )}
              </Text>
            </View>
          </View>
        </View>

        {/* Action Buttons */}
        <View style={styles.actionContainer}>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={handleExplore}
            accessibilityRole="button"
            accessibilityLabel="Explore nearby jobs"
          >
            <Text style={styles.primaryButtonText}>
              {t("nav:explore", "Explore Jobs on Map →")}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={handleSignIn}
            accessibilityRole="button"
            accessibilityLabel="Sign in or register"
          >
            <Text style={styles.secondaryButtonText}>
              {t("auth:signInOrRegister", "Sign In / Create Account")}
            </Text>
          </TouchableOpacity>

          <Text style={styles.privacyGuarantee}>
            🔒 100% Privacy: Your exact location is never shared with employers.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME_COLORS.background,
  },
  scrollContent: {
    padding: tokens.spacing[5],
    paddingTop: Platform.OS === "android" ? tokens.spacing[8] : tokens.spacing[6],
    paddingBottom: tokens.spacing[8],
  },
  topBar: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginBottom: tokens.spacing[4],
  },
  langPills: {
    flexDirection: "row",
    backgroundColor: tokens.colors.slate100,
    borderRadius: tokens.radii.full,
    padding: 3,
  },
  langPill: {
    paddingVertical: 5,
    paddingHorizontal: tokens.spacing[3],
    borderRadius: tokens.radii.full,
  },
  langPillActive: {
    backgroundColor: THEME_COLORS.card,
    ...tokens.shadows.sm,
  },
  langPillText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "600",
    color: tokens.colors.slate600,
  },
  langPillTextActive: {
    color: tokens.colors.ink,
    fontWeight: "700",
  },
  heroCenter: {
    alignItems: "center",
    marginBottom: tokens.spacing[6],
  },
  logoBadge: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: THEME_COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: tokens.spacing[3],
    ...tokens.shadows.md,
  },
  logoIcon: {
    fontSize: 32,
  },
  brandTitle: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "800",
    color: tokens.colors.slate500,
    letterSpacing: 2,
    textTransform: "uppercase",
    marginBottom: tokens.spacing[1.5],
  },
  headline: {
    fontSize: 26,
    fontWeight: "800",
    color: THEME_COLORS.foreground,
    textAlign: "center",
    lineHeight: 32,
    marginBottom: tokens.spacing[3],
  },
  subheadline: {
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.slate600,
    textAlign: "center",
    lineHeight: 22,
    paddingHorizontal: tokens.spacing[2],
  },
  featuresList: {
    gap: tokens.spacing[3.5],
    marginBottom: tokens.spacing[6],
  },
  featureCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: THEME_COLORS.card,
    borderRadius: tokens.radii.xl,
    padding: tokens.spacing[4],
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    gap: tokens.spacing[3.5],
    ...tokens.shadows.sm,
  },
  featureIconBox: {
    width: 44,
    height: 44,
    borderRadius: tokens.radii.lg,
    backgroundColor: tokens.colors.slate100,
    alignItems: "center",
    justifyContent: "center",
  },
  featureIcon: {
    fontSize: 22,
  },
  featureTextCol: {
    flex: 1,
  },
  featureTitle: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "700",
    color: THEME_COLORS.foreground,
    marginBottom: 2,
  },
  featureDesc: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate500,
    lineHeight: 18,
  },
  actionContainer: {
    gap: tokens.spacing[3],
    alignItems: "center",
  },
  primaryButton: {
    backgroundColor: THEME_COLORS.primary,
    borderRadius: tokens.radii.lg,
    paddingVertical: tokens.spacing[4],
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
    width: "100%",
    ...tokens.shadows.md,
  },
  primaryButtonText: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "800",
    color: tokens.colors.ink,
  },
  secondaryButton: {
    backgroundColor: THEME_COLORS.card,
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    borderRadius: tokens.radii.lg,
    paddingVertical: tokens.spacing[3.5],
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    width: "100%",
  },
  secondaryButtonText: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "700",
    color: THEME_COLORS.foreground,
  },
  privacyGuarantee: {
    fontSize: 11,
    color: tokens.colors.slate400,
    textAlign: "center",
    marginTop: tokens.spacing[2],
  },
});
