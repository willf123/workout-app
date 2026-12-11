import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// Live tests against real services, using the keys in .env.local.
//   npm run test:db  -> tests/db:   Supabase security (throwaway guests, cleaned up)
//   npm run test:ai  -> tests/live: real Gemini calls (uses a little free-tier quota)
// Neither runs in CI or in the offline `npm test`.
export default defineConfig(({ mode }) => ({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      // `server-only` throws outside Next's server bundle; these tests are server-side.
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    include: ["tests/db/**/*.test.ts", "tests/live/**/*.test.ts"],
    environment: "node",
    // Vitest 5's on-disk module cache intermittently fails every file with
    // "Cannot read properties of undefined (reading 'config')"; the suite is
    // small enough that cold transforms cost nothing.
    fsModuleCache: false,
    // Only the prefixes the tests need: an empty prefix copies all of process.env,
    // which overwrites vitest's own worker variables and crashes collection.
    env: loadEnv(mode, process.cwd(), ["NEXT_PUBLIC_", "SUPABASE_", "GEMINI_", "AI_", "TEST_"]),
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // One file at a time: the tests share the project's global AI counter.
    fileParallelism: false,
  },
}));
