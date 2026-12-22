import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { useRouter } from "expo-router";
import type { JobListItem } from "@workspace/shared";
import { useAuth } from "../../context/AuthContext";
import { ApplicationService } from "../../services/application.service";
import { tokens } from "../../theme/tokens";

interface QuickApplyModalProps {
  visible: boolean;
  job: JobListItem;
  onClose: () => void;
  onSuccess: () => void;
}

const QUICK_NOTES = [
  "⚡ Available to join immediately",
  "📍 Live in the same neighbourhood",
  "🌟 Have previous relevant experience",
  "🚗 Have own two-wheeler & license",
];

export function QuickApplyModal({
  visible,
  job,
  onClose,
  onSuccess,
}: QuickApplyModalProps) {
  const router = useRouter();
  const { user, isAuthenticated } = useAuth();

  const [selectedNote, setSelectedNote] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleApply = async () => {
    if (!isAuthenticated || !user) {
      onClose();
      router.push("/(auth)/login");
      return;
    }

    const jobId = job.id || job._id;
    if (!jobId) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await ApplicationService.applyToJob(jobId, {
        note: selectedNote || undefined,
      });
      onSuccess();
    } catch (err: any) {
      setErrorMessage(
        err?.message || "Failed to submit application. You may have already applied."
      );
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
      <View style={styles.backdrop}>
        <View style={styles.sheetContainer}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.sheetTitle}>⚡ 1-Tap Quick Apply</Text>
              <Text style={styles.sheetSubtitle} numberOfLines={1}>
                {job.title} at {job.company}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeButton}
              accessibilityRole="button"
              accessibilityLabel="Close quick apply"
            >
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.bodyScroll} showsVerticalScrollIndicator={false}>
            {/* Error Banner */}
            {errorMessage ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            ) : null}

            {/* Profile Snapshot Preview */}
            <View style={styles.sectionBox}>
              <Text style={styles.sectionTitle}>👤 Your Seeker Snapshot</Text>
              {isAuthenticated && user ? (
                <View style={styles.profileDetails}>
                  <Text style={styles.profileName}>{user.fullName}</Text>
                  <Text style={styles.profileMeta}>✉️ {user.email}</Text>
                  {user.phone ? (
                    <Text style={styles.profileMeta}>📞 {user.phone}</Text>
                  ) : null}
                  {user.location ? (
                    <Text style={styles.profileMeta}>📍 {user.location}</Text>
                  ) : null}
                </View>
              ) : (
                <View style={styles.guestWarning}>
                  <Text style={styles.guestWarningText}>
                    Please sign in or create an account to submit your application.
                  </Text>
                  <TouchableOpacity
                    style={styles.signInLinkButton}
                    onPress={() => {
                      onClose();
                      router.push("/(auth)/login");
                    }}
                  >
                    <Text style={styles.signInLinkText}>Sign In / Register →</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* Matching Skills */}
            {job.skills && job.skills.length > 0 ? (
              <View style={styles.sectionBox}>
                <Text style={styles.sectionTitle}>🎯 Required Skills</Text>
                <View style={styles.skillsRow}>
                  {job.skills.map((skill) => (
                    <View key={skill} style={styles.skillPill}>
                      <Text style={styles.skillText}>✓ {skill}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {/* 1-Tap Quick Note Chips */}
            <View style={styles.sectionBox}>
              <Text style={styles.sectionTitle}>💬 Add a 1-Tap Note (Optional)</Text>
              <View style={styles.chipsRow}>
                {QUICK_NOTES.map((note) => {
                  const isSelected = selectedNote === note;
                  return (
                    <TouchableOpacity
                      key={note}
                      style={[
                        styles.noteChip,
                        isSelected && styles.selectedNoteChip,
                      ]}
                      onPress={() =>
                        setSelectedNote(isSelected ? null : note)
                      }
                    >
                      <Text
                        style={[
                          styles.noteChipText,
                          isSelected && styles.selectedNoteChipText,
                        ]}
                      >
                        {note}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Privacy Guarantee */}
            <View style={styles.privacyBox}>
              <Text style={styles.privacyText}>
                🔒 Decision D2 Guarantee: Your exact GPS coordinates are never disclosed to the employer. Only your neighbourhood is shown.
              </Text>
            </View>
          </ScrollView>

          {/* Bottom Action CTA */}
          <View style={styles.footerContainer}>
            <TouchableOpacity
              style={[
                styles.submitButton,
                isSubmitting && styles.disabledButton,
              ]}
              onPress={handleApply}
              disabled={isSubmitting}
              accessibilityRole="button"
            >
              {isSubmitting ? (
                <ActivityIndicator color={tokens.colors.ink} />
              ) : (
                <Text style={styles.submitButtonText}>
                  {isAuthenticated
                    ? "Confirm & Submit Application ⚡"
                    : "Sign In to Apply →"}
                </Text>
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
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  sheetContainer: {
    backgroundColor: tokens.colors.background,
    borderTopLeftRadius: tokens.radii.xl,
    borderTopRightRadius: tokens.radii.xl,
    paddingTop: tokens.spacing[4],
    paddingBottom: tokens.spacing[6],
    maxHeight: "85%",
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: tokens.spacing[5],
    paddingBottom: tokens.spacing[3],
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.slate200,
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
    maxWidth: 260,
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
    fontWeight: "700",
  },
  bodyScroll: {
    paddingHorizontal: tokens.spacing[5],
    paddingTop: tokens.spacing[3],
  },
  errorBox: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FCA5A5",
    borderWidth: 1,
    borderRadius: tokens.radii.md,
    padding: tokens.spacing[3],
    marginBottom: tokens.spacing[3],
  },
  errorText: {
    color: "#B91C1C",
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "600",
  },
  sectionBox: {
    backgroundColor: tokens.colors.card,
    borderRadius: tokens.radii.lg,
    padding: tokens.spacing[3.5],
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    marginBottom: tokens.spacing[3],
  },
  sectionTitle: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: tokens.colors.slate700,
    marginBottom: tokens.spacing[2],
  },
  profileDetails: {
    gap: 3,
  },
  profileName: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "800",
    color: tokens.colors.foreground,
    marginBottom: 2,
  },
  profileMeta: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate600,
  },
  guestWarning: {
    alignItems: "center",
    paddingVertical: tokens.spacing[2],
  },
  guestWarningText: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate500,
    textAlign: "center",
    marginBottom: tokens.spacing[2],
  },
  signInLinkButton: {
    paddingVertical: 4,
  },
  signInLinkText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: tokens.colors.primary,
  },
  skillsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: tokens.spacing[1.5],
  },
  skillPill: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
    borderWidth: 1,
    borderRadius: tokens.radii.full,
    paddingHorizontal: tokens.spacing[2.5],
    paddingVertical: 3,
  },
  skillText: {
    fontSize: 11,
    color: "#047857",
    fontWeight: "600",
  },
  chipsRow: {
    gap: tokens.spacing[2],
  },
  noteChip: {
    backgroundColor: tokens.colors.slate100,
    borderRadius: tokens.radii.md,
    paddingHorizontal: tokens.spacing[3],
    paddingVertical: tokens.spacing[2],
    borderWidth: 1,
    borderColor: "transparent",
  },
  selectedNoteChip: {
    backgroundColor: "#FFFBEB",
    borderColor: tokens.colors.primary,
  },
  noteChipText: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate700,
    fontWeight: "600",
  },
  selectedNoteChipText: {
    color: tokens.colors.ink,
    fontWeight: "700",
  },
  privacyBox: {
    backgroundColor: "#F8FAFC",
    borderRadius: tokens.radii.md,
    padding: tokens.spacing[3],
    marginBottom: tokens.spacing[4],
  },
  privacyText: {
    fontSize: 11,
    color: tokens.colors.slate500,
    lineHeight: 16,
  },
  footerContainer: {
    paddingHorizontal: tokens.spacing[5],
    paddingTop: tokens.spacing[2],
  },
  submitButton: {
    backgroundColor: tokens.colors.primary,
    borderRadius: tokens.radii.lg,
    paddingVertical: tokens.spacing[3.5],
    alignItems: "center",
    justifyContent: "center",
    minHeight: 50,
    ...tokens.shadows.md,
  },
  disabledButton: {
    opacity: 0.6,
  },
  submitButtonText: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "800",
    color: tokens.colors.ink,
  },
});
