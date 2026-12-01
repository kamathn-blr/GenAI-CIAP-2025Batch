import fs from 'fs';
import { chromium, defineConfig, devices } from '@playwright/test';

const LOCAL_CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let bundledExecutableExists = false;
try {
  bundledExecutableExists = fs.existsSync(chromium.executablePath());
} catch {
  bundledExecutableExists = false;
}
const fallbackLaunchOptions =
  !process.env.CI && !bundledExecutableExists && fs.existsSync(LOCAL_CHROME_PATH)
    ? { executablePath: LOCAL_CHROME_PATH }
    : undefined;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://127.0.0.1:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...(fallbackLaunchOptions ? { launchOptions: fallbackLaunchOptions } : {}),
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run start -- --hostname 127.0.0.1',
    url: 'http://127.0.0.1:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
