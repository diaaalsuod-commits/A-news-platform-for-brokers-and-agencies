import type { CatalogSummary } from '@reih/contracts';
import { isRunning } from './catalog-versions-model';

type LastVersion = CatalogSummary['lastVersion'];

/** The longest title the API accepts (packages/contracts, catalog.ts). */
export const CATALOG_TITLE_MAX = 200;

/**
 * FR-CAT-07: what a library row offers. Download takes the newest version when it is ready (owner's
 * answer 1 of P7.3; an older ready PDF stays in the builder's list). Generate waits while one runs.
 */
export function rowActions(last: LastVersion): {
  canDownload: boolean;
  canGenerate: boolean;
  generateLabel: 'generate' | 'generateAgain';
} {
  return {
    canDownload: last?.status === 'ready',
    canGenerate: !isRunning(last?.status),
    generateLabel: last ? 'generateAgain' : 'generate',
  };
}

/**
 * The "Last generated" column: when the newest PDF was made, or, for one that is still running or
 * failed, when it was asked for. Null before the first generation.
 */
export function lastGeneratedAt(last: LastVersion): string | null {
  if (!last) return null;
  return last.generatedAt ?? last.requestedAt;
}

/** The status a row shows: its newest version's, or draft before the first PDF. */
export function rowStatus(last: LastVersion): 'draft' | NonNullable<LastVersion>['status'] {
  return last?.status ?? 'draft';
}

/** A suggested title cut to the API's limit (the copy's title starts from "<title> (copy)"). */
export function fitTitle(text: string): string {
  const trimmed = text.trim();
  return [...trimmed].length > CATALOG_TITLE_MAX
    ? [...trimmed].slice(0, CATALOG_TITLE_MAX).join('').trimEnd()
    : trimmed;
}
