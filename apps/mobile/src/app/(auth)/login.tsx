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

export default function LoginScreen() {
  const router = useRouter();
  const { t } = useTranslation(["auth", "common", "errors"]);
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      setErrorMessage(t("auth:missingCredentials", "Please enter both email and password."));
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      await login(email.trim(), password);
      // If modal presentation, go back or to home
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace("/(tabs)");
      }
    } catch (err: any) {
      setErrorMessage(err.message || t("errors:loginFailed", "Unable to sign in. Please verify your credentials."));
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
            accessibilityLabel="Close sign in"
          >
            <Text style={styles.closeButtonText}>✕</Text>
          </TouchableOpacity>
        </View>

        {/* Title & Brand */}
        <View style={styles.brandContainer}>
          <View style={styles.logoBadge}>
            <Text style={styles.logoText}>JN</Text>
          </View>
          <Text style={styles.title}>{t("auth:loginTitle", "Welcome Back")}</Text>
          <Text style={styles.subtitle}>
            {t("auth:loginSubtitle", "Sign in to access your local job applications and alerts")}
          </Text>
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
            <View style={styles.labelRow}>
              <Text style={styles.inputLabel}>{t("auth:passwordLabel", "Password")}</Text>
              <TouchableOpacity
                onPress={() => router.push("/(auth)/forgot-password")}
                accessibilityRole="button"
              >
                <Text style={styles.forgotLink}>
                  {t("auth:forgotPassword", "Forgot?")}
                </Text>
              </TouchableOpacity>
            </View>
            <View style={styles.passwordContainer}>
              <TextInput
                style={[styles.input, styles.passwordInput]}
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  setErrorMessage(null);
                }}
                placeholder="••••••••"
                placeholderTextColor={tokens.colors.slate400}
                secureTextEntry={!showPassword}
                editable={!isLoading}
              />
              <TouchableOpacity
                style={styles.eyeToggle}
                onPress={() => setShowPassword(!showPassword)}
                accessibilityRole="button"
                accessibilityLabel="Toggle password visibility"
              >
                <Text style={styles.eyeToggleText}>{showPassword ? "Hide" : "Show"}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Sign In Primary CTA */}
          <TouchableOpacity
            style={[styles.primaryButton, isLoading && styles.disabledButton]}
            onPress={handleLogin}
            disabled={isLoading}
            accessibilityRole="button"
          >
            {isLoading ? (
              <ActivityIndicator color={tokens.colors.ink} />
            ) : (
              <Text style={styles.primaryButtonText}>
                {t("auth:signInButton", "Sign In")}
              </Text>
            )}
          </TouchableOpacity>

          {/* Divider */}
          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>{t("common:or", "OR")}</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Google Sign In Option */}
          <TouchableOpacity
            style={styles.googleButton}
            onPress={() => {
              // Stub or standard OAuth handler
              alert("Google Sign-In integration ready via OAuth provider");
            }}
            accessibilityRole="button"
          >
            <Text style={styles.googleIconText}>G</Text>
            <Text style={styles.googleButtonText}>
              {t("auth:signInWithGoogle", "Continue with Google")}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Footer Link to Register */}
        <View style={styles.footerRow}>
          <Text style={styles.footerText}>
            {t("auth:dontHaveAccount", "Don't have an account?")}{" "}
          </Text>
          <TouchableOpacity
            onPress={() => router.replace("/(auth)/register")}
            accessibilityRole="button"
          >
            <Text style={styles.footerLink}>
              {t("auth:createAccount", "Create account")}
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
  brandContainer: {
    alignItems: "center",
    marginBottom: tokens.spacing[6],
  },
  logoBadge: {
    width: 56,
    height: 56,
    borderRadius: tokens.radii.xl,
    backgroundColor: THEME_COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: tokens.spacing[3],
    ...tokens.shadows.md,
  },
  logoText: {
    fontSize: 22,
    fontWeight: "900",
    color: tokens.colors.ink,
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
    textAlign: "center",
    paddingHorizontal: tokens.spacing[4],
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
    gap: tokens.spacing[4],
  },
  inputGroup: {
    gap: tokens.spacing[1.5],
  },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  inputLabel: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "600",
    color: tokens.colors.slate700,
  },
  forgotLink: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate600,
    fontWeight: "600",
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
  passwordContainer: {
    position: "relative",
  },
  passwordInput: {
    paddingRight: tokens.spacing[12],
  },
  eyeToggle: {
    position: "absolute",
    right: tokens.spacing[3],
    top: 14,
    paddingHorizontal: tokens.spacing[2],
  },
  eyeToggleText: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate500,
    fontWeight: "700",
  },
  primaryButton: {
    backgroundColor: THEME_COLORS.primary,
    borderRadius: tokens.radii.lg,
    paddingVertical: tokens.spacing[3.5],
    alignItems: "center",
    justifyContent: "center",
    minHeight: 50,
    marginTop: tokens.spacing[2],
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
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: tokens.spacing[2],
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: tokens.colors.slate200,
  },
  dividerText: {
    marginHorizontal: tokens.spacing[3],
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate400,
    fontWeight: "600",
  },
  googleButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: THEME_COLORS.card,
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    borderRadius: tokens.radii.lg,
    paddingVertical: tokens.spacing[3],
    minHeight: 48,
    gap: tokens.spacing[2],
  },
  googleIconText: {
    fontSize: 18,
    fontWeight: "900",
    color: "#EA4335",
  },
  googleButtonText: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "600",
    color: THEME_COLORS.foreground,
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
