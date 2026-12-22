import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  timeout: 35000,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:3111",
    launchOptions: process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {},
  },
  webServer: {
    command: "npm run start -- -H 127.0.0.1 -p 3111",
    url: "http://127.0.0.1:3111",
    reuseExistingServer: !process.env.CI,
  },
});
