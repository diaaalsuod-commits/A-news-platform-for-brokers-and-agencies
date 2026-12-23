import { devices } from '@playwright/test';
import base from './playwright.config';

/**
 * NFR-07: log in, the map and the project card in Firefox and WebKit (the engine of Safari), which
 * `pnpm e2e` does not run (owner decision of 2026-12-22, docs/plans/phase-8.md, Q9). Same local stack,
 * set-up and clean-up as playwright.config.ts. Once: `pnpm --filter @reih/e2e exec playwright install
 * firefox webkit`. Then: `pnpm --filter @reih/e2e browsers`.
 */
export default {
  ...base,
  testDir: './browsers',
  // WebKit on Windows takes about 11 seconds for each page.
  timeout: 240_000,
  projects: [
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
};
