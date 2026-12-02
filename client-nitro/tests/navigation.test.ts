import { expect, test } from "bun:test";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { replaceCount, resolveHref, routeName, STACK_PATTERNS, TAB_NAMES } from "../src/navigation/paths";

function expoRoutes(dir: string, prefix = ""): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return expoRoutes(full, `${prefix}/${entry}`);
    if (!entry.endsWith(".tsx") || entry === "_layout.tsx") return [];
    const name = entry.replace(/\.tsx$/, "");
    return [name === "index" ? prefix || "/" : `${prefix}/${name}`];
  });
}

test("every route file in ../client/app has a route", () => {
  const patterns = new Set([...STACK_PATTERNS.map(([p]) => p), ...TAB_NAMES.map((t) => `/tabs/${t}`)]);
  for (const route of expoRoutes(path.join(import.meta.dir, "../../client/app"))) expect(patterns).toContain(route);
});

test("path and query params resolve as strings", () => {
  expect(resolveHref("/chat/abc")).toEqual({ kind: "stack", name: "chat/[id]", group: "root", params: { id: "abc" } });
  expect(resolveHref("/chat/abc/thread/t1")).toMatchObject({ name: "chat/[id]/thread/[threadId]", params: { id: "abc", threadId: "t1" } });
  expect(resolveHref("/admin/message/m1")).toMatchObject({ params: { targetType: "message", targetId: "m1" } });
  expect(resolveHref("/legal/terms?from=settings")).toMatchObject({ params: { doc: "terms", from: "settings" } });
  expect(resolveHref("/")).toMatchObject({ name: "index" });
  expect(() => resolveHref("/nope")).toThrow("No route for /nope");
});

test("object hrefs deliver params like expo-router", () => {
  expect(resolveHref({ pathname: "/auth/questionnaire/step2", params: { year: "Junior", n: 2, skip: undefined } })).toEqual({
    kind: "stack", name: "auth/questionnaire/step2", group: "questionnaire", params: { year: "Junior", n: "2" },
  });
  expect(resolveHref({ pathname: "/chat/[id]", params: { id: "c1", q: "x" } })).toMatchObject({ params: { id: "c1", q: "x" } });
});

test("tab hrefs target the tabs route", () => {
  expect(resolveHref("/tabs/profile")).toMatchObject({ kind: "tab", name: "tabs", tab: "profile" });
  expect(resolveHref("/tabs")).toMatchObject({ kind: "tab", tab: "home" });
});

test("replace swaps the whole nested stack when leaving it, like Expo", () => {
  const auth = ["auth/welcome/welcome", "auth/login"];
  expect(replaceCount(auth, "tabs")).toBe(2);
  expect(replaceCount(auth, "auth")).toBe(1);
  expect(replaceCount(["auth/welcome/welcome", "auth/questionnaire/step1", "auth/questionnaire/step2"], "auth")).toBe(2);
  expect(replaceCount(["auth/questionnaire/step1", "auth/questionnaire/step2"], "tabs")).toBe(2);
  expect(replaceCount(["tabs", "chat/[id]"], "root")).toBe(1);
  expect(replaceCount(["tabs"], "auth")).toBe(1);
  expect(replaceCount(["index"], "auth")).toBe(1);
});

test("route names are patterns without the leading slash", () => {
  expect(routeName("/chat/[id]")).toBe("chat/[id]");
  expect(routeName("/")).toBe("index");
});
