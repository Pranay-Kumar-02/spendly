import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { workerPlugin } from "./dev/worker-plugin.js";

const { version } = JSON.parse(readFileSync(new URL("package.json", import.meta.url)));

export default defineConfig({
  plugins: [react(), workerPlugin()],
  define: { __VERSION__: JSON.stringify(version) },
  build: { target: "es2022", chunkSizeWarningLimit: 600 },
  worker: { format: "es" },
  server: { port: 5173, strictPort: true },
  test: { include: ["tests/**/*.test.{js,jsx}"], testTimeout: 20000, hookTimeout: 40000 },
});
