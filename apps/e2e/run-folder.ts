import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Each `pnpm e2e` keeps its files in its own folder, test-results/<start in UTC>/, so a later run
 * never overwrites them: traces/, report/, dev.log and caddy.log. They hold e2e passwords and session
 * data: git, Prettier and ESLint skip test-results, and nothing in it is ever shared or committed.
 */
const RESULTS = resolve(import.meta.dirname, 'test-results');
const RUN_NAME = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z$/;
const KEPT_RUNS = 10;

/** 2026-12-22T18-47-42Z: Windows allows no colon in a file name. */
export const runNameAt = (time: Date): string =>
  `${time.toISOString().slice(0, 19).replaceAll(':', '-')}Z`;

/** Playwright's workers load the config again: they take the name from the first load. */
export function runName(): string {
  const name = (process.env.REIH_E2E_RUN ??= runNameAt(new Date()));
  if (!RUN_NAME.test(name)) throw new Error(`REIH_E2E_RUN is not the time of a run: ${name}`);
  return name;
}

/** The start of a run, as Docker reads it. */
export const startOf = (name: string): string =>
  name.replace(/T(\d{2})-(\d{2})-(\d{2})Z$/, 'T$1:$2:$3Z');

export const runFile = (name: string): string => join(RESULTS, runName(), name);

/**
 * Makes this run's folder and keeps the newest runs only. It deletes nothing but folders directly
 * inside the results folder whose whole name is the time of a run (never a file or a link).
 */
export function startRunFolder(results = RESULTS, current = runName(), kept = KEPT_RUNS): string[] {
  mkdirSync(join(results, current), { recursive: true });
  const old = readdirSync(results, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && RUN_NAME.test(entry.name) && entry.name !== current)
    .map((entry) => entry.name)
    .sort()
    .reverse()
    .slice(kept - 1);
  for (const name of old) rmSync(join(results, name), { recursive: true });
  return old;
}
