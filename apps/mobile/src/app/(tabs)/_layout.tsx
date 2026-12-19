import { Tabs } from "expo-router";
import { useTranslation } from "react-i18next";
import { View, Text, StyleSheet } from "react-native";
import { THEME_COLORS, THEME_RADII } from "@workspace/shared";

function TabIcon({ label, focused }: { label: string; focused: boolean }) {
  const iconEmoji: Record<string, string> = {
    home: "🏠",
    explore: "🗺️",
    saved: "🔖",
    alerts: "🔔",
    profile: "👤",
  };

  return (
    <View style={tabStyles.iconContainer}>
      <Text style={tabStyles.emoji}>{iconEmoji[label] || "•"}</Text>
    </View>
  );
}

export default function TabLayout() {
  const { t } = useTranslation();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: THEME_COLORS.primary,
        tabBarInactiveTintColor: THEME_COLORS.mutedForeground,
        tabBarStyle: {
          backgroundColor: THEME_COLORS.card,
          borderTopColor: THEME_COLORS.border,
          borderTopWidth: 1,
          height: 60,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
        },
        headerStyle: {
          backgroundColor: THEME_COLORS.card,
          borderBottomColor: THEME_COLORS.border,
          borderBottomWidth: 1,
        },
        headerTitleStyle: {
          fontWeight: "700",
          color: THEME_COLORS.foreground,
          fontSize: 18,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t("nav:home", { defaultValue: "Home" }),
          tabBarIcon: ({ focused }) => <TabIcon label="home" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: t("nav:explore", { defaultValue: "Explore" }),
          tabBarIcon: ({ focused }) => <TabIcon label="explore" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="saved"
        options={{
          title: t("nav:savedJobs", { defaultValue: "Saved" }),
          tabBarIcon: ({ focused }) => <TabIcon label="saved" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="alerts"
        options={{
          title: t("nav:alerts", { defaultValue: "Alerts" }),
          tabBarIcon: ({ focused }) => <TabIcon label="alerts" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t("nav:profile", { defaultValue: "Profile" }),
          tabBarIcon: ({ focused }) => <TabIcon label="profile" focused={focused} />,
        }}
      />
    </Tabs>
  );
}

const tabStyles = StyleSheet.create({
  iconContainer: {
    alignItems: "center",
    justifyContent: "center",
  },
  emoji: {
    fontSize: 18,
  },
});
