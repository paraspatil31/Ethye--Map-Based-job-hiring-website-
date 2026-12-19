import React, { useState } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { useTranslation } from "react-i18next";
import { CATEGORY_METADATA } from "@workspace/shared";
import { tokens } from "../../theme/tokens";
import { AlertsService, type JobAlert } from "../../services/alerts.service";

interface CreateAlertModalProps {
  visible: boolean;
  onClose: () => void;
  onCreated: (newAlert: JobAlert) => void;
}

const RADIUS_OPTIONS = [2, 5, 10, 20];
const SALARY_OPTIONS = [
  { label: "Any Pay", value: undefined },
  { label: "₹15,000+", value: 15000 },
  { label: "₹25,000+", value: 25000 },
  { label: "₹40,000+", value: 40000 },
];

export function CreateAlertModal({
  visible,
  onClose,
  onCreated,
}: CreateAlertModalProps) {
  const { t } = useTranslation();

  const [locationName, setLocationName] = useState("Kothrud, Pune");
  const [selectedRadius, setSelectedRadius] = useState(10);
  const [selectedCategory, setSelectedCategory] = useState("Retail & Shop Assistant");
  const [minSalary, setMinSalary] = useState<number | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCreate = async () => {
    if (!locationName.trim()) {
      setErrorMsg("Please enter an area or neighbourhood name.");
      return;
    }
    if (!selectedCategory) {
      setErrorMsg("Please select at least one job category.");
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);

    try {
      const created = await AlertsService.createJobAlert({
        locationName: locationName.trim(),
        coords: { lat: 18.5204, lng: 73.8567 },
        radiusKm: selectedRadius,
        categories: [selectedCategory],
        minSalaryMonthly: minSalary,
      });
      onCreated(created);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to create job alert. Limit is 5 alerts.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>
              {t("alerts:createTitle", { defaultValue: "Create Job Alert 🔔" })}
            </Text>
            <TouchableOpacity onPress={onClose} hitSlop={12}>
              <Text style={styles.closeButton}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.scrollBody} contentContainerStyle={styles.scrollContent}>
            {errorMsg ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            ) : null}

            {/* Area / Neighbourhood */}
            <Text style={styles.label}>
              {t("alerts:locationLabel", { defaultValue: "Area / Neighbourhood" })}
            </Text>
            <TextInput
              style={styles.input}
              value={locationName}
              onChangeText={setLocationName}
              placeholder="e.g. Kothrud, Hinjawadi, Bandra"
              placeholderTextColor={tokens.colors.slate400}
            />

            {/* Radius Options */}
            <Text style={styles.label}>
              {t("alerts:radiusLabel", { defaultValue: "Notification Radius" })}
            </Text>
            <View style={styles.chipRow}>
              {RADIUS_OPTIONS.map((r) => {
                const isSelected = selectedRadius === r;
                return (
                  <TouchableOpacity
                    key={r}
                    style={[styles.radiusChip, isSelected && styles.selectedChip]}
                    onPress={() => setSelectedRadius(r)}
                  >
                    <Text
                      style={[styles.chipText, isSelected && styles.selectedChipText]}
                    >
                      Within {r} km
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Category Selector */}
            <Text style={styles.label}>
              {t("alerts:categoryLabel", { defaultValue: "Job Category" })}
            </Text>
            <View style={styles.categoryGrid}>
              {CATEGORY_METADATA.slice(0, 8).map((cat) => {
                const isSelected = selectedCategory === cat.defaultTitle;
                return (
                  <TouchableOpacity
                    key={cat.slug}
                    style={[styles.categoryChip, isSelected && styles.selectedCategoryChip]}
                    onPress={() => setSelectedCategory(cat.defaultTitle)}
                  >
                    <Text
                      style={[
                        styles.categoryChipText,
                        isSelected && styles.selectedCategoryChipText,
                      ]}
                      numberOfLines={1}
                    >
                      {cat.defaultTitle}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Minimum Salary */}
            <Text style={styles.label}>
              {t("alerts:salaryLabel", { defaultValue: "Minimum Monthly Pay" })}
            </Text>
            <View style={styles.chipRow}>
              {SALARY_OPTIONS.map((opt) => {
                const isSelected = minSalary === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.label}
                    style={[styles.radiusChip, isSelected && styles.selectedChip]}
                    onPress={() => setMinSalary(opt.value)}
                  >
                    <Text
                      style={[styles.chipText, isSelected && styles.selectedChipText]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>

          {/* Action Footer */}
          <View style={styles.footer}>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={onClose}
              disabled={submitting}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.submitButton, submitting && styles.disabledButton]}
              onPress={handleCreate}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator size="small" color={tokens.colors.ink} />
              ) : (
                <Text style={styles.submitText}>Save Alert</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: tokens.colors.background,
    borderTopLeftRadius: tokens.radii.xl,
    borderTopRightRadius: tokens.radii.xl,
    maxHeight: "88%",
    paddingBottom: tokens.spacing[6],
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: tokens.spacing[5],
    paddingVertical: tokens.spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.slate200,
  },
  headerTitle: {
    fontSize: tokens.typography.sizes.lg,
    fontWeight: "800",
    color: tokens.colors.ink,
  },
  closeButton: {
    fontSize: 20,
    color: tokens.colors.slate500,
    padding: 4,
  },
  scrollBody: {
    paddingHorizontal: tokens.spacing[5],
  },
  scrollContent: {
    paddingVertical: tokens.spacing[4],
  },
  errorBox: {
    backgroundColor: "#FEE2E2",
    padding: tokens.spacing[3],
    borderRadius: tokens.radii.md,
    marginBottom: tokens.spacing[3],
  },
  errorText: {
    color: "#B91C1C",
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "600",
  },
  label: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: tokens.colors.slate600,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: tokens.spacing[2],
    marginTop: tokens.spacing[3],
  },
  input: {
    borderWidth: 1,
    borderColor: tokens.colors.slate300,
    borderRadius: tokens.radii.lg,
    paddingHorizontal: tokens.spacing[3.5],
    paddingVertical: tokens.spacing[3],
    fontSize: tokens.typography.sizes.base,
    backgroundColor: tokens.colors.card,
    color: tokens.colors.foreground,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: tokens.spacing[2],
  },
  radiusChip: {
    paddingHorizontal: tokens.spacing[3],
    paddingVertical: tokens.spacing[2],
    borderRadius: tokens.radii.full,
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    backgroundColor: tokens.colors.card,
  },
  selectedChip: {
    backgroundColor: tokens.colors.primary,
    borderColor: tokens.colors.primary,
  },
  chipText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: tokens.colors.slate600,
  },
  selectedChipText: {
    color: tokens.colors.ink,
  },
  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: tokens.spacing[2],
  },
  categoryChip: {
    paddingHorizontal: tokens.spacing[3],
    paddingVertical: tokens.spacing[2],
    borderRadius: tokens.radii.lg,
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    backgroundColor: tokens.colors.card,
  },
  selectedCategoryChip: {
    backgroundColor: "#EFF6FF",
    borderColor: "#3B82F6",
  },
  categoryChipText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "600",
    color: tokens.colors.slate700,
  },
  selectedCategoryChipText: {
    color: "#1D4ED8",
    fontWeight: "700",
  },
  footer: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    paddingHorizontal: tokens.spacing[5],
    paddingTop: tokens.spacing[4],
    gap: tokens.spacing[3],
  },
  cancelButton: {
    paddingVertical: tokens.spacing[3],
    paddingHorizontal: tokens.spacing[4],
  },
  cancelText: {
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.slate600,
    fontWeight: "600",
  },
  submitButton: {
    backgroundColor: tokens.colors.primary,
    paddingVertical: tokens.spacing[3],
    paddingHorizontal: tokens.spacing[6],
    borderRadius: tokens.radii.full,
    ...tokens.shadows.sm,
  },
  disabledButton: {
    opacity: 0.6,
  },
  submitText: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "800",
    color: tokens.colors.ink,
  },
});
