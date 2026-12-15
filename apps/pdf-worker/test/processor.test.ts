import { UnrecoverableError } from 'bullmq';
import { describe, expect, it, vi } from 'vitest';
import { CatalogPdfProcessor, codeOf, isLastAttempt } from '../src/jobs/catalog-pdf.processor.js';
import type { PdfFiles } from '../src/storage/pdf-files.js';
import { RenderError } from '../src/render/renderer.js';
import type { VersionRepository } from '../src/database/versions.repository.js';
import { arabicSnapshot } from './fixtures.js';

const VERSION = '6b4a5c7e-7d8f-4a9b-8c0d-1e2f3a4b5c6d';

function setup(
  options: { claimed?: unknown; render?: () => Promise<Buffer>; ready?: boolean } = {},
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
      return options.ready ?? true;
    }),
    retryLater: vi.fn(async (_id: string, code: string) => void calls.push(`retryLater ${code}`)),
    fail: vi.fn(async (_id: string, code: string) => void calls.push(`fail ${code}`)),
  };
  const files = {
    write: vi.fn(async () => {
      calls.push('write');
      return `catalog-pdfs/${VERSION}.pdf`;
    }),
    remove: vi.fn(async () => void calls.push('remove')),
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

  it('FR-CAT-05 a version that moved on while it was drawn keeps no file', async () => {
    const { processor, calls } = setup({ ready: false });
    await processor.process(job());
    expect(calls.slice(-3)).toEqual(['write', 'ready', 'remove']);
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
