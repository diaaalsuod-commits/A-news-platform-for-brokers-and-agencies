import { createHash } from 'node:crypto';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Reading a generated PDF in the e2e tests (moved unchanged from catalog-pdf.spec.ts in P7.3, so
// the catalog screens' specs read PDFs the same way).

/** The lines of every page of a PDF (pdf.js), Arabic presentation forms folded back (NFKC). */
export async function pdfLines(bytes: Buffer): Promise<string[]> {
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
export const arabicLetters = (text: string) =>
  [...text.normalize('NFKC')]
    .filter((letter) => /[\u0621-\u064A]/.test(letter))
    .sort()
    .join('');

export const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

/** One line of a PDF page with where it starts and ends (points from the page's left edge). */
export interface PdfLineBox {
  page: number;
  pageWidth: number;
  text: string;
  left: number;
  right: number;
}

/**
 * Every line of a PDF with its left and right edges, built from pdf.js runs that share a baseline
 * (as apps/pdf-worker/test/pdf-text.ts does), to check that an Arabic line ends at the right margin.
 */
export async function pdfLineBoxes(bytes: Buffer): Promise<PdfLineBox[]> {
  const task = getDocument({ data: new Uint8Array(bytes) });
  const document = await task.promise;
  const boxes: PdfLineBox[] = [];
  for (let number = 1; number <= document.numPages; number += 1) {
    const page = await document.getPage(number);
    const [, , pageWidth] = page.view as [number, number, number, number];
    const lines = new Map<number, { x: number; width: number; str: string }[]>();
    for (const item of (await page.getTextContent()).items) {
      if (!('str' in item) || item.str.trim() === '') continue;
      const y = Math.round(item.transform[5] as number);
      const runs = lines.get(y) ?? [];
      runs.push({ x: item.transform[4] as number, width: item.width, str: item.str });
      lines.set(y, runs);
    }
    for (const runs of lines.values()) {
      boxes.push({
        page: number,
        pageWidth,
        text: runs
          .map((run) => run.str)
          .join(' ')
          .normalize('NFKC'),
        left: Math.min(...runs.map((run) => run.x)),
        right: Math.max(...runs.map((run) => run.x + run.width)),
      });
    }
  }
  await task.destroy();
  return boxes;
}
