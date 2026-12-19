import React from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from "react-native";
import { CATEGORY_METADATA } from "@workspace/shared";
import { tokens } from "../../theme/tokens";

interface CategoryFilterBarProps {
  selectedCategory: string;
  onSelectCategory: (categorySlug: string) => void;
}

export function CategoryFilterBar({
  selectedCategory,
  onSelectCategory,
}: CategoryFilterBarProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.container}
    >
      {/* "All" Chip */}
      <TouchableOpacity
        style={[
          styles.chip,
          selectedCategory === "all" && styles.activeChip,
        ]}
        onPress={() => onSelectCategory("all")}
        accessibilityRole="button"
      >
        <Text
          style={[
            styles.chipText,
            selectedCategory === "all" && styles.activeChipText,
          ]}
        >
          ✨ All Jobs
        </Text>
      </TouchableOpacity>

      {/* 16 Category Chips */}
      {CATEGORY_METADATA.map((cat) => {
        const isSelected = selectedCategory === cat.slug;
        return (
          <TouchableOpacity
            key={cat.slug}
            style={[
              styles.chip,
              isSelected && {
                backgroundColor: cat.color,
                borderColor: cat.color,
              },
            ]}
            onPress={() => onSelectCategory(cat.slug)}
            accessibilityRole="button"
          >
            <View
              style={[
                styles.dot,
                { backgroundColor: isSelected ? "#FFFFFF" : cat.color },
              ]}
            />
            <Text
              style={[
                styles.chipText,
                isSelected && { color: "#FFFFFF", fontWeight: "800" },
              ]}
            >
              {cat.defaultTitle}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: tokens.spacing[4],
    paddingVertical: tokens.spacing[2],
    gap: tokens.spacing[2],
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: tokens.colors.card,
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    borderRadius: tokens.radii.full,
    paddingHorizontal: tokens.spacing[3.5],
    paddingVertical: tokens.spacing[1.5],
    gap: 6,
    height: 36,
  },
  activeChip: {
    backgroundColor: tokens.colors.primary,
    borderColor: tokens.colors.primary,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  chipText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: tokens.colors.foreground,
  },
  activeChipText: {
    color: tokens.colors.ink,
    fontWeight: "800",
  },
});
