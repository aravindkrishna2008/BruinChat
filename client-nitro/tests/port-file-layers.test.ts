// Checks the codemod against the real layers: every import it can emit, and
// every import it does emit for the Expo client's files, names an export that
// exists in src/ui, src/platform/* or src/navigation/router.
import { expect, test } from "bun:test";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { expandInputs, layerTargets, transformSource } from "../scripts/port-file";

const appRoot = path.resolve(import.meta.dir, "..");
const clientRoot = path.resolve(appRoot, "../client");

function resolveModule(base: string) {
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return undefined;
}

const exportCache = new Map<string, Set<string>>();

// Names a module exports, following `export * from` into local files.
export function moduleExports(file: string): Set<string> {
  const cached = exportCache.get(file);
  if (cached) return cached;
  const names = new Set<string>();
  exportCache.set(file, names);
  const source = readFileSync(file, "utf8");
  for (const m of source.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}/gm)) {
    for (const part of m[1]!.split(",").map((p) => p.trim()).filter(Boolean)) {
      const spec = part.replace(/^type\s+/, "");
      names.add((spec.split(/\s+as\s+/)[1] ?? spec).trim());
    }
  }
  for (const m of source.matchAll(/^export\s+\*\s+as\s+([\w$]+)/gm)) names.add(m[1]!);
  for (const m of source.matchAll(/^export\s+(?:declare\s+)?(?:default\s+)?(?:async\s+)?(?:const|let|var|function\*?|class|type|interface|enum)\s+([\w$]+)/gm)) {
    names.add(m[1]!);
  }
  for (const m of source.matchAll(/^export\s+\*\s+from\s+(['"])(\.[^'"]+)\1/gm)) {
    const target = resolveModule(path.resolve(path.dirname(file), m[2]!));
    if (target) for (const name of moduleExports(target)) names.add(name);
  }
  return names;
}

const layerFile = (module: string) => resolveModule(path.join(appRoot, "src", module));

test("every layer target in the codemod's mapping is a real export", () => {
  const missing: string[] = [];
  for (const { module, name, from } of layerTargets()) {
    const file = layerFile(module);
    if (!file) missing.push(`${from} -> src/${module} (no such module)`);
    else if (name && !moduleExports(file).has(name)) missing.push(`${from} -> src/${module}: ${name}`);
  }
  expect(missing).toEqual([]);
});

const IMPORT_RE = /^import\s+(type\s+)?(?:([\w$]+)\s*,?\s*)?(?:\*\s+as\s+([\w$]+)|\{([^}]*)\})?\s*from\s*(['"])([^'"]+)\5/gm;

test.skipIf(!existsSync(clientRoot))("ported client files only import existing layer exports", () => {
  const files = expandInputs(["app", "components", "context", "lib"], clientRoot).filter((f) => !/\.web\.tsx?$/.test(f));
  expect(files.length).toBeGreaterThan(50);
  const problems: string[] = [];
  for (const rel of files) {
    const { output, outPath } = transformSource(readFileSync(path.join(clientRoot, rel), "utf8"), rel, () => "");
    for (const m of output.matchAll(IMPORT_RE)) {
      const [, , defaultName, namespace, named, , from] = m;
      if (!from!.startsWith(".")) continue;
      const target = path.relative(path.join(appRoot, "src"), path.resolve(appRoot, path.dirname(outPath), from!));
      if (!/^(ui|platform\/[\w]+|navigation\/router)$/.test(target)) continue;
      const file = layerFile(target);
      if (!file) {
        problems.push(`${rel}: ${from} does not exist`);
        continue;
      }
      const exported = moduleExports(file);
      if (defaultName) problems.push(`${rel}: default import from ${from}`);
      for (const part of (named ?? "").split(",").map((p) => p.trim()).filter(Boolean)) {
        const name = part.replace(/^type\s+/, "").split(/\s+as\s+/)[0]!.trim();
        if (!exported.has(name)) problems.push(`${rel}: ${name} is not exported by src/${target}`);
      }
      if (namespace) {
        for (const use of output.matchAll(new RegExp(`\\b${namespace}\\.([\\w$]+)`, "g"))) {
          if (!exported.has(use[1]!)) problems.push(`${rel}: ${namespace}.${use[1]} is not exported by src/${target}`);
        }
      }
    }
  }
  expect([...new Set(problems)]).toEqual([]);
});
