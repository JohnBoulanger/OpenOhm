import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/setup.ts",
  outputDir: "test-results",
  reporter: "list",
  forbidOnly: !!process.env.CI,
  workers: 1,
  ignoreSnapshots: process.platform !== "linux",
  snapshotPathTemplate: "e2e/approved/{arg}{ext}",
  expect: { toHaveScreenshot: { threshold: 0.02, maxDiffPixels: 50 } },
});
