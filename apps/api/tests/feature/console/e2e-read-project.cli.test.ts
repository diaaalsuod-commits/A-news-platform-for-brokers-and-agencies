import { type ChildProcess, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

/**
 * docs/plans/p4.4.md rule 11: e2e:read-project refuses production and non-local targets before it
 * connects to anything. The command runs from its source (tests/support/run-ts.mjs), because CI runs
 * the tests before any build of the API. One local TCP listener stands in for PostgreSQL and Redis
 * and counts every connection: a refusal must leave it at zero, and the control case, which is
 * allowed, must reach it, which shows the count works.
 */
const API_ROOT = join(import.meta.dirname, '../../..');
const LOADER = pathToFileURL(join(API_ROOT, 'tests/support/run-ts.mjs')).href;
const COMMAND = join(API_ROOT, 'src/console/e2e-read-project.ts');
const PROJECT_ID = '0b9c2a64-3c1e-4c55-9a77-5d2f1f0e8a11';
const DB_PASSWORD = 'cli-test-db-password';

let listener: Server;
let port = 0;
let connections = 0;
const sockets = new Set<Socket>();
/** What the current test started and created; afterEach takes both away, also after a failure. */
const runs = new Set<Run>();
const folders = new Set<string>();

beforeAll(async () => {
  listener = createServer((socket) => {
    connections += 1;
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.destroy();
  });
  await new Promise<void>((resolve) => listener.listen(0, '127.0.0.1', resolve));
  const address = listener.address();
  port = typeof address === 'object' && address ? address.port : 0;
});

afterAll(async () => {
  for (const socket of sockets) socket.destroy();
  await new Promise<void>((resolve) => listener.close(() => resolve()));
});

beforeEach(() => {
  connections = 0;
});

afterEach(async () => {
  // The command first: Windows does not remove a folder that a live process still uses.
  for (const run of runs) if (run.child.exitCode === null) run.child.kill();
  await Promise.all([...runs].map((run) => run.done));
  runs.clear();
  for (const folder of folders) rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  folders.clear();
});

/** A complete, valid environment that the guard allows, with every service on the listener. */
function allowedEnv(): Record<string, string> {
  const filesDir = mkdtempSync(join(tmpdir(), 'reih-cli-'));
  folders.add(filesDir);
  return {
    NODE_ENV: 'development',
    API_PORT: '3999',
    LOG_LEVEL: 'silent',
    DATABASE_URL: `postgres://reih:${DB_PASSWORD}@127.0.0.1:${port}/reih`,
    REDIS_URL: `redis://127.0.0.1:${port}`,
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: String(port),
    SMTP_FROM: 'REIH <no-reply@reih.localhost>',
    FILES_DIR: filesDir,
    URL_SIGNING_SECRET: 'x'.repeat(48),
    APP_URL: 'https://app.localhost',
    OPS_URL: 'https://ops.localhost',
  };
}

interface Run {
  child: ChildProcess;
  done: Promise<{ code: number | null; stdout: string; stderr: string }>;
}

function start(env: Record<string, string>, args: string[]): Run {
  const child = spawn(process.execPath, ['--import', LOADER, COMMAND, ...args], {
    cwd: API_ROOT,
    // Only what the test sets, plus what Windows needs to start a process; never the developer's .env.
    env: {
      ...env,
      ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
      PATH: process.env.PATH ?? '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stdout = '';
  let stderr = '';
  child.stdout?.on('data', (chunk: Buffer) => (stdout += chunk.toString()));
  child.stderr?.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
  const done = new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve) =>
    child.on('close', (code) => resolve({ code, stdout, stderr })),
  );
  const run = { child, done };
  runs.add(run);
  return run;
}

describe('e2e:read-project refuses before connecting (P4.4 rule 11)', () => {
  const validId = ['--id', PROJECT_ID];
  it.each<[string, (env: Record<string, string>) => Record<string, string>, string[], RegExp]>([
    [
      'NODE_ENV is production',
      (env) => ({ ...env, NODE_ENV: 'production' }),
      validId,
      /production/,
    ],
    [
      'APP_URL is not on *.localhost',
      (env) => ({ ...env, APP_URL: 'https://app.reih.ae' }),
      validId,
      /APP_URL and OPS_URL/,
    ],
    [
      'DATABASE_URL is not on this machine (Redis still on the listener)',
      (env) => ({ ...env, DATABASE_URL: `postgres://reih:${DB_PASSWORD}@db.reih.ae:5432/reih` }),
      validId,
      /DATABASE_URL/,
    ],
    [
      'REDIS_URL is not on this machine (the database still on the listener)',
      (env) => ({ ...env, REDIS_URL: 'redis://cache.reih.ae:6379' }),
      validId,
      /REDIS_URL/,
    ],
    ['the --id is missing', (env) => env, [], /--id <project uuid>/],
    ['the --id is not a uuid', (env) => env, ['--id', 'nope'], /--id <project uuid>/],
  ])('when %s: exit 1, the reason, no connection', async (_case, change, args, reason) => {
    const { code, stdout, stderr } = await start(change(allowedEnv()), args).done;
    expect(code).toBe(1);
    expect(stderr).toMatch(reason);
    expect(stderr).not.toContain(DB_PASSWORD);
    expect(stdout).toBe('');
    expect(connections).toBe(0);
  });

  it('control: an allowed local stack does connect (so the count above can see a connection)', async () => {
    const run = start(allowedEnv(), ['--id', PROJECT_ID]);
    const deadline = Date.now() + 60_000;
    while (connections === 0 && run.child.exitCode === null && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    run.child.kill();
    const { stderr } = await run.done;
    expect(connections, `no connection reached the listener; stderr: ${stderr}`).toBeGreaterThan(0);
  }, 90_000);
});
