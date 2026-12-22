import { defineConfig, devices } from '@playwright/test';
import { runFile } from './run-folder';

/**
 * End-to-end tests on the full local stack, through Caddy (docs/decisions.md: local only for now).
 * Before `pnpm e2e`: docker compose up -d, pnpm db:migrate, a root .env, and once
 * `pnpm --filter @reih/e2e exec playwright install chromium`. A running `pnpm dev` is reused;
 * otherwise it is started. Each run keeps its files in test-results/<start>/ (run-folder.ts).
 */
export default defineConfig({
  testDir: './tests',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  outputDir: runFile('traces'),
  reporter: [['list'], ['html', { open: 'never', outputFolder: runFile('report') }]],
  // run-files.ts and content-guard.ts also return a global teardown.
  globalSetup: ['./run-files.ts', './global-setup.ts', './content-guard.ts'],
  use: {
    baseURL: 'https://app.localhost',
    // Caddy's own local certificate authority (tls internal).
    ignoreHTTPSErrors: true,
    locale: 'en-US',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `node apps/e2e/dev-server.ts "${runFile('dev.log')}"`,
    cwd: '../..',
    url: 'https://app.localhost/api/v1/health',
    ignoreHTTPSErrors: true,
    reuseExistingServer: true,
    timeout: 240_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
