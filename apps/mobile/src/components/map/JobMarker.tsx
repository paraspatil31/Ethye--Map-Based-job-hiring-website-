import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { CATEGORY_METADATA, formatINR, type JobListItem } from "@workspace/shared";
import { tokens } from "../../theme/tokens";

interface JobMarkerProps {
  job: JobListItem;
  isSelected?: boolean;
  onPress?: () => void;
}

export function JobMarker({ job, isSelected, onPress }: JobMarkerProps) {
  const categoryMeta = CATEGORY_METADATA.find(
    (c) => c.slug === job.category
  ) || {
    defaultTitle: "Job",
    color: tokens.colors.primary,
  };

  let payLabel = "";
  if (job.pay?.min) {
    payLabel = formatINR(job.pay.min);
  }

  return (
    <TouchableOpacity
      style={[styles.container, isSelected && styles.selectedContainer]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <View
        style={[
          styles.bubble,
          { borderColor: categoryMeta.color },
          isSelected && styles.selectedBubble,
        ]}
      >
        <View
          style={[styles.categoryDot, { backgroundColor: categoryMeta.color }]}
        />
        <Text style={styles.titleText} numberOfLines={1}>
          {job.title}
        </Text>
        {payLabel ? (
          <Text style={styles.payText}>{payLabel}</Text>
        ) : null}
      </View>
      <View
        style={[
          styles.arrow,
          { borderTopColor: isSelected ? tokens.colors.primary : "#FFFFFF" },
        ]}
      />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
  },
  selectedContainer: {
    transform: [{ scale: 1.15 }],
    zIndex: 999,
  },
  bubble: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: tokens.colors.card,
    borderRadius: tokens.radii.full,
    paddingHorizontal: tokens.spacing[2.5],
    paddingVertical: tokens.spacing[1],
    borderWidth: 2,
    gap: 5,
    ...tokens.shadows.md,
  },
  selectedBubble: {
    borderColor: tokens.colors.primary,
    backgroundColor: "#FFFBEB",
  },
  categoryDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  titleText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: tokens.colors.foreground,
    maxWidth: 110,
  },
  payText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#16A34A",
  },
  arrow: {
    width: 0,
    height: 0,
    backgroundColor: "transparent",
    borderStyle: "solid",
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 6,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
  },
});
