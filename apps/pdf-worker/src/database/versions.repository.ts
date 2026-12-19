import type { CatalogGenerationError } from '@reih/contracts';
import { and, eq, inArray, lt, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { catalogVersions } from './catalog-versions.table.js';

/**
 * The worker's side of catalog_versions (the catalog area's table; class_4 and the UC-03.5 sequence
 * diagram): it claims a version, reports its progress, and records the file or the failure. Each
 * change names the status it expects, so a version that moved on meanwhile is never overwritten.
 * Every change refreshes updated_at, which tells the API that the version is not lost.
 */
export class VersionRepository {
  constructor(private readonly db: NodePgDatabase) {}

  /** Queued (or generating, after a stalled run) -> generating; null when there is nothing to do. */
  async claim(versionId: string): Promise<{ snapshot: unknown; attempts: number } | null> {
    const [row] = await this.db
      .update(catalogVersions)
      .set({
        status: 'generating',
        progress: 5,
        attempts: sql`${catalogVersions.attempts} + 1`,
        errorMessage: null,
        updatedAt: sql`now()`,
      })
      .where(
        and(
          eq(catalogVersions.id, versionId),
          inArray(catalogVersions.status, ['queued', 'generating']),
        ),
      )
      .returning({ snapshot: catalogVersions.snapshot, attempts: catalogVersions.attempts });
    return row ?? null;
  }

  /** FR-CAT-05: progress only moves forward, and only while generating. */
  async progress(versionId: string, progress: number): Promise<void> {
    await this.db
      .update(catalogVersions)
      .set({ progress, updatedAt: sql`now()` })
      .where(
        and(
          eq(catalogVersions.id, versionId),
          eq(catalogVersions.status, 'generating'),
          lt(catalogVersions.progress, progress),
        ),
      );
  }

  /** Ready with its file. False when the version is no longer generating. */
  async ready(versionId: string, pdfPath: string): Promise<boolean> {
    const rows = await this.db
      .update(catalogVersions)
      .set({
        status: 'ready',
        progress: 100,
        pdfPath,
        errorMessage: null,
        generatedAt: sql`now()`,
        updatedAt: sql`now()`,
      })
      .where(and(eq(catalogVersions.id, versionId), eq(catalogVersions.status, 'generating')))
      .returning({ id: catalogVersions.id });
    return rows.length > 0;
  }

  /** The file the version is recorded with; null when it has none, or is gone. */
  async pdfPathOf(versionId: string): Promise<string | null> {
    const [row] = await this.db
      .select({ pdfPath: catalogVersions.pdfPath })
      .from(catalogVersions)
      .where(eq(catalogVersions.id, versionId));
    return row?.pdfPath ?? null;
  }

  /** An attempt failed and BullMQ will run it again: back to queued, with the code of this attempt. */
  async retryLater(versionId: string, code: CatalogGenerationError): Promise<void> {
    await this.db
      .update(catalogVersions)
      .set({ status: 'queued', progress: 0, errorMessage: code, updatedAt: sql`now()` })
      .where(and(eq(catalogVersions.id, versionId), eq(catalogVersions.status, 'generating')));
  }

  /** SRS 3.2: failed after the last attempt, with a code (never free text). */
  async fail(versionId: string, code: CatalogGenerationError): Promise<void> {
    await this.db
      .update(catalogVersions)
      .set({ status: 'failed', errorMessage: code, updatedAt: sql`now()` })
      .where(
        and(
          eq(catalogVersions.id, versionId),
          inArray(catalogVersions.status, ['queued', 'generating']),
        ),
      );
  }
}
