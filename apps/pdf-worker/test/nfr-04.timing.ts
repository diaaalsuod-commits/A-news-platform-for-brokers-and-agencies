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

// Ten fictional projects (D-02) in ten districts of Damascus and its countryside (D-04), far enough
// apart that their maps share few tiles.
const PLACES: [string, number, number][] = [
  ['واحة النخيل', 36.2457, 33.5022],
  ['أبراج الياسمين', 36.2371, 33.5388],
  ['حدائق الزيتون', 36.2969, 33.4933],
  ['مساكن الجوز', 36.319, 33.519],
  ['نسيم قاسيون', 36.2988, 33.54],
  ['شرفات المشمش', 36.3483, 33.4864],
  ['باحة التوت', 36.226, 33.4226],
  ['تلال الأرز', 36.2157, 33.5475],
  ['بيوت العقيق', 36.0688, 33.5285],
  ['مرتفعات العنبر', 36.312, 33.6086],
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
