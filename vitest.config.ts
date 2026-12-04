import { configDefaults, defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  esbuild: {
    jsx: "automatic",
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    // Playwright owns e2e/**; keep vitest from grabbing its *.spec.ts files.
    // .github/scripts tests use node:test and run in pr-body.yml.
    exclude: [...configDefaults.exclude, "e2e/**", ".github/**"],
  },
  resolve: {
    alias: {
      "~": path.resolve(__dirname, "./src"),
    },
  },
});
