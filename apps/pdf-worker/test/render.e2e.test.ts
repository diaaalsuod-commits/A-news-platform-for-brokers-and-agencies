import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { CatalogSnapshot } from '@reih/contracts';
import { messages } from '@reih/i18n';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fontsDir, vendorDir } from '../src/render/assets.js';
import { PageServer } from '../src/render/page-server.js';
import { PlaywrightRenderer, RenderError } from '../src/render/renderer.js';
import { arabicSnapshot, englishSnapshot, IMAGE_KEY, LOGO_KEY } from './fixtures.js';
import { LOCAL_MAP_STYLE, PNG } from './local-map.js';
import { comparable, containsWords, readPdf } from './pdf-text.js';

const ar = messages.ar.catalogPdf;
const en = messages.en.catalogPdf;

/**
 * The real renderer: headless Chromium through Playwright, the embedded fonts and MapLibre, with a
 * map style of its own so no request leaves the machine (FR-CAT-04, NFR-06).
 */
describe('PDF rendering (FR-CAT-04)', () => {
  let filesRoot: string;
  let renderer: PlaywrightRenderer;
  const progress: number[] = [];
  const render = (snapshot: CatalogSnapshot) =>
    renderer.render(snapshot, async (value) => void progress.push(value));

  beforeAll(() => {
    filesRoot = mkdtempSync(join(tmpdir(), 'reih-pdf-'));
    for (const key of [IMAGE_KEY, LOGO_KEY]) {
      mkdirSync(dirname(join(filesRoot, key)), { recursive: true });
      writeFileSync(join(filesRoot, key), PNG);
    }
    renderer = new PlaywrightRenderer(new PageServer({ filesRoot, fontsDir, vendorDir }), {
      style: LOCAL_MAP_STYLE,
      allowedOrigin: null,
    });
  });

  afterAll(async () => {
    await renderer?.close();
    if (filesRoot) rmSync(filesRoot, { recursive: true, force: true });
  });

  it('FR-CAT-04 NFR-06 a two-project Arabic catalog renders right to left with correct Arabic text', async () => {
    const pdf = await render(arabicSnapshot());
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    const { pages, fonts } = await readPdf(new Uint8Array(pdf));
    expect(pages.length).toBe(4);
    const all = pages.map((page) => page.text).join('\n');
    for (const text of [
      'خيارات المارينا والخور',
      'مارينا فيستا ريزيدنسز',
      'كريكلاين غاردنز',
      'عمر حداد',
      ar.selectedUnits,
      ar.disclaimerTitle,
    ]) {
      expect(containsWords(all, text), text).toBe(true);
    }
    // Numbers inside Arabic lines stay left to right, next to the currency.
    expect(comparable(all)).toContain('2,180,000');
    expect(containsWords(all, ar.aed)).toBe(true);
    // A word that is not in the catalog is not found: the check can fail.
    expect(containsWords(all, 'بلدية')).toBe(false);
    // The project's name is a right-to-left line that ends at the right margin (14 mm = 40 pt).
    const project = pages[1] as (typeof pages)[number];
    const heading = project.lines.find((line) => containsWords(line.text, 'مارينا فيستا ريزيدنسز'));
    expect(heading?.rtl).toBe(true);
    expect(project.width - (heading?.right ?? 0)).toBeLessThan(45);
    expect(heading?.left ?? 0).toBeGreaterThan(project.width / 3);
    // The Arabic font is embedded, not a fallback.
    expect(fonts).toEqual(
      expect.arrayContaining(['IBMPlexSansArabic-Regular', 'IBMPlexSansArabic-SemiBold']),
    );
    expect(progress.at(-1)).toBe(85);
  });

  it('FR-CAT-04 an English catalog is left to right', async () => {
    const { pages } = await readPdf(new Uint8Array(await render(englishSnapshot())));
    const project = pages[1] as (typeof pages)[number];
    const heading = project.lines.find((line) => line.text.includes('Marina Vista Residences'));
    expect(heading?.rtl).toBe(false);
    expect(heading?.left ?? 1000).toBeLessThan(45);
    expect(pages.map((page) => page.text).join(' ')).toContain(en.disclaimerTitle);
  });

  it('BR-06 FR-PRJ-09 the upcoming project carries Preliminary in the PDF', async () => {
    const { pages } = await readPdf(new Uint8Array(await render(englishSnapshot())));
    expect(pages[1]?.text).not.toContain(en.preliminary);
    expect(pages[2]?.text).toContain(en.preliminary);
  });

  it('FR-CAT-03 a hidden section is absent from the PDF', async () => {
    const base = englishSnapshot();
    const hidden: CatalogSnapshot = {
      ...base,
      show: {
        prices: false,
        paymentPlans: false,
        amenities: false,
        developer: false,
        brokerContact: false,
      },
      broker: null,
      projects: base.projects.map((project) => ({
        ...project,
        developer: null,
        serviceCharge: null,
        paymentPlan: null,
        amenities: null,
        units: project.units.map((unit) => ({ ...unit, price: null, pricePerArea: null })),
      })),
    };
    const text = (await readPdf(new Uint8Array(await render(hidden)))).pages
      .map((p) => p.text)
      .join(' ');
    for (const absent of [
      '2,180,000',
      en.paymentPlan,
      en.amenities,
      'Pool',
      'Sahil Developments',
      'Omar Haddad',
      'omar@goldenkey.example',
    ]) {
      expect(text, absent).not.toContain(absent);
    }
  });

  it('FR-CAT-05 a stored file that is missing fails with FILE_MISSING', async () => {
    const snapshot = englishSnapshot();
    const missing = 'project-media/7c5b6d8f-8e9a-4b0c-9d1e-2f3a4b5c6d7e.png';
    snapshot.projects[0]!.images = [{ key: missing, title: 'Gone' }];
    snapshot.fileKeys = [...snapshot.fileKeys, missing];
    await expect(render(snapshot)).rejects.toMatchObject({ code: 'FILE_MISSING' });
  });

  it('FR-CAT-05 a map that cannot be drawn fails with MAP_UNAVAILABLE', async () => {
    const broken = new PlaywrightRenderer(new PageServer({ filesRoot, fontsDir, vendorDir }), {
      // Its tiles are on a host the page may not reach.
      style: {
        version: 8,
        sources: { blocked: { type: 'vector', tiles: ['https://tiles.invalid/{z}/{x}/{y}.pbf'] } },
        layers: [{ id: 'land', type: 'fill', source: 'blocked', 'source-layer': 'land' }],
      },
      allowedOrigin: null,
    });
    try {
      await expect(broken.render(englishSnapshot(), async () => undefined)).rejects.toBeInstanceOf(
        RenderError,
      );
      await expect(broken.render(englishSnapshot(), async () => undefined)).rejects.toMatchObject({
        code: 'MAP_UNAVAILABLE',
      });
    } finally {
      await broken.close();
    }
  });

  it('NFR-08 a file the snapshot does not name is never served to the page', async () => {
    const snapshot = englishSnapshot();
    // The logo is on disk, but this snapshot does not list it.
    snapshot.fileKeys = [IMAGE_KEY];
    await expect(render(snapshot)).rejects.toMatchObject({ code: 'FILE_MISSING' });
  });
});
