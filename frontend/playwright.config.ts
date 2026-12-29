import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:4173";
const testApiBaseUrl = process.env.HEALTH_TEST_BASE_URL || "http://127.0.0.1:18082";
if (
  (process.env.DB_HOST && process.env.DB_HOST !== "127.0.0.1") ||
  (process.env.DB_PORT && process.env.DB_PORT !== "3306") ||
  (process.env.DB_DATABASE && process.env.DB_DATABASE !== "threadline_store_test") ||
  (process.env.BACKEND_PROXY_TARGET && process.env.BACKEND_PROXY_TARGET !== "http://127.0.0.1:18082")
) {
  throw new Error("E2E guard rejected the supplied database or backend proxy target.");
}

const parsedApiUrl = new URL(testApiBaseUrl);
if (
  parsedApiUrl.protocol !== "http:" ||
  parsedApiUrl.hostname !== "127.0.0.1" ||
  parsedApiUrl.port !== "18082" ||
  parsedApiUrl.pathname !== "/" ||
  parsedApiUrl.search ||
  parsedApiUrl.hash ||
  parsedApiUrl.username ||
  parsedApiUrl.password
) {
  throw new Error("E2E guard rejected the configured test API endpoint.");
}

const readinessResponse = await fetch(`${testApiBaseUrl}/__test/ready`, { signal: AbortSignal.timeout(3000) });
if (
  readinessResponse.status !== 200 ||
  (await readinessResponse.text()) !== '{"status":"ready","database":"threadline_store_test"}'
) {
  throw new Error("E2E guard did not receive the test API readiness proof.");
}

const artifactsUrl = new URL("../.artifacts/playwright/", import.meta.url);

export default defineConfig({
  testDir: "./e2e",
  outputDir: fileURLToPath(new URL("test-results", artifactsUrl)),
  reporter: [
    ["list"],
    ["html", { outputFolder: fileURLToPath(new URL("report", artifactsUrl)), open: "never" }],
  ],
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev -- --mode e2e --port 4173",
    url: baseURL,
    reuseExistingServer: false,
  },
});
