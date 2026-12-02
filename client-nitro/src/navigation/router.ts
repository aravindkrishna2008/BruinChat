// expo-router's API surface, on nitro-ui-navigation (React Navigation core).
import {
  CommonActions,
  StackActions,
  createNavigationContainerRef,
  useFocusEffect,
  useRoute,
} from "@react-navigation/core";
import { createElement, useEffect, type ReactNode } from "react";
import { useSafeAreaInsets } from "nitro-ui-renderer";
import { Text, type StyleProp, type TextStyle } from "../ui";
import { Linking } from "../platform/linking";
import { replaceCount, resolveHref, TABS_ROUTE, type Href, type Resolved } from "./paths";

export type { Href } from "./paths";
export { useFocusEffect };

export const navigationRef = createNavigationContainerRef<Record<string, object | undefined>>();

// Navigation requested before the container is ready (a <Redirect> in the
// first screen) runs once it is; pass this to NavigationContainer onReady.
const pending: (() => void)[] = [];
export function flushPendingNavigation() {
  while (pending.length && navigationRef.isReady()) pending.shift()!();
}
function whenReady(action: () => void) {
  if (navigationRef.isReady()) action();
  else pending.push(action);
}

function stackRoute(target: Resolved) {
  return target.kind === "tab"
    ? { name: TABS_ROUTE, params: { screen: target.tab, params: target.params } }
    : { name: target.name, params: target.params };
}

function topRouteName() {
  const state = navigationRef.getRootState();
  return state?.routes[state.index]?.name;
}

function jumpToTab(target: Extract<Resolved, { kind: "tab" }>) {
  navigationRef.dispatch(CommonActions.navigate({ name: target.tab, params: target.params }));
}

export const router = {
  push(href: Href) {
    const target = resolveHref(href);
    whenReady(() => {
      if (target.kind === "tab" && topRouteName() === TABS_ROUTE) return jumpToTab(target);
      const { name, params } = stackRoute(target);
      navigationRef.dispatch(StackActions.push(name, params));
    });
  },
  replace(href: Href) {
    const target = resolveHref(href);
    whenReady(() => {
      if (target.kind === "tab" && topRouteName() === TABS_ROUTE) return jumpToTab(target);
      const state = navigationRef.getRootState()!;
      const names = state.routes.map((r) => r.name);
      const count = Math.max(1, replaceCount(names, target.group));
      const kept = state.routes.slice(0, names.length - count);
      // The new route takes over the replaced route's key, so its native
      // screen stays and only the content changes. Removing a stack's only
      // screen before adding the next one leaves UINavigationController empty.
      const reused = state.routes[names.length - count]!;
      const next = { ...stackRoute(target), key: reused.key };
      navigationRef.dispatch(CommonActions.reset({ ...state, index: kept.length, routes: [...kept, next] }));
    });
  },
  back() {
    whenReady(() => {
      if (navigationRef.canGoBack()) navigationRef.goBack();
    });
  },
  canGoBack() {
    return navigationRef.isReady() && navigationRef.canGoBack();
  },
  // Pops back to the route if it is in the stack, otherwise replaces the
  // current screen with it.
  dismissTo(href: Href) {
    const target = resolveHref(href);
    whenReady(() => {
      const names = navigationRef.getRootState()!.routes.map((r) => r.name);
      if (!names.includes(target.name)) return router.replace(href);
      navigationRef.dispatch(StackActions.popTo(target.name, target.kind === "tab" ? undefined : target.params));
      if (target.kind === "tab") jumpToTab(target);
    });
  },
};

export function useRouter() {
  return router;
}

export function useLocalSearchParams<T extends Record<string, string | undefined> = Record<string, string>>(): T {
  return (useRoute().params ?? {}) as T;
}

// The tab bar's height including the home-indicator inset, like
// @react-navigation/bottom-tabs. Tab screens' safe area ends at the tab bar.
export function useBottomTabBarHeight(): number {
  return useSafeAreaInsets().bottom;
}

export function Redirect({ href }: { href: Href }) {
  useEffect(() => {
    router.replace(href);
  }, []);
  return null;
}

const EXTERNAL = /^[a-z][a-z0-9+.-]*:/i;

export function Link({ href, style, children }: { href: Href; style?: StyleProp<TextStyle>; children?: ReactNode }) {
  const onPress = () => {
    if (typeof href === "string" && EXTERNAL.test(href)) Linking.openURL(href).catch(() => {});
    else router.push(href);
  };
  return createElement(Text, { style, onPress }, children);
}
