import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:4173";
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
    command: "npm run dev -- --port 4173",
    url: baseURL,
    reuseExistingServer: false,
  },
});
