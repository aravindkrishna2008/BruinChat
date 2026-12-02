// Every route in ../client/app by its expo-router path pattern, and how an
// href resolves to one. Pure, so it is unit-tested (tests/navigation.test.ts).
//
// Expo's nested stacks (auth, auth/questionnaire) are flattened into the root
// stack; `group` records which Expo navigator a route belonged to so
// router.replace keeps Expo's semantics. "/tabs" hosts the tab navigator.
export type Group = "root" | "auth" | "questionnaire" | "tabs";
export type Params = Record<string, string>;

// Expo navigator nesting of each group, outermost first.
export const GROUP_PATH: Record<Group, string[]> = {
  root: [],
  auth: ["auth"],
  questionnaire: ["auth", "questionnaire"],
  tabs: ["tabs"],
};

export const DEV_PROBE_PATTERN = "/__dev/probe";

export const STACK_PATTERNS: [pattern: string, group: Group][] = [
  ["/", "root"],
  ["/about", "root"],
  ["/admin/[targetType]/[targetId]", "root"],
  ["/archived", "root"],
  ["/auth", "auth"],
  ["/auth/login", "auth"],
  ["/auth/logo/logo", "auth"],
  ["/auth/questionnaire/step1", "questionnaire"],
  ["/auth/questionnaire/step2", "questionnaire"],
  ["/auth/questionnaire/step3", "questionnaire"],
  ["/auth/signup", "auth"],
  ["/auth/terms", "auth"],
  ["/auth/welcome", "auth"],
  ["/auth/welcome/welcome", "auth"],
  ["/banned", "root"],
  ["/blocked", "root"],
  ["/chat/[id]", "root"],
  ["/chat/[id]/info", "root"],
  ["/chat/[id]/search", "root"],
  ["/chat/[id]/thread/[threadId]", "root"],
  ["/direct", "root"],
  ["/legal/[doc]", "root"],
  ["/reports", "root"],
  ["/tabs", "tabs"],
  [DEV_PROBE_PATTERN, "root"],
];

// Tabs in ../client/app/tabs/_layout.tsx order; their routes are "/tabs/<name>".
export const TAB_NAMES = ["home", "profile", "admin", "settings"] as const;
export type TabName = (typeof TAB_NAMES)[number];

export const TABS_ROUTE = "tabs";
export const INITIAL_ROUTE = "index";

// Root stack route name: the pattern without its leading slash ("chat/[id]").
export function routeName(pattern: string) {
  return pattern === "/" ? INITIAL_ROUTE : pattern.slice(1);
}

export type Resolved =
  | { kind: "stack"; name: string; group: Group; params: Params }
  | { kind: "tab"; name: typeof TABS_ROUTE; group: "tabs"; tab: TabName; params: Params };

export type HrefObject = { pathname: string; params?: Record<string, string | number | boolean | null | undefined> };
export type Href = string | HrefObject;

function matchPattern(pattern: string, pathname: string): Params | null {
  const want = pattern.split("/").filter(Boolean);
  const have = pathname.split("/").filter(Boolean);
  if (want.length !== have.length) return null;
  const params: Params = {};
  for (let i = 0; i < want.length; i++) {
    const dynamic = /^\[(.+)\]$/.exec(want[i]!);
    if (dynamic) params[dynamic[1]!] = decodeURIComponent(have[i]!);
    else if (want[i] !== have[i]) return null;
  }
  return params;
}

// Resolves an expo-router href to a route and its params: path segments plus
// query string, all strings, as expo-router delivers them.
export function resolveHref(href: Href): Resolved {
  const raw = typeof href === "string" ? href : href.pathname;
  const extra = typeof href === "string" ? {} : { ...(href.params ?? {}) };
  const url = new URL(raw, "bchat://app");
  let pathname = url.pathname.replace(/\/+$/, "") || "/";
  // An object href fills its "[param]" segments from params.
  pathname = pathname.replace(/\[([^\]]+)\]/g, (_m, key: string) => {
    const value = extra[key];
    delete extra[key];
    return encodeURIComponent(String(value ?? ""));
  });
  const query: Params = {};
  url.searchParams.forEach((value, key) => {
    query[key] = value;
  });
  for (const [key, value] of Object.entries(extra)) {
    if (value !== undefined && value !== null) query[key] = String(value);
  }

  const tab = /^\/tabs\/([^/]+)$/.exec(pathname);
  if (tab && (TAB_NAMES as readonly string[]).includes(tab[1]!)) {
    return { kind: "tab", name: TABS_ROUTE, group: "tabs", tab: tab[1] as TabName, params: query };
  }
  for (const [pattern, group] of STACK_PATTERNS) {
    const params = matchPattern(pattern, pathname);
    if (!params) continue;
    if (group === "tabs") return { kind: "tab", name: TABS_ROUTE, group, tab: "home", params: query };
    return { kind: "stack", name: routeName(pattern), group, params: { ...query, ...params } };
  }
  throw new Error(`No route for ${pathname}`);
}

export function groupOf(name: string): Group {
  return STACK_PATTERNS.find(([pattern]) => routeName(pattern) === name)?.[1] ?? "root";
}

// How many routes at the top of the root stack an Expo `replace` to `target`
// swaps out. Expo replaces within the innermost navigator shared by the
// current route and the target, so leaving a nested stack (auth → tabs)
// replaces that whole stack, not just its top screen.
export function replaceCount(stack: string[], target: Group): number {
  const top = stack[stack.length - 1];
  if (top === undefined) return 0;
  const from = GROUP_PATH[groupOf(top)];
  const to = GROUP_PATH[target];
  let shared = 0;
  while (shared < from.length && shared < to.length && from[shared] === to[shared]) shared++;
  if (shared >= from.length) return 1;
  const unit = from.slice(0, shared + 1);
  let count = 0;
  for (let i = stack.length - 1; i >= 0; i--) {
    const path = GROUP_PATH[groupOf(stack[i]!)];
    if (unit.every((segment, k) => path[k] === segment)) count++;
    else break;
  }
  return count;
}
