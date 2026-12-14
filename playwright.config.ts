import { defineConfig, devices } from "@playwright/test";

// E2E: one happy path against `next dev`. Both AI routes are stubbed in the
// test, so it makes no Gemini calls; it does use the live Supabase project
// from .env.local (a throwaway guest, deleted afterwards).
const PORT = Number(process.env.E2E_PORT ?? 3002);
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "tests/e2e",
  // A cold `next dev` compiles each route on first visit.
  timeout: 240_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    navigationTimeout: 60_000,
    actionTimeout: 20_000,
  },
  projects: [
    {
      name: "mobile-chromium",
      // iPhone-sized viewport and touch on Chromium (the installed browser).
      use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: baseURL,
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
