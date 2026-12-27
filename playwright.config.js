import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 120000,
  expect: { timeout: 15000 },
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env.CARECLAIM_WEB_URL || 'http://127.0.0.1:5173',
    channel: process.env.CARECLAIM_BROWSER_CHANNEL || undefined,
    trace: 'retain-on-failure',
    actionTimeout: 15000,
  },
});
