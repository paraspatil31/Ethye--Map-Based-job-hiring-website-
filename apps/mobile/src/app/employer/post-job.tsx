import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  SafeAreaView,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { CATEGORY_METADATA } from "@workspace/shared";
import { tokens } from "../../theme/tokens";
import { useAuth } from "../../context/AuthContext";
import {
  EmployerService,
  type CreateJobPayload,
} from "../../services/employer.service";

const JOB_TYPES = [
  { label: "Full Time", value: "full-time" },
  { label: "Part Time", value: "part-time" },
  { label: "Daily Wage", value: "daily-wage" },
  { label: "Contract", value: "contract" },
] as const;

const RESUME_POLICIES = [
  { label: "⚡ Not Needed (1-Tap Apply)", value: "not_needed" },
  { label: "Optional", value: "optional" },
  { label: "Required", value: "required" },
] as const;

export default function PostJobScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { user } = useAuth();

  const [step, setStep] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);

  // Form Fields
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Retail & Shop Assistant");
  const [jobType, setJobType] = useState<CreateJobPayload["type"]>("full-time");
  const [location, setLocation] = useState("Kothrud, Pune");
  const [minPay, setMinPay] = useState("18000");
  const [maxPay, setMaxPay] = useState("25000");
  const [payPeriod, setPayPeriod] = useState<"month" | "day" | "hour">("month");
  const [skills, setSkills] = useState("Cashier, Customer Service, Billing");
  const [description, setDescription] = useState(
    "Looking for a motivated retail counter assistant. Shifts are flexible."
  );
  const [resumePolicy, setResumePolicy] = useState<"not_needed" | "optional" | "required">("not_needed");

  const handleNext = () => {
    if (step === 1 && !title.trim()) {
      Alert.alert("Missing Field", "Please enter a job title.");
      return;
    }
    if (step === 2 && !location.trim()) {
      Alert.alert("Missing Field", "Please enter an area or neighbourhood name.");
      return;
    }
    if (step < 5) {
      setStep(step + 1);
    }
  };

  const handleBack = () => {
    if (step > 1) {
      setStep(step - 1);
    } else {
      router.back();
    }
  };

  const handlePublish = async () => {
    setSubmitting(true);
    try {
      const skillsArray = skills
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const payload: CreateJobPayload = {
        title: title.trim(),
        company: user?.company || "Local Store",
        category,
        type: jobType,
        location: location.trim(),
        geoLocation: {
          type: "Point",
          coordinates: [73.8567, 18.5204], // Pune default coordinates
        },
        pay: {
          min: minPay ? Number(minPay) : undefined,
          max: maxPay ? Number(maxPay) : undefined,
          period: payPeriod,
          currency: "INR",
        },
        description: description.trim(),
        skills: skillsArray,
        resumePolicy,
      };

      await EmployerService.postJob(payload);
      Alert.alert("Job Published! 🎉", "Your job listing is now live on the JobNearby map.", [
        { text: "View Listings", onPress: () => router.replace("/employer") },
      ]);
    } catch (err: any) {
      Alert.alert("Publish Failed", err?.message || "Failed to post job. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Stepper Navigation Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handleBack} hitSlop={12}>
          <Text style={styles.backButton}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.stepIndicator}>Step {step} of 5</Text>
        <TouchableOpacity onPress={() => router.back()} hitSlop={12}>
          <Text style={styles.closeButton}>Cancel</Text>
        </TouchableOpacity>
      </View>

      {/* Progress Bar */}
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${(step / 5) * 100}%` }]} />
      </View>

      <ScrollView
        style={styles.scrollBody}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Step 1: Role & Category */}
        {step === 1 && (
          <View>
            <Text style={styles.stepTitle}>Role & Category 🏷️</Text>
            <Text style={styles.stepSubtitle}>
              Specify what role you are hiring for in your business
            </Text>

            <Text style={styles.label}>Job Title *</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Retail Counter Assistant, Delivery Rider"
              placeholderTextColor={tokens.colors.slate400}
            />

            <Text style={styles.label}>Category</Text>
            <View style={styles.chipRow}>
              {CATEGORY_METADATA.slice(0, 10).map((cat) => {
                const isSelected = category === cat.defaultTitle;
                return (
                  <TouchableOpacity
                    key={cat.slug}
                    style={[styles.chip, isSelected && styles.chipSelected]}
                    onPress={() => setCategory(cat.defaultTitle)}
                  >
                    <Text
                      style={[styles.chipText, isSelected && styles.chipTextSelected]}
                    >
                      {cat.defaultTitle}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.label}>Employment Type</Text>
            <View style={styles.chipRow}>
              {JOB_TYPES.map((t) => {
                const isSelected = jobType === t.value;
                return (
                  <TouchableOpacity
                    key={t.value}
                    style={[styles.chip, isSelected && styles.chipSelected]}
                    onPress={() => setJobType(t.value)}
                  >
                    <Text
                      style={[styles.chipText, isSelected && styles.chipTextSelected]}
                    >
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* Step 2: Location */}
        {step === 2 && (
          <View>
            <Text style={styles.stepTitle}>Job Location 📍</Text>
            <Text style={styles.stepSubtitle}>
              Where will the candidate be working? Candidates within 5–15 km will see this on their map.
            </Text>

            <Text style={styles.label}>Area / Neighbourhood *</Text>
            <TextInput
              style={styles.input}
              value={location}
              onChangeText={setLocation}
              placeholder="e.g. Kothrud, Pune or FC Road, Shivaji Nagar"
              placeholderTextColor={tokens.colors.slate400}
            />

            <View style={styles.infoBox}>
              <Text style={styles.infoText}>
                📌 Your job will be pinned in {location || "the selected neighbourhood"} for nearby job seekers to discover on the map.
              </Text>
            </View>
          </View>
        )}

        {/* Step 3: Salary */}
        {step === 3 && (
          <View>
            <Text style={styles.stepTitle}>Pay & Salary (₹ INR) 💰</Text>
            <Text style={styles.stepSubtitle}>
              Clear pay ranges attract 3x more local applicants
            </Text>

            <View style={styles.row}>
              <View style={styles.col}>
                <Text style={styles.label}>Min Pay (₹)</Text>
                <TextInput
                  style={styles.input}
                  value={minPay}
                  onChangeText={setMinPay}
                  keyboardType="numeric"
                  placeholder="e.g. 15000"
                  placeholderTextColor={tokens.colors.slate400}
                />
              </View>
              <View style={styles.col}>
                <Text style={styles.label}>Max Pay (₹)</Text>
                <TextInput
                  style={styles.input}
                  value={maxPay}
                  onChangeText={setMaxPay}
                  keyboardType="numeric"
                  placeholder="e.g. 25000"
                  placeholderTextColor={tokens.colors.slate400}
                />
              </View>
            </View>

            <Text style={styles.label}>Payment Period</Text>
            <View style={styles.chipRow}>
              {(["month", "day", "hour"] as const).map((p) => {
                const isSelected = payPeriod === p;
                return (
                  <TouchableOpacity
                    key={p}
                    style={[styles.chip, isSelected && styles.chipSelected]}
                    onPress={() => setPayPeriod(p)}
                  >
                    <Text
                      style={[styles.chipText, isSelected && styles.chipTextSelected]}
                    >
                      Per {p.charAt(0).toUpperCase() + p.slice(1)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* Step 4: Requirements & Policy */}
        {step === 4 && (
          <View>
            <Text style={styles.stepTitle}>Requirements & Policy 📋</Text>
            <Text style={styles.stepSubtitle}>
              Set skills and choose whether candidates need a formal résumé
            </Text>

            <Text style={styles.label}>Required Skills (comma separated)</Text>
            <TextInput
              style={styles.input}
              value={skills}
              onChangeText={setSkills}
              placeholder="e.g. Cashier, English, Billing"
              placeholderTextColor={tokens.colors.slate400}
            />

            <Text style={styles.label}>Résumé Policy</Text>
            <View style={styles.chipColumn}>
              {RESUME_POLICIES.map((pol) => {
                const isSelected = resumePolicy === pol.value;
                return (
                  <TouchableOpacity
                    key={pol.value}
                    style={[
                      styles.policyCard,
                      isSelected && styles.policyCardSelected,
                    ]}
                    onPress={() => setResumePolicy(pol.value)}
                  >
                    <Text
                      style={[
                        styles.policyCardText,
                        isSelected && styles.policyCardTextSelected,
                      ]}
                    >
                      {pol.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.label}>Job Description / Notes</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
              placeholder="Describe work timings, responsibilities, or perks..."
              placeholderTextColor={tokens.colors.slate400}
            />
          </View>
        )}

        {/* Step 5: Review */}
        {step === 5 && (
          <View>
            <Text style={styles.stepTitle}>Review & Publish 🚀</Text>
            <Text style={styles.stepSubtitle}>
              Check details before publishing your listing to the live map
            </Text>

            <View style={styles.reviewCard}>
              <Text style={styles.reviewTitle}>{title}</Text>
              <Text style={styles.reviewCompany}>{user?.company || "Local Store"}</Text>
              <Text style={styles.reviewMeta}>
                📍 {location} • {category} • {jobType}
              </Text>

              <View style={styles.divider} />

              <Text style={styles.reviewSalary}>
                ₹{Number(minPay || 0).toLocaleString("en-IN")} - ₹{Number(maxPay || 0).toLocaleString("en-IN")} / {payPeriod}
              </Text>
              <Text style={styles.reviewPolicy}>
                Résumé: {resumePolicy === "not_needed" ? "⚡ Not needed (1-tap apply)" : resumePolicy}
              </Text>
              <Text style={styles.reviewDesc}>{description}</Text>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Stepper Footer Action */}
      <View style={styles.footer}>
        {step < 5 ? (
          <TouchableOpacity
            style={styles.nextButton}
            onPress={handleNext}
            activeOpacity={0.85}
          >
            <Text style={styles.nextButtonText}>Continue ➔</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.publishButton, submitting && styles.disabledButton]}
            onPress={handlePublish}
            disabled={submitting}
            activeOpacity={0.85}
          >
            {submitting ? (
              <ActivityIndicator color={tokens.colors.ink} />
            ) : (
              <Text style={styles.publishButtonText}>Publish Listing Now 🚀</Text>
            )}
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: tokens.colors.background,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: tokens.spacing[5],
    paddingVertical: tokens.spacing[3.5],
  },
  backButton: {
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.slate600,
    fontWeight: "700",
  },
  stepIndicator: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "800",
    color: tokens.colors.ink,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  closeButton: {
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.slate500,
  },
  progressTrack: {
    height: 4,
    backgroundColor: tokens.colors.slate200,
    width: "100%",
  },
  progressFill: {
    height: "100%",
    backgroundColor: tokens.colors.primary,
  },
  scrollBody: {
    flex: 1,
  },
  scrollContent: {
    padding: tokens.spacing[5],
    paddingBottom: tokens.spacing[8],
  },
  stepTitle: {
    fontSize: tokens.typography.sizes.xl,
    fontWeight: "900",
    color: tokens.colors.ink,
    marginBottom: 4,
    letterSpacing: -0.5,
  },
  stepSubtitle: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate600,
    marginBottom: tokens.spacing[5],
    lineHeight: 18,
  },
  label: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: tokens.colors.slate700,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: tokens.spacing[2],
    marginTop: tokens.spacing[3],
  },
  input: {
    backgroundColor: tokens.colors.card,
    borderWidth: 1,
    borderColor: tokens.colors.slate300,
    borderRadius: tokens.radii.lg,
    paddingHorizontal: tokens.spacing[3.5],
    paddingVertical: tokens.spacing[3],
    fontSize: tokens.typography.sizes.base,
    color: tokens.colors.foreground,
  },
  textArea: {
    height: 100,
    textAlignVertical: "top",
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: tokens.spacing[2],
  },
  chipColumn: {
    flexDirection: "column",
    gap: tokens.spacing[2],
  },
  chip: {
    paddingHorizontal: tokens.spacing[3],
    paddingVertical: tokens.spacing[2],
    borderRadius: tokens.radii.lg,
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    backgroundColor: tokens.colors.card,
  },
  chipSelected: {
    backgroundColor: "#FEF3C7",
    borderColor: tokens.colors.primary,
  },
  chipText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "600",
    color: tokens.colors.slate700,
  },
  chipTextSelected: {
    color: tokens.colors.ink,
    fontWeight: "800",
  },
  policyCard: {
    padding: tokens.spacing[3.5],
    borderRadius: tokens.radii.lg,
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    backgroundColor: tokens.colors.card,
  },
  policyCardSelected: {
    borderColor: tokens.colors.primary,
    backgroundColor: "#FFFCF0",
  },
  policyCardText: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "600",
    color: tokens.colors.slate700,
  },
  policyCardTextSelected: {
    fontWeight: "800",
    color: tokens.colors.ink,
  },
  infoBox: {
    backgroundColor: "#EFF6FF",
    padding: tokens.spacing[4],
    borderRadius: tokens.radii.xl,
    marginTop: tokens.spacing[4],
  },
  infoText: {
    fontSize: tokens.typography.sizes.xs,
    color: "#1E40AF",
    lineHeight: 18,
  },
  row: {
    flexDirection: "row",
    gap: tokens.spacing[3],
  },
  col: {
    flex: 1,
  },
  reviewCard: {
    backgroundColor: tokens.colors.card,
    borderRadius: tokens.radii.xl,
    padding: tokens.spacing[5],
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    ...tokens.shadows.sm,
  },
  reviewTitle: {
    fontSize: tokens.typography.sizes.lg,
    fontWeight: "900",
    color: tokens.colors.foreground,
    marginBottom: 2,
  },
  reviewCompany: {
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.slate600,
    fontWeight: "600",
    marginBottom: 4,
  },
  reviewMeta: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate500,
  },
  divider: {
    height: 1,
    backgroundColor: tokens.colors.slate100,
    marginVertical: tokens.spacing[3.5],
  },
  reviewSalary: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "800",
    color: tokens.colors.ink,
    marginBottom: 4,
  },
  reviewPolicy: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: "#2563EB",
    marginBottom: 8,
  },
  reviewDesc: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate600,
    lineHeight: 18,
  },
  footer: {
    paddingHorizontal: tokens.spacing[5],
    paddingVertical: tokens.spacing[4],
    borderTopWidth: 1,
    borderTopColor: tokens.colors.slate200,
    backgroundColor: tokens.colors.background,
  },
  nextButton: {
    backgroundColor: tokens.colors.primary,
    paddingVertical: tokens.spacing[3.5],
    borderRadius: tokens.radii.full,
    alignItems: "center",
    justifyContent: "center",
    ...tokens.shadows.sm,
  },
  nextButtonText: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "800",
    color: tokens.colors.ink,
  },
  publishButton: {
    backgroundColor: tokens.colors.primary,
    paddingVertical: tokens.spacing[3.5],
    borderRadius: tokens.radii.full,
    alignItems: "center",
    justifyContent: "center",
    ...tokens.shadows.sm,
  },
  publishButtonText: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "800",
    color: tokens.colors.ink,
  },
  disabledButton: {
    opacity: 0.6,
  },
});
