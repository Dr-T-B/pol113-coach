import { defineConfig, devices } from '@playwright/test';
// iPhone tests run in WebKit, the engine that every iPhone browser uses.
const iphone = { ...devices['iPhone 15'], locale: 'en-GB', timezoneId: 'Europe/London' };
export default defineConfig({
  testDir: 'tests/e2e', timeout: 60_000, workers: 1, fullyParallel: false, reporter: [['list']],
  use: { baseURL: 'http://localhost:4310', trace: 'off', locale: 'en-GB', timezoneId: 'Europe/London' },
  webServer: {
    command: 'npx vite build --outDir dist-test && node tools/local-server.mjs dist-test 4310', url: 'http://localhost:4310/robots.txt', reuseExistingServer: false, timeout: 60_000,
    env: { VITE_SUPABASE_URL: 'http://localhost:4310/sb', VITE_SUPABASE_PUBLISHABLE_KEY: 'local-test-key' },
  },
  projects: [
    { name: 'iphone', use: iphone },
    { name: 'laptop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, launchOptions: { executablePath: '/usr/bin/google-chrome' } } },
  ],
});
