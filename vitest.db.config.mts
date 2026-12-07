import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// Database security tests. They run against a real Supabase project (the one
// in .env.local), create throwaway guest users and delete them afterwards.
// Run with `npm run test:db`; they are not part of the offline `npm test`.
export default defineConfig(({ mode }) => ({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    include: ["tests/db/**/*.test.ts"],
    environment: "node",
    env: loadEnv(mode, process.cwd(), ""),
    testTimeout: 20_000,
    hookTimeout: 30_000,
    // One file at a time: the tests share the project's global AI counter.
    fileParallelism: false,
  },
}));
