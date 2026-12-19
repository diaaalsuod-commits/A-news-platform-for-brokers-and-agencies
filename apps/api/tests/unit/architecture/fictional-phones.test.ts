import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '../../../../..');
/** +963 970 000 0NN, the numbers of fictionalPhone (database/seeders/seed-helpers.ts). */
const FICTIONAL = /^\+9639700000\d{2}$/;

/**
 * The e2e specs write into the development database that the live demo shows, so their numbers follow
 * the rule of the seeded ones (seeds.integration.test.ts): no real phone may ring. Every number is
 * written out in the specs; one put together at run time would not match.
 */
describe('the phone numbers of the e2e specs (D-02)', () => {
  it('D-02 every phone number an e2e file writes is +963 970 000 0NN', () => {
    const files = execFileSync('git', ['ls-files', '-z', 'apps/e2e'], {
      cwd: ROOT,
      encoding: 'utf8',
    })
      .split('\0')
      .filter((file) => file.endsWith('.ts'));
    const numbers = files.flatMap((file) =>
      [...readFileSync(join(ROOT, file), 'utf8').matchAll(/\+963[^'"`]*/g)].map((match) => ({
        file,
        number: match[0],
      })),
    );
    expect(numbers.length).toBeGreaterThanOrEqual(10);
    expect(numbers.filter(({ number }) => !FICTIONAL.test(number))).toEqual([]);
  });
});
