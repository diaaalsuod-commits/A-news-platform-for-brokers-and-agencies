import type { CatalogListResponse, CatalogSummary } from '@reih/contracts';
import { messages } from '@reih/i18n';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CatalogLibrary } from './catalog-library';
import { renderIn, textOf } from './test-render';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: () => undefined, push: () => undefined }),
  usePathname: () => '/catalogs',
}));
vi.mock('../../navigation', () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: () => undefined }),
}));

const KEY = ['list', '/catalogs', { q: '' }, 1, 20];
const id = (n: number) => `3b6f3a7e-0000-4000-8000-00000000000${n}`;

function row(
  n: number,
  title: string,
  lastVersion: CatalogSummary['lastVersion'],
  clientName: string | null = null,
): CatalogSummary {
  return {
    id: id(n),
    title,
    clientName,
    projectCount: 2,
    unitCount: n === 3 ? 0 : 3,
    lastVersion,
    createdAt: '2026-12-15T08:00:00.000Z',
    updatedAt: '2026-12-15T08:00:00.000Z',
  };
}

const page: CatalogListResponse = {
  items: [
    row(
      1,
      'Marina and Creek options',
      {
        versionNo: 2,
        status: 'ready',
        progress: 100,
        requestedAt: '2026-12-15T10:09:00.000Z',
        generatedAt: '2026-12-15T10:10:00.000Z',
      },
      'Khalid Mansour',
    ),
    row(2, 'Ready units under 2M', {
      versionNo: 1,
      status: 'generating',
      progress: 40,
      requestedAt: '2026-12-15T05:02:00.000Z',
      generatedAt: null,
    }),
    row(3, 'Palm villas', null, 'Sami Rahman'),
    row(4, 'Business Bay investors', {
      versionNo: 1,
      status: 'failed',
      progress: 30,
      requestedAt: '2026-12-02T12:45:00.000Z',
      generatedAt: null,
    }),
  ],
  total: 4,
  page: 1,
  pageSize: 20,
};

/** The HTML of one table row, by its catalog's title. */
const rowOf = (html: string, title: string) =>
  html.split('<tr').find((part) => part.includes(`<bdi>${title}</bdi>`)) ?? '';

describe('Catalog library (FR-CAT-07, BR-12, reference 09)', () => {
  it('FR-CAT-07 each catalog shows its items, last generation date (Syria time) and status', () => {
    const html = renderIn('en', <CatalogLibrary />, [[KEY, page]]);
    const ready = textOf(rowOf(html, 'Marina and Creek options'));
    expect(ready).toContain('Marina and Creek options Khalid Mansour 2 projects, 3 units');
    expect(ready).toContain('15 Dec 2026, 13:10 Ready');
    expect(textOf(rowOf(html, 'Ready units under 2M'))).toContain(
      '15 Dec 2026, 08:02 Generating 40%',
    );
    expect(textOf(rowOf(html, 'Palm villas'))).toContain('2 projects Never generated Draft');
    expect(textOf(rowOf(html, 'Business Bay investors'))).toContain('2 Dec 2026, 15:45 Failed');
    expect(rowOf(html, 'Palm villas')).toContain(`href="/catalogs/${id(3)}"`);
  });

  it('FR-CAT-07 Download only for a ready PDF; Generate again waits while one is being made', () => {
    const html = renderIn('en', <CatalogLibrary />, [[KEY, page]]);
    const disabled = (title: string, label: string) => {
      const part = rowOf(html, title);
      const at = part.indexOf(`aria-label="${label}`);
      const start = part.lastIndexOf('<button', at);
      return part.slice(start, part.indexOf('>', at)).includes('disabled=""');
    };
    expect(disabled('Marina and Creek options', 'Download the PDF of Marina')).toBe(false);
    expect(disabled('Business Bay investors', 'Download the PDF of Business')).toBe(true);
    expect(disabled('Ready units under 2M', 'Generate Ready units under 2M again')).toBe(true);
    expect(disabled('Business Bay investors', 'Generate Business Bay investors again')).toBe(false);
    expect(rowOf(html, 'Palm villas')).toContain('aria-label="Generate PDF of Palm villas"');
    expect(rowOf(html, 'Palm villas')).toContain('aria-label="More actions for Palm villas"');
  });

  it('FR-CAT-07 Arabic: statuses in Arabic, dates and numbers left to right', () => {
    const html = renderIn('ar', <CatalogLibrary />, [[KEY, page]]);
    const ar = messages.ar.catalogs;
    expect(textOf(html)).toContain(ar.library.columns.lastGenerated);
    expect(rowOf(html, 'Marina and Creek options')).toContain(
      '<bdi><span class="reih-day">15 كانون الأول 2026،</span> 13:10</bdi>',
    );
    expect(textOf(rowOf(html, 'Marina and Creek options'))).toContain(ar.status.ready);
    expect(rowOf(html, 'Ready units under 2M')).toContain('<bdi dir="ltr">40%</bdi>');
    expect(textOf(rowOf(html, 'Palm villas'))).toContain(ar.library.never);
    expect(textOf(rowOf(html, 'Palm villas'))).toContain(ar.status.draft);
  });

  it('FR-CAT-07 BR-12 no catalog yet: the empty state leads to the map', () => {
    const empty = { items: [], total: 0, page: 1, pageSize: 20 };
    const html = renderIn('en', <CatalogLibrary />, [[KEY, empty]]);
    expect(textOf(html)).toContain(
      'No catalogs yet Add a project or unit from the map to start your first catalog. Go to the map',
    );
    expect(html).toContain('href="/map"');
    expect(html).not.toContain('<table');
  });
});
