import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  Switch,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  StyleSheet,
  SafeAreaView,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { useTranslation } from "react-i18next";
import { CATEGORY_METADATA } from "@workspace/shared";
import { useAuth } from "../../context/AuthContext";
import { tokens } from "../../theme/tokens";
import {
  ProfileService,
  type SeekerProfile,
} from "../../services/profile.service";

const POPULAR_SKILLS = [
  "Cashier",
  "Retail Sales",
  "Customer Service",
  "Inventory",
  "Tally / Billing",
  "Driving (2-Wheeler)",
  "Cooking",
  "Food Delivery",
  "Store Management",
  "Data Entry",
];

export default function ProfileScreen() {
  const router = useRouter();
  const { t, i18n } = useTranslation(["nav", "auth", "common", "profile"]);
  const { user, isAuthenticated, logout } = useAuth();

  const [profile, setProfile] = useState<SeekerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [customSkill, setCustomSkill] = useState("");
  const [saveSuccess, setSaveSuccess] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    try {
      const data = await ProfileService.getProfile();
      setProfile(data);
    } catch {
      // Use fallback
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useFocusEffect(
    useCallback(() => {
      loadProfile();
    }, [loadProfile])
  );

  const changeLanguage = (lang: string) => {
    i18n.changeLanguage(lang);
  };

  const handleToggleImmediate = async (val: boolean) => {
    if (!profile) return;
    const updated = { ...profile, immediateJoiner: val };
    setProfile(updated);
    try {
      await ProfileService.updateProfile({ immediateJoiner: val });
    } catch {
      // Revert on error
      setProfile(profile);
    }
  };

  const handleToggleSkill = async (skill: string) => {
    if (!profile) return;
    const current = profile.skills || [];
    const exists = current.includes(skill);
    const updatedSkills = exists
      ? current.filter((s) => s !== skill)
      : [...current, skill];

    const updated = { ...profile, skills: updatedSkills };
    setProfile(updated);
    try {
      await ProfileService.updateProfile({ skills: updatedSkills });
    } catch {
      setProfile(profile);
    }
  };

  const handleAddCustomSkill = async () => {
    if (!customSkill.trim() || !profile) return;
    const skill = customSkill.trim();
    if ((profile.skills || []).includes(skill)) {
      setCustomSkill("");
      return;
    }
    const updatedSkills = [...(profile.skills || []), skill];
    setProfile({ ...profile, skills: updatedSkills });
    setCustomSkill("");
    try {
      await ProfileService.updateProfile({ skills: updatedSkills });
    } catch {
      setProfile(profile);
    }
  };

  const handleToggleCategory = async (categoryTitle: string) => {
    if (!profile) return;
    const current = profile.preferredCategories || [];
    const exists = current.includes(categoryTitle);
    const updatedCategories = exists
      ? current.filter((c) => c !== categoryTitle)
      : [...current, categoryTitle];

    const updated = { ...profile, preferredCategories: updatedCategories };
    setProfile(updated);
    try {
      await ProfileService.updateProfile({ preferredCategories: updatedCategories });
    } catch {
      setProfile(profile);
    }
  };

  const handleLogout = () => {
    Alert.alert(
      t("auth:confirmSignOutTitle", { defaultValue: "Sign Out" }),
      t("auth:confirmSignOutDesc", {
        defaultValue: "Are you sure you want to sign out of JobNearby?",
      }),
      [
        { text: t("common:cancel", { defaultValue: "Cancel" }), style: "cancel" },
        {
          text: t("auth:signOut", { defaultValue: "Sign Out" }),
          style: "destructive",
          onPress: () => logout(),
        },
      ]
    );
  };

  const [isExporting, setIsExporting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleExportData = async () => {
    setIsExporting(true);
    try {
      const data = await ProfileService.exportAccountData();
      Alert.alert(
        "Data Export Ready",
        `Your personal data has been exported successfully.\n\nSummary:\n• Account: ${(data.user as any)?.email || (data.user as any)?.fullName}\n• Saved Jobs: ${Array.isArray(data.savedJobs) ? data.savedJobs.length : 0}\n• Job Alerts: ${Array.isArray(data.jobAlerts) ? data.jobAlerts.length : 0}\n• Applications: ${Array.isArray(data.applications) ? data.applications.length : 0}\n\nCompliant with India's DPDP Act, 2023.`
      );
    } catch {
      Alert.alert("Export Failed", "Could not export data. Please check your connection.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      "Delete Account?",
      "Are you sure you want to permanently delete your account? Under India's DPDP Act, all your personal data, profile, job alerts, saved jobs, and active applications will be erased. This action cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete Forever",
          style: "destructive",
          onPress: async () => {
            setIsDeleting(true);
            try {
              await ProfileService.deleteAccount({ confirmation: "DELETE_MY_ACCOUNT" });
              await logout();
              Alert.alert(
                "Account Deleted",
                "Your account and personal data have been permanently erased."
              );
            } catch {
              Alert.alert("Deletion Failed", "Could not delete account. Please try again.");
            } finally {
              setIsDeleting(false);
            }
          },
        },
      ]
    );
  };

  const completeness = profile?.completenessPercent ?? ProfileService.computeCompleteness(profile);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Profile / Auth Header */}
        {isAuthenticated && user ? (
          <View style={styles.profileHeader}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {user.fullName ? user.fullName.charAt(0).toUpperCase() : "👤"}
              </Text>
            </View>
            <Text style={styles.name}>{user.fullName}</Text>
            <Text style={styles.subtext}>{user.email}</Text>
            {user.phone ? <Text style={styles.phoneText}>📞 {user.phone}</Text> : null}

            <View style={styles.roleBadge}>
              <Text style={styles.roleBadgeText}>
                {user.role === "recruiter" ? "Employer" : "Job Seeker"}
              </Text>
            </View>

            {/* Completeness Bar */}
            <View style={styles.completenessSection}>
              <View style={styles.completenessHeader}>
                <Text style={styles.completenessTitle}>Profile Strength</Text>
                <Text style={styles.completenessPercent}>{completeness}%</Text>
              </View>
              <View style={styles.progressBarTrack}>
                <View
                  style={[styles.progressBarFill, { width: `${completeness}%` }]}
                />
              </View>
              <Text style={styles.completenessHint}>
                {completeness >= 80
                  ? "⭐ Ready for 1-Tap Quick Apply"
                  : "Add more skills to get noticed by local employers"}
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.guestCard}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>👤</Text>
            </View>
            <Text style={styles.guestTitle}>
              {t("auth:guestTitle", { defaultValue: "Sign In to JobNearby" })}
            </Text>
            <Text style={styles.guestSubtitle}>
              {t("auth:guestDesc", {
                defaultValue:
                  "Access 1-tap quick apply, save favourite jobs, and receive instant WhatsApp alerts.",
              })}
            </Text>
            <TouchableOpacity
              style={styles.signInButton}
              onPress={() => router.push("/(auth)/login")}
              accessibilityRole="button"
            >
              <Text style={styles.signInButtonText}>
                {t("auth:signInOrRegister", {
                  defaultValue: "Sign In / Create Account",
                })}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Employer Workspace Quick Switch */}
        {isAuthenticated && (
          <TouchableOpacity
            style={styles.employerSwitchCard}
            onPress={() => router.push("/employer")}
            activeOpacity={0.85}
          >
            <View style={styles.employerSwitchLeft}>
              <Text style={styles.employerSwitchIcon}>📢</Text>
              <View style={styles.employerSwitchTextContainer}>
                <Text style={styles.employerSwitchTitle}>Hiring for your shop or team?</Text>
                <Text style={styles.employerSwitchSubtitle}>Switch to Employer Workspace →</Text>
              </View>
            </View>
          </TouchableOpacity>
        )}

        {/* Authenticated Seeker Profile Setup */}
        {isAuthenticated && (
          <>
            {/* Immediate Joiner Card */}
            <View style={styles.sectionCard}>
              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={styles.cardTitle}>⚡ Immediate Joiner</Text>
                  <Text style={styles.cardSubtitle}>
                    Show employers you are ready to start working immediately
                  </Text>
                </View>
                <Switch
                  value={Boolean(profile?.immediateJoiner)}
                  onValueChange={handleToggleImmediate}
                  trackColor={{ false: "#CBD5E1", true: "#86EFAC" }}
                  thumbColor={
                    profile?.immediateJoiner ? tokens.colors.primary : "#F8FAFC"
                  }
                />
              </View>
            </View>

            {/* My Skills */}
            <View style={styles.sectionCard}>
              <Text style={styles.cardTitle}>💼 My Skills</Text>
              <Text style={styles.cardSubtitle}>
                Select your practical skills for 1-tap matching
              </Text>

              <View style={styles.skillsGrid}>
                {POPULAR_SKILLS.map((skill) => {
                  const isSelected = (profile?.skills || []).includes(skill);
                  return (
                    <TouchableOpacity
                      key={skill}
                      style={[
                        styles.skillChip,
                        isSelected && styles.skillChipSelected,
                      ]}
                      onPress={() => handleToggleSkill(skill)}
                    >
                      <Text
                        style={[
                          styles.skillChipText,
                          isSelected && styles.skillChipTextSelected,
                        ]}
                      >
                        {isSelected ? "✓ " : "+ "}
                        {skill}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Add Custom Skill */}
              <View style={styles.customSkillRow}>
                <TextInput
                  style={styles.customSkillInput}
                  value={customSkill}
                  onChangeText={setCustomSkill}
                  placeholder="Add other skill (e.g. Electrician, Barista)"
                  placeholderTextColor={tokens.colors.slate400}
                  onSubmitEditing={handleAddCustomSkill}
                />
                <TouchableOpacity
                  style={styles.addSkillBtn}
                  onPress={handleAddCustomSkill}
                >
                  <Text style={styles.addSkillBtnText}>Add</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Preferred Job Categories */}
            <View style={styles.sectionCard}>
              <Text style={styles.cardTitle}>🎯 Preferred Job Categories</Text>
              <Text style={styles.cardSubtitle}>
                Types of roles you want to find on the map
              </Text>

              <View style={styles.skillsGrid}>
                {CATEGORY_METADATA.slice(0, 10).map((cat) => {
                  const isSelected = (
                    profile?.preferredCategories || []
                  ).includes(cat.defaultTitle);
                  return (
                    <TouchableOpacity
                      key={cat.slug}
                      style={[
                        styles.categoryChip,
                        isSelected && styles.categoryChipSelected,
                      ]}
                      onPress={() => handleToggleCategory(cat.defaultTitle)}
                    >
                      <Text
                        style={[
                          styles.categoryChipText,
                          isSelected && styles.categoryChipTextSelected,
                        ]}
                      >
                        {cat.defaultTitle}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </>
        )}

        {/* Language Preferences */}
        <View style={styles.sectionCard}>
          <Text style={styles.cardTitle}>🌐 Language / भाषा</Text>
          <View style={styles.languageRow}>
            <TouchableOpacity
              style={[
                styles.langButton,
                i18n.language === "en" && styles.langButtonActive,
              ]}
              onPress={() => changeLanguage("en")}
            >
              <Text
                style={[
                  styles.langButtonText,
                  i18n.language === "en" && styles.langButtonTextActive,
                ]}
              >
                English
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.langButton,
                i18n.language === "hi" && styles.langButtonActive,
              ]}
              onPress={() => changeLanguage("hi")}
            >
              <Text
                style={[
                  styles.langButtonText,
                  i18n.language === "hi" && styles.langButtonTextActive,
                ]}
              >
                हिन्दी
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.langButton,
                i18n.language === "mr" && styles.langButtonActive,
              ]}
              onPress={() => changeLanguage("mr")}
            >
              <Text
                style={[
                  styles.langButtonText,
                  i18n.language === "mr" && styles.langButtonTextActive,
                ]}
              >
                मराठी
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Seeker Privacy Guarantee (Decision D2) */}
        <View style={styles.privacyCard}>
          <Text style={styles.privacyTitle}>🔒 Seeker Privacy Guarantee</Text>
          <Text style={styles.privacyBody}>
            JobNearby never discloses your precise GPS coordinates, home address, or exact location to any employer or recruiter. Only your general neighbourhood is shown.
          </Text>
        </View>

        {/* DPDP Act Account & Data Privacy Card */}
        {isAuthenticated ? (
          <View style={styles.sectionCard}>
            <Text style={styles.cardTitle}>🛡️ Your Data & Privacy (DPDP Act)</Text>
            <Text style={styles.cardSubtitle}>
              India's Digital Personal Data Protection Act gives you full control to export or permanently erase your data.
            </Text>

            <TouchableOpacity
              style={styles.dpdpActionButton}
              onPress={handleExportData}
              disabled={isExporting}
            >
              <Text style={styles.dpdpActionText}>
                {isExporting ? "Exporting Data..." : "📥 Download / Export My Data (JSON)"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.dpdpDeleteButton}
              onPress={handleDeleteAccount}
              disabled={isDeleting}
            >
              <Text style={styles.dpdpDeleteText}>
                {isDeleting ? "Deleting Account..." : "🗑️ Delete Account & Erase All Data"}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* App Version Info */}
        <View style={styles.versionFooter}>
          <Text style={styles.versionText}>JobNearby Android • v1.0.0 (Expo SDK 52)</Text>
          <Text style={styles.copyrightText}>© 2026 JobNearby Technologies</Text>
        </View>

        {/* Sign Out Action if Authenticated */}
        {isAuthenticated ? (
          <TouchableOpacity
            style={styles.signOutButton}
            onPress={handleLogout}
            accessibilityRole="button"
          >
            <Text style={styles.signOutButtonText}>
              {t("auth:signOut", { defaultValue: "Sign Out" })}
            </Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: tokens.colors.background,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: tokens.spacing[4],
    paddingBottom: tokens.spacing[8],
  },
  profileHeader: {
    backgroundColor: tokens.colors.card,
    borderRadius: tokens.radii.xl,
    padding: tokens.spacing[5],
    alignItems: "center",
    marginBottom: tokens.spacing[4],
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    ...tokens.shadows.sm,
  },
  guestCard: {
    backgroundColor: tokens.colors.card,
    borderRadius: tokens.radii.xl,
    padding: tokens.spacing[6],
    alignItems: "center",
    marginBottom: tokens.spacing[4],
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    ...tokens.shadows.sm,
  },
  avatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: tokens.colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: tokens.spacing[3],
    ...tokens.shadows.sm,
  },
  avatarText: {
    fontSize: 28,
    fontWeight: "900",
    color: tokens.colors.ink,
  },
  name: {
    fontSize: tokens.typography.sizes.xl,
    fontWeight: "800",
    color: tokens.colors.foreground,
  },
  subtext: {
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.slate500,
    marginTop: 2,
  },
  phoneText: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate600,
    fontWeight: "600",
    marginTop: 4,
  },
  roleBadge: {
    backgroundColor: "#EFF6FF",
    paddingHorizontal: tokens.spacing[3],
    paddingVertical: 3,
    borderRadius: tokens.radii.full,
    marginTop: tokens.spacing[2],
  },
  roleBadgeText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#2563EB",
  },
  completenessSection: {
    width: "100%",
    marginTop: tokens.spacing[4],
    paddingTop: tokens.spacing[3.5],
    borderTopWidth: 1,
    borderTopColor: tokens.colors.slate100,
  },
  completenessHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: tokens.spacing[1.5],
  },
  completenessTitle: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: tokens.colors.slate700,
  },
  completenessPercent: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "800",
    color: tokens.colors.ink,
  },
  progressBarTrack: {
    height: 8,
    backgroundColor: tokens.colors.slate200,
    borderRadius: 4,
    overflow: "hidden",
  },
  progressBarFill: {
    height: "100%",
    backgroundColor: tokens.colors.primary,
    borderRadius: 4,
  },
  completenessHint: {
    fontSize: 11,
    color: tokens.colors.slate500,
    marginTop: tokens.spacing[1.5],
    fontWeight: "500",
  },
  guestTitle: {
    fontSize: tokens.typography.sizes.xl,
    fontWeight: "800",
    color: tokens.colors.ink,
    marginBottom: 6,
  },
  guestSubtitle: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate600,
    textAlign: "center",
    lineHeight: 18,
    marginBottom: tokens.spacing[4],
  },
  signInButton: {
    backgroundColor: tokens.colors.primary,
    borderRadius: tokens.radii.full,
    paddingVertical: tokens.spacing[3],
    paddingHorizontal: tokens.spacing[6],
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    ...tokens.shadows.sm,
  },
  signInButtonText: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "800",
    color: tokens.colors.ink,
  },
  sectionCard: {
    backgroundColor: tokens.colors.card,
    borderRadius: tokens.radii.xl,
    padding: tokens.spacing[4],
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    marginBottom: tokens.spacing[3],
    ...tokens.shadows.sm,
  },
  cardTitle: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "800",
    color: tokens.colors.ink,
    marginBottom: 2,
  },
  cardSubtitle: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate500,
    marginBottom: tokens.spacing[3],
  },
  switchRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  switchInfo: {
    flex: 1,
    marginRight: tokens.spacing[3],
  },
  skillsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: tokens.spacing[3],
  },
  skillChip: {
    paddingHorizontal: tokens.spacing[3],
    paddingVertical: tokens.spacing[1.5],
    borderRadius: tokens.radii.full,
    borderWidth: 1,
    borderColor: tokens.colors.slate300,
    backgroundColor: tokens.colors.slate50,
  },
  skillChipSelected: {
    backgroundColor: "#DCFCE7",
    borderColor: "#16A34A",
  },
  skillChipText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "600",
    color: tokens.colors.slate700,
  },
  skillChipTextSelected: {
    color: "#15803D",
    fontWeight: "700",
  },
  customSkillRow: {
    flexDirection: "row",
    gap: tokens.spacing[2],
  },
  customSkillInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: tokens.colors.slate300,
    borderRadius: tokens.radii.lg,
    paddingHorizontal: tokens.spacing[3],
    paddingVertical: tokens.spacing[2],
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.foreground,
  },
  addSkillBtn: {
    backgroundColor: tokens.colors.slate800,
    paddingHorizontal: tokens.spacing[4],
    borderRadius: tokens.radii.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  addSkillBtnText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  categoryChip: {
    paddingHorizontal: tokens.spacing[3],
    paddingVertical: tokens.spacing[1.5],
    borderRadius: tokens.radii.md,
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    backgroundColor: tokens.colors.slate50,
  },
  categoryChipSelected: {
    backgroundColor: "#FEF3C7",
    borderColor: tokens.colors.primary,
  },
  categoryChipText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "600",
    color: tokens.colors.slate700,
  },
  categoryChipTextSelected: {
    color: tokens.colors.ink,
    fontWeight: "800",
  },
  languageRow: {
    flexDirection: "row",
    gap: tokens.spacing[2],
  },
  langButton: {
    flex: 1,
    paddingVertical: tokens.spacing[2.5],
    borderRadius: tokens.radii.lg,
    backgroundColor: tokens.colors.slate100,
    alignItems: "center",
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
  },
  langButtonActive: {
    backgroundColor: tokens.colors.primary,
    borderColor: tokens.colors.primary,
  },
  langButtonText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "600",
    color: tokens.colors.slate700,
  },
  langButtonTextActive: {
    color: tokens.colors.ink,
    fontWeight: "800",
  },
  privacyCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: tokens.radii.lg,
    padding: tokens.spacing[3.5],
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    marginBottom: tokens.spacing[3],
  },
  privacyTitle: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: tokens.colors.slate700,
    marginBottom: 4,
  },
  privacyBody: {
    fontSize: 11,
    color: tokens.colors.slate500,
    lineHeight: 16,
  },
  versionFooter: {
    alignItems: "center",
    paddingVertical: tokens.spacing[3],
  },
  versionText: {
    fontSize: 11,
    color: tokens.colors.slate400,
    fontWeight: "600",
  },
  copyrightText: {
    fontSize: 10,
    color: tokens.colors.slate400,
    marginTop: 2,
  },
  signOutButton: {
    backgroundColor: "#FEE2E2",
    borderRadius: tokens.radii.lg,
    paddingVertical: tokens.spacing[3.5],
    alignItems: "center",
    justifyContent: "center",
    marginTop: tokens.spacing[2],
  },
  signOutButtonText: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "700",
    color: "#DC2626",
  },
  employerSwitchCard: {
    backgroundColor: "#EFF6FF",
    borderRadius: tokens.radii.xl,
    padding: tokens.spacing[4],
    borderWidth: 1,
    borderColor: "#BFDBFE",
    marginBottom: tokens.spacing[4],
  },
  employerSwitchLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.spacing[3],
  },
  employerSwitchIcon: {
    fontSize: 24,
  },
  employerSwitchTextContainer: {
    flex: 1,
  },
  employerSwitchTitle: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "800",
    color: tokens.colors.ink,
  },
  employerSwitchSubtitle: {
    fontSize: tokens.typography.sizes.xs,
    color: "#2563EB",
    fontWeight: "700",
    marginTop: 2,
  },
  dpdpActionButton: {
    backgroundColor: "#F1F5F9",
    borderRadius: tokens.radii.lg,
    paddingVertical: tokens.spacing[3],
    paddingHorizontal: tokens.spacing[4],
    alignItems: "center",
    justifyContent: "center",
    marginTop: tokens.spacing[2],
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
  },
  dpdpActionText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: tokens.colors.ink,
  },
  dpdpDeleteButton: {
    backgroundColor: "#FEF2F2",
    borderRadius: tokens.radii.lg,
    paddingVertical: tokens.spacing[3],
    paddingHorizontal: tokens.spacing[4],
    alignItems: "center",
    justifyContent: "center",
    marginTop: tokens.spacing[2],
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  dpdpDeleteText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: "#DC2626",
  },
});
