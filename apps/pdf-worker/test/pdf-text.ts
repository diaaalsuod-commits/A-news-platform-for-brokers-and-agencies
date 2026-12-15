import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

/** One run of text as pdf.js reads it from a page: its string, direction and place. */
export interface TextItem {
  str: string;
  dir: string;
  x: number;
  y: number;
  width: number;
}

/** A line of a page: its runs left to right, and its text in reading order. */
export interface TextLine {
  y: number;
  left: number;
  right: number;
  /** True when it has a right-to-left run: its base direction is then right to left. */
  rtl: boolean;
  /** The text in reading order, compared without spaces or marks (see comparable()). */
  text: string;
}

export interface PdfPage {
  width: number;
  items: TextItem[];
  lines: TextLine[];
  /** Every line's text, top to bottom. */
  text: string;
}

/**
 * Text compared the way a reader sees it: Arabic presentation forms back to letters (NFKC), Arabic
 * marks (harakat) and every space removed.
 */
export function comparable(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[ً-ٰٟ]/g, '')
    .replace(/\s+/g, '');
}

/**
 * True when every word of the phrase is on the text as the same letters in one place. pdf.js can
 * give two neighbouring Arabic letters of a word in the wrong order (found in P7.2c: "ريزيدنزس" for
 * "ريزيدنسز", while the PDF draws the word correctly), so an Arabic word is matched by its letters,
 * not their order. A missing glyph or a wrong font has no letter, so it still fails.
 */
export function containsWords(text: string, phrase: string): boolean {
  const haystack = [...comparable(text)];
  const sorted = (letters: string[]) => [...letters].sort().join('');
  return phrase
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => {
      const letters = [...comparable(word)];
      const target = sorted(letters);
      for (let start = 0; start + letters.length <= haystack.length; start += 1) {
        if (sorted(haystack.slice(start, start + letters.length)) === target) return true;
      }
      return false;
    });
}

/**
 * The text layer of every page, for the PDF tests (FR-CAT-04, FR-CAT-06). Test-only.
 *
 * Found in P7.2c (recorded in docs/decisions.md): pdf.js 6.5 gives a Chromium PDF's Arabic as small
 * runs placed in visual order, left to right on the page, each run's own letters in logical order,
 * in presentation forms. A line is rebuilt from
 * its runs by their place, and a right-to-left line is read from right to left (rightToLeft()).
 */
export async function readPdf(bytes: Uint8Array): Promise<{ pages: PdfPage[]; fonts: string[] }> {
  const task = getDocument({ data: bytes.slice(), useSystemFonts: false });
  const document = await task.promise;
  const pages: PdfPage[] = [];
  for (let number = 1; number <= document.numPages; number += 1) {
    const page = await document.getPage(number);
    const [, , width] = page.view as [number, number, number, number];
    const content = await page.getTextContent();
    const items: TextItem[] = [];
    for (const item of content.items) {
      if (!('str' in item) || item.str === '') continue;
      items.push({
        str: item.str,
        dir: item.dir,
        x: item.transform[4] as number,
        y: item.transform[5] as number,
        width: item.width,
      });
    }
    const lines = linesOf(items);
    pages.push({ width, items, lines, text: lines.map((line) => line.text).join('\n') });
  }
  await task.destroy();
  return { pages, fonts: embeddedFonts(bytes) };
}

function linesOf(items: TextItem[]): TextLine[] {
  const rows: TextItem[][] = [];
  for (const item of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.find((candidate) => Math.abs((candidate[0] as TextItem).y - item.y) < 2);
    if (row) row.push(item);
    else rows.push([item]);
  }
  return rows.map((row) => {
    const runs = row.sort((a, b) => a.x - b.x);
    const rtl = runs.some((run) => run.dir === 'rtl');
    return {
      y: (runs[0] as TextItem).y,
      left: (runs[0] as TextItem).x,
      right: Math.max(...runs.map((run) => run.x + run.width)),
      rtl,
      text: rtl ? rightToLeft(runs) : runs.map((run) => run.str).join(''),
    };
  });
}

const isSpace = (run: TextItem) => run.str.trim() === '';
const isLatin = (run: TextItem | undefined) =>
  run !== undefined && run.dir === 'ltr' && !isSpace(run);

/**
 * A right-to-left line in reading order: its runs from right to left, and each stretch of Latin
 * runs (digits, codes, emails) kept left to right.
 */
function rightToLeft(runs: TextItem[]): string {
  const parts: string[] = [];
  for (let end = runs.length - 1; end >= 0;) {
    const run = runs[end] as TextItem;
    if (isLatin(run)) {
      let start = end;
      while (
        start > 0 &&
        (isLatin(runs[start - 1]) ||
          (isSpace(runs[start - 1] as TextItem) && isLatin(runs[start - 2])))
      ) {
        start -= 1;
      }
      parts.push(
        runs
          .slice(start, end + 1)
          .map((latin) => latin.str)
          .join(''),
      );
      end = start - 1;
    } else {
      // pdf.js gives the letters of one Arabic run in logical order already.
      parts.push(isSpace(run) ? ' ' : run.str);
      end -= 1;
    }
  }
  return parts.join('');
}

/** The fonts embedded in the PDF, by their PostScript names (subset prefix removed). */
function embeddedFonts(bytes: Uint8Array): string[] {
  const raw = Buffer.from(bytes).toString('latin1');
  const names = [...raw.matchAll(/\/FontName\s*\/(?:[A-Z]{6}\+)?([A-Za-z0-9_-]+)/g)].map(
    (match) => match[1] as string,
  );
  return [...new Set(names)].sort();
}
