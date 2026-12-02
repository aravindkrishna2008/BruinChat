// Points the app at the fixture backend (or back at production) by rewriting
// FIXTURE_API_URL in src/config.ts. Rebuild afterwards. Commits must have it
// off; tests/config.test.ts fails while it is on.
//
//   bun scripts/use-fixture.ts                 # http://localhost:3000
//   bun scripts/use-fixture.ts http://localhost:3100
//   bun scripts/use-fixture.ts off
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const file = path.resolve(import.meta.dir, "../src/config.ts");
const arg = process.argv[2] ?? "http://localhost:3000";
const value = arg === "off" ? "null" : JSON.stringify(new URL(arg).origin);
const source = readFileSync(file, "utf8");
const line = /^export const FIXTURE_API_URL: string \| null = .*;$/m;
if (!line.test(source)) throw new Error("FIXTURE_API_URL line not found in src/config.ts");
writeFileSync(file, source.replace(line, `export const FIXTURE_API_URL: string | null = ${value};`));
console.log(`FIXTURE_API_URL = ${value}`);
