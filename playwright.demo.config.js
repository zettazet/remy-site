import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/demo-browser",
  workers: 1,
  timeout: 25000,
  use: {
    baseURL: process.env.REMY_DEMO_BASE_URL || "http://127.0.0.1:3101",
    viewport: { width: 1366, height: 768 },
    launchOptions: {
      executablePath:
        process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || "/usr/bin/chromium",
      args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
    },
  },
  webServer: process.env.REMY_DEMO_BASE_URL
    ? undefined
    : {
        command:
          "npm run preview:demo -- --host 127.0.0.1 --port 3101 --strictPort",
        port: 3101,
        reuseExistingServer: false,
      },
});
