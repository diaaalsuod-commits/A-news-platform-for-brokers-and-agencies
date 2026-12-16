import type { CatalogSummary } from '@reih/contracts';
import { describe, expect, it } from 'vitest';
import {
  CATALOG_TITLE_MAX,
  fitTitle,
  lastGeneratedAt,
  rowActions,
  rowStatus,
} from './catalog-library-model';

type Last = NonNullable<CatalogSummary['lastVersion']>;
const last = (status: Last['status'], generatedAt: string | null = null): Last => ({
  versionNo: 2,
  status,
  progress: status === 'ready' ? 100 : 40,
  requestedAt: '2026-12-15T10:00:00.000Z',
  generatedAt,
});

describe('catalog library rows (FR-CAT-07)', () => {
  it('FR-CAT-07 Download takes the newest version and only when it is ready', () => {
    expect(rowActions(last('ready', '2026-12-15T10:00:12.000Z')).canDownload).toBe(true);
    expect(rowActions(last('failed')).canDownload).toBe(false);
    expect(rowActions(last('generating')).canDownload).toBe(false);
    expect(rowActions(null).canDownload).toBe(false);
  });

  it('FR-CAT-07 Generate again waits while a PDF is being made; a new catalog says Generate', () => {
    expect(rowActions(last('queued')).canGenerate).toBe(false);
    expect(rowActions(last('generating')).canGenerate).toBe(false);
    expect(rowActions(last('failed'))).toMatchObject({
      canGenerate: true,
      generateLabel: 'generateAgain',
    });
    expect(rowActions(null)).toMatchObject({ canGenerate: true, generateLabel: 'generate' });
  });

  it('FR-CAT-07 the last generation date and status of each catalog', () => {
    expect(lastGeneratedAt(last('ready', '2026-12-15T10:00:12.000Z'))).toBe(
      '2026-12-15T10:00:12.000Z',
    );
    expect(lastGeneratedAt(last('failed'))).toBe('2026-12-15T10:00:00.000Z');
    expect(lastGeneratedAt(null)).toBeNull();
    expect(rowStatus(null)).toBe('draft');
    expect(rowStatus(last('failed'))).toBe('failed');
  });

  it('FR-CAT-07 the suggested title of a copy fits the API limit', () => {
    expect(fitTitle('  Marina (copy) ')).toBe('Marina (copy)');
    const long = `${'م'.repeat(CATALOG_TITLE_MAX)} (نسخة)`;
    expect([...fitTitle(long)]).toHaveLength(CATALOG_TITLE_MAX);
  });
});
