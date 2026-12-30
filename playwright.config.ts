import { defineConfig, devices } from '@playwright/test';
// She uses a MacBook. The Safari tests run in WebKit, Safari's own engine.
export default defineConfig({
  testDir: 'tests/e2e', timeout: 60_000, workers: 1, fullyParallel: false, reporter: [['list']],
  use: { baseURL: 'http://localhost:4310', trace: 'off', locale: 'en-GB', timezoneId: 'Europe/London' },
  webServer: {
    command: 'npx vite build --outDir dist-test && node tools/local-server.mjs dist-test 4310', url: 'http://localhost:4310/robots.txt', reuseExistingServer: false, timeout: 60_000,
    env: { VITE_SUPABASE_URL: 'http://localhost:4310/sb', VITE_SUPABASE_PUBLISHABLE_KEY: 'local-test-key' },
  },
  projects: [
    { name: 'macbook-safari', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 790 } } },
    { name: 'macbook-chrome', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 680 }, launchOptions: { executablePath: process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : '/usr/bin/google-chrome' } } },
  ],
});
