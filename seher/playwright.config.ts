import { defineConfig, devices } from "@playwright/test";

// Runs against a production build: `npm run build && npm run test:e2e`.
// In sandboxes with a preinstalled browser set PLAYWRIGHT_CHROMIUM_PATH.
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;
const PORT = Number(process.env.E2E_PORT ?? 3300);

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
    launchOptions: executablePath ? { executablePath } : undefined,
    timezoneId: "Europe/Sarajevo",
    // Each fresh browser would precache the whole app; only the offline test needs the service worker.
    serviceWorkers: "block",
    locale: "bs-BA",
  },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1360, height: 900 } } },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    // Push and admin stay unconfigured here: the UI must say so instead of pretending.
    env: { DATABASE_URL: "", VAPID_PUBLIC_KEY: "", VAPID_PRIVATE_KEY: "", CRON_SECRET: "" },
  },
});
