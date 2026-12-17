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
