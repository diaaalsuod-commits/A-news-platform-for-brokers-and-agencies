import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '../../../../..');
const BINARY = /\.(png|jpe?g|ico|woff2?|ttf|pdf|mp4)$/i;

// Written in pieces, so that this file, which is tracked too, does not find itself. The currency code
// also counts inside a name (camelCase or snake_case).
const FORBIDDEN = new RegExp(
  [`(?<![a-z])${'us' + 'd'}(?![a-z])`, 'U' + 'sd(?![a-z])', 'dol' + 'lar', 'دول' + 'ار'].join('|'),
  'i',
);

/** The tracked files under apps/, packages/ and perf/, as the owner decided (not docs/). */
function trackedFiles(): string[] {
  const output = execFileSync('git', ['ls-files', '-z', 'apps', 'packages', 'perf'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  return output.split('\0').filter((file) => file && !BINARY.test(file));
}

describe('no US currency in the code, the seeds, the messages or the tests (D-04)', () => {
  it('D-04 BR-03 no tracked file names it, by code, in English or in Arabic', () => {
    const files = trackedFiles();
    expect(files.length).toBeGreaterThan(500);
    const found = files.flatMap((file) =>
      readFileSync(join(ROOT, file), 'utf8')
        .split('\n')
        .flatMap((line, index) => (FORBIDDEN.test(line) ? [`${file}:${index + 1}`] : [])),
    );
    expect(found).toEqual([]);
  });

  it('the pattern finds the code, the word and the Arabic word, and no other currency', () => {
    for (const text of [
      'US' + 'D',
      'in' + 'U' + 'sd',
      'card_' + 'us' + 'd',
      '3 dol' + 'lars',
      'الدول' + 'ار',
    ]) {
      expect(FORBIDDEN.test(text), text).toBe(true);
    }
    for (const text of ['EUR', 'SYP', 'TRY', 'AED', 'SAR']) {
      expect(FORBIDDEN.test(text), text).toBe(false);
    }
  });
});
