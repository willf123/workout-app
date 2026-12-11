import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    // Vitest 5's on-disk module cache intermittently fails every file with
    // "Cannot read properties of undefined (reading 'config')"; the suite is
    // small enough that cold transforms cost nothing.
    fsModuleCache: false,
  },
});
