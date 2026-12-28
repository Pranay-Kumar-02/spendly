// Writes dist/sw.js: the list of files that make up this version, and the code that serves them offline.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const LATER = /scene-|anek-(?!latin)|vietnamese|\.hdr$|card-developer|pranay|\.map$|^sw\.js$|robots|^update\.html$|native-|\.onnx$|\.wasm$|eyes\.worker|pdf[.-]/; // kept only after they were used once

export function workerPlugin() {
  let root;
  return {
    name: "spendly-worker", apply: "build",
    configResolved: (config) => { root = join(config.root, config.build.outDir); },
    closeBundle() {
      const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name).slice(root.length + 1).replaceAll("\\", "/")).sort();
      const list = files.filter((f) => !LATER.test(f));
      const version = createHash("sha256");
      for (const f of files) version.update(f).update(readFileSync(join(root, f)));
      const code = readFileSync(new URL("./worker.js", import.meta.url), "utf8")
        .replace("__VERSION__", JSON.stringify(version.digest("hex").slice(0, 12))).replace("__FILES__", JSON.stringify(list.map((f) => `/${f === "index.html" ? "" : f}`)));
      writeFileSync(join(root, "sw.js"), code);
    },
  };
}
