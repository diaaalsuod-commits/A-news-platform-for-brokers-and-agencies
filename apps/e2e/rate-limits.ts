import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { assertLocalStack, readLocalStackEnv } from './local-stack';

const REPO_ROOT = resolve(import.meta.dirname, '../..');

/** Deletes Redis keys one by one inside Redis, matching a pattern. Local development stack only. */
const DELETE_MATCHING =
  "for _, key in ipairs(redis.call('KEYS', ARGV[1])) do redis.call('DEL', key) end return 1";

/**
 * Clears rate limit counters of the API in the local Redis, only on a local stack (not production,
 * both apps on *.localhost, Redis on this machine). Job queues and other keys stay as they are.
 */
export function clearRateLimits(which: '*' | 'invitation-ip:*' | 'login-ip:*'): void {
  assertLocalStack(readLocalStackEnv(REPO_ROOT));
  execSync(
    `docker compose exec -T redis redis-cli EVAL "${DELETE_MATCHING}" 0 "rate-limit:${which}"`,
    { cwd: REPO_ROOT, stdio: ['ignore', 'ignore', 'pipe'] },
  );
}
