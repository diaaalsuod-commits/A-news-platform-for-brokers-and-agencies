import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runFile, runName, startOf, startRunFolder } from './run-folder';

const REPO_ROOT = resolve(import.meta.dirname, '../..');

const caddyLog = (...args: string[]): string =>
  execFileSync('docker', ['compose', 'logs', '--no-log-prefix', '-t', ...args, 'caddy'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

/** Caddy's log since the start of this run, or the reason why there is none. */
function caddyLogOfRun(): string {
  const start = startOf(runName());
  try {
    const lines = caddyLog('--since', start);
    if (lines) return lines;
    // An unclean stop of Docker can damage the log: reading from its start then stops at the damage,
    // while its last line is still found (docs/decisions.md, 2026-12-22).
    const last = caddyLog('--tail', '1').slice(0, 20);
    return last >= start.slice(0, 19)
      ? `caddy log not captured: it is damaged, its last line is of ${last}\n`
      : `Caddy logged nothing since ${start}\n`;
  } catch (error) {
    return `caddy log not captured: ${String(error)}\n`;
  }
}

/**
 * Before the tests: the folder of this run, and the oldest runs beyond the last ten deleted. After
 * them: this run's part of Caddy's log. First in the config's list, so its teardown runs last.
 * A log that cannot be saved never fails a run.
 */
export default function runFiles(): () => void {
  for (const name of startRunFolder()) console.log(`[e2e run] deleted the old run ${name}`);
  // dev-server.ts writes this file, and Playwright starts it only when no stack runs already.
  if (!existsSync(runFile('dev.log'))) {
    writeFileSync(
      runFile('dev.log'),
      'dev log not captured: this run used a pnpm dev that it did not start.\n',
    );
  }
  console.log(`[e2e run] files in apps/e2e/test-results/${runName()}`);
  return () => writeFileSync(runFile('caddy.log'), caddyLogOfRun());
}
