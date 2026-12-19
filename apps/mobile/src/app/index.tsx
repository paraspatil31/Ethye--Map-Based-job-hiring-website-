import React, { useEffect, useState } from "react";
import { View, ActivityIndicator, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import * as Linking from "expo-linking";
import { THEME_COLORS } from "@workspace/shared";
import {
  parseDeepLink,
  shouldBypassHeroOnLaunch,
  hasSeenHeroInSession,
  markHeroSeenInSession,
} from "../services/linking";

export default function RootIndex() {
  const router = useRouter();
  const [isEvaluating, setIsEvaluating] = useState(true);

  useEffect(() => {
    async function determineInitialRoute() {
      try {
        const initialUrl = await Linking.getInitialURL();

        // 1. Check Decision D6: If launched via deep link, bypass hero immediately
        if (initialUrl && shouldBypassHeroOnLaunch(initialUrl)) {
          const parsed = parseDeepLink(initialUrl);
          markHeroSeenInSession();
          router.replace(parsed.route as any);
          return;
        }

        // 2. If fresh cold process boot and hero hasn't been seen yet, show Hero
        if (!hasSeenHeroInSession()) {
          router.replace("/hero");
          return;
        }

        // 3. Otherwise, go straight to main tabs
        router.replace("/(tabs)");
      } catch {
        // Fallback to tabs on error
        router.replace("/(tabs)");
      } finally {
        setIsEvaluating(false);
      }
    }

    determineInitialRoute();
  }, [router]);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={THEME_COLORS.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME_COLORS.background,
    alignItems: "center",
    justifyContent: "center",
  },
});
