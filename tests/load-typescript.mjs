import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));

// Compile the real application modules in memory. Each load has its own module
// cache and explicit dependency substitutes, so no production code is rewritten.
export function loadTypeScript(relativePath, substitutes = {}) {
  const cache = new Map();
  function load(filename) {
    if (cache.has(filename)) return cache.get(filename).exports;
    const compiledModule = { exports: {} };
    cache.set(filename, compiledModule);
    const require = createRequire(filename);
    function localRequire(specifier) {
      if (Object.hasOwn(substitutes, specifier)) return substitutes[specifier];
      if (specifier.startsWith("@/") || specifier.startsWith(".")) {
        const base = specifier.startsWith("@/")
          ? path.join(root, "src", specifier.slice(2))
          : path.resolve(path.dirname(filename), specifier);
        const target = [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]
          .find((candidate) => /\.tsx?$/.test(candidate) && existsSync(candidate));
        if (target) return load(target);
      }
      return require(specifier);
    }
    const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
      fileName: filename,
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
      },
    });
    new Function("require", "module", "exports", "__filename", "__dirname", outputText)(
      localRequire, compiledModule, compiledModule.exports, filename, path.dirname(filename),
    );
    return compiledModule.exports;
  }
  return load(path.resolve(root, relativePath));
}
