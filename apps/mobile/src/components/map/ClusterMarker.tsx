import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import type { ClusterTier } from "@workspace/shared";
import { tokens } from "../../theme/tokens";

interface ClusterMarkerProps {
  count: number;
  tier: ClusterTier;
  onPress?: () => void;
}

export function ClusterMarker({ count, tier, onPress }: ClusterMarkerProps) {
  return (
    <TouchableOpacity
      style={[
        styles.clusterOuter,
        { backgroundColor: `${tier.color}30` },
      ]}
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={`Cluster of ${count} jobs. Tap to zoom in.`}
    >
      <View
        style={[
          styles.clusterInner,
          { backgroundColor: tier.color },
        ]}
      >
        <Text style={styles.countText}>{count}</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  clusterOuter: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  clusterInner: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    ...tokens.shadows.sm,
  },
  countText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#FFFFFF",
  },
});
