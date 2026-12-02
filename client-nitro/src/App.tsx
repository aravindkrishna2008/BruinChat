import { useEffect, useState } from "react";
import type { NavigationState, PartialState } from "@react-navigation/core";
import { NavigationContainer } from "nitro-ui-navigation";
import RootLayout from "./app/_layout";
import { FIXTURE_API_URL } from "./config";
import { applyFixtureLaunch } from "./lib/fixtureLaunch";
import { flushPendingNavigation, navigationRef } from "./navigation/router";

// Fixture builds log the root stack on every change, for driving the app from scripts.
function logStack(state: NavigationState | undefined) {
  const describe = (s: NavigationState | PartialState<NavigationState> | undefined): string =>
    (s?.routes ?? [])
      .map((r) => (r.state ? `${r.name}(${describe(r.state)})` : r.name))
      .join(" > ");
  console.log(`[nav] ${describe(state)}`);
}

export function App() {
  const [ready, setReady] = useState(!FIXTURE_API_URL);

  useEffect(() => {
    if (!ready) applyFixtureLaunch().finally(() => setReady(true));
  }, []);

  if (!ready) return null;
  return (
    <NavigationContainer ref={navigationRef} onReady={flushPendingNavigation} onStateChange={FIXTURE_API_URL ? logStack : undefined}>
      <RootLayout />
    </NavigationContainer>
  );
}
