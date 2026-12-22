import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  TextInput,
  ActivityIndicator,
} from "react-native";
import type { JobListItem } from "@workspace/shared";
import { JobCard } from "./JobCard";
import { CategoryFilterBar } from "../filters/CategoryFilterBar";
import { tokens } from "../../theme/tokens";

const { height: SCREEN_HEIGHT } = Dimensions.get("window");

export type SnapLevel = "peek" | "half" | "full";

interface BottomSheetFeedProps {
  jobs: JobListItem[];
  isLoading: boolean;
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
  selectedJob: JobListItem | null;
  onSelectJob: (job: JobListItem) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  radiusKm: number;
  onRadiusChange: (r: number) => void;
}

export function BottomSheetFeed({
  jobs,
  isLoading,
  selectedCategory,
  onSelectCategory,
  selectedJob,
  onSelectJob,
  searchQuery,
  onSearchChange,
  radiusKm,
  onRadiusChange,
}: BottomSheetFeedProps) {
  const [snapLevel, setSnapLevel] = useState<SnapLevel>("half");

  const toggleSnap = () => {
    if (snapLevel === "peek") setSnapLevel("half");
    else if (snapLevel === "half") setSnapLevel("full");
    else setSnapLevel("peek");
  };

  const getSheetHeight = () => {
    switch (snapLevel) {
      case "peek":
        return 130;
      case "half":
        return Math.min(400, SCREEN_HEIGHT * 0.48);
      case "full":
        return SCREEN_HEIGHT * 0.82;
    }
  };

  return (
    <View style={[styles.container, { height: getSheetHeight() }]}>
      {/* Drag Pill / Snap Handle */}
      <TouchableOpacity
        style={styles.handleContainer}
        onPress={toggleSnap}
        accessibilityRole="button"
        accessibilityLabel={"Bottom sheet current level " + snapLevel}
      >
        <View style={styles.handlePill} />
      </TouchableOpacity>

      {/* Header Bar */}
      <View style={styles.headerBar}>
        <View style={styles.headerTextCol}>
          <Text style={styles.headerTitle}>
            {isLoading
              ? "Finding local jobs..."
              : `${jobs.length} Jobs within ${radiusKm} km`}
          </Text>
          <Text style={styles.headerSubtitle}>
            Tap a pin on the map or swipe through listings
          </Text>
        </View>

        {/* Snap Level Indicator Button */}
        <TouchableOpacity
          style={styles.snapToggleButton}
          onPress={toggleSnap}
          accessibilityRole="button"
        >
          <Text style={styles.snapToggleText}>
            {snapLevel === "peek" ? "Expand" : snapLevel === "half" ? "Full" : "Peek"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Category Scroll Filter */}
      <CategoryFilterBar
        selectedCategory={selectedCategory}
        onSelectCategory={onSelectCategory}
      />

      {/* Full Mode Search & Radius Controls */}
      {snapLevel === "full" ? (
        <View style={styles.fullControls}>
          <TextInput
            style={styles.searchInput}
            placeholder="Filter by role (e.g. Cook, Delivery, Cashier)..."
            placeholderTextColor={tokens.colors.slate400}
            value={searchQuery}
            onChangeText={onSearchChange}
          />
          <View style={styles.radiusRow}>
            <Text style={styles.radiusLabel}>Search Radius:</Text>
            {[3, 5, 10, 20].map((r) => (
              <TouchableOpacity
                key={r}
                style={[
                  styles.radiusPill,
                  radiusKm === r && styles.activeRadiusPill,
                ]}
                onPress={() => onRadiusChange(r)}
              >
                <Text
                  style={[
                    styles.radiusPillText,
                    radiusKm === r && styles.activeRadiusPillText,
                  ]}
                >
                  {r} km
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ) : null}

      {/* Job Cards Feed (Visible in half & full modes) */}
      {snapLevel !== "peek" ? (
        <ScrollView
          style={styles.cardList}
          contentContainerStyle={styles.cardListContent}
          showsVerticalScrollIndicator={false}
        >
          {isLoading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={tokens.colors.primary} size="small" />
              <Text style={styles.loadingText}>Fetching neighbourhood jobs...</Text>
            </View>
          ) : jobs.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyIcon}>🔍</Text>
              <Text style={styles.emptyTitle}>No jobs found in this area</Text>
              <Text style={styles.emptyText}>
                Try expanding your search radius or selecting a different category.
              </Text>
            </View>
          ) : (
            jobs.map((job) => (
              <JobCard
                key={job.id || job._id}
                job={job}
                isSelected={selectedJob?.id === job.id || selectedJob?._id === job._id}
                onSelect={() => onSelectJob(job)}
              />
            ))
          )}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: tokens.colors.background,
    borderTopLeftRadius: tokens.radii.xl,
    borderTopRightRadius: tokens.radii.xl,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: tokens.colors.slate200,
    ...tokens.shadows.lg,
    overflow: "hidden",
  },
  handleContainer: {
    width: "100%",
    height: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  handlePill: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: tokens.colors.slate300,
  },
  headerBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: tokens.spacing[4],
    paddingBottom: tokens.spacing[1],
  },
  headerTextCol: {
    flex: 1,
  },
  headerTitle: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "800",
    color: tokens.colors.foreground,
  },
  headerSubtitle: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate500,
    marginTop: 2,
  },
  snapToggleButton: {
    paddingHorizontal: tokens.spacing[3],
    paddingVertical: tokens.spacing[1.5],
    borderRadius: tokens.radii.full,
    backgroundColor: tokens.colors.slate100,
  },
  snapToggleText: {
    fontSize: 11,
    fontWeight: "700",
    color: tokens.colors.slate600,
  },
  fullControls: {
    paddingHorizontal: tokens.spacing[4],
    paddingBottom: tokens.spacing[2],
    gap: tokens.spacing[2],
  },
  searchInput: {
    backgroundColor: tokens.colors.card,
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    borderRadius: tokens.radii.lg,
    paddingHorizontal: tokens.spacing[3.5],
    paddingVertical: tokens.spacing[2.5],
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.foreground,
  },
  radiusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.spacing[2],
  },
  radiusLabel: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "600",
    color: tokens.colors.slate600,
  },
  radiusPill: {
    paddingHorizontal: tokens.spacing[2.5],
    paddingVertical: tokens.spacing[1],
    borderRadius: tokens.radii.full,
    backgroundColor: tokens.colors.slate100,
  },
  activeRadiusPill: {
    backgroundColor: tokens.colors.primary,
  },
  radiusPillText: {
    fontSize: 11,
    fontWeight: "600",
    color: tokens.colors.slate600,
  },
  activeRadiusPillText: {
    color: tokens.colors.ink,
    fontWeight: "800",
  },
  cardList: {
    flex: 1,
  },
  cardListContent: {
    paddingHorizontal: tokens.spacing[4],
    paddingTop: tokens.spacing[2],
    paddingBottom: tokens.spacing[6],
  },
  loadingBox: {
    paddingVertical: tokens.spacing[8],
    alignItems: "center",
    gap: tokens.spacing[2],
  },
  loadingText: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate500,
  },
  emptyBox: {
    paddingVertical: tokens.spacing[8],
    alignItems: "center",
    paddingHorizontal: tokens.spacing[6],
  },
  emptyIcon: {
    fontSize: 36,
    marginBottom: tokens.spacing[2],
  },
  emptyTitle: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "700",
    color: tokens.colors.foreground,
    marginBottom: tokens.spacing[1],
  },
  emptyText: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate500,
    textAlign: "center",
    lineHeight: 18,
  },
});
