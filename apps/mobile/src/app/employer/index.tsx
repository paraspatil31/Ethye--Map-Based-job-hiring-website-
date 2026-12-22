import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  StyleSheet,
  SafeAreaView,
  Alert,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { useTranslation } from "react-i18next";
import { tokens } from "../../theme/tokens";
import { useAuth } from "../../context/AuthContext";
import { EmployerService } from "../../services/employer.service";
import type { JobListItem } from "@workspace/shared";

export default function EmployerDashboardScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { user } = useAuth();

  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadJobs = useCallback(async () => {
    try {
      const items = await EmployerService.getMyJobs();
      setJobs(items);
    } catch {
      // Keep existing jobs
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadJobs();
    }, [loadJobs])
  );

  const handleRefresh = () => {
    setRefreshing(true);
    loadJobs();
  };

  const handleToggleStatus = async (job: JobListItem) => {
    const jobId = String(job.id || job._id);
    const newStatus = (job as any).status === "paused" ? "active" : "paused";

    setJobs((prev) =>
      prev.map((j) =>
        (j.id || j._id) === jobId ? { ...j, status: newStatus } : j
      )
    );

    try {
      await EmployerService.updateJob(jobId, { status: newStatus });
    } catch {
      // Revert on error
      loadJobs();
    }
  };

  const handleDeleteJob = (jobId: string, title: string) => {
    Alert.alert(
      "Delete Job Listing",
      `Are you sure you want to permanently delete "${title}"?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setJobs((prev) => prev.filter((j) => (j.id || j._id) !== jobId));
            await EmployerService.deleteJob(jobId);
          },
        },
      ]
    );
  };

  const activeJobs = jobs.filter((j) => (j as any).status !== "paused");
  const pausedJobs = jobs.filter((j) => (j as any).status === "paused");

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Top Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerSubtitle}>Employer Workspace</Text>
          <Text style={styles.headerTitle}>{user?.company || "Hiring Dashboard"}</Text>
        </View>

        <TouchableOpacity
          style={styles.modeSwitchBtn}
          onPress={() => router.replace("/(tabs)/explore")}
        >
          <Text style={styles.modeSwitchText}>Seeker Mode ➔</Text>
        </TouchableOpacity>
      </View>

      {/* Primary Action & Metrics */}
      <View style={styles.actionContainer}>
        <TouchableOpacity
          style={styles.postJobBtn}
          onPress={() => router.push("/employer/post-job")}
          activeOpacity={0.85}
        >
          <Text style={styles.postJobBtnText}>+ Post a New Job</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.metricsRow}>
        <View style={styles.metricCard}>
          <Text style={styles.metricNum}>{activeJobs.length}</Text>
          <Text style={styles.metricLabel}>Active Jobs</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricNum}>{pausedJobs.length}</Text>
          <Text style={styles.metricLabel}>Paused</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricNum}>{jobs.length}</Text>
          <Text style={styles.metricLabel}>Total Posted</Text>
        </View>
      </View>

      {/* Jobs Feed */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={tokens.colors.primary} />
          <Text style={styles.loadingText}>Loading your job listings...</Text>
        </View>
      ) : jobs.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconCircle}>
            <Text style={styles.emptyIcon}>📢</Text>
          </View>
          <Text style={styles.emptyTitle}>No Job Listings Yet</Text>
          <Text style={styles.emptySubtitle}>
            Post a local job listing to start receiving instant applicants from nearby seekers in your neighbourhood.
          </Text>
          <TouchableOpacity
            style={styles.emptyActionBtn}
            onPress={() => router.push("/employer/post-job")}
          >
            <Text style={styles.emptyActionText}>Post Your First Job 🚀</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={jobs}
          keyExtractor={(item) => String(item.id || item._id)}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={tokens.colors.primary}
            />
          }
          renderItem={({ item }) => {
            const jobId = String(item.id || item._id);
            const isPaused = (item as any).status === "paused";

            return (
              <View style={styles.jobCard}>
                <View style={styles.jobCardTop}>
                  <View style={styles.jobMainInfo}>
                    <Text style={styles.jobTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={styles.jobLocation}>
                      📍 {item.location || "Pune"} • {item.category}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.statusBadge,
                      isPaused ? styles.pausedBadge : styles.activeBadge,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusBadgeText,
                        isPaused ? styles.pausedBadgeText : styles.activeBadgeText,
                      ]}
                    >
                      {isPaused ? "Paused" : "Active"}
                    </Text>
                  </View>
                </View>

                {/* Bottom Actions */}
                <View style={styles.jobCardActions}>
                  <TouchableOpacity
                    style={styles.viewApplicantsBtn}
                    onPress={() => router.push(`/employer/applicants/${jobId}`)}
                  >
                    <Text style={styles.viewApplicantsText}>
                      👥 View Applicants →
                    </Text>
                  </TouchableOpacity>

                  <View style={styles.secondaryActions}>
                    <TouchableOpacity
                      style={styles.iconBtn}
                      onPress={() => handleToggleStatus(item)}
                    >
                      <Text style={styles.iconBtnText}>
                        {isPaused ? "▶ Resume" : "⏸ Pause"}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.deleteBtn}
                      onPress={() => handleDeleteJob(jobId, item.title)}
                    >
                      <Text style={styles.deleteBtnText}>✕</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: tokens.colors.background,
  },
  header: {
    paddingHorizontal: tokens.spacing[5],
    paddingTop: tokens.spacing[4],
    paddingBottom: tokens.spacing[3],
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.slate200,
    backgroundColor: tokens.colors.background,
  },
  headerSubtitle: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate500,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  headerTitle: {
    fontSize: tokens.typography.sizes.xl,
    fontWeight: "900",
    color: tokens.colors.ink,
    letterSpacing: -0.5,
  },
  modeSwitchBtn: {
    paddingHorizontal: tokens.spacing[3],
    paddingVertical: tokens.spacing[1.5],
    backgroundColor: tokens.colors.slate100,
    borderRadius: tokens.radii.full,
  },
  modeSwitchText: {
    fontSize: 11,
    fontWeight: "700",
    color: tokens.colors.slate700,
  },
  actionContainer: {
    paddingHorizontal: tokens.spacing[4],
    paddingTop: tokens.spacing[3],
  },
  postJobBtn: {
    backgroundColor: tokens.colors.primary,
    paddingVertical: tokens.spacing[3.5],
    borderRadius: tokens.radii.xl,
    alignItems: "center",
    justifyContent: "center",
    ...tokens.shadows.sm,
  },
  postJobBtnText: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "800",
    color: tokens.colors.ink,
  },
  metricsRow: {
    flexDirection: "row",
    paddingHorizontal: tokens.spacing[4],
    paddingVertical: tokens.spacing[3],
    gap: tokens.spacing[2],
  },
  metricCard: {
    flex: 1,
    backgroundColor: tokens.colors.card,
    borderRadius: tokens.radii.lg,
    paddingVertical: tokens.spacing[3],
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
  },
  metricNum: {
    fontSize: tokens.typography.sizes.xl,
    fontWeight: "900",
    color: tokens.colors.ink,
  },
  metricLabel: {
    fontSize: 11,
    color: tokens.colors.slate500,
    fontWeight: "600",
    marginTop: 2,
  },
  centerContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: tokens.spacing[6],
  },
  loadingText: {
    marginTop: tokens.spacing[3],
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.slate500,
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: tokens.spacing[8],
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#FEF3C7",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: tokens.spacing[4],
  },
  emptyIcon: {
    fontSize: 32,
  },
  emptyTitle: {
    fontSize: tokens.typography.sizes.lg,
    fontWeight: "800",
    color: tokens.colors.ink,
    marginBottom: tokens.spacing[1.5],
  },
  emptySubtitle: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate600,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: tokens.spacing[5],
  },
  emptyActionBtn: {
    backgroundColor: tokens.colors.primary,
    paddingHorizontal: tokens.spacing[6],
    paddingVertical: tokens.spacing[3],
    borderRadius: tokens.radii.full,
    ...tokens.shadows.sm,
  },
  emptyActionText: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "800",
    color: tokens.colors.ink,
  },
  listContent: {
    paddingHorizontal: tokens.spacing[4],
    paddingBottom: tokens.spacing[8],
  },
  jobCard: {
    backgroundColor: tokens.colors.card,
    borderRadius: tokens.radii.xl,
    padding: tokens.spacing[4],
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    marginBottom: tokens.spacing[3],
    ...tokens.shadows.sm,
  },
  jobCardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: tokens.spacing[3],
  },
  jobMainInfo: {
    flex: 1,
    marginRight: tokens.spacing[2],
  },
  jobTitle: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "800",
    color: tokens.colors.foreground,
    marginBottom: 2,
  },
  jobLocation: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate500,
    fontWeight: "600",
  },
  statusBadge: {
    paddingHorizontal: tokens.spacing[2.5],
    paddingVertical: 3,
    borderRadius: tokens.radii.full,
  },
  activeBadge: {
    backgroundColor: "#DCFCE7",
  },
  pausedBadge: {
    backgroundColor: "#F1F5F9",
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: "700",
  },
  activeBadgeText: {
    color: "#16A34A",
  },
  pausedBadgeText: {
    color: tokens.colors.slate500,
  },
  jobCardActions: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: tokens.colors.slate100,
    paddingTop: tokens.spacing[3],
  },
  viewApplicantsBtn: {
    backgroundColor: "#EFF6FF",
    paddingHorizontal: tokens.spacing[3.5],
    paddingVertical: tokens.spacing[2],
    borderRadius: tokens.radii.lg,
  },
  viewApplicantsText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: "#2563EB",
  },
  secondaryActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.spacing[2],
  },
  iconBtn: {
    paddingHorizontal: tokens.spacing[2.5],
    paddingVertical: tokens.spacing[1.5],
    borderRadius: tokens.radii.md,
    backgroundColor: tokens.colors.slate100,
  },
  iconBtnText: {
    fontSize: 11,
    fontWeight: "600",
    color: tokens.colors.slate700,
  },
  deleteBtn: {
    paddingHorizontal: tokens.spacing[2.5],
    paddingVertical: tokens.spacing[1.5],
    borderRadius: tokens.radii.md,
    backgroundColor: "#FEE2E2",
  },
  deleteBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#DC2626",
  },
});
