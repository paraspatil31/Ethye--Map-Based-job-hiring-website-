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
import { apiClient } from "../../services/api";
import { tokens } from "../../theme/tokens";

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { t } = useTranslation(["auth", "common", "errors"]);

  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleReset = async () => {
    if (!email.trim()) {
      setErrorMessage(t("auth:enterEmail", "Please enter your registered email."));
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      await apiClient("/auth/forgot-password", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({ email: email.trim() }),
      });
      setIsSuccess(true);
    } catch (err: any) {
      setErrorMessage(err.message || t("errors:resetFailed", "Failed to send reset link."));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.content}>
          <Text style={styles.title}>{t("auth:forgotPasswordTitle", "Reset Password")}</Text>
          <Text style={styles.subtitle}>
            {t(
              "auth:forgotPasswordDesc",
              "Enter your registered email address and we'll send you instructions to reset your password."
            )}
          </Text>

          {isSuccess ? (
            <View style={styles.successBox}>
              <Text style={styles.successTitle}>
                {t("auth:checkYourEmail", "Check your email")}
              </Text>
              <Text style={styles.successText}>
                {t(
                  "auth:resetEmailSent",
                  "If an account exists for this email, we have sent a password reset link."
                )}
              </Text>
              <TouchableOpacity
                style={styles.primaryButton}
                onPress={() => router.replace("/(auth)/login")}
              >
                <Text style={styles.primaryButtonText}>
                  {t("auth:returnToLogin", "Return to Sign In")}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.form}>
              {errorMessage ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{errorMessage}</Text>
                </View>
              ) : null}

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

              <TouchableOpacity
                style={[styles.primaryButton, isLoading && styles.disabledButton]}
                onPress={handleReset}
                disabled={isLoading}
              >
                {isLoading ? (
                  <ActivityIndicator color={tokens.colors.ink} />
                ) : (
                  <Text style={styles.primaryButtonText}>
                    {t("auth:sendResetLink", "Send Reset Link")}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          )}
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
    paddingTop: tokens.spacing[6],
  },
  content: {
    maxWidth: 400,
    width: "100%",
    alignSelf: "center",
  },
  title: {
    fontSize: tokens.typography.sizes.xl,
    fontWeight: "800",
    color: THEME_COLORS.foreground,
    marginBottom: tokens.spacing[2],
  },
  subtitle: {
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.slate500,
    lineHeight: 20,
    marginBottom: tokens.spacing[6],
  },
  form: {
    gap: tokens.spacing[4],
  },
  inputGroup: {
    gap: tokens.spacing[1.5],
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
  errorBox: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FCA5A5",
    borderWidth: 1,
    borderRadius: tokens.radii.md,
    padding: tokens.spacing[3],
  },
  errorText: {
    color: "#B91C1C",
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "500",
  },
  successBox: {
    backgroundColor: "#F0FDF4",
    borderColor: "#86EFAC",
    borderWidth: 1,
    borderRadius: tokens.radii.lg,
    padding: tokens.spacing[5],
    alignItems: "center",
  },
  successTitle: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "700",
    color: "#166534",
    marginBottom: tokens.spacing[2],
  },
  successText: {
    fontSize: tokens.typography.sizes.sm,
    color: "#15803D",
    textAlign: "center",
    marginBottom: tokens.spacing[5],
    lineHeight: 20,
  },
  primaryButton: {
    backgroundColor: THEME_COLORS.primary,
    borderRadius: tokens.radii.lg,
    paddingVertical: tokens.spacing[3.5],
    alignItems: "center",
    justifyContent: "center",
    minHeight: 50,
    width: "100%",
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
});
