import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/offline",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://127.0.0.1:4175/awesome-defense/",
    screenshot: "only-on-failure",
    trace: "on-first-retry",
  },
});
