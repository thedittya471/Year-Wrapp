import { defineConfig, devices } from "@playwright/test";

// Two local origins: static web on :3100, Express API on :3101 (fixture-backed upstream, see tests/e2e/start-api.js).
// The web build is made for that API origin, so every browser request is a real cross-origin request.
const API = "http://localhost:3101";
const WEB = "http://localhost:3100";

export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL: WEB, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    { command: "node tests/e2e/start-api.js", url: `${API}/health`, reuseExistingServer: false, timeout: 30_000 },
    {
      command: "pnpm --filter @wrap/web build && node tests/e2e/serve-web.js",
      env: { NEXT_PUBLIC_API_BASE_URL: API, E2E_WEB_ORIGIN: WEB },
      url: WEB, reuseExistingServer: false, timeout: 180_000,
    },
  ],
});
