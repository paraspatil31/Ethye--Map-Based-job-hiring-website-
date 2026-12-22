import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { useRouter } from "expo-router";
import {
  formatINR,
  formatDistanceKm,
  CATEGORY_METADATA,
  type JobListItem,
} from "@workspace/shared";
import { tokens } from "../../theme/tokens";

interface JobCardProps {
  job: JobListItem;
  isSelected?: boolean;
  onSelect?: () => void;
}

export function JobCard({ job, isSelected, onSelect }: JobCardProps) {
  const router = useRouter();

  const categoryMeta = CATEGORY_METADATA.find(
    (c) => c.slug === job.category
  ) || {
    defaultTitle: String(job.category || "General"),
    color: tokens.colors.primary,
  };

  const handlePress = () => {
    if (onSelect) onSelect();
    const jobId = job.id || job._id;
    if (jobId) {
      router.push(`/jobs/${jobId}`);
    }
  };

  // Format salary
  let payString = "₹ Best in Industry";
  if (job.pay && (job.pay.min || job.pay.max)) {
    if (job.pay.min && job.pay.max) {
      payString = `${formatINR(job.pay.min)} - ${formatINR(job.pay.max)} / ${job.pay.period || "mo"}`;
    } else if (job.pay.min) {
      payString = `From ${formatINR(job.pay.min)} / ${job.pay.period || "mo"}`;
    }
  } else if (job.salary) {
    payString = job.salary;
  }

  // Format distance
  const distanceString =
    typeof job.distance === "number"
      ? formatDistanceKm(job.distance)
      : null;

  return (
    <TouchableOpacity
      style={[styles.card, isSelected && styles.selectedCard]}
      onPress={handlePress}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={`View job ${job.title} at ${job.company}`}
    >
      {/* Top Row: Category Pill & Distance */}
      <View style={styles.topRow}>
        <View
          style={[
            styles.categoryBadge,
            { backgroundColor: `${categoryMeta.color}15` },
          ]}
        >
          <View
            style={[styles.categoryDot, { backgroundColor: categoryMeta.color }]}
          />
          <Text
            style={[styles.categoryText, { color: categoryMeta.color }]}
            numberOfLines={1}
          >
            {categoryMeta.defaultTitle}
          </Text>
        </View>

        {distanceString ? (
          <Text style={styles.distanceBadge}>📍 {distanceString}</Text>
        ) : null}
      </View>

      {/* Title & Company */}
      <Text style={styles.title} numberOfLines={1}>
        {job.title}
      </Text>
      <View style={styles.companyRow}>
        <Text style={styles.company} numberOfLines={1}>
          {job.company}
        </Text>
        {job.verified ? (
          <View style={styles.verifiedBadge}>
            <Text style={styles.verifiedCheck}>✓ Verified</Text>
          </View>
        ) : null}
      </View>

      {/* Location / Neighbourhood */}
      {job.location ? (
        <Text style={styles.locationText} numberOfLines={1}>
          📌 {job.location}
        </Text>
      ) : null}

      {/* Bottom Row: Pay & 1-Tap CTA */}
      <View style={styles.bottomRow}>
        <Text style={styles.payText}>{payString}</Text>
        <Text style={styles.viewLink}>View Details →</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: tokens.colors.card,
    borderRadius: tokens.radii.xl,
    padding: tokens.spacing[4],
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    marginBottom: tokens.spacing[3],
    ...tokens.shadows.sm,
  },
  selectedCard: {
    borderColor: tokens.colors.primary,
    borderWidth: 2,
    backgroundColor: "#FFFCF0",
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: tokens.spacing[2],
  },
  categoryBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: tokens.spacing[2.5],
    paddingVertical: 3,
    borderRadius: tokens.radii.full,
    gap: 5,
  },
  categoryDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  categoryText: {
    fontSize: 11,
    fontWeight: "700",
  },
  distanceBadge: {
    fontSize: 11,
    color: tokens.colors.slate500,
    fontWeight: "600",
  },
  title: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "800",
    color: tokens.colors.foreground,
    marginBottom: 2,
  },
  companyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.spacing[2],
    marginBottom: tokens.spacing[1.5],
  },
  company: {
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.slate600,
    fontWeight: "600",
  },
  verifiedBadge: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: tokens.radii.sm,
  },
  verifiedCheck: {
    fontSize: 10,
    color: "#16A34A",
    fontWeight: "700",
  },
  locationText: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate500,
    marginBottom: tokens.spacing[2.5],
  },
  bottomRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: tokens.colors.slate100,
    paddingTop: tokens.spacing[2.5],
  },
  payText: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "800",
    color: tokens.colors.ink,
  },
  viewLink: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: tokens.colors.slate600,
  },
});
