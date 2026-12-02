// Stand-in for a screen until its unit ports it: shows the route and params.
import { useRoute } from "@react-navigation/core";
import { ScrollView, Text, TouchableOpacity, View } from "../ui";
import { useTheme } from "../context/ThemeContext";
import { FIXTURE_API_URL } from "../config";
import { router, useLocalSearchParams } from "./router";
import { DEV_PROBE_PATTERN } from "./paths";

export function PlaceholderButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      style={{ marginTop: 12, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12, backgroundColor: colors.primary }}
    >
      <Text style={{ color: colors.onPrimary, fontSize: 16, fontWeight: "600" }}>{label}</Text>
    </TouchableOpacity>
  );
}

export function Placeholder({ route }: { route: string }) {
  const { colors } = useTheme();
  const params = useLocalSearchParams();
  const { name } = useRoute();
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 96, paddingBottom: 48 }}>
      <Text style={{ color: colors.subtext, fontSize: 13 }}>Placeholder screen</Text>
      <Text style={{ color: colors.text, fontSize: 28, fontWeight: "700", marginTop: 4 }}>{route}</Text>
      <Text style={{ color: colors.subtext, fontSize: 13, marginTop: 4 }}>{`route name: ${name}`}</Text>
      <View style={{ marginTop: 16, padding: 12, borderRadius: 12, backgroundColor: colors.card }}>
        <Text style={{ color: colors.text, fontSize: 15 }}>{`params: ${JSON.stringify(params)}`}</Text>
      </View>
      {router.canGoBack() ? <PlaceholderButton label="Back" onPress={() => router.back()} /> : null}
      {FIXTURE_API_URL && name !== "__dev/probe" ? (
        <PlaceholderButton label="Dev probe" onPress={() => router.push(DEV_PROBE_PATTERN)} />
      ) : null}
    </ScrollView>
  );
}
