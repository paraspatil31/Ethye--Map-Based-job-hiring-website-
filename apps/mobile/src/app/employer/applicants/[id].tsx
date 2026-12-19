import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Linking,
  RefreshControl,
  ActivityIndicator,
  StyleSheet,
  SafeAreaView,
  Alert,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { tokens } from "../../../theme/tokens";
import {
  EmployerService,
  type ApplicantItem,
} from "../../../services/employer.service";

const STATUS_FILTERS = [
  { label: "All", value: "all" },
  { label: "Applied", value: "applied" },
  { label: "Reviewing", value: "reviewing" },
  { label: "Contacted", value: "contacted" },
  { label: "Hired", value: "hired" },
  { label: "Rejected", value: "rejected" },
] as const;

export default function ApplicantsPipelineScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useTranslation();

  const [applicants, setApplicants] = useState<ApplicantItem[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadApplicants = useCallback(async () => {
    if (!id) return;
    try {
      const data = await EmployerService.getJobApplicants(String(id));
      setApplicants(data);
    } catch {
      // Keep existing data
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useEffect(() => {
    loadApplicants();
  }, [loadApplicants]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadApplicants();
  };

  const handleStatusChange = async (
    applicantId: string,
    newStatus: "reviewing" | "contacted" | "hired" | "rejected"
  ) => {
    setApplicants((prev) =>
      prev.map((a) =>
        (a.id || a._id) === applicantId ? { ...a, status: newStatus } : a
      )
    );
    try {
      await EmployerService.updateApplicantStatus(applicantId, newStatus);
    } catch {
      loadApplicants();
    }
  };

  const handleCall = (phone?: string) => {
    if (!phone) {
      Alert.alert("No Phone Number", "The applicant has not provided a phone number.");
      return;
    }
    Linking.openURL(`tel:${phone.replace(/\s+/g, "")}`);
  };

  const handleWhatsApp = (phone?: string, name?: string) => {
    if (!phone) {
      Alert.alert("No Phone Number", "The applicant has not provided a phone number.");
      return;
    }
    const cleanPhone = phone.replace(/[^0-9]/g, "");
    const formattedPhone = cleanPhone.startsWith("91") ? cleanPhone : `91${cleanPhone}`;
    const text = encodeURIComponent(
      `Hello ${name || "there"}, regarding your application on JobNearby:`
    );
    Linking.openURL(`https://wa.me/${formattedPhone}?text=${text}`);
  };

  const filteredApplicants =
    selectedFilter === "all"
      ? applicants
      : applicants.filter((a) => a.status === selectedFilter);

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={12}>
          <Text style={styles.backButton}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Applicants Pipeline</Text>
        <Text style={styles.applicantCount}>{applicants.length} total</Text>
      </View>

      {/* Status Filter Tabs */}
      <View style={styles.filterBar}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={STATUS_FILTERS}
          keyExtractor={(item) => item.value}
          contentContainerStyle={styles.filterScroll}
          renderItem={({ item }) => {
            const isSelected = selectedFilter === item.value;
            return (
              <TouchableOpacity
                style={[styles.filterChip, isSelected && styles.filterChipActive]}
                onPress={() => setSelectedFilter(item.value)}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    isSelected && styles.filterChipTextActive,
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          }}
        />
      </View>

      {/* Candidate Feed */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={tokens.colors.primary} />
          <Text style={styles.loadingText}>Loading candidates...</Text>
        </View>
      ) : filteredApplicants.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconCircle}>
            <Text style={styles.emptyIcon}>👥</Text>
          </View>
          <Text style={styles.emptyTitle}>No Applicants Found</Text>
          <Text style={styles.emptySubtitle}>
            {selectedFilter === "all"
              ? "No job seekers have applied to this listing yet."
              : `No candidates currently in "${selectedFilter}" status.`}
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredApplicants}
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
            const applicantId = String(item.id || item._id);

            return (
              <View style={styles.candidateCard}>
                <View style={styles.cardHeader}>
                  <View style={styles.candidateInfo}>
                    <Text style={styles.candidateName}>
                      {item.fullName || "Candidate"}
                    </Text>
                    <Text style={styles.candidateDate}>
                      Applied{" "}
                      {new Date(item.createdAt).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                      })}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.statusPill,
                      item.status === "hired" && styles.hiredPill,
                      item.status === "rejected" && styles.rejectedPill,
                    ]}
                  >
                    <Text style={styles.statusPillText}>{item.status}</Text>
                  </View>
                </View>

                {item.immediateJoiner ? (
                  <View style={styles.immediateBadge}>
                    <Text style={styles.immediateText}>⚡ Immediate Joiner</Text>
                  </View>
                ) : null}

                {/* Candidate Note */}
                {item.note ? (
                  <Text style={styles.candidateNote}>"{item.note}"</Text>
                ) : null}

                {/* Matching Skills */}
                {item.skills && item.skills.length > 0 ? (
                  <View style={styles.skillsRow}>
                    {item.skills.map((s) => (
                      <View key={s} style={styles.skillBadge}>
                        <Text style={styles.skillText}>{s}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                {/* Direct Contact Row */}
                <View style={styles.contactRow}>
                  <TouchableOpacity
                    style={styles.callButton}
                    onPress={() => handleCall(item.phone)}
                  >
                    <Text style={styles.callButtonText}>📞 Call Candidate</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.waButton}
                    onPress={() => handleWhatsApp(item.phone, item.fullName)}
                  >
                    <Text style={styles.waButtonText}>💬 WhatsApp</Text>
                  </TouchableOpacity>
                </View>

                {/* Status Action Buttons */}
                <View style={styles.statusActions}>
                  <Text style={styles.statusActionLabel}>Move to:</Text>
                  <View style={styles.statusBtnGroup}>
                    {(["reviewing", "contacted", "hired", "rejected"] as const).map(
                      (st) => {
                        const isCurrent = item.status === st;
                        return (
                          <TouchableOpacity
                            key={st}
                            style={[
                              styles.statusBtn,
                              isCurrent && styles.statusBtnCurrent,
                            ]}
                            onPress={() => handleStatusChange(applicantId, st)}
                            disabled={isCurrent}
                          >
                            <Text
                              style={[
                                styles.statusBtnText,
                                isCurrent && styles.statusBtnTextCurrent,
                              ]}
                            >
                              {st}
                            </Text>
                          </TouchableOpacity>
                        );
                      }
                    )}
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
    paddingVertical: tokens.spacing[3.5],
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.slate200,
    backgroundColor: tokens.colors.background,
  },
  backButton: {
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.slate600,
    fontWeight: "700",
  },
  headerTitle: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "800",
    color: tokens.colors.ink,
  },
  applicantCount: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate500,
    fontWeight: "600",
  },
  filterBar: {
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.slate200,
    backgroundColor: tokens.colors.background,
  },
  filterScroll: {
    paddingHorizontal: tokens.spacing[4],
    paddingVertical: tokens.spacing[2.5],
    gap: tokens.spacing[2],
  },
  filterChip: {
    paddingHorizontal: tokens.spacing[3.5],
    paddingVertical: tokens.spacing[1.5],
    borderRadius: tokens.radii.full,
    backgroundColor: tokens.colors.slate100,
  },
  filterChipActive: {
    backgroundColor: tokens.colors.primary,
  },
  filterChipText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "600",
    color: tokens.colors.slate700,
  },
  filterChipTextActive: {
    color: tokens.colors.ink,
    fontWeight: "800",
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
    backgroundColor: tokens.colors.slate100,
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
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate600,
    textAlign: "center",
  },
  listContent: {
    padding: tokens.spacing[4],
    paddingBottom: tokens.spacing[8],
  },
  candidateCard: {
    backgroundColor: tokens.colors.card,
    borderRadius: tokens.radii.xl,
    padding: tokens.spacing[4],
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    marginBottom: tokens.spacing[3],
    ...tokens.shadows.sm,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: tokens.spacing[2],
  },
  candidateInfo: {
    flex: 1,
  },
  candidateName: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "800",
    color: tokens.colors.foreground,
  },
  candidateDate: {
    fontSize: 11,
    color: tokens.colors.slate400,
    marginTop: 2,
  },
  statusPill: {
    backgroundColor: "#EFF6FF",
    paddingHorizontal: tokens.spacing[2.5],
    paddingVertical: 2,
    borderRadius: tokens.radii.md,
  },
  hiredPill: {
    backgroundColor: "#DCFCE7",
  },
  rejectedPill: {
    backgroundColor: "#FEE2E2",
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "700",
    color: tokens.colors.slate700,
    textTransform: "capitalize",
  },
  immediateBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#FEF3C7",
    paddingHorizontal: tokens.spacing[2],
    paddingVertical: 2,
    borderRadius: tokens.radii.sm,
    marginBottom: tokens.spacing[2],
  },
  immediateText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#B45309",
  },
  candidateNote: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate600,
    fontStyle: "italic",
    lineHeight: 18,
    marginBottom: tokens.spacing[2.5],
  },
  skillsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: tokens.spacing[3],
  },
  skillBadge: {
    backgroundColor: tokens.colors.slate100,
    paddingHorizontal: tokens.spacing[2],
    paddingVertical: 2,
    borderRadius: tokens.radii.sm,
  },
  skillText: {
    fontSize: 11,
    color: tokens.colors.slate700,
    fontWeight: "600",
  },
  contactRow: {
    flexDirection: "row",
    gap: tokens.spacing[2.5],
    marginBottom: tokens.spacing[3],
  },
  callButton: {
    flex: 1,
    backgroundColor: tokens.colors.slate800,
    paddingVertical: tokens.spacing[2.5],
    borderRadius: tokens.radii.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  callButtonText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  waButton: {
    flex: 1,
    backgroundColor: "#22C55E",
    paddingVertical: tokens.spacing[2.5],
    borderRadius: tokens.radii.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  waButtonText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  statusActions: {
    borderTopWidth: 1,
    borderTopColor: tokens.colors.slate100,
    paddingTop: tokens.spacing[2.5],
  },
  statusActionLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: tokens.colors.slate400,
    textTransform: "uppercase",
    marginBottom: tokens.spacing[1.5],
  },
  statusBtnGroup: {
    flexDirection: "row",
    gap: 6,
  },
  statusBtn: {
    paddingHorizontal: tokens.spacing[2],
    paddingVertical: tokens.spacing[1],
    borderRadius: tokens.radii.md,
    backgroundColor: tokens.colors.slate100,
  },
  statusBtnCurrent: {
    backgroundColor: tokens.colors.slate300,
  },
  statusBtnText: {
    fontSize: 10,
    fontWeight: "600",
    color: tokens.colors.slate600,
    textTransform: "capitalize",
  },
  statusBtnTextCurrent: {
    fontWeight: "800",
    color: tokens.colors.ink,
  },
});
