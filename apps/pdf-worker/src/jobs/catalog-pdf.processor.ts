import {
  type CatalogGenerationError,
  type CatalogPdfJob,
  catalogPdfJobSchema,
  catalogPdfQueueName,
  type CatalogSnapshot,
  catalogSnapshotSchema,
} from '@reih/contracts';
import { Logger } from '@nestjs/common';
import { type Job, UnrecoverableError, Worker } from 'bullmq';
import type { VersionRepository } from '../database/versions.repository.js';
import { RenderError } from '../render/renderer.js';
import type { PdfFiles } from '../storage/pdf-files.js';

/** What draws a PDF from a snapshot (PlaywrightRenderer; a fake in tests). */
export interface PdfRenderer {
  render(
    snapshot: CatalogSnapshot,
    onProgress: (progress: number) => Promise<void>,
  ): Promise<Buffer>;
}

/** The code a failure is recorded with: a RenderError's own, else RENDER_FAILED. */
export function codeOf(error: unknown): CatalogGenerationError {
  if (error instanceof RenderError) return error.code;
  if (error instanceof UnrecoverableError && error.message === 'SNAPSHOT_INVALID') {
    return 'SNAPSHOT_INVALID';
  }
  return 'RENDER_FAILED';
}

/** True when BullMQ will not run this job again. */
export function isLastAttempt(job: Pick<Job, 'attemptsMade' | 'opts'>, error: unknown): boolean {
  return error instanceof UnrecoverableError || job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
}

/**
 * UC-03.5 in the worker: takes a "catalog-pdf" job, claims its version (generating), draws the PDF
 * from the frozen snapshot only (BR-11), stores it and sets the version ready. A failed attempt goes
 * back to queued while BullMQ has retries left (attempts 3: one run and two retries, SRS 3.2), and
 * to failed after the last one, with a code. The log names the version and the code, never any of
 * the snapshot's contents (the broker's phone and email are in it).
 */
export class CatalogPdfProcessor {
  private readonly logger = new Logger(CatalogPdfProcessor.name);

  constructor(
    private readonly versions: VersionRepository,
    private readonly renderer: PdfRenderer,
    private readonly files: PdfFiles,
  ) {}

  async process(job: Pick<Job<unknown>, 'data' | 'attemptsMade' | 'opts' | 'id'>): Promise<void> {
    const parsed = catalogPdfJobSchema.safeParse(job.data);
    if (!parsed.success) {
      this.logger.warn({ jobId: job.id }, 'catalog-pdf job without a version id');
      throw new UnrecoverableError('BAD_JOB');
    }
    const versionId = parsed.data.catalogVersionId;
    const claimed = await this.versions.claim(versionId);
    if (!claimed) {
      // Already ready or failed, or the catalog is gone: nothing to do (a stale or repeated job).
      this.logger.log({ versionId }, 'catalog-pdf job skipped: the version is not waiting');
      return;
    }
    // The file this run wrote; a run never removes any other.
    let written: string | undefined;
    try {
      const snapshot = catalogSnapshotSchema.safeParse(claimed.snapshot);
      if (!snapshot.success) throw new UnrecoverableError('SNAPSHOT_INVALID');
      await this.versions.progress(versionId, 10);
      const pdf = await this.renderer.render(snapshot.data, (progress) =>
        this.versions.progress(versionId, progress),
      );
      await this.versions.progress(versionId, 90);
      written = await this.files.write(versionId, pdf);
      if (!(await this.versions.ready(versionId, written))) {
        await this.files.remove(written);
        this.logger.warn(
          { versionId },
          "catalog-pdf version changed while it was drawn; this run's file removed",
        );
        return;
      }
      this.logger.log(
        { versionId, attempt: job.attemptsMade + 1, bytes: pdf.length },
        'catalog-pdf ready',
      );
    } catch (error) {
      if (written) await this.discard(versionId, written);
      const code = codeOf(error);
      const last = isLastAttempt(job, error);
      if (last) await this.versions.fail(versionId, code);
      else await this.versions.retryLater(versionId, code);
      this.logger.warn(
        {
          versionId,
          code,
          attempt: job.attemptsMade + 1,
          last,
          errorName: error instanceof Error ? error.name : typeof error,
        },
        'catalog-pdf attempt failed',
      );
      throw error;
    }
  }

  /**
   * Removes this run's file after a step that followed the write failed. The database may have
   * recorded the file although its answer was lost, so it is kept while the version names it, and
   * also when that cannot be read: an unused file is harmless, a ready version without one is not.
   */
  private async discard(versionId: string, key: string): Promise<void> {
    try {
      if ((await this.versions.pdfPathOf(versionId)) !== key) await this.files.remove(key);
    } catch (error) {
      this.logger.warn(
        { versionId, errorName: error instanceof Error ? error.name : 'unknown' },
        'catalog-pdf file of a failed attempt not removed',
      );
    }
  }

  /**
   * A job BullMQ gave up on without the processor's own handling (a worker that died twice on the
   * same job: "stalled"). The version is failed if it is still waiting.
   */
  async onFailed(
    job: Pick<Job<unknown>, 'data' | 'attemptsMade' | 'opts'> | undefined,
    error: Error,
  ): Promise<void> {
    if (!job) return;
    const parsed = catalogPdfJobSchema.safeParse(job.data);
    if (!parsed.success) return;
    const stalled = /stalled/i.test(error.message);
    const final =
      stalled ||
      error instanceof UnrecoverableError ||
      job.attemptsMade >= (job.opts.attempts ?? 1);
    if (final)
      await this.versions.fail(parsed.data.catalogVersionId, stalled ? 'STALLED' : codeOf(error));
  }

  /** A BullMQ worker on "catalog-pdf", one job at a time. */
  start(redisUrl: string): Worker<CatalogPdfJob> {
    const worker = new Worker<CatalogPdfJob>(catalogPdfQueueName, (job) => this.process(job), {
      connection: { url: redisUrl, maxRetriesPerRequest: null },
      concurrency: 1,
      lockDuration: 60_000,
    });
    worker.on('failed', (job, error) => {
      void this.onFailed(job, error).catch((failure: unknown) =>
        this.logger.error(
          { errorName: failure instanceof Error ? failure.name : 'unknown' },
          'could not record a failed version',
        ),
      );
    });
    // Without a listener, a lost Redis connection would be reported as unhandled.
    worker.on('error', (error) =>
      this.logger.warn({ errorName: error.name }, 'catalog-pdf worker error'),
    );
    return worker;
  }
}
