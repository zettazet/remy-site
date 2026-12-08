import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: false,
  workers: 1,
  timeout: 25000,
  use: {
    baseURL: "http://127.0.0.1:3100",
    launchOptions: {
      executablePath:
        process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || "/usr/bin/chromium",
      args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
    },
  },
  webServer: {
    command: "node server/index.js",
    port: 3100,
    reuseExistingServer: false,
    env: {
      PORT: "3100",
      DATA_DIR: process.env.REMY_TEST_DATA_DIR || "/tmp/remy-browser-tests",
    },
  },
  projects: [
    { name: "chromium", use: { viewport: { width: 1440, height: 1000 } } },
  ],
});
