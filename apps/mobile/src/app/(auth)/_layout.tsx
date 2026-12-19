import { Stack } from "expo-router";
import { THEME_COLORS } from "@workspace/shared";

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: THEME_COLORS.card },
        headerTintColor: THEME_COLORS.foreground,
        headerTitleStyle: { fontWeight: "700" },
        contentStyle: { backgroundColor: THEME_COLORS.background },
      }}
    >
      <Stack.Screen
        name="login"
        options={{
          title: "Sign In",
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="register"
        options={{
          title: "Create Account",
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="forgot-password"
        options={{
          title: "Reset Password",
          headerShown: true,
        }}
      />
    </Stack>
  );
}
