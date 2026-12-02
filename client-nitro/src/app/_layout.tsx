import { useEffect } from "react";
import * as Notifications from "app-push";
import { StatusBar } from "../ui";
import { Stack } from "../navigation/Stack";
import { ThemeProvider, useTheme } from "../context/ThemeContext";
import { apiFetch } from "../lib/api";
import { EAS_PROJECT_ID, FIXTURE_API_URL } from "../config";

async function registerForPushNotifications() {
  // Push is phones only: simulators can't receive it. Fixture builds run it
  // on the simulator anyway so the flow can be checked there.
  if (!Notifications.isDevice() && !FIXTURE_API_URL) return;

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== "granted") return;

  const token = (await Notifications.getExpoPushTokenAsync({ projectId: EAS_PROJECT_ID })).data;
  apiFetch("/api/users/me/push-token", {
    method: "PUT",
    body: JSON.stringify({ pushToken: token }),
  }).catch((err) => console.error("Failed to save push token:", err));
}

// Hand-ported from ../client/app/_layout.tsx. Quicksand is bundled, so there
// is no font gate; GestureHandlerRootView has no NitroUI equivalent.
function ThemedStack() {
  const { colors, isDark } = useTheme();

  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="auth" />
        <Stack.Screen name="tabs" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  useEffect(() => {
    registerForPushNotifications().catch((err) => console.error("Push setup failed:", err));
  }, []);

  return (
    <ThemeProvider>
      <ThemedStack />
    </ThemeProvider>
  );
}
