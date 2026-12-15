import { describe, expect, it } from 'vitest';
import {
  canRetry,
  errorCodeOf,
  isRunning,
  jobIdOf,
  STUCK_AFTER_MS,
} from '../../../src/policies/catalog/version.policy.js';

const now = new Date('2026-12-15T10:00:00Z');
const ago = (ms: number) => new Date(now.getTime() - ms);

describe('catalog version policy (FR-CAT-05)', () => {
  it('FR-CAT-05 a queued or generating version is running until it is lost', () => {
    expect(isRunning({ status: 'queued', updatedAt: ago(1_000) }, now)).toBe(true);
    expect(isRunning({ status: 'generating', updatedAt: ago(STUCK_AFTER_MS) }, now)).toBe(true);
    expect(isRunning({ status: 'generating', updatedAt: ago(STUCK_AFTER_MS + 1) }, now)).toBe(
      false,
    );
    expect(isRunning({ status: 'ready', updatedAt: ago(1_000) }, now)).toBe(false);
    expect(isRunning({ status: 'failed', updatedAt: ago(1_000) }, now)).toBe(false);
  });

  it('FR-CAT-05 a failed version can be retried; a ready or running one cannot', () => {
    expect(canRetry({ status: 'failed', updatedAt: ago(0) }, now)).toBe(true);
    expect(canRetry({ status: 'ready', updatedAt: ago(STUCK_AFTER_MS * 10) }, now)).toBe(false);
    expect(canRetry({ status: 'queued', updatedAt: ago(1_000) }, now)).toBe(false);
    expect(canRetry({ status: 'generating', updatedAt: ago(1_000) }, now)).toBe(false);
  });

  it('FR-CAT-05 a version with no update for 10 minutes is lost and can be retried', () => {
    expect(canRetry({ status: 'queued', updatedAt: ago(STUCK_AFTER_MS + 1) }, now)).toBe(true);
    expect(canRetry({ status: 'generating', updatedAt: ago(STUCK_AFTER_MS + 1) }, now)).toBe(true);
  });

  it('FR-CAT-05 a stored error is shown only as one of the known codes', () => {
    expect(errorCodeOf('MAP_UNAVAILABLE')).toBe('MAP_UNAVAILABLE');
    expect(errorCodeOf('connect ECONNREFUSED 10.0.0.1:6379')).toBeNull();
    expect(errorCodeOf(null)).toBeNull();
  });

  it('FR-CAT-05 every run of a version has its own job id, without a colon', () => {
    const id = '7f0c9f7e-3a39-4f5b-9a55-0d5c2f0a8b11';
    expect(jobIdOf(id, 0)).toBe(`${id}-0`);
    expect(jobIdOf(id, 3)).not.toBe(jobIdOf(id, 0));
    expect(jobIdOf(id, 3)).not.toContain(':');
  });
});
