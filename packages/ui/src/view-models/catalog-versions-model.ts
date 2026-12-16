import type {
  CatalogGenerationError,
  CatalogSummary,
  CatalogVersion,
  GenerationStatus,
} from '@reih/contracts';

/** SRS 3.3: the builder reads the status of a running generation every 2 seconds. */
export const VERSION_POLL_MS = 2_000;

/** Queued or generating: the PDF is still being made (FR-CAT-05). */
export function isRunning(status: GenerationStatus | undefined): boolean {
  return status === 'queued' || status === 'generating';
}

/**
 * How often to read a version again: every 2 seconds while it runs, never once it is ready or
 * failed. React Query also stops when the view that reads it is gone.
 */
export function pollInterval(status: GenerationStatus | undefined): number | false {
  return isRunning(status) ? VERSION_POLL_MS : false;
}

/** The library reads its page again while one of its rows is generating. */
export function listPollInterval(items: readonly CatalogSummary[] | undefined): number | false {
  return items?.some((item) => isRunning(item.lastVersion?.status)) ? VERSION_POLL_MS : false;
}

/** The newest version (the API lists them newest first), or null before the first PDF. */
export function newestVersion(versions: readonly CatalogVersion[]): CatalogVersion | null {
  return versions[0] ?? null;
}

/**
 * Whether Generate must wait: the newest version still runs. A version that stopped answering for
 * 10 minutes no longer blocks (the API's rule, shown by canRetry), so it does not block here either.
 */
export function generationBlocked(versions: readonly CatalogVersion[]): boolean {
  const newest = newestVersion(versions);
  return newest !== null && isRunning(newest.status) && !newest.canRetry;
}

/** The newest version of the list merged with its latest poll, when the poll is about it. */
export function withPolled(
  versions: readonly CatalogVersion[],
  polled: CatalogVersion | undefined,
): CatalogVersion[] {
  if (!polled) return [...versions];
  return versions.map((version) => (version.versionNo === polled.versionNo ? polled : version));
}

/** Whether a poll shows that a running version has ended: the catalog is then read again. */
export function hasEnded(
  before: GenerationStatus | undefined,
  now: GenerationStatus | undefined,
): boolean {
  return isRunning(before) && now !== undefined && !isRunning(now);
}

/** The message key of a failure, under catalogs.versions.errors; never the code itself. */
export function failureKey(code: CatalogGenerationError | null): string {
  return code ?? 'unknown';
}

/** The tone of a status badge. */
export function statusTone(
  status: GenerationStatus | null,
): 'success' | 'warning' | 'danger' | undefined {
  if (status === 'ready') return 'success';
  if (status === 'failed') return 'danger';
  if (status === 'queued' || status === 'generating') return 'warning';
  return undefined;
}
