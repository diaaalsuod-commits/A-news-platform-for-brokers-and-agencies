import { defineConfig, devices } from '@playwright/test';

/**
 * Screenshots for the design review (design phase D, docs/plans/design-phase.md), not a test
 * suite: `pnpm e2e` never runs it. Same local stack as playwright.config.ts. Set SCREENS_SET to
 * "before" or "after"; the pictures go to docs/design/screens/<set>/ (not committed) with an
 * index.html that shows both sets next to the reference files.
 */
export default defineConfig({
  testDir: './screens',
  // Playwright empties this folder at each start: never test-results itself, which keeps the e2e runs.
  outputDir: './test-results/screens',
  timeout: 20 * 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  reporter: [['list']],
  globalSetup: './global-setup.ts',
  use: {
    baseURL: 'https://app.localhost',
    ignoreHTTPSErrors: true,
    locale: 'en-US',
    // A missing element fails within seconds instead of holding the run until its timeout.
    actionTimeout: 15_000,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command: 'pnpm dev',
    cwd: '../..',
    // No picture asks the real language model (docs/plans/ai-assistant.md, C3).
    env: { ASSISTANT_PROVIDER: 'fake' },
    url: 'https://app.localhost/api/v1/health',
    ignoreHTTPSErrors: true,
    reuseExistingServer: true,
    timeout: 240_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
