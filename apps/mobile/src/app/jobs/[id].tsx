import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Share,
  Alert,
  Linking,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import {
  formatINR,
  formatSalaryRange,
  formatDistanceKm,
  CATEGORY_METADATA,
  type JobListItem,
} from "@workspace/shared";
import { JobsService } from "../../services/jobs.service";
import { SavedJobsService } from "../../services/saved-jobs.service";
import { QuickApplyModal } from "../../components/apply/QuickApplyModal";
import { ReportJobModal } from "../../components/jobs/ReportJobModal";
import { useAuth } from "../../context/AuthContext";
import { tokens } from "../../theme/tokens";

export default function JobDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useTranslation(["jobs", "common", "safety"]);
  const { isAuthenticated } = useAuth();

  const [job, setJob] = useState<JobListItem | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaved, setIsSaved] = useState(false);
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [hasApplied, setHasApplied] = useState(false);
  const [hasReported, setHasReported] = useState(false);

  useEffect(() => {
    if (!id) return;

    async function loadJob() {
      setIsLoading(true);
      try {
        const fetchedJob = await JobsService.getJobById(id);
        setJob(fetchedJob);
        if (fetchedJob) {
          const saved = await SavedJobsService.isJobSaved(id);
          setIsSaved(saved);
        }
      } catch {
        // Handle error
      } finally {
        setIsLoading(false);
      }
    }

    loadJob();
  }, [id]);

  const toggleSave = async () => {
    if (!id) return;
    if (isSaved) {
      await SavedJobsService.unsaveJob(id, isAuthenticated);
      setIsSaved(false);
    } else {
      await SavedJobsService.saveJob(id, isAuthenticated);
      setIsSaved(true);
    }
  };

  const handleShare = async () => {
    if (!job) return;
    try {
      await Share.share({
        title: job.title,
        message: `Found this job: ${job.title} at ${job.company} in ${job.location || "Pune"}. Check it out on JobNearby: https://jobnearby.app/jobs/${id}`,
      });
    } catch {
      // Ignore
    }
  };

  const handleCall = () => {
    const phoneNumber = (job as any)?.phone || "9876543210";
    Linking.openURL(`tel:${phoneNumber}`).catch(() => {
      Alert.alert("Unable to open dialer", `Call recruiter directly at: ${phoneNumber}`);
    });
  };

  const handleWhatsApp = () => {
    const phoneNumber = (job as any)?.phone || "919876543210";
    const cleanPhone = phoneNumber.replace(/[^0-9]/g, "");
    const message = encodeURIComponent(
      `Hello, I saw your job listing for "${job?.title}" on JobNearby and I am interested in applying.`
    );
    Linking.openURL(`whatsapp://send?phone=${cleanPhone}&text=${message}`).catch(() => {
      Linking.openURL(`https://wa.me/${cleanPhone}?text=${message}`).catch(() => {
        Alert.alert("WhatsApp not installed", `Reach employer directly at: +${cleanPhone}`);
      });
    });
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={tokens.colors.primary} />
        <Text style={styles.loadingText}>Loading job details...</Text>
      </View>
    );
  }

  if (!job) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorIcon}>⚠️</Text>
        <Text style={styles.errorTitle}>Job Not Found</Text>
        <Text style={styles.errorSubtitle}>
          This job listing may have expired or been filled.
        </Text>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))}
        >
          <Text style={styles.backButtonText}>Explore Other Jobs</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const categoryMeta = CATEGORY_METADATA.find(
    (c) => c.slug === job.category
  ) || {
    defaultTitle: String(job.category || "General"),
    color: tokens.colors.primary,
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Header Card */}
        <View style={styles.headerCard}>
          <View style={styles.badgeRow}>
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
              >
                {categoryMeta.defaultTitle}
              </Text>
            </View>

            <View style={styles.headerActions}>
              <TouchableOpacity
                style={styles.actionIconButton}
                onPress={handleShare}
                accessibilityRole="button"
                accessibilityLabel="Share job"
              >
                <Text style={styles.actionIconText}>📤</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.actionIconButton,
                  isSaved && styles.savedIconButton,
                ]}
                onPress={toggleSave}
                accessibilityRole="button"
                accessibilityLabel={isSaved ? "Unsave job" : "Save job"}
              >
                <Text style={styles.actionIconText}>{isSaved ? "★" : "☆"}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.actionIconButton,
                  hasReported && styles.reportedIconButton,
                ]}
                onPress={() => setShowReportModal(true)}
                accessibilityRole="button"
                accessibilityLabel="Report job"
              >
                <Text style={styles.actionIconText}>🚩</Text>
              </TouchableOpacity>
            </View>
          </View>

          <Text style={styles.jobTitle}>{job.title}</Text>

          <View style={styles.companyRow}>
            <Text style={styles.companyName}>{job.company}</Text>
            {job.verified ? (
              <View style={styles.verifiedBadge}>
                <Text style={styles.verifiedText}>✓ Verified Business</Text>
              </View>
            ) : null}
          </View>

          {/* Pay & Distance Highlights */}
          <View style={styles.highlightsGrid}>
            <View style={styles.highlightItem}>
              <Text style={styles.highlightLabel}>💰 Salary / Pay</Text>
              <Text style={styles.highlightValue}>
                {job.pay ? formatSalaryRange(job.pay) : job.salary || "Competitive"}
              </Text>
            </View>

            <View style={styles.highlightItem}>
              <Text style={styles.highlightLabel}>📍 Location</Text>
              <Text style={styles.highlightValue} numberOfLines={1}>
                {job.location || "Pune, Maharashtra"}
              </Text>
            </View>
          </View>
        </View>

        {/* Recruiter Instant Contact Buttons */}
        <View style={styles.contactRow}>
          <TouchableOpacity
            style={styles.callButton}
            onPress={handleCall}
            accessibilityRole="button"
          >
            <Text style={styles.callIcon}>📞</Text>
            <Text style={styles.callText}>Call Employer</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.whatsappButton}
            onPress={handleWhatsApp}
            accessibilityRole="button"
          >
            <Text style={styles.whatsappIcon}>💬</Text>
            <Text style={styles.whatsappText}>WhatsApp</Text>
          </TouchableOpacity>
        </View>

        {/* Required Skills */}
        {job.skills && job.skills.length > 0 ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionHeading}>🎯 Required Skills</Text>
            <View style={styles.skillsWrapper}>
              {job.skills.map((skill) => (
                <View key={skill} style={styles.skillChip}>
                  <Text style={styles.skillChipText}>{skill}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* Job Description */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionHeading}>📋 Job Description</Text>
          <Text style={styles.descriptionText}>
            {(job as any).description ||
              "Looking for motivated and reliable staff to join our team. Immediate joining preferred. Flexible shifts and competitive local salary provided."}
          </Text>
        </View>

        {/* Safety Warning & Report Job (TRUST-001 & TRUST-003) */}
        <View style={styles.safetyBox}>
          <View style={styles.safetyHeaderRow}>
            <Text style={styles.safetyIcon}>🛡️ Safety Notice</Text>
            {hasReported ? (
              <View style={styles.reportedBadge}>
                <Text style={styles.reportedBadgeText}>✓ Reported</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.safetyText}>
            JobNearby is completely free for job seekers. Never pay any registration fee, interview charge, or deposit to anyone offering employment.
          </Text>
          <TouchableOpacity
            style={styles.reportLinkButton}
            onPress={() => setShowReportModal(true)}
            accessibilityRole="button"
          >
            <Text style={styles.reportLinkText}>
              {hasReported
                ? "🚩 Listing under review by moderation team"
                : "🚩 Asking for money or seems fake? Report this listing"}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Floating Bottom Apply Bar */}
      <View style={styles.bottomBar}>
        <TouchableOpacity
          style={[styles.applyButton, hasApplied && styles.appliedButton]}
          onPress={() => setShowApplyModal(true)}
          disabled={hasApplied}
          accessibilityRole="button"
        >
          <Text style={styles.applyButtonText}>
            {hasApplied ? "✓ Applied Successfully" : "⚡ Quick Apply in 1 Tap"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* 1-Tap Quick Apply Modal */}
      {job ? (
        <QuickApplyModal
          visible={showApplyModal}
          job={job}
          onClose={() => setShowApplyModal(false)}
          onSuccess={() => {
            setShowApplyModal(false);
            setHasApplied(true);
            Alert.alert(
              "Application Submitted!",
              "Your seeker profile snapshot was sent directly to the employer. They will contact you shortly."
            );
          }}
        />
      ) : null}

      {/* Report Job Modal (TRUST-001) */}
      {job ? (
        <ReportJobModal
          visible={showReportModal}
          job={job}
          onClose={() => setShowReportModal(false)}
          onSuccess={(msg) => {
            setShowReportModal(false);
            setHasReported(true);
            Alert.alert("Report Submitted", msg);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: tokens.colors.background,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: tokens.colors.background,
    alignItems: "center",
    justifyContent: "center",
    gap: tokens.spacing[3],
  },
  loadingText: {
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.slate500,
  },
  errorContainer: {
    flex: 1,
    backgroundColor: tokens.colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: tokens.spacing[6],
  },
  errorIcon: {
    fontSize: 48,
    marginBottom: tokens.spacing[3],
  },
  errorTitle: {
    fontSize: tokens.typography.sizes.xl,
    fontWeight: "800",
    color: tokens.colors.foreground,
    marginBottom: tokens.spacing[1],
  },
  errorSubtitle: {
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.slate500,
    textAlign: "center",
    marginBottom: tokens.spacing[5],
  },
  backButton: {
    backgroundColor: tokens.colors.primary,
    paddingHorizontal: tokens.spacing[5],
    paddingVertical: tokens.spacing[3],
    borderRadius: tokens.radii.lg,
  },
  backButtonText: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "700",
    color: tokens.colors.ink,
  },
  scrollContent: {
    padding: tokens.spacing[4],
    paddingBottom: 100,
  },
  headerCard: {
    backgroundColor: tokens.colors.card,
    borderRadius: tokens.radii.xl,
    padding: tokens.spacing[4],
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    marginBottom: tokens.spacing[3],
    ...tokens.shadows.sm,
  },
  badgeRow: {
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
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  categoryText: {
    fontSize: 11,
    fontWeight: "700",
  },
  headerActions: {
    flexDirection: "row",
    gap: tokens.spacing[2],
  },
  actionIconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: tokens.colors.slate100,
    alignItems: "center",
    justifyContent: "center",
  },
  savedIconButton: {
    backgroundColor: "#FEF3C7",
  },
  actionIconText: {
    fontSize: 16,
    color: tokens.colors.slate700,
  },
  jobTitle: {
    fontSize: tokens.typography.sizes.xl,
    fontWeight: "800",
    color: tokens.colors.foreground,
    marginBottom: 4,
  },
  companyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.spacing[2],
    marginBottom: tokens.spacing[4],
  },
  companyName: {
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.slate600,
    fontWeight: "600",
  },
  verifiedBadge: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: tokens.radii.sm,
  },
  verifiedText: {
    fontSize: 10,
    color: "#16A34A",
    fontWeight: "700",
  },
  highlightsGrid: {
    flexDirection: "row",
    gap: tokens.spacing[3],
    backgroundColor: "#F8FAFC",
    padding: tokens.spacing[3],
    borderRadius: tokens.radii.lg,
  },
  highlightItem: {
    flex: 1,
  },
  highlightLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: tokens.colors.slate500,
    marginBottom: 2,
  },
  highlightValue: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "800",
    color: tokens.colors.foreground,
  },
  contactRow: {
    flexDirection: "row",
    gap: tokens.spacing[3],
    marginBottom: tokens.spacing[3],
  },
  callButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    borderRadius: tokens.radii.lg,
    paddingVertical: tokens.spacing[3],
    gap: 6,
  },
  callIcon: {
    fontSize: 16,
  },
  callText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: "#1D4ED8",
  },
  whatsappButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F0FDF4",
    borderWidth: 1,
    borderColor: "#BBF7D0",
    borderRadius: tokens.radii.lg,
    paddingVertical: tokens.spacing[3],
    gap: 6,
  },
  whatsappIcon: {
    fontSize: 16,
  },
  whatsappText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: "#15803D",
  },
  sectionCard: {
    backgroundColor: tokens.colors.card,
    borderRadius: tokens.radii.xl,
    padding: tokens.spacing[4],
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    marginBottom: tokens.spacing[3],
  },
  sectionHeading: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "700",
    color: tokens.colors.foreground,
    marginBottom: tokens.spacing[2],
  },
  skillsWrapper: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: tokens.spacing[2],
  },
  skillChip: {
    backgroundColor: tokens.colors.slate100,
    paddingHorizontal: tokens.spacing[3],
    paddingVertical: tokens.spacing[1.5],
    borderRadius: tokens.radii.full,
  },
  skillChipText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "600",
    color: tokens.colors.slate700,
  },
  descriptionText: {
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.slate600,
    lineHeight: 22,
  },
  reportedIconButton: {
    backgroundColor: "#FEE2E2",
  },
  safetyBox: {
    backgroundColor: "#FFFBEB",
    borderColor: "#FDE68A",
    borderWidth: 1,
    borderRadius: tokens.radii.lg,
    padding: tokens.spacing[3.5],
    marginBottom: tokens.spacing[4],
  },
  safetyHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  safetyIcon: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "800",
    color: "#92400E",
  },
  reportedBadge: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: tokens.radii.sm,
  },
  reportedBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#16A34A",
  },
  safetyText: {
    fontSize: 11,
    color: "#78350F",
    lineHeight: 16,
    marginBottom: 8,
  },
  reportLinkButton: {
    alignSelf: "flex-start",
    paddingVertical: 2,
  },
  reportLinkText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#DC2626",
    textDecorationLine: "underline",
  },
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: tokens.colors.card,
    borderTopWidth: 1,
    borderTopColor: tokens.colors.slate200,
    padding: tokens.spacing[4],
    ...tokens.shadows.lg,
  },
  applyButton: {
    backgroundColor: tokens.colors.primary,
    borderRadius: tokens.radii.lg,
    paddingVertical: tokens.spacing[3.5],
    alignItems: "center",
    justifyContent: "center",
    minHeight: 50,
  },
  appliedButton: {
    backgroundColor: "#10B981",
  },
  applyButtonText: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "800",
    color: tokens.colors.ink,
  },
});
