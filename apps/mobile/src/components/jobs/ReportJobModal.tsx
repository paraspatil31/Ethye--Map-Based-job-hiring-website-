import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import type { JobListItem } from "@workspace/shared";
import { JobsService } from "../../services/jobs.service";
import { tokens } from "../../theme/tokens";

interface ReportJobModalProps {
  visible: boolean;
  job: JobListItem;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

interface ReportOption {
  key: string;
  icon: string;
  label: string;
  sublabel: string;
  isHighSeverity?: boolean;
}

const REPORT_OPTIONS: ReportOption[] = [
  {
    key: "asking_for_money",
    icon: "💰",
    label: "Asking for money / deposit",
    sublabel: "Requested registration fee, uniform charge, or training money",
    isHighSeverity: true,
  },
  {
    key: "fake_job_or_employer",
    icon: "🏢",
    label: "Fake job or company",
    sublabel: "Company does not exist or office address is bogus",
  },
  {
    key: "incorrect_details",
    icon: "⚠️",
    label: "Incorrect or misleading details",
    sublabel: "Actual pay, role, or timings differ drastically from listing",
  },
  {
    key: "harassment_or_offensive",
    icon: "🛑",
    label: "Harassment or offensive behavior",
    sublabel: "Inappropriate communication, language, or discrimination",
    isHighSeverity: true,
  },
  {
    key: "other",
    icon: "📝",
    label: "Other suspicious issue",
    sublabel: "Any other safety concern not listed above",
  },
];

export function ReportJobModal({
  visible,
  job,
  onClose,
  onSuccess,
}: ReportJobModalProps) {
  const [selectedReason, setSelectedReason] = useState<string>("asking_for_money");
  const [details, setDetails] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const jobId = job.id || job._id || "";

  const handleSubmit = async () => {
    if (!jobId) return;
    if (!selectedReason) {
      setErrorMessage("Please select a reason for reporting this job.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const result = await JobsService.reportJob(jobId, selectedReason, details);
      if (result.success) {
        onSuccess(result.message || "Thank you. Your report has been submitted for moderation.");
      } else {
        setErrorMessage(result.message);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || "Failed to submit report. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.backdrop}
      >
        <View style={styles.sheetContainer}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.headerTitleGroup}>
              <Text style={styles.sheetTitle}>🚩 Report this Listing</Text>
              <Text style={styles.sheetSubtitle} numberOfLines={1}>
                {job.title} • {job.company}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeButton}
              accessibilityRole="button"
              accessibilityLabel="Close report modal"
            >
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Error Message */}
            {errorMessage ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>⚠️ {errorMessage}</Text>
              </View>
            ) : null}

            {/* Zero Tolerance Notice */}
            <View style={styles.safetyBox}>
              <Text style={styles.safetyHeading}>🛡️ Safety Guarantee</Text>
              <Text style={styles.safetyBody}>
                JobNearby is 100% free for job seekers. Employers asking for money or deposits are immediately investigated and removed.
              </Text>
            </View>

            <Text style={styles.sectionLabel}>Select the reason for reporting:</Text>

            {/* Reasons List */}
            <View style={styles.reasonsList}>
              {REPORT_OPTIONS.map((opt) => {
                const isSelected = selectedReason === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={[
                      styles.reasonCard,
                      isSelected && styles.reasonCardSelected,
                    ]}
                    onPress={() => setSelectedReason(opt.key)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: isSelected }}
                  >
                    <Text style={styles.reasonIcon}>{opt.icon}</Text>
                    <View style={styles.reasonTextContainer}>
                      <View style={styles.reasonTitleRow}>
                        <Text
                          style={[
                            styles.reasonLabel,
                            isSelected && styles.reasonLabelSelected,
                          ]}
                        >
                          {opt.label}
                        </Text>
                        {opt.isHighSeverity ? (
                          <View style={styles.priorityBadge}>
                            <Text style={styles.priorityBadgeText}>Urgent</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.reasonSublabel}>{opt.sublabel}</Text>
                    </View>
                    <View
                      style={[
                        styles.radioCircle,
                        isSelected && styles.radioCircleSelected,
                      ]}
                    >
                      {isSelected ? <View style={styles.radioInnerDot} /> : null}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Additional details */}
            <View style={styles.detailsGroup}>
              <Text style={styles.sectionLabel}>
                Additional details (optional):
              </Text>
              <TextInput
                style={styles.detailsInput}
                placeholder="Share any messages, phone calls, or context that will help our safety team..."
                placeholderTextColor={tokens.colors.slate400}
                multiline
                numberOfLines={3}
                value={details}
                onChangeText={setDetails}
                maxLength={500}
              />
              <Text style={styles.charCount}>{details.length}/500</Text>
            </View>
          </ScrollView>

          {/* Footer Actions */}
          <View style={styles.footerRow}>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={onClose}
              disabled={isSubmitting}
              accessibilityRole="button"
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.submitButton, isSubmitting && styles.submitButtonDisabled]}
              onPress={handleSubmit}
              disabled={isSubmitting}
              accessibilityRole="button"
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.submitButtonText}>Submit Report</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.65)",
    justifyContent: "flex-end",
  },
  sheetContainer: {
    backgroundColor: tokens.colors.card,
    borderTopLeftRadius: tokens.radii.xl,
    borderTopRightRadius: tokens.radii.xl,
    maxHeight: "85%",
    paddingBottom: Platform.OS === "ios" ? 34 : 20,
    ...tokens.shadows.lg,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: tokens.spacing[4],
    paddingTop: tokens.spacing[4],
    paddingBottom: tokens.spacing[3],
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.slate100,
  },
  headerTitleGroup: {
    flex: 1,
    marginRight: tokens.spacing[2],
  },
  sheetTitle: {
    fontSize: tokens.typography.sizes.lg,
    fontWeight: "800",
    color: tokens.colors.foreground,
  },
  sheetSubtitle: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate500,
    marginTop: 2,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: tokens.colors.slate100,
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: {
    fontSize: 14,
    color: tokens.colors.slate600,
    fontWeight: "bold",
  },
  bodyScroll: {
    maxHeight: 450,
  },
  bodyContent: {
    padding: tokens.spacing[4],
    gap: tokens.spacing[3],
  },
  errorBanner: {
    backgroundColor: "#FEE2E2",
    borderRadius: tokens.radii.md,
    padding: tokens.spacing[3],
    borderWidth: 1,
    borderColor: "#FCA5A5",
  },
  errorText: {
    color: "#B91C1C",
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "600",
  },
  safetyBox: {
    backgroundColor: "#EFF6FF",
    borderRadius: tokens.radii.md,
    padding: tokens.spacing[3],
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  safetyHeading: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: "#1E40AF",
    marginBottom: 2,
  },
  safetyBody: {
    fontSize: 12,
    color: "#1E3A8A",
    lineHeight: 17,
  },
  sectionLabel: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: tokens.colors.slate600,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  reasonsList: {
    gap: tokens.spacing[2],
  },
  reasonCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1.5,
    borderColor: tokens.colors.slate200,
    borderRadius: tokens.radii.lg,
    padding: tokens.spacing[3],
    gap: tokens.spacing[3],
  },
  reasonCardSelected: {
    backgroundColor: "#FEF2F2",
    borderColor: "#EF4444",
  },
  reasonIcon: {
    fontSize: 20,
  },
  reasonTextContainer: {
    flex: 1,
  },
  reasonTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  reasonLabel: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "700",
    color: tokens.colors.foreground,
  },
  reasonLabelSelected: {
    color: "#991B1B",
  },
  priorityBadge: {
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: tokens.radii.sm,
  },
  priorityBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#B91C1C",
  },
  reasonSublabel: {
    fontSize: 11,
    color: tokens.colors.slate500,
    marginTop: 2,
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: tokens.colors.slate300,
    alignItems: "center",
    justifyContent: "center",
  },
  radioCircleSelected: {
    borderColor: "#EF4444",
  },
  radioInnerDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#EF4444",
  },
  detailsGroup: {
    gap: 6,
  },
  detailsInput: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    borderRadius: tokens.radii.md,
    padding: tokens.spacing[3],
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.foreground,
    textAlignVertical: "top",
    minHeight: 70,
  },
  charCount: {
    fontSize: 10,
    color: tokens.colors.slate400,
    textAlign: "right",
  },
  footerRow: {
    flexDirection: "row",
    gap: tokens.spacing[3],
    paddingHorizontal: tokens.spacing[4],
    paddingTop: tokens.spacing[3],
    borderTopWidth: 1,
    borderTopColor: tokens.colors.slate100,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: tokens.spacing[3],
    borderRadius: tokens.radii.lg,
    borderWidth: 1,
    borderColor: tokens.colors.slate300,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelButtonText: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "600",
    color: tokens.colors.slate700,
  },
  submitButton: {
    flex: 2,
    backgroundColor: "#DC2626",
    paddingVertical: tokens.spacing[3],
    borderRadius: tokens.radii.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
