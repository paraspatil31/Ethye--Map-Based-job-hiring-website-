import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  RefreshControl,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  SafeAreaView,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { useTranslation } from "react-i18next";
import { tokens } from "../../theme/tokens";
import { useAuth } from "../../context/AuthContext";
import { SavedJobsService } from "../../services/saved-jobs.service";
import { JobCard } from "../../components/sheet/JobCard";
import type { JobListItem } from "@workspace/shared";

export default function SavedScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { isAuthenticated } = useAuth();

  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadSavedJobs = useCallback(async () => {
    try {
      const items = await SavedJobsService.getSavedJobs(isAuthenticated);
      setJobs(items);
    } catch {
      // Keep existing list on failure
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isAuthenticated]);

  useFocusEffect(
    useCallback(() => {
      loadSavedJobs();
    }, [loadSavedJobs])
  );

  const handleRefresh = () => {
    setRefreshing(true);
    loadSavedJobs();
  };

  const handleRemove = async (jobId: string) => {
    await SavedJobsService.unsaveJob(jobId, isAuthenticated);
    setJobs((prev) => prev.filter((j) => (j.id || j._id) !== jobId));
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>
          {t("nav:savedJobs", { defaultValue: "Saved Jobs" })}
        </Text>
        <Text style={styles.headerCount}>
          {jobs.length} {jobs.length === 1 ? "job" : "jobs"}
        </Text>
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={tokens.colors.primary} />
          <Text style={styles.loadingText}>
            {t("common:loading", { defaultValue: "Loading your saved jobs..." })}
          </Text>
        </View>
      ) : jobs.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconCircle}>
            <Text style={styles.emptyIcon}>🔖</Text>
          </View>
          <Text style={styles.emptyTitle}>
            {t("jobs:noSavedJobsTitle", { defaultValue: "No saved jobs yet" })}
          </Text>
          <Text style={styles.emptySubtitle}>
            {t("jobs:noSavedJobs", {
              defaultValue:
                "Tap the bookmark icon on any job to save it here for quick access later.",
            })}
          </Text>
          <TouchableOpacity
            style={styles.exploreButton}
            onPress={() => router.push("/(tabs)/explore")}
            activeOpacity={0.85}
          >
            <Text style={styles.exploreButtonText}>
              {t("hero:cta", { defaultValue: "Explore Jobs on Map 🗺️" })}
            </Text>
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
            return (
              <View style={styles.cardWrapper}>
                <JobCard job={item} />
                <TouchableOpacity
                  style={styles.removeButton}
                  onPress={() => handleRemove(jobId)}
                  accessibilityRole="button"
                  accessibilityLabel="Remove from saved jobs"
                >
                  <Text style={styles.removeText}>Remove from Saved ✕</Text>
                </TouchableOpacity>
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
    alignItems: "baseline",
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.slate200,
    backgroundColor: tokens.colors.background,
  },
  headerTitle: {
    fontSize: tokens.typography.sizes["2xl"],
    fontWeight: "900",
    color: tokens.colors.ink,
    letterSpacing: -0.5,
  },
  headerCount: {
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.slate500,
    fontWeight: "600",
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
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#FEF3C7",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: tokens.spacing[4],
  },
  emptyIcon: {
    fontSize: 40,
  },
  emptyTitle: {
    fontSize: tokens.typography.sizes.xl,
    fontWeight: "800",
    color: tokens.colors.ink,
    marginBottom: tokens.spacing[2],
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.slate600,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: tokens.spacing[6],
  },
  exploreButton: {
    backgroundColor: tokens.colors.primary,
    paddingHorizontal: tokens.spacing[6],
    paddingVertical: tokens.spacing[3.5],
    borderRadius: tokens.radii.full,
    ...tokens.shadows.sm,
  },
  exploreButtonText: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "800",
    color: tokens.colors.ink,
  },
  listContent: {
    padding: tokens.spacing[4],
  },
  cardWrapper: {
    marginBottom: tokens.spacing[3],
  },
  removeButton: {
    alignSelf: "flex-end",
    paddingHorizontal: tokens.spacing[3],
    paddingVertical: tokens.spacing[1.5],
    marginTop: -tokens.spacing[2],
    marginBottom: tokens.spacing[2],
  },
  removeText: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate500,
    fontWeight: "600",
  },
});
