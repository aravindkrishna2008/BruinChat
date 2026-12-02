// Bun port of ../client/tests/helpers/load-module.cjs: evaluates one source
// file in a fresh context with mocked imports, so every test gets its own
// module state. Paths are relative to client-nitro (e.g. "src/lib/api.ts").
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";

const transpiler = new Bun.Transpiler({ loader: "tsx", target: "browser" });

// Rewrites the transpiler's ESM output to CommonJS for vm evaluation.
export function toCommonJS(code: string) {
  const exported: [string, string][] = [];
  let imports = 0;
  let out = code.replace(
    /^import\s*(?:([\w$]+)\s*,?\s*)?(?:\*\s*as\s+([\w$]+)|\{([^}]*)\})?\s*(?:from\s*)?(["'])([^"']+)\4;?/gm,
    (_m, def: string | undefined, ns: string | undefined, named: string | undefined, _q: string, from: string) => {
      const mod = `require(${JSON.stringify(from)})`;
      if (!def && !ns && named === undefined) return `${mod};`;
      const lines: string[] = [];
      const ref = `__mod${++imports}`;
      lines.push(`const ${ref} = ${mod};`);
      if (def) lines.push(`const ${def} = ${ref} && ${ref}.__esModule ? ${ref}.default : ${ref};`);
      if (ns) lines.push(`const ${ns} = ${ref};`);
      if (named !== undefined) {
        const parts = named.split(",").map((s) => s.trim()).filter(Boolean).map((s) => s.replace(/\s+as\s+/, ": "));
        if (parts.length) lines.push(`const { ${parts.join(", ")} } = ${ref};`);
      }
      return lines.join(" ");
    }
  );
  out = out.replace(/^export\s+(async\s+function\*?|function\*?|class|const|let|var)\s+([\w$]+)/gm, (_m, kind: string, name: string) => {
    exported.push([name, name]);
    return `${kind} ${name}`;
  });
  out = out.replace(/^export\s+default\s+/gm, "exports.default = ");
  out = out.replace(/^export\s*\{([^}]*)\};?/gm, (_m, list: string) => {
    for (const part of list.split(",").map((s) => s.trim()).filter(Boolean)) {
      const [local, as] = part.split(/\s+as\s+/);
      exported.push([as ?? local!, local!]);
    }
    return "";
  });
  return `${out}\n${exported.map(([name, local]) => `exports.${name} = ${local};`).join("\n")}\n`;
}

export default function loadModule(file: string, dependencies: Record<string, unknown> = {}, globals: Record<string, unknown> = {}) {
  const filename = path.resolve(import.meta.dir, "../..", file);
  const source = toCommonJS(transpiler.transformSync(readFileSync(filename, "utf8")));
  const exports: Record<string, any> = {};
  vm.runInNewContext(source, {
    exports, process: { env: {} }, Headers, FormData, URL, console, setTimeout, clearTimeout, Promise,
    require(name: string) {
      if (Object.hasOwn(dependencies, name)) return dependencies[name];
      throw new Error(`Unmocked dependency: ${name}`);
    },
    ...globals,
  }, { filename });
  return exports;
}
