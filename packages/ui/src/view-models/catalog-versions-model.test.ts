import type { CatalogSummary, CatalogVersion, GenerationStatus } from '@reih/contracts';
import { describe, expect, it } from 'vitest';
import {
  failureKey,
  generationBlocked,
  hasEnded,
  isRunning,
  listPollInterval,
  newestVersion,
  pollInterval,
  statusTone,
  VERSION_POLL_MS,
  withPolled,
} from './catalog-versions-model';

const version = (
  versionNo: number,
  status: GenerationStatus,
  extra: Partial<CatalogVersion> = {},
) =>
  ({
    versionNo,
    status,
    progress: status === 'ready' ? 100 : 0,
    errorCode: null,
    requestedAt: '2026-12-15T10:00:00.000Z',
    generatedAt: status === 'ready' ? '2026-12-15T10:00:12.000Z' : null,
    language: 'ar',
    rate: null,
    downloadUrl: null,
    canRetry: status === 'failed',
    ...extra,
  }) satisfies CatalogVersion;

const row = (status: GenerationStatus | null) =>
  ({
    lastVersion: status
      ? {
          versionNo: 1,
          status,
          progress: 0,
          requestedAt: '2026-12-15T10:00:00.000Z',
          generatedAt: null,
        }
      : null,
  }) as CatalogSummary;

describe('catalog generation status (FR-CAT-05, SRS 3.3)', () => {
  it('SRS 3.3 FR-CAT-05 a queued or generating version is read every 2 seconds', () => {
    expect(VERSION_POLL_MS).toBe(2_000);
    expect(pollInterval('queued')).toBe(2_000);
    expect(pollInterval('generating')).toBe(2_000);
  });

  it('FR-CAT-05 polling stops once the version is ready or failed', () => {
    expect(pollInterval('ready')).toBe(false);
    expect(pollInterval('failed')).toBe(false);
    expect(pollInterval(undefined)).toBe(false);
  });

  it('FR-CAT-07 the library is read again only while one of its rows is generating', () => {
    expect(listPollInterval([row('ready'), row(null)])).toBe(false);
    expect(listPollInterval([row('failed'), row('generating')])).toBe(2_000);
    expect(listPollInterval(undefined)).toBe(false);
  });

  it('FR-CAT-05 a running version ends when a poll sees it ready or failed', () => {
    expect(hasEnded('generating', 'ready')).toBe(true);
    expect(hasEnded('queued', 'failed')).toBe(true);
    expect(hasEnded('queued', 'generating')).toBe(false);
    expect(hasEnded('ready', 'ready')).toBe(false);
    expect(hasEnded('generating', undefined)).toBe(false);
    expect(isRunning('queued')).toBe(true);
    expect(isRunning('ready')).toBe(false);
  });

  it('FR-CAT-05 Generate waits while the newest version runs, unless it stopped answering', () => {
    expect(generationBlocked([])).toBe(false);
    expect(generationBlocked([version(2, 'generating'), version(1, 'ready')])).toBe(true);
    expect(generationBlocked([version(2, 'queued', { canRetry: true })])).toBe(false);
    expect(generationBlocked([version(2, 'failed'), version(1, 'ready')])).toBe(false);
    expect(newestVersion([version(2, 'failed'), version(1, 'ready')])?.versionNo).toBe(2);
    expect(newestVersion([])).toBeNull();
  });

  it('FR-CAT-05 the latest poll replaces its version in the list', () => {
    const merged = withPolled([version(2, 'queued'), version(1, 'ready')], version(2, 'ready'));
    expect(merged.map((item) => item.status)).toEqual(['ready', 'ready']);
    expect(withPolled([version(1, 'ready')], undefined)).toHaveLength(1);
  });

  it('FR-CAT-05 Retry: a failed version offers it and shows the message of its code, never the code', () => {
    // The e2e tests cannot make the worker fail on purpose, so Retry is covered here and in the
    // builder's component test (catalog-views.test.tsx).
    const failed = version(3, 'failed', { errorCode: 'MAP_UNAVAILABLE' });
    expect(failed.canRetry).toBe(true);
    expect(failureKey(failed.errorCode)).toBe('MAP_UNAVAILABLE');
    expect(failureKey(null)).toBe('unknown');
    expect(statusTone('failed')).toBe('danger');
    expect(statusTone('ready')).toBe('success');
    expect(statusTone('generating')).toBe('warning');
    expect(statusTone(null)).toBeUndefined();
  });
});
