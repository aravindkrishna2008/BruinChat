import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";

test("the fixture backend override is off in committed config", () => {
  const source = readFileSync(path.join(import.meta.dir, "../src/config.ts"), "utf8");
  expect(source).toMatch(/^export const FIXTURE_API_URL: string \| null = null;$/m);
});

test("production config matches the Expo client's EAS production profile", () => {
  const eas = JSON.parse(readFileSync(path.join(import.meta.dir, "../../client/eas.json"), "utf8"));
  const env = eas.build.production.env;
  const source = readFileSync(path.join(import.meta.dir, "../src/config.ts"), "utf8");
  expect(source).toContain(`PRODUCTION_API_URL = "${env.EXPO_PUBLIC_API_URL}"`);
  expect(source).toContain(`GOOGLE_WEB_CLIENT_ID = "${env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID}"`);
  expect(source).toContain(`GOOGLE_IOS_CLIENT_ID = "${env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID}"`);
  const app = JSON.parse(readFileSync(path.join(import.meta.dir, "../../client/app.json"), "utf8"));
  expect(source).toContain(`EAS_PROJECT_ID = "${app.expo.extra.eas.projectId}"`);
});
