import { useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import {
  THEME_COLORS,
  THEME_RADII,
  THEME_SPACING,
  CATEGORY_METADATA,
  type CategoryMetadata,
} from "@workspace/shared";

export default function HomeScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Brand Hero Card */}
      <View style={styles.heroCard}>
        <View style={styles.logoBadge}>
          <Text style={styles.logoIcon}>📍</Text>
        </View>
        <Text style={styles.heroTitle}>
          Job<Text style={styles.heroHighlight}>Nearby</Text>
        </Text>
        <Text style={styles.heroSubtitle}>
          {t("common:tagline", {
            defaultValue: "Connecting talent with opportunity — right in your neighbourhood.",
          })}
        </Text>
      </View>

      {/* Search Pill */}
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder={t("jobs:searchPlaceholder", { defaultValue: "Search roles (Cook, Cashier, Delivery)..." })}
          placeholderTextColor={THEME_COLORS.mutedForeground}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        <TouchableOpacity
          style={styles.searchButton}
          onPress={() => router.push("/(tabs)/explore")}
        >
          <Text style={styles.searchButtonText}>🔍 {t("common:search", { defaultValue: "Explore" })}</Text>
        </TouchableOpacity>
      </View>

      {/* Category Pills Header */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{t("categories:title", { defaultValue: "Popular Categories" })}</Text>
      </View>

      {/* Horizontal Category Scroll */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoriesScroll}>
        {CATEGORY_METADATA.map((cat: CategoryMetadata) => (
          <TouchableOpacity
            key={cat.slug}
            style={styles.categoryCard}
            onPress={() => router.push("/(tabs)/explore")}
          >
            <View style={[styles.categoryIconCircle, { backgroundColor: cat.color + "20" }]}>
              <Text style={styles.categoryEmoji}>💼</Text>
            </View>
            <Text style={styles.categoryName} numberOfLines={1}>
              {t(`categories:${cat.slug}`, { defaultValue: cat.defaultTitle })}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Quick Map Action Banner */}
      <TouchableOpacity
        style={styles.mapBanner}
        onPress={() => router.push("/(tabs)/explore")}
      >
        <Text style={styles.mapBannerTitle}>🗺️ {t("map:exploreNearby", { defaultValue: "Explore Jobs on Map" })}</Text>
        <Text style={styles.mapBannerSubtitle}>
          {t("map:withinRadius", { defaultValue: "Find opportunities within 5 km of your location" })}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME_COLORS.background,
  },
  content: {
    padding: THEME_SPACING.lg,
    paddingBottom: 40,
  },
  heroCard: {
    backgroundColor: THEME_COLORS.card,
    borderRadius: THEME_RADII.xl,
    padding: THEME_SPACING.xl,
    alignItems: "center",
    marginBottom: THEME_SPACING.lg,
    borderWidth: 1,
    borderColor: THEME_COLORS.border,
  },
  logoBadge: {
    width: 48,
    height: 48,
    borderRadius: THEME_RADII.lg,
    backgroundColor: THEME_COLORS.primaryLight,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: THEME_SPACING.sm,
  },
  logoIcon: {
    fontSize: 24,
  },
  heroTitle: {
    fontSize: 32,
    fontWeight: "800",
    color: THEME_COLORS.foreground,
  },
  heroHighlight: {
    color: THEME_COLORS.primary,
  },
  heroSubtitle: {
    fontSize: 14,
    color: THEME_COLORS.mutedForeground,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 20,
  },
  searchContainer: {
    backgroundColor: THEME_COLORS.card,
    borderRadius: THEME_RADII.lg,
    flexDirection: "row",
    alignItems: "center",
    padding: 6,
    borderWidth: 1,
    borderColor: THEME_COLORS.border,
    marginBottom: THEME_SPACING.xl,
  },
  searchInput: {
    flex: 1,
    paddingHorizontal: THEME_SPACING.md,
    fontSize: 14,
    color: THEME_COLORS.foreground,
  },
  searchButton: {
    backgroundColor: THEME_COLORS.primary,
    borderRadius: THEME_RADII.md,
    paddingHorizontal: THEME_SPACING.lg,
    paddingVertical: THEME_SPACING.sm + 2,
  },
  searchButtonText: {
    color: THEME_COLORS.primaryForeground,
    fontWeight: "700",
    fontSize: 13,
  },
  sectionHeader: {
    marginBottom: THEME_SPACING.md,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: THEME_COLORS.foreground,
  },
  categoriesScroll: {
    marginBottom: THEME_SPACING.xl,
  },
  categoryCard: {
    backgroundColor: THEME_COLORS.card,
    borderRadius: THEME_RADII.lg,
    padding: THEME_SPACING.md,
    marginRight: THEME_SPACING.md,
    alignItems: "center",
    width: 110,
    borderWidth: 1,
    borderColor: THEME_COLORS.border,
  },
  categoryIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  categoryEmoji: {
    fontSize: 18,
  },
  categoryName: {
    fontSize: 12,
    fontWeight: "600",
    color: THEME_COLORS.foreground,
    textAlign: "center",
  },
  mapBanner: {
    backgroundColor: THEME_COLORS.primaryLight,
    borderColor: THEME_COLORS.primary,
    borderWidth: 1,
    borderRadius: THEME_RADII.lg,
    padding: THEME_SPACING.lg,
    alignItems: "center",
  },
  mapBannerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: THEME_COLORS.accentForeground,
  },
  mapBannerSubtitle: {
    fontSize: 12,
    color: THEME_COLORS.mutedForeground,
    marginTop: 4,
  },
});
