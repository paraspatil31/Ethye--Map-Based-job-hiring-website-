import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { THEME_COLORS } from "@workspace/shared";
import { useAuth } from "../../context/AuthContext";
import { tokens } from "../../theme/tokens";

export default function RegisterScreen() {
  const router = useRouter();
  const { t } = useTranslation(["auth", "common", "errors"]);
  const { register } = useAuth();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [location, setLocation] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<"seeker" | "recruiter">("seeker");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleRegister = async () => {
    if (!fullName.trim() || !email.trim() || !password) {
      setErrorMessage(t("auth:missingFields", "Please fill in all required fields."));
      return;
    }

    if (password.length < 8) {
      setErrorMessage(t("auth:passwordTooShort", "Password must be at least 8 characters."));
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      await register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        location: location.trim() || "Pune, Maharashtra",
        phone: phone.trim() || undefined,
        role,
      });

      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace("/(tabs)");
      }
    } catch (err: any) {
      setErrorMessage(err.message || t("errors:registerFailed", "Registration failed. Please try again."));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header / Dismiss */}
        <View style={styles.headerRow}>
          <TouchableOpacity
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))}
            style={styles.closeButton}
            accessibilityRole="button"
            accessibilityLabel="Close registration"
          >
            <Text style={styles.closeButtonText}>✕</Text>
          </TouchableOpacity>
        </View>

        {/* Title & Role Selector */}
        <View style={styles.headerContainer}>
          <Text style={styles.title}>{t("auth:registerTitle", "Join JobNearby")}</Text>
          <Text style={styles.subtitle}>
            {role === "seeker"
              ? t("auth:seekerSubtitle", "Find hyper-local jobs within walking distance")
              : t("auth:recruiterSubtitle", "Hire trustworthy local staff in minutes")}
          </Text>

          {/* Role Pill Switcher */}
          <View style={styles.roleSwitcher}>
            <TouchableOpacity
              style={[styles.roleTab, role === "seeker" && styles.activeRoleTab]}
              onPress={() => setRole("seeker")}
              accessibilityRole="tab"
              accessibilityState={{ selected: role === "seeker" }}
            >
              <Text style={[styles.roleTabText, role === "seeker" && styles.activeRoleTabText]}>
                {t("auth:roleSeeker", "Job Seeker")}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.roleTab, role === "recruiter" && styles.activeRoleTab]}
              onPress={() => setRole("recruiter")}
              accessibilityRole="tab"
              accessibilityState={{ selected: role === "recruiter" }}
            >
              <Text style={[styles.roleTabText, role === "recruiter" && styles.activeRoleTabText]}>
                {t("auth:roleRecruiter", "Employer")}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Error Banner */}
        {errorMessage ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        {/* Form Inputs */}
        <View style={styles.form}>
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>{t("auth:fullNameLabel", "Full Name")}</Text>
            <TextInput
              style={styles.input}
              value={fullName}
              onChangeText={(text) => {
                setFullName(text);
                setErrorMessage(null);
              }}
              placeholder="e.g. Rahul Sharma"
              placeholderTextColor={tokens.colors.slate400}
              editable={!isLoading}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>{t("auth:emailLabel", "Email Address")}</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                setErrorMessage(null);
              }}
              placeholder="you@example.com"
              placeholderTextColor={tokens.colors.slate400}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!isLoading}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>{t("auth:passwordLabel", "Password (min 8 chars)")}</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                setErrorMessage(null);
              }}
              placeholder="••••••••"
              placeholderTextColor={tokens.colors.slate400}
              secureTextEntry
              editable={!isLoading}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>{t("auth:locationLabel", "Neighbourhood / Area")}</Text>
            <TextInput
              style={styles.input}
              value={location}
              onChangeText={setLocation}
              placeholder="e.g. Kothrud, Pune"
              placeholderTextColor={tokens.colors.slate400}
              editable={!isLoading}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>{t("auth:phoneLabel", "Mobile Number (optional)")}</Text>
            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              placeholder="+91 98765 43210"
              placeholderTextColor={tokens.colors.slate400}
              keyboardType="phone-pad"
              editable={!isLoading}
            />
          </View>

          {/* Submit CTA */}
          <TouchableOpacity
            style={[styles.primaryButton, isLoading && styles.disabledButton]}
            onPress={handleRegister}
            disabled={isLoading}
            accessibilityRole="button"
          >
            {isLoading ? (
              <ActivityIndicator color={tokens.colors.ink} />
            ) : (
              <Text style={styles.primaryButtonText}>
                {t("auth:createAccountButton", "Create Account")}
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Footer Link to Login */}
        <View style={styles.footerRow}>
          <Text style={styles.footerText}>
            {t("auth:alreadyHaveAccount", "Already have an account?")}{" "}
          </Text>
          <TouchableOpacity
            onPress={() => router.replace("/(auth)/login")}
            accessibilityRole="button"
          >
            <Text style={styles.footerLink}>
              {t("auth:signInLink", "Sign in")}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME_COLORS.background,
  },
  scrollContent: {
    padding: tokens.spacing[5],
    paddingTop: Platform.OS === "android" ? tokens.spacing[8] : tokens.spacing[4],
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginBottom: tokens.spacing[2],
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: tokens.colors.slate100,
    alignItems: "center",
    justifyContent: "center",
  },
  closeButtonText: {
    fontSize: 16,
    color: tokens.colors.slate600,
    fontWeight: "600",
  },
  headerContainer: {
    marginBottom: tokens.spacing[5],
  },
  title: {
    fontSize: tokens.typography.sizes["2xl"],
    fontWeight: "800",
    color: THEME_COLORS.foreground,
    marginBottom: tokens.spacing[1],
  },
  subtitle: {
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.slate500,
    marginBottom: tokens.spacing[4],
  },
  roleSwitcher: {
    flexDirection: "row",
    backgroundColor: tokens.colors.slate100,
    borderRadius: tokens.radii.lg,
    padding: 4,
  },
  roleTab: {
    flex: 1,
    paddingVertical: tokens.spacing[2.5],
    alignItems: "center",
    borderRadius: tokens.radii.md,
  },
  activeRoleTab: {
    backgroundColor: THEME_COLORS.card,
    ...tokens.shadows.sm,
  },
  roleTabText: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "600",
    color: tokens.colors.slate600,
  },
  activeRoleTabText: {
    color: tokens.colors.ink,
    fontWeight: "700",
  },
  errorBox: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FCA5A5",
    borderWidth: 1,
    borderRadius: tokens.radii.md,
    padding: tokens.spacing[3],
    marginBottom: tokens.spacing[4],
  },
  errorText: {
    color: "#B91C1C",
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "500",
  },
  form: {
    gap: tokens.spacing[3.5],
  },
  inputGroup: {
    gap: tokens.spacing[1],
  },
  inputLabel: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "600",
    color: tokens.colors.slate700,
  },
  input: {
    backgroundColor: THEME_COLORS.card,
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    borderRadius: tokens.radii.lg,
    paddingHorizontal: tokens.spacing[4],
    paddingVertical: tokens.spacing[3],
    fontSize: tokens.typography.sizes.base,
    color: THEME_COLORS.foreground,
    minHeight: 48,
  },
  primaryButton: {
    backgroundColor: THEME_COLORS.primary,
    borderRadius: tokens.radii.lg,
    paddingVertical: tokens.spacing[3.5],
    alignItems: "center",
    justifyContent: "center",
    minHeight: 50,
    marginTop: tokens.spacing[3],
    ...tokens.shadows.sm,
  },
  disabledButton: {
    opacity: 0.6,
  },
  primaryButtonText: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "700",
    color: tokens.colors.ink,
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: tokens.spacing[6],
    marginBottom: tokens.spacing[4],
  },
  footerText: {
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.slate600,
  },
  footerLink: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "700",
    color: tokens.colors.ink,
  },
});
