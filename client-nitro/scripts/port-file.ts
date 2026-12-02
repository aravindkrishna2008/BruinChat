// Ports Expo client files into src/ (see docs/PORT-PLAN.md).
//
//   bun scripts/port-file.ts [--force] <path relative to ../client>...
//
// Copies each file to the mirrored path under src/, rewrites host-package
// imports to relative imports of the app layers (src/ui, src/platform/<file>,
// src/navigation/router), deletes a web-only *.web.ts(x) sibling from src/,
// and reports what is left for a human: unresolved host imports,
// process.env, Platform.OS === "web", require() and other known gaps.
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

type Layer = { module: string; name?: string };
type Target = { kind: "layer"; module: string; imported: string } | { kind: "keep" };

const UI = "ui";
const ui = (name?: string): Layer => ({ module: UI, name });
const platform = (file: string, name?: string): Layer => ({ module: `platform/${file}`, name });
const nav = (name?: string): Layer => ({ module: "navigation/router", name });

const RN_UI = [
  "View", "Text", "TextInput", "Image", "ScrollView", "FlatList", "Pressable", "TouchableOpacity", "Modal",
  "ActivityIndicator", "Switch", "KeyboardAvoidingView", "RefreshControl", "StyleSheet", "Dimensions",
  "useWindowDimensions", "useColorScheme", "Keyboard", "Platform", "StyleProp", "ViewStyle", "TextStyle",
  "ImageStyle", "LayoutChangeEvent", "NativeScrollEvent", "NativeSyntheticEvent",
];

// Named exports each host package maps to. Anything not listed stays a host
// import and is reported.
const NAMED: Record<string, Record<string, Layer>> = {
  "react-native": {
    ...Object.fromEntries(RN_UI.map((name) => [name, ui()])),
    Alert: platform("alert"),
    Linking: platform("linking"),
  },
  "react-native-safe-area-context": { SafeAreaView: ui(), useSafeAreaInsets: ui() },
  "expo-linear-gradient": { LinearGradient: ui() },
  "expo-blur": { BlurView: ui() },
  "expo-status-bar": { StatusBar: ui() },
  "@expo/vector-icons": { Ionicons: ui("Icon") },
  "expo-router": {
    useRouter: nav(), router: nav(), useLocalSearchParams: nav(), useFocusEffect: nav(),
    Redirect: nav(), Link: nav(), Href: nav(),
  },
  "@react-navigation/bottom-tabs": { useBottomTabBarHeight: nav() },
  "@react-navigation/native": { useFocusEffect: nav() },
};

// Default imports (`import X from "pkg"`) that become a named import.
const DEFAULT: Record<string, Layer> = {
  "@react-native-async-storage/async-storage": platform("storage", "AsyncStorage"),
};

// Namespace imports (`import * as X from "pkg"`): either a named import of
// one object, or a namespace import of a platform file.
const NAMESPACE: Record<string, { named?: Layer; namespace?: string }> = {
  "expo-secure-store": { named: platform("storage", "SecureStore") },
  "expo-image-picker": { namespace: "platform/imagePicker" },
  "expo-file-system": { namespace: "platform/fileSystem" },
  "expo-file-system/legacy": { namespace: "platform/fileSystem" },
  "expo-video-thumbnails": { namespace: "platform/videoThumbnails" },
  "expo-constants": { namespace: "platform/constants" },
};
// expo-constants is imported as a default export in the client.
const DEFAULT_AS_NAMESPACE: Record<string, string> = { "expo-constants": "platform/constants" };

// Packages that bundle and run unchanged under NitroUI.
const ALLOWED = new Set(["react", "react/jsx-runtime"]);
// Packages allowed only for type-only imports.
const TYPES_ONLY = new Set(["socket.io-client"]);

const MIRRORED = ["app", "components", "context", "lib", "legal"];

// Names that are types only; verbatimModuleSyntax needs them imported with `type`.
const KNOWN_TYPES: Record<string, Set<string>> = {
  react: new Set(["ReactNode", "ReactElement", "ComponentProps", "ComponentType", "PropsWithChildren", "RefObject", "MutableRefObject", "Dispatch", "SetStateAction", "FC"]),
  layer: new Set(["StyleProp", "ViewStyle", "TextStyle", "ImageStyle", "LayoutChangeEvent", "NativeScrollEvent", "NativeSyntheticEvent", "Href"]),
};
const TYPE_EXPORT_RE = /^export\s+(?:declare\s+)?(?:type|interface)\s+([\w$]+)/gm;

type Specifier = { imported: string; local: string; isType: boolean };
type Clause = { defaultName?: string; namespace?: string; named: Specifier[]; typeOnly: boolean };
type Statement = { start: number; end: number; source: string; quote: string; semicolon: boolean; clause: Clause; line: number };

export type FileReport = { file: string; issues: string[] };

const IMPORT_RE = /^import\s+(type\s+)?([\w$]+\s*,\s*)?(\*\s+as\s+[\w$]+|\{[^}]*\}|[\w$]+)?\s*from\s*(['"])([^'"]+)\4(;?)[^\S\n]*\n?/gm;

function lineOf(source: string, index: number) {
  let line = 1;
  for (let i = 0; i < index; i++) if (source.charCodeAt(i) === 10) line++;
  return line;
}

function parseNamed(body: string): Specifier[] {
  return body
    .replace(/^\{|\}$/g, "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const isType = /^type\s+/.test(part);
      const rest = part.replace(/^type\s+/, "");
      const [imported, local] = rest.split(/\s+as\s+/).map((s) => s.trim());
      return { imported: imported!, local: local ?? imported!, isType };
    });
}

function parseImports(source: string): Statement[] {
  const statements: Statement[] = [];
  for (const m of source.matchAll(IMPORT_RE)) {
    const [whole, typeKw, defaultPart, rest, quote, from, semi] = m;
    const clause: Clause = { named: [], typeOnly: Boolean(typeKw) };
    if (defaultPart) clause.defaultName = defaultPart.replace(/[\s,]/g, "");
    if (rest) {
      if (rest.startsWith("*")) clause.namespace = rest.replace(/^\*\s+as\s+/, "").trim();
      else if (rest.startsWith("{")) clause.named = parseNamed(rest);
      else clause.defaultName = rest.trim();
    }
    statements.push({
      start: m.index!, end: m.index! + whole.length, source: from!, quote: quote!, semicolon: semi === ";",
      clause, line: lineOf(source, m.index!),
    });
  }
  return statements;
}

function isHost(specifier: string) {
  return !specifier.startsWith(".") && !specifier.startsWith("/");
}

function relativeTo(fromDir: string, target: string) {
  let rel = path.posix.relative(fromDir, target);
  if (!rel.startsWith(".")) rel = `./${rel}`;
  return rel;
}

type Emitted = { module: string; namespace?: string; specifiers: Specifier[]; quote: string; semicolon: boolean };

function renderSpecifier(s: Specifier, typeOnlyStatement: boolean) {
  const name = s.imported === s.local ? s.imported : `${s.imported} as ${s.local}`;
  return s.isType && !typeOnlyStatement ? `type ${name}` : name;
}

function renderImport(e: Emitted, specifier: string) {
  const q = e.quote;
  const end = e.semicolon ? ";" : "";
  if (e.namespace) return `import * as ${e.namespace} from ${q}${specifier}${q}${end}\n`;
  const allTypes = e.specifiers.every((s) => s.isType);
  const list = e.specifiers.map((s) => renderSpecifier(s, allTypes)).join(", ");
  return `import ${allTypes ? "type " : ""}{ ${list} } from ${q}${specifier}${q}${end}\n`;
}

function renderHostImport(statement: Statement, clause: Clause) {
  const q = statement.quote;
  const end = statement.semicolon ? ";" : "";
  const parts: string[] = [];
  if (clause.defaultName) parts.push(clause.defaultName);
  if (clause.namespace) parts.push(`* as ${clause.namespace}`);
  if (clause.named.length) {
    const allTypes = clause.typeOnly || clause.named.every((s) => s.isType);
    parts.push(`{ ${clause.named.map((s) => renderSpecifier(s, allTypes)).join(", ")} }`);
  }
  const typeKw = clause.typeOnly ? "type " : "";
  return `import ${typeKw}${parts.join(", ")} from ${q}${statement.source}${q}${end}\n`;
}

function markTypes(clause: Clause, typeNames: Set<string>): Clause {
  if (clause.typeOnly || !clause.named.some((s) => !s.isType && typeNames.has(s.imported))) return clause;
  return { ...clause, named: clause.named.map((s) => (typeNames.has(s.imported) ? { ...s, isType: true } : s)) };
}

// Rewrites one file's source. `relPath` is relative to the client root
// (for example "lib/api.ts"); `readClient` returns a client module's source
// (trying TS extensions), or null when it does not exist.
export function transformSource(source: string, relPath: string, readClient: (p: string) => string | null = () => "") {
  const issues: string[] = [];
  const outPath = outputPathFor(relPath);
  const outDir = path.posix.dirname(outPath);
  const layerSpecifier = (module: string) => relativeTo(outDir, `src/${module}`);

  const statements = parseImports(source);
  const emitted = new Map<string, Emitted>();
  const firstStatementFor = new Map<string, number>();
  const replacements = new Map<number, string>();
  const importIssues: [number, string][] = [];

  const addLayer = (stmtIndex: number, statement: Statement, module: string, spec?: Specifier, namespace?: string) => {
    const key = namespace ? `${module}#${namespace}` : module;
    let e = emitted.get(key);
    if (!e) {
      e = { module, namespace, specifiers: [], quote: statement.quote, semicolon: statement.semicolon };
      emitted.set(key, e);
      firstStatementFor.set(key, stmtIndex);
    }
    if (spec && !e.specifiers.some((s) => s.local === spec.local)) e.specifiers.push(spec);
  };

  statements.forEach((statement, index) => {
    const from = statement.source;
    if (!isHost(from)) {
      const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(relPath), from));
      const top = resolved.split("/")[0]!;
      const isAsset = /\.(png|jpe?g|webp|svg|ttf|otf|json)$/.test(resolved);
      const target = isAsset ? "" : readClient(resolved);
      if (target === null) importIssues.push([index, `relative import "${from}" not found in ../client`]);
      else if (!resolved.startsWith("src/") && !MIRRORED.includes(top)) {
        importIssues.push([index, `relative import "${from}" leaves the mirrored tree (${top}/)`]);
      }
      const typeNames = new Set([...(target ?? "").matchAll(TYPE_EXPORT_RE)].map((m) => m[1]!));
      const clause = markTypes(statement.clause, typeNames);
      const source = resolved.startsWith("src/") ? relativeTo(outDir, resolved) : from;
      if (clause !== statement.clause || source !== from) replacements.set(index, renderHostImport({ ...statement, source }, clause));
      return;
    }
    if (ALLOWED.has(from)) {
      const clause = markTypes(statement.clause, KNOWN_TYPES[from] ?? new Set());
      if (clause !== statement.clause) replacements.set(index, renderHostImport(statement, clause));
      return;
    }
    const clause = statement.clause;
    const leftover: Clause = { named: [], typeOnly: clause.typeOnly };
    if (TYPES_ONLY.has(from)) {
      const allTypes = clause.typeOnly || (!clause.defaultName && !clause.namespace && clause.named.every((s) => s.isType));
      if (!allTypes) importIssues.push([index, `value import from "${from}" (only type imports bundle; use the app's shim)`]);
      return;
    }
    if (clause.defaultName) {
      const def = DEFAULT[from];
      const ns = DEFAULT_AS_NAMESPACE[from];
      if (def) addLayer(index, statement, def.module, { imported: def.name!, local: clause.defaultName, isType: clause.typeOnly });
      else if (ns) addLayer(index, statement, ns, undefined, clause.defaultName);
      else leftover.defaultName = clause.defaultName;
    }
    if (clause.namespace) {
      const ns = NAMESPACE[from];
      if (ns?.named) addLayer(index, statement, ns.named.module, { imported: ns.named.name!, local: clause.namespace, isType: clause.typeOnly });
      else if (ns?.namespace) addLayer(index, statement, ns.namespace, undefined, clause.namespace);
      else leftover.namespace = clause.namespace;
    }
    for (const spec of clause.named) {
      const layer = NAMED[from]?.[spec.imported];
      if (layer) {
        const isType = spec.isType || clause.typeOnly || KNOWN_TYPES.layer!.has(spec.imported);
        addLayer(index, statement, layer.module, { imported: layer.name ?? spec.imported, local: spec.local, isType });
      } else leftover.named.push(spec);
    }
    const unresolved = [
      leftover.defaultName && `default ${leftover.defaultName}`,
      leftover.namespace && `* as ${leftover.namespace}`,
      ...leftover.named.map((s) => s.imported),
    ].filter(Boolean);
    if (unresolved.length) {
      importIssues.push([index, `unresolved host import from "${from}": ${unresolved.join(", ")}`]);
      replacements.set(index, renderHostImport(statement, leftover));
    } else {
      replacements.set(index, "");
    }
  });

  // Layer imports go where the first statement feeding them was.
  const layerAt = new Map<number, string[]>();
  for (const [key, e] of emitted) {
    const at = firstStatementFor.get(key)!;
    const list = layerAt.get(at) ?? [];
    list.push(renderImport(e, layerSpecifier(e.module)));
    layerAt.set(at, list);
  }

  let out = "";
  let cursor = 0;
  const outputStart = new Map<number, number>();
  const mapRelative = (from: string) => {
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(relPath), from));
    return resolved.startsWith("src/") ? relativeTo(outDir, resolved) : from;
  };
  statements.forEach((statement, index) => {
    out += source.slice(cursor, statement.start);
    const layers = layerAt.get(index) ?? [];
    const replacement = replacements.get(index);
    outputStart.set(index, out.length + layers.join("").length);
    out += layers.join("") + (replacement ?? source.slice(statement.start, statement.end));
    cursor = statement.end;
  });
  out += source.slice(cursor);
  out = out.replace(/\brequire\(\s*(['"])(\.[^'"]+)\1\s*\)/g, (_m, q: string, from: string) => `require(${q}${mapRelative(from)}${q})`);

  for (const [index, text] of importIssues) issues.push(`line ${lineOf(out, outputStart.get(index)!)}: ${text}`);
  scanPatterns(out, issues);
  return { output: out, outPath, issues };
}

const PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/process\.env(?:\.[\w$]+)?/g, (m) => `${m[0]} (use src/config.ts)`],
  [/Platform\.OS\s*[!=]==?\s*(['"])web\1/g, (m) => `${m[0]} (drop the web branch)`],
  [/\brequire\(\s*(['"])[^'"]+\1\s*\)/g, (m) => `${m[0]} (no require() at runtime; use an import)`],
  [/\bimport\(\s*(['"])(?!\.)[^'"]+\1\s*\)/g, (m) => `dynamic ${m[0]} of a host package`],
  [/\bIonicons\.glyphMap\b/g, () => `Ionicons.glyphMap (use the IoniconName type from src/ui)`],
  [/\bConstants\.expoConfig\b/g, () => `Constants.expoConfig (use appVersion from src/platform/constants)`],
  [/^import\s+(['"])(?!\.)[^'"]+\1/gm, (m) => `side-effect host import: ${m[0]}`],
  [/^export\s+[^;\n]*\bfrom\s+(['"])(?!\.)[^'"]+\1/gm, (m) => `host re-export: ${m[0]}`],
];

function scanPatterns(source: string, issues: string[]) {
  for (const [re, describe] of PATTERNS) {
    for (const m of source.matchAll(re)) issues.push(`line ${lineOf(source, m.index!)}: ${describe(m)}`);
  }
  issues.sort((a, b) => Number(a.match(/^line (\d+)/)?.[1] ?? 0) - Number(b.match(/^line (\d+)/)?.[1] ?? 0));
}

export function outputPathFor(relPath: string) {
  const normalized = path.posix.normalize(relPath.replace(/\\/g, "/")).replace(/^\.\//, "");
  if (normalized.startsWith("src/")) return normalized;
  return `src/${normalized}`;
}

export function webSibling(relPath: string) {
  return relPath.replace(/\.(tsx?)$/, ".web.$1");
}

export type PortOptions = { clientRoot: string; outRoot: string; force?: boolean };

export function portFiles(files: string[], { clientRoot, outRoot, force = false }: PortOptions) {
  const reports: FileReport[] = [];
  let failed = false;
  for (const raw of files) {
    const relPath = path.posix.normalize(raw.replace(/\\/g, "/")).replace(/^\.\//, "").replace(/^(\.\.\/)?client\//, "");
    if (/\.web\.[jt]sx?$/.test(relPath)) {
      reports.push({ file: relPath, issues: ["skipped: web-only file"] });
      continue;
    }
    const top = relPath.split("/")[0]!;
    if (!MIRRORED.includes(top)) {
      reports.push({ file: relPath, issues: [`error: not under ${MIRRORED.join("/, ")}/`] });
      failed = true;
      continue;
    }
    const input = path.join(clientRoot, relPath);
    if (!existsSync(input)) {
      reports.push({ file: relPath, issues: ["error: no such file in ../client"] });
      failed = true;
      continue;
    }
    const { output, outPath, issues } = transformSource(readFileSync(input, "utf8"), relPath, (p) => {
      for (const candidate of [p, `${p}.ts`, `${p}.tsx`, `${p}/index.ts`, `${p}/index.tsx`]) {
        const file = path.join(clientRoot, candidate);
        if (existsSync(file) && statSync(file).isFile()) return readFileSync(file, "utf8");
      }
      return null;
    });
    const target = path.join(outRoot, outPath);
    if (existsSync(target) && !force) {
      reports.push({ file: relPath, issues: [`error: ${outPath} exists (pass --force to overwrite)`] });
      failed = true;
      continue;
    }
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, output);
    const sibling = path.join(outRoot, webSibling(outPath));
    if (existsSync(sibling)) {
      rmSync(sibling);
      issues.unshift(`removed web-only sibling ${webSibling(outPath)}`);
    }
    reports.push({ file: relPath, issues: [`-> ${outPath}`, ...issues] });
  }
  return { reports, failed };
}

export function formatReport(reports: FileReport[]) {
  return reports
    .map(({ file, issues }) => {
      const [first, ...rest] = issues;
      const head = first?.startsWith("->") ? `${file} ${first}` : file;
      const body = (first?.startsWith("->") ? rest : issues).map((i) => `  ${i}`);
      if (first?.startsWith("->") && body.length === 0) body.push("  clean");
      return [head, ...body].join("\n");
    })
    .join("\n");
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const force = args.includes("--force");
  const files = args.filter((a) => !a.startsWith("--"));
  if (files.length === 0) {
    console.error("usage: bun scripts/port-file.ts [--force] <path relative to ../client>...");
    process.exit(2);
  }
  const outRoot = path.resolve(import.meta.dir, "..");
  const clientRoot = path.resolve(outRoot, "../client");
  const { reports, failed } = portFiles(files, { clientRoot, outRoot, force });
  console.log(formatReport(reports));
  process.exit(failed ? 1 : 0);
}
