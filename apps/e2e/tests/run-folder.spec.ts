import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { runNameAt, startOf, startRunFolder } from '../run-folder';

test.describe('e2e run folder: one per run, the last ones kept', () => {
  let outside: string;
  test.beforeAll(() => {
    outside = mkdtempSync(join(tmpdir(), 'reih-e2e-runs-'));
  });
  test.afterAll(() => rmSync(outside, { recursive: true }));

  test('NFR-13 the name is the start of the run in UTC, and reads back', () => {
    const name = runNameAt(new Date('2026-12-22T18:47:42.900Z'));
    expect(name).toBe('2026-12-22T18-47-42Z');
    expect(startOf(name)).toBe('2026-12-22T18:47:42Z');
  });

  test('NFR-13 the oldest runs beyond the last ten go, and nothing else is deleted', () => {
    const results = join(outside, 'test-results');
    const run = (day: number) => `2026-12-${String(day).padStart(2, '0')}T10-00-00Z`;
    const others = [
      'old-caddy-log',
      'screens',
      '2026-12-01',
      '2026-12-01T10-00-00Z-copy',
      'x2026-12-01T10-00-00Z',
      '2026-12-01T10:00:00Z'.replaceAll(':', '_'),
    ];
    for (const name of [...others, ...Array.from({ length: 12 }, (_, i) => run(i + 1))]) {
      mkdirSync(join(results, name), { recursive: true });
      writeFileSync(join(results, name, 'dev.log'), 'x');
    }
    // A file with the name of a run, and a run's folder one level up.
    writeFileSync(join(results, '2026-11-01T10-00-00Z'), 'x');
    mkdirSync(join(outside, run(1)));

    expect(startRunFolder(results, run(20), 10).sort()).toEqual([run(1), run(2), run(3)]);

    const kept = [4, 5, 6, 7, 8, 9, 10, 11, 12, 20].map(run);
    expect(readdirSync(results).sort()).toEqual(
      [...others, ...kept, '2026-11-01T10-00-00Z'].sort(),
    );
    expect(existsSync(join(outside, run(1)))).toBe(true);
    expect(startRunFolder(results, run(20), 10)).toEqual([]);
  });
});
