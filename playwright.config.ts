import fs from "node:fs";
import { defineConfig } from "@playwright/test";

const LOCAL_CHROME_PATHS = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
];

function resolveDesktopChannel(): "chrome" | undefined {
  if (process.env.PLAYWRIGHT_USE_BUNDLED === "true") {
    return undefined;
  }
  const hasSystemChrome = LOCAL_CHROME_PATHS.some((p) => fs.existsSync(p));
  return hasSystemChrome ? "chrome" : undefined;
}

const chromeChannel = resolveDesktopChannel();
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "desktop-chrome",
      use: {
        browserName: "chromium",
        ...(chromeChannel ? { channel: chromeChannel } : {}),
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: "mobile-chrome",
      use: {
        browserName: "chromium",
        ...(chromeChannel ? { channel: chromeChannel } : {}),
        viewport: { width: 375, height: 812 },
        hasTouch: true,
        isMobile: true,
      },
    },
  ],
  webServer: {
    command: "npx next start -p 3100 -H 127.0.0.1",
    url: `${baseURL}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
