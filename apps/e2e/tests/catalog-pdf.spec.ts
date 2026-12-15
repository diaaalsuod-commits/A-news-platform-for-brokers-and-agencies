import { createHash } from 'node:crypto';
import { expect, type Page, test } from '@playwright/test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { apiGet, publishProject, unpublishProject } from './project-fixture';
import { activateAndLogIn, apiCall, createDataOperator, inviteAgencyAdmin } from './support';

interface Version {
  versionNo: number;
  status: 'queued' | 'generating' | 'ready' | 'failed';
  progress: number;
  errorCode: string | null;
  downloadUrl: string | null;
}

/** The lines of every page of a PDF (pdf.js), Arabic presentation forms folded back (NFKC). */
async function pdfLines(bytes: Buffer): Promise<string[]> {
  const task = getDocument({ data: new Uint8Array(bytes) });
  const document = await task.promise;
  const lines: string[] = [];
  for (let number = 1; number <= document.numPages; number += 1) {
    const content = await (await document.getPage(number)).getTextContent();
    let line = '';
    for (const item of content.items) {
      if (!('str' in item)) continue;
      line += item.str;
      if (item.hasEOL) {
        lines.push(line.normalize('NFKC'));
        line = '';
      }
    }
    if (line) lines.push(line.normalize('NFKC'));
  }
  await task.destroy();
  return lines;
}

/**
 * The Arabic letters of a text, sorted. pdf.js gives a Chromium PDF's Arabic in visual runs, at
 * times with a space inside a run and two letters swapped (P7.2c, apps/pdf-worker/test/pdf-text.ts),
 * so a line is compared with a phrase by its letters: a missing glyph or a wrong letter still fails.
 */
const arabicLetters = (text: string) =>
  [...text.normalize('NFKC')]
    .filter((letter) => /[\u0621-\u064A]/.test(letter))
    .sort()
    .join('');

const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

/**
 * P7.2, the API and the PDF worker on the local stack, before the screens of P7.3: a broker's
 * catalog is generated in the background and downloaded, and a price changed afterwards leaves the
 * stored PDF as it was (FR-CAT-06). The project is unpublished at the end.
 */
test.describe.serial('catalog PDF through the API and the worker', () => {
  let operator: Page;
  let broker: Page;
  let projectId = '';
  const stamp = `${Date.now()}`;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(300_000);
    ({ operator } = await createDataOperator(browser));
    broker = await activateAndLogIn(browser, inviteAgencyAdmin('en').email);
    ({ id: projectId } = await publishProject(operator, broker, {
      nameAr: `برج الكتالوج ${stamp}`,
      nameEn: `E2E Catalog Tower ${stamp}`,
      developer: { nameAr: `مطوّر الكتالوج ${stamp}`, nameEn: `E2E Catalog Developer ${stamp}` },
      community: { nameAr: `حي الكتالوج ${stamp}`, nameEn: `E2E Catalog Community ${stamp}` },
      location: { lng: 55.2708, lat: 25.2048 },
      verified: { date: '2026-12-01', source: `E2E list ${stamp}` },
      units: [
        { unitNumber: 'C-101', bedrooms: 1, internalAreaSqm: '80', priceAed: '2180000' },
        { unitNumber: 'C-102', bedrooms: 1, internalAreaSqm: '82', priceAed: '2250000' },
      ],
    }));
  });

  test.afterAll(async () => {
    if (projectId) await unpublishProject(operator, projectId);
  });

  const generated = async (catalogId: string, versionNo: number): Promise<Version> => {
    let version: Version | undefined;
    await expect
      .poll(
        async () => {
          version = await apiGet<Version>(broker, `/catalogs/${catalogId}/versions/${versionNo}`);
          return version.status;
        },
        { timeout: 120_000, intervals: [2_000], message: 'the PDF is generated' },
      )
      .toMatch(/ready|failed/);
    return version as Version;
  };
  const download = async (url: string) => {
    const response = await broker.request.get(new URL(url, broker.url()).toString());
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toBe('application/pdf');
    return Buffer.from(await response.body());
  };

  test('FR-CAT-04 FR-CAT-05 FR-CAT-06 an Arabic catalog is generated and downloaded; a later price change leaves it as it was', async () => {
    test.setTimeout(300_000);
    const units = await apiGet<{ items: { id: string; unitNumber: string }[] }>(
      broker,
      `/projects/${projectId}/units?sort=floor&order=asc`,
    );
    const created = await apiCall(broker, 'post', '/catalogs', { title: `كتالوج ${stamp}` });
    expect(created.status).toBe(201);
    const catalogId = created.body.id as string;
    expect(
      (await apiCall(broker, 'patch', `/catalogs/${catalogId}`, { language: 'ar' })).status,
    ).toBe(200);
    for (const unit of units.items) {
      const added = await apiCall(broker, 'post', `/catalogs/${catalogId}/items`, {
        projectId,
        unitId: unit.id,
      });
      expect(added.status).toBe(201);
    }

    const started = await apiCall(broker, 'post', `/catalogs/${catalogId}/generate`);
    expect(started.status).toBe(202);
    expect(started.body).toMatchObject({ versionNo: 1, status: 'queued' });
    const first = await generated(catalogId, 1);
    expect(first).toMatchObject({ status: 'ready', progress: 100, errorCode: null });
    const v1 = await download(first.downloadUrl as string);
    expect(v1.subarray(0, 5).toString()).toBe('%PDF-');
    const v1Lines = await pdfLines(v1);
    // The project's heading: its stamp and exactly the letters of its Arabic name.
    expect(
      v1Lines.some(
        (line) => line.includes(stamp) && arabicLetters(line) === arabicLetters('برج الكتالوج'),
      ),
      'the Arabic project name',
    ).toBe(true);
    expect(v1Lines.join(' ')).toContain('2,180,000');

    // The Data Operator changes a price after the generation.
    const unit = units.items.find((item) => item.unitNumber === 'C-101')!;
    const changed = await apiCall(
      operator,
      'patch',
      `/content/projects/${projectId}/units/${unit.id}`,
      {
        priceAed: '2390000',
      },
    );
    expect(changed.status).toBe(200);

    // Version 1 is the same file, byte for byte.
    const again = await apiGet<Version>(broker, `/catalogs/${catalogId}/versions/1`);
    expect(sha256(await download(again.downloadUrl as string))).toBe(sha256(v1));

    // A new generation is version 2, with the new price.
    expect((await apiCall(broker, 'post', `/catalogs/${catalogId}/generate`)).status).toBe(202);
    const second = await generated(catalogId, 2);
    expect(second.status).toBe('ready');
    const v2Text = (await pdfLines(await download(second.downloadUrl as string))).join(' ');
    expect(v2Text).toContain('2,390,000');
    expect(v2Text).not.toContain('2,180,000');
  });
});
