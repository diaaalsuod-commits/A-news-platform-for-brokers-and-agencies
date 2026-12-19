import { randomUUID } from 'node:crypto';
import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

/** Generated PDFs, under FILES_DIR (the API serves them by signed link, SRS 3.2). */
export const PDF_DIRECTORY = 'catalog-pdfs';
/** Files being written; a crash leaves them here, never under a final name. */
export const TEMP_DIRECTORY = '.tmp-pdf';
/** A leftover temporary file older than this is removed when the worker starts. */
const STALE_TEMP_MS = 60 * 60 * 1000;

/**
 * A new stored key for one run of a version: catalog-pdfs/<versionId>/<runUuid>.pdf, folder/uuid.pdf
 * as the API's FileStorage names files. Each run has its own name, so two runs of one version never
 * write or remove each other's file; pdf_path says which one counts. Versions made before 2026-12-19
 * keep catalog-pdfs/<versionId>.pdf.
 */
export function newPdfKey(versionId: string): string {
  return `${PDF_DIRECTORY}/${versionId}/${randomUUID()}.pdf`;
}

export class PdfFiles {
  constructor(private readonly root: string) {}

  /**
   * Writes the PDF to a temporary file, then renames it into place, so the final name only ever
   * holds a whole file. Every call writes a file of its own and replaces none; the caller removes it
   * when the version does not take it.
   */
  async write(versionId: string, pdf: Buffer): Promise<string> {
    const key = newPdfKey(versionId);
    const temp = join(this.root, TEMP_DIRECTORY, randomUUID());
    await mkdir(join(this.root, TEMP_DIRECTORY), { recursive: true });
    await mkdir(dirname(join(this.root, key)), { recursive: true });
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
