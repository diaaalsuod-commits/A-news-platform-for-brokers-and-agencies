import { randomUUID } from 'node:crypto';
import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Generated PDFs, under FILES_DIR (the API serves them by signed link, SRS 3.2). */
export const PDF_DIRECTORY = 'catalog-pdfs';
/** Files being written; a crash leaves them here, never under a final name. */
export const TEMP_DIRECTORY = '.tmp-pdf';
/** A leftover temporary file older than this is removed when the worker starts. */
const STALE_TEMP_MS = 60 * 60 * 1000;

/** The stored key of a version's PDF: folder/uuid.pdf, as the API's FileStorage names files. */
export function pdfKeyOf(versionId: string): string {
  return `${PDF_DIRECTORY}/${versionId}.pdf`;
}

export class PdfFiles {
  constructor(private readonly root: string) {}

  /**
   * Writes the PDF to a temporary file, then renames it into place, so the final name only ever
   * holds a whole file. A retry of the same version replaces its earlier file.
   */
  async write(versionId: string, pdf: Buffer): Promise<string> {
    const key = pdfKeyOf(versionId);
    const temp = join(this.root, TEMP_DIRECTORY, randomUUID());
    await mkdir(join(this.root, TEMP_DIRECTORY), { recursive: true });
    await mkdir(join(this.root, PDF_DIRECTORY), { recursive: true });
    try {
      await writeFile(temp, pdf);
      await rename(temp, join(this.root, key));
    } catch (error) {
      await rm(temp, { force: true });
      throw error;
    }
    return key;
  }

  async remove(key: string): Promise<void> {
    await rm(join(this.root, key), { force: true });
  }

  /** Temporary files a stopped worker left behind. */
  async sweepTemp(now = Date.now()): Promise<number> {
    const folder = join(this.root, TEMP_DIRECTORY);
    let removed = 0;
    let names: string[];
    try {
      names = await readdir(folder);
    } catch {
      return 0;
    }
    for (const name of names) {
      const path = join(folder, name);
      const info = await stat(path).catch(() => null);
      if (info && now - info.mtimeMs > STALE_TEMP_MS) {
        await rm(path, { force: true });
        removed += 1;
      }
    }
    return removed;
  }
}
