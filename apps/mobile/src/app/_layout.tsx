import { useEffect } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { I18nextProvider } from "react-i18next";
import i18n from "../i18n/index.js";
import { THEME_COLORS } from "@workspace/shared";
import { AuthProvider } from "../context/AuthContext";

export default function RootLayout() {
  return (
    <I18nextProvider i18n={i18n}>
      <AuthProvider>
        <SafeAreaProvider>
          <StatusBar style="dark" backgroundColor={THEME_COLORS.background} />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: THEME_COLORS.card },
              headerTintColor: THEME_COLORS.foreground,
              headerTitleStyle: { fontWeight: "700" },
              contentStyle: { backgroundColor: THEME_COLORS.background },
            }}
          >
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="hero" options={{ headerShown: false }} />
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen
              name="(auth)"
              options={{ presentation: "modal", headerShown: false }}
            />
            <Stack.Screen
              name="jobs/[id]"
              options={{ title: "Job Details", presentation: "card" }}
            />
          </Stack>
        </SafeAreaProvider>
      </AuthProvider>
    </I18nextProvider>
  );
}

