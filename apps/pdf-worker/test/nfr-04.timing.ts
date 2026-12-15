import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { CatalogSnapshot } from '@reih/contracts';
import { describe, expect, it } from 'vitest';
import { DEFAULT_MAP_STYLE_URL } from '../src/env.js';
import { fontsDir, vendorDir } from '../src/render/assets.js';
import { PageServer } from '../src/render/page-server.js';
import { PlaywrightRenderer } from '../src/render/renderer.js';
import { PdfFiles } from '../src/storage/pdf-files.js';
import { arabicSnapshot, snapshotProject } from './fixtures.js';
import { PNG } from './local-map.js';

/**
 * NFR-04: a 10-project catalog must be ready within 60 s. This times the worker's own render and
 * store, with the real OpenFreeMap tiles over the network, three times from a cold browser. Not
 * part of pnpm test (it needs the network): pnpm --filter @reih/pdf-worker time:ten. The target
 * server's timing is P8.2.
 */

// Ten fictional projects (D-02) spread across the UAE, as in the P0.4 spike, so no two maps share tiles.
const PLACES: [string, number, number][] = [
  ['واحة النخيل', 55.1403, 25.0805],
  ['أبراج الخور', 55.3132, 25.2285],
  ['حدائق المجاز', 55.3781, 25.3463],
  ['شاطئ الراشدية', 55.4531, 25.4052],
  ['نسيم القيوين', 55.5549, 25.5647],
  ['جبال الرأس', 55.9754, 25.7895],
  ['خليج الفجيرة', 56.3265, 25.1288],
  ['كورنيش العاصمة', 54.3773, 24.4539],
  ['جزيرة الريم الجديدة', 54.4067, 24.4976],
  ['واحة العين', 55.7447, 24.2075],
];

function tenProjects(): CatalogSnapshot {
  const base = arabicSnapshot();
  const keys = PLACES.map(
    (_, index) =>
      `project-media/${index.toString(16).padStart(8, '0')}-1d2f-4a3b-8c4d-5e6f7a8b9c0d.png`,
  );
  return {
    ...base,
    projects: PLACES.map(([name, lng, lat], index) =>
      snapshotProject({
        id: `${index.toString(16).padStart(8, '0')}-3f4b-4c5d-8e6f-7a8b9c0d1e2f`,
        name,
        location: { lng, lat },
        images: [{ key: keys[index] as string, title: name }],
      }),
    ),
    fileKeys: [...new Set([...base.fileKeys, ...keys])].sort(),
  };
}

describe('NFR-04 timing', () => {
  it(
    'a 10-project Arabic catalog, three cold runs with live tiles',
    { timeout: 600_000 },
    async () => {
      const root = mkdtempSync(join(tmpdir(), 'reih-nfr04-'));
      const snapshot = tenProjects();
      for (const key of snapshot.fileKeys) {
        mkdirSync(dirname(join(root, key)), { recursive: true });
        writeFileSync(join(root, key), PNG);
      }
      const runs: { totalMs: number; bytes: number; pages: number }[] = [];
      try {
        for (let run = 0; run < 3; run += 1) {
          // A new browser each time: nothing cached from the run before.
          const renderer = new PlaywrightRenderer(
            new PageServer({ filesRoot: root, fontsDir, vendorDir }),
            {
              style: DEFAULT_MAP_STYLE_URL,
              allowedOrigin: new URL(DEFAULT_MAP_STYLE_URL).origin,
            },
          );
          const start = performance.now();
          const pdf = await renderer.render(snapshot, async () => undefined);
          await new PdfFiles(root).write(`${run}0000000-0000-4000-8000-000000000000`, pdf);
          const totalMs = Math.round(performance.now() - start);
          await renderer.close();
          runs.push({
            totalMs,
            bytes: pdf.length,
            pages: (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length,
          });
        }
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
      const sorted = runs.map((run) => run.totalMs).sort((a, b) => a - b);
      const result = { runs, medianMs: sorted[1], worstMs: sorted[2], projects: 10 };
      console.log(`NFR-04 ${JSON.stringify(result)}`);
      expect(runs).toHaveLength(3);
    },
  );
});
