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
    expect(containsWords(all, ar.syp)).toBe(true);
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

  it.each(['en', 'ar'] as const)(
    'FR-CAT-04 BR-03 no unit number, size or amount is broken by a line, and nothing leaves the page (%s)',
    async (language) => {
      const base = language === 'en' ? englishSnapshot() : arabicSnapshot();
      const [first] = base.projects;
      const [unit] = first!.units;
      const long = 'TOWER-A-BLOCK-12-FLOOR-03-B-01'; // 30 characters, the longest one allowed
      const price = { syp: '99999999.00', converted: { currency: 'TRY', amount: '38461538.08' } };
      const wide = language === 'en' ? 'Ground-floor apartment with garden' : 'شقة أرضية مع حديقة';
      const units = [
        { unitNumber: 'A-B-01', size: '115.00' },
        { unitNumber: 'A-1201', size: '1012.55' },
        { unitNumber: long, size: '259.00' },
      ].map((own) => ({
        ...unit!,
        ...own,
        propertyType: wide,
        floorLabel: '12',
        view: 'Courtyard view',
        status: 'on_request' as const,
        price,
      }));
      const plan = first!.paymentPlan!;
      const { pages } = await readPdf(
        new Uint8Array(
          await render({
            ...base,
            projects: [
              {
                ...first!,
                units,
                serviceCharge: price,
                paymentPlan: {
                  ...plan,
                  forUnit: {
                    unitNumber: long,
                    amounts: plan.milestones.map(() => price),
                    total: price,
                  },
                },
              },
            ],
          }),
        ),
      );
      const lines = pages.flatMap((page) => page.lines.map((line) => comparable(line.text)));
      const count = (text: string) =>
        lines.filter((line) => line.includes(comparable(text))).length;
      // Each is whole on one line, as many times as it is printed.
      expect(count('A-B-01')).toBe(1);
      expect(count('A-1201')).toBe(1);
      expect(count(long), 'the row and the heading of the plan').toBe(2);
      // The service charge, three units, two payments and their total.
      expect(count('TRY 38,461,538.08')).toBe(7);
      // In Arabic the text layer reads the ² with the Latin text of the next column.
      const area = language === 'en' ? en.areaUnit : ar.areaUnit.replace('²', '');
      for (const size of ['115', '1,012.55', '259']) expect(count(`${size} ${area}`), size).toBe(1);
      // The amount and its currency on one line: between them the Arabic text layer may read a percentage.
      const syp = messages[language].catalogPdf.syp;
      expect(
        lines.filter((line) => line.includes('99,999,999') && line.includes(comparable(syp)))
          .length,
      ).toBe(7);
      // A4 with margins of 14 mm (40 pt): nothing beyond them, and nothing made smaller to fit.
      for (const page of pages) {
        for (const line of page.lines) {
          expect(line.left, line.text).toBeGreaterThan(38);
          expect(line.right, line.text).toBeLessThan(page.width - 38);
        }
      }
      const plain = await readPdf(new Uint8Array(await render({ ...base, projects: [first!] })));
      const heading = (all: typeof pages) => {
        const [title] = all[1]!.lines.filter((line) => containsWords(line.text, first!.name));
        return title!.right - title!.left;
      };
      expect(heading(pages)).toBeCloseTo(heading(plain.pages), 0);
    },
  );

  it('FR-CAT-04 FR-ADM-05 the last page is the disclaimer, with each verification date and the rate used, in Arabic and English', async () => {
    const rate = { currency: 'EUR', sypPerUnit: '3.6725', effectiveDate: '2026-10-21' };

    const arabic = await readPdf(new Uint8Array(await render(arabicSnapshot({ rate }))));
    const arabicLast = (arabic.pages.at(-1) as (typeof arabic.pages)[number]).text;
    for (const words of [
      ar.disclaimerTitle,
      'تاريخ آخر تحقق من بيانات كل مشروع',
      'مارينا فيستا ريزيدنسز',
      'كريكلاين غاردنز',
      'تشرين الأول',
      'سعر صرف',
      'ل.س لكل',
    ]) {
      expect(containsWords(arabicLast, words), words).toBe(true);
    }
    for (const latin of ['17', '14', '2026', '3.6725', 'EUR', '21']) {
      expect(comparable(arabicLast), latin).toContain(latin);
    }

    const english = await readPdf(new Uint8Array(await render({ ...englishSnapshot(), rate })));
    const englishLast = (english.pages.at(-1) as (typeof english.pages)[number]).text.replace(
      /\s+/g,
      ' ',
    );
    expect(englishLast).toContain(en.disclaimerTitle);
    expect(englishLast).toContain('Marina Vista Residences 17 October 2026');
    expect(englishLast).toContain('Creekline Gardens 14 October 2026');
    expect(englishLast).toMatch(/3\.6725 SYP per EUR\s?, the rate of 21 October 2026/);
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
