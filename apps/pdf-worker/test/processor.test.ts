import { UnrecoverableError } from 'bullmq';
import { describe, expect, it, vi } from 'vitest';
import { CatalogPdfProcessor, codeOf, isLastAttempt } from '../src/jobs/catalog-pdf.processor.js';
import type { PdfFiles } from '../src/storage/pdf-files.js';
import { RenderError } from '../src/render/renderer.js';
import type { VersionRepository } from '../src/database/versions.repository.js';
import { arabicSnapshot } from './fixtures.js';

const VERSION = '6b4a5c7e-7d8f-4a9b-8c0d-1e2f3a4b5c6d';
/** The file of the run under test. */
const KEY = `catalog-pdfs/${VERSION}/2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f.pdf`;

function setup(
  options: {
    claimed?: unknown;
    render?: () => Promise<Buffer>;
    ready?: boolean | Error;
    /** The file the version is recorded with; an Error when it cannot be read. */
    recorded?: string | null | Error;
  } = {},
) {
  const calls: string[] = [];
  const versions = {
    claim: vi.fn(async () => {
      calls.push('claim');
      return options.claimed === undefined
        ? { snapshot: arabicSnapshot(), attempts: 1 }
        : (options.claimed as { snapshot: unknown; attempts: number } | null);
    }),
    progress: vi.fn(
      async (_id: string, progress: number) => void calls.push(`progress ${progress}`),
    ),
    ready: vi.fn(async () => {
      calls.push('ready');
      if (options.ready instanceof Error) throw options.ready;
      return options.ready ?? true;
    }),
    pdfPathOf: vi.fn(async () => {
      if (options.recorded instanceof Error) throw options.recorded;
      return options.recorded ?? null;
    }),
    retryLater: vi.fn(async (_id: string, code: string) => void calls.push(`retryLater ${code}`)),
    fail: vi.fn(async (_id: string, code: string) => void calls.push(`fail ${code}`)),
  };
  const files = {
    write: vi.fn(async () => {
      calls.push('write');
      return KEY;
    }),
    remove: vi.fn(async (_key: string) => void calls.push('remove')),
  };
  const renderer = {
    render: vi.fn(async (_snapshot: unknown, onProgress: (n: number) => Promise<void>) => {
      await onProgress(50);
      return options.render ? options.render() : Buffer.from('%PDF-1.7');
    }),
  };
  const processor = new CatalogPdfProcessor(
    versions as unknown as VersionRepository,
    renderer,
    files as unknown as PdfFiles,
  );
  return { processor, versions, files, renderer, calls };
}

const job = (attemptsMade = 0, data: unknown = { catalogVersionId: VERSION }) => ({
  id: `${VERSION}-0`,
  data,
  attemptsMade,
  opts: { attempts: 3 },
});

describe('catalog-pdf processor (FR-CAT-05, SRS 3.2)', () => {
  it('FR-CAT-05 a job sets generating, reports progress, stores the file and sets ready', async () => {
    const { processor, calls, renderer } = setup();
    await processor.process(job());
    expect(calls).toEqual(['claim', 'progress 10', 'progress 50', 'progress 90', 'write', 'ready']);
    expect(renderer.render.mock.calls[0]?.[0]).toEqual(arabicSnapshot());
  });

  it('FR-CAT-05 a failed attempt goes back to queued while retries are left, and is retried', async () => {
    const { processor, calls } = setup({
      render: () => Promise.reject(new RenderError('MAP_UNAVAILABLE')),
    });
    await expect(processor.process(job(0))).rejects.toThrow('MAP_UNAVAILABLE');
    await expect(processor.process(job(1))).rejects.toThrow('MAP_UNAVAILABLE');
    expect(calls.filter((call) => !call.startsWith('progress'))).toEqual([
      'claim',
      'retryLater MAP_UNAVAILABLE',
      'claim',
      'retryLater MAP_UNAVAILABLE',
    ]);
  });

  it('SRS 3.2 after two retries the version is failed, with a code and never free text', async () => {
    const { processor, versions } = setup({
      render: () => Promise.reject(new Error('connect ECONNREFUSED 10.0.0.9:443 omar@example.com')),
    });
    await expect(processor.process(job(2))).rejects.toThrow();
    expect(versions.fail).toHaveBeenCalledWith(VERSION, 'RENDER_FAILED');
    expect(versions.retryLater).not.toHaveBeenCalled();
  });

  it('FR-CAT-05 a version that is not waiting is skipped: no render, no file', async () => {
    const { processor, calls, renderer } = setup({ claimed: null });
    await processor.process(job());
    expect(calls).toEqual(['claim']);
    expect(renderer.render).not.toHaveBeenCalled();
  });

  it('FR-CAT-06 an invalid snapshot fails at once, with no retry', async () => {
    const { processor, versions } = setup({
      claimed: { snapshot: { schemaVersion: 9 }, attempts: 1 },
    });
    await expect(processor.process(job(0))).rejects.toBeInstanceOf(UnrecoverableError);
    expect(versions.fail).toHaveBeenCalledWith(VERSION, 'SNAPSHOT_INVALID');
  });

  it('FR-CAT-05 a job without a version id is refused without touching any version', async () => {
    const { processor, calls } = setup();
    await expect(processor.process(job(0, { anything: 1 }))).rejects.toBeInstanceOf(
      UnrecoverableError,
    );
    expect(calls).toEqual([]);
  });

  it("FR-CAT-05 a version that moved on while it was drawn does not keep this run's file", async () => {
    const { processor, calls, files } = setup({ ready: false });
    await processor.process(job());
    expect(calls.slice(-3)).toEqual(['write', 'ready', 'remove']);
    expect(files.remove.mock.calls).toEqual([[KEY]]);
  });

  it('FR-CAT-05 a run that fails after writing its file removes that file only, and is retried', async () => {
    const other = `catalog-pdfs/${VERSION}/7d8e9f0a-1b2c-4d3e-8f4a-5b6c7d8e9f0a.pdf`;
    for (const recorded of [null, other]) {
      const { processor, calls, files } = setup({ ready: new Error('database away'), recorded });
      await expect(processor.process(job(0))).rejects.toThrow('database away');
      expect(files.remove.mock.calls).toEqual([[KEY]]);
      expect(calls.slice(-4)).toEqual(['write', 'ready', 'remove', 'retryLater RENDER_FAILED']);
    }
  });

  it('FR-CAT-06 a file the version is recorded with, or may be, is kept when the attempt fails', async () => {
    for (const recorded of [KEY, new Error('database still away')]) {
      const { processor, files } = setup({ ready: new Error('answer lost'), recorded });
      await expect(processor.process(job(0))).rejects.toThrow('answer lost');
      expect(files.remove).not.toHaveBeenCalled();
    }
  });

  it('SRS 3.2 a job BullMQ gave up on as stalled fails its version with STALLED', async () => {
    const { processor, versions } = setup();
    await processor.onFailed(job(1), new Error('job stalled more than allowable limit'));
    expect(versions.fail).toHaveBeenCalledWith(VERSION, 'STALLED');
    versions.fail.mockClear();
    await processor.onFailed(job(1), new RenderError('MAP_UNAVAILABLE'));
    expect(versions.fail).not.toHaveBeenCalled();
    await processor.onFailed(job(3), new RenderError('MAP_UNAVAILABLE'));
    expect(versions.fail).toHaveBeenCalledWith(VERSION, 'MAP_UNAVAILABLE');
  });

  it('FR-CAT-05 codes and the last attempt', () => {
    expect(codeOf(new RenderError('FILE_MISSING'))).toBe('FILE_MISSING');
    expect(codeOf(new Error('anything'))).toBe('RENDER_FAILED');
    expect(isLastAttempt(job(1), new Error())).toBe(false);
    expect(isLastAttempt(job(2), new Error())).toBe(true);
    expect(isLastAttempt(job(0), new UnrecoverableError('x'))).toBe(true);
  });
});
