import {
  type CatalogGenerationError,
  catalogGenerationErrorSchema,
  type GenerationStatus,
} from '@reih/contracts';

// FR-CAT-05: the life of a catalog version. Pure: no Nest, no database.

/**
 * A queued or generating version with no update for this long is taken as lost (a job Redis lost,
 * or a worker that stopped beyond BullMQ's stalled check): it no longer blocks a new generation,
 * and it may be retried (Q7 of the Phase 7 plan).
 */
export const STUCK_AFTER_MS = 10 * 60 * 1000;

export interface VersionState {
  status: GenerationStatus;
  updatedAt: Date;
}

/** The moment before which a queued or generating version counts as lost. */
export function stuckBefore(now: Date): Date {
  return new Date(now.getTime() - STUCK_AFTER_MS);
}

/** True while a version is queued or generating and not lost. */
export function isRunning(version: VersionState, now: Date): boolean {
  return (
    (version.status === 'queued' || version.status === 'generating') &&
    version.updatedAt.getTime() >= stuckBefore(now).getTime()
  );
}

/** FR-CAT-05: a failed version may be retried, and so may a lost one. A ready one never. */
export function canRetry(version: VersionState, now: Date): boolean {
  if (version.status === 'failed') return true;
  if (version.status === 'ready') return false;
  return !isRunning(version, now);
}

/** The code stored in error_message, or null for a value that is not one (never shown as text). */
export function errorCodeOf(stored: string | null): CatalogGenerationError | null {
  const parsed = catalogGenerationErrorSchema.safeParse(stored);
  return parsed.success ? parsed.data : null;
}

/**
 * BullMQ job ids: one per run of a version, so a retry is a new job even while the failed one is
 * still kept in Redis. BullMQ refuses ':' in a custom id.
 */
export function jobIdOf(versionId: string, attempts: number): string {
  return `${versionId}-${attempts}`;
}
