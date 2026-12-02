import { StatusBar } from "../ui";
import { Stack } from "../navigation/Stack";
import { ThemeProvider, useTheme } from "../context/ThemeContext";

// Hand-ported from ../client/app/_layout.tsx. Quicksand is bundled, so there
// is no font gate; GestureHandlerRootView has no NitroUI equivalent. Push
// registration is wired here by U8.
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
  return (
    <ThemeProvider>
      <ThemedStack />
    </ThemeProvider>
  );
}
