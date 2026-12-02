import { expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expandInputs, portFiles, transformSource } from "../scripts/port-file";

const fixture = path.join(import.meta.dir, "fixtures/port-file");
const clientRoot = path.join(fixture, "client");

function workspace() {
  const outRoot = mkdtempSync(path.join(tmpdir(), "port-file-"));
  return outRoot;
}

const read = (root: string, file: string) => readFileSync(path.join(root, file), "utf8");

test("ports a file into the mirrored path with layer imports", () => {
  const outRoot = workspace();
  const { reports, failed } = portFiles(["app/chat/screen.tsx", "lib/helper.ts"], { clientRoot, outRoot });
  expect(failed).toBe(false);
  expect(read(outRoot, "src/app/chat/screen.tsx")).toBe(read(fixture, "expected/src/app/chat/screen.tsx"));
  expect(read(outRoot, "src/lib/helper.ts")).toBe(read(fixture, "expected/src/lib/helper.ts"));
  expect(reports[0]!.issues).toEqual([
    "-> src/app/chat/screen.tsx",
    "copied asset src/assets/icon.png",
    'line 5: unresolved host import from "react-native": Animated',
    'line 10: unresolved host import from "expo-haptics": * as Haptics',
    'line 12: value import from "socket.io-client" (only type imports bundle; use the app\'s shim)',
    "line 16: process.env.EXPO_PUBLIC_API_URL (use src/config.ts)",
    'line 19: Platform.OS === "web" (drop the web branch)',
  ]);
  expect(reports[1]!.issues).toEqual(["-> src/lib/helper.ts"]);
  expect(existsSync(path.join(outRoot, "src/assets/icon.png"))).toBe(true);
});

test("dry run reports without writing", () => {
  const outRoot = workspace();
  const { reports, failed } = portFiles(["app/chat/screen.tsx"], { clientRoot, outRoot, dryRun: true });
  expect(failed).toBe(false);
  expect(reports[0]!.issues).toContain("would copy asset src/assets/icon.png");
  expect(existsSync(path.join(outRoot, "src"))).toBe(false);
});

test("expands directories to their .ts and .tsx files", () => {
  expect(expandInputs(["lib", "client/app/chat/screen.tsx"], clientRoot)).toEqual([
    "lib/helper.ts", "lib/helper.web.ts", "app/chat/screen.tsx",
  ]);
});

test("hoists an inline require() of an image into an import", () => {
  const { output, issues, assets } = transformSource(
    [
      'import { Image } from "react-native";',
      "",
      "export const Logo = () => (",
      '  <Image source={require("../../../src/assets/splash-icon.png")} />',
      ");",
      "export const Again = () => <Image source={require('../../../src/assets/splash-icon.png')} />;",
      "",
    ].join("\n"),
    "app/auth/logo/logo.tsx"
  );
  expect(output).toBe(
    [
      'import { Image } from "../../../ui";',
      'import splashIcon from "../../../assets/splash-icon.png";',
      "",
      "export const Logo = () => (",
      "  <Image source={splashIcon} />",
      ");",
      "export const Again = () => <Image source={splashIcon} />;",
      "",
    ].join("\n")
  );
  expect(issues).toEqual([]);
  expect(assets).toEqual(["src/assets/splash-icon.png"]);
});

test("marks type-only names on relative and react imports", () => {
  const { output } = transformSource(
    [
      'import { ReactNode } from "react";',
      'import UserProfileSheet, { ProfileUser } from "../../../components/UserProfileSheet";',
      'import { useState, FC } from "react";',
      "",
    ].join("\n"),
    "app/chat/[id]/info.tsx",
    () => "export type ProfileUser = { id: string };\nexport default function UserProfileSheet() {}\n"
  );
  expect(output).toBe(
    [
      'import type { ReactNode } from "react";',
      'import UserProfileSheet, { type ProfileUser } from "../../../components/UserProfileSheet";',
      'import { useState, type FC } from "react";',
      "",
    ].join("\n")
  );
});

test("maps Ionicons and expo-constants onto their layer exports", () => {
  const { output } = transformSource(
    ['import { Ionicons } from "@expo/vector-icons";', 'import Constants from "expo-constants";', ""].join("\n"),
    "app/about.tsx"
  );
  expect(output).toBe(['import { Ionicons } from "../ui";', 'import { Constants } from "../platform/constants";', ""].join("\n"));
});

test("refuses to overwrite without --force and is idempotent with it", () => {
  const outRoot = workspace();
  portFiles(["lib/helper.ts"], { clientRoot, outRoot });
  writeFileSync(path.join(outRoot, "src/lib/helper.ts"), "// hand-edited\n");
  const refused = portFiles(["lib/helper.ts"], { clientRoot, outRoot });
  expect(refused.failed).toBe(true);
  expect(refused.reports[0]!.issues[0]).toContain("exists (pass --force to overwrite)");
  expect(read(outRoot, "src/lib/helper.ts")).toBe("// hand-edited\n");

  portFiles(["lib/helper.ts"], { clientRoot, outRoot, force: true });
  const first = read(outRoot, "src/lib/helper.ts");
  portFiles(["lib/helper.ts"], { clientRoot, outRoot, force: true });
  expect(read(outRoot, "src/lib/helper.ts")).toBe(first);
});

test("removes a web-only sibling and skips web-only inputs", () => {
  const outRoot = workspace();
  mkdirSync(path.join(outRoot, "src/lib"), { recursive: true });
  cpSync(path.join(clientRoot, "lib/helper.web.ts"), path.join(outRoot, "src/lib/helper.web.ts"));
  const { reports } = portFiles(["lib/helper.web.ts", "lib/helper.ts"], { clientRoot, outRoot });
  expect(reports[0]!.issues).toEqual(["skipped: web-only file"]);
  expect(reports[1]!.issues).toContain("removed web-only sibling src/lib/helper.web.ts");
  expect(existsSync(path.join(outRoot, "src/lib/helper.web.ts"))).toBe(false);
});

test("transform output is stable when applied to its own output", () => {
  const source = read(clientRoot, "lib/helper.ts");
  const once = transformSource(source, "lib/helper.ts").output;
  expect(transformSource(once, "lib/helper.ts").output).toBe(once);
});

test("splits default + named and type-only imports across layers", () => {
  const { output, issues } = transformSource(
    [
      'import type { Href } from "expo-router";',
      'import Store, { useAsyncStorage } from "@react-native-async-storage/async-storage";',
      'import { Alert, type StyleProp, View } from "react-native";',
      "",
    ].join("\n"),
    "components/Thing.tsx"
  );
  expect(output).toBe(
    [
      'import type { Href } from "../navigation/router";',
      'import { AsyncStorage as Store } from "../platform/storage";',
      'import { useAsyncStorage } from "@react-native-async-storage/async-storage";',
      'import { Alert } from "../platform/alert";',
      'import { type StyleProp, View } from "../ui";',
      "",
    ].join("\n")
  );
  expect(issues).toEqual(['line 3: unresolved host import from "@react-native-async-storage/async-storage": useAsyncStorage']);
});

test("rejects paths outside the mirrored tree", () => {
  const { failed, reports } = portFiles(["scripts/x.ts"], { clientRoot, outRoot: workspace() });
  expect(failed).toBe(true);
  expect(reports[0]!.issues[0]).toMatch(/^error: not under/);
});
