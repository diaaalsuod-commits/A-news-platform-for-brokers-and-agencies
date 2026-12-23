import type { CatalogVersion } from '@reih/contracts';
import { messages } from '@reih/i18n';
import { describe, expect, it, vi } from 'vitest';
import { type Generation, GenerateButton, VersionsPanel } from './catalog-versions';
import { renderIn, textOf } from './test-render';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: () => undefined, push: () => undefined }),
  usePathname: () => '/catalogs',
}));

const version = (
  versionNo: number,
  status: CatalogVersion['status'],
  extra: Partial<CatalogVersion> = {},
): CatalogVersion => ({
  versionNo,
  status,
  progress: status === 'ready' ? 100 : 0,
  errorCode: null,
  requestedAt: '2026-12-15T10:00:00.000Z',
  generatedAt: status === 'ready' ? '2026-12-15T10:01:00.000Z' : null,
  language: 'ar',
  rate: null,
  downloadUrl: null,
  canRetry: status === 'failed',
  ...extra,
});

const generation = (versions: CatalogVersion[], extra: Partial<Generation> = {}): Generation => ({
  versions,
  starting: false,
  blocked: false,
  error: null,
  announcement: null,
  busyVersion: null,
  downloadFailed: false,
  generate: async () => undefined,
  retry: async () => undefined,
  download: async () => undefined,
  ...extra,
});

/** The HTML of one version's row. */
const rowOf = (html: string, no: number) =>
  html.split('<li').find((part) => part.includes(`data-status`) && part.includes(`>${no}</bdi>`)) ??
  '';

describe('PDF versions (FR-CAT-05, FR-CAT-06, reference 10)', () => {
  const versions = [
    version(4, 'generating', { progress: 65 }),
    version(3, 'failed', { errorCode: 'MAP_UNAVAILABLE' }),
    version(2, 'queued', { canRetry: true }),
    version(1, 'ready', { language: 'en' }),
  ];

  it('FR-CAT-05 a running version shows its progress and that leaving the page is safe', () => {
    const html = renderIn('en', <VersionsPanel generation={generation(versions)} />);
    const running = rowOf(html, 4);
    expect(textOf(running)).toContain('Version 4 · Generating 65%');
    expect(running).toContain('role="progressbar" aria-label="Version 4"');
    expect(running).toContain('aria-valuenow="65"');
    expect(textOf(running)).toContain('You can leave this page; generation continues.');
    expect(running).not.toContain('Download');
    expect(running).not.toContain('Retry');
  });

  it('FR-CAT-05 a failed version says why, in words, and offers Retry', () => {
    const html = renderIn('en', <VersionsPanel generation={generation(versions)} />);
    const failed = rowOf(html, 3);
    expect(textOf(failed)).toContain('A location map could not be drawn.');
    expect(failed).not.toContain('MAP_UNAVAILABLE');
    expect(failed).toContain('aria-label="Retry version 3"');
    expect(failed).toContain('15 Dec 2026, 13:00');
  });

  it('FR-CAT-05 a version that stopped answering can be retried; it shows no progress', () => {
    const html = renderIn('en', <VersionsPanel generation={generation(versions)} />);
    const lost = rowOf(html, 2);
    expect(textOf(lost)).toContain('This generation stopped responding. You can retry it.');
    expect(lost).toContain('aria-label="Retry version 2"');
    expect(lost).not.toContain('progressbar');
  });

  it('FR-CAT-06 a ready version is downloaded and says its prices are frozen', () => {
    const html = renderIn('en', <VersionsPanel generation={generation(versions)} />);
    const ready = rowOf(html, 1);
    expect(textOf(ready)).toContain('English · 15 Dec 2026, 13:01 · prices frozen at generation');
    expect(ready).toContain('aria-label="Download version 1"');
    expect(ready).not.toContain('Retry');
  });

  it('FR-CAT-05 the newest status is read out politely; a download that failed says so', () => {
    const html = renderIn(
      'en',
      <VersionsPanel
        generation={generation(versions, {
          announcement: 'Version 4: Ready.',
          downloadFailed: true,
        })}
      />,
    );
    expect(html).toContain('<p role="status" class="reih-visually-hidden">Version 4: Ready.</p>');
    expect(html).toContain('The PDF could not be downloaded. Try again.');
  });

  it('FR-CAT-05 Generate is disabled from the first click until the API answers, and while one runs', () => {
    const idle = renderIn('en', <GenerateButton generation={generation([])} />);
    expect(idle).toBe(
      '<button type="button" class="reih-primary" aria-busy="false">Generate PDF</button>',
    );
    const starting = renderIn(
      'en',
      <GenerateButton generation={generation([], { starting: true })} />,
    );
    expect(starting).toContain('disabled=""');
    expect(textOf(starting)).toBe('Starting…');
    const blocked = renderIn(
      'en',
      <GenerateButton generation={generation([], { blocked: true })} />,
    );
    expect(blocked).toContain('disabled=""');
  });

  it('FR-CAT-05 Arabic: the version number and the percentage stay left to right', () => {
    const html = renderIn('ar', <VersionsPanel generation={generation(versions)} />);
    expect(rowOf(html, 4)).toContain('<bdi dir="ltr">65%</bdi>');
    expect(textOf(rowOf(html, 3))).toContain(messages.ar.catalogs.versions.errors.MAP_UNAVAILABLE);
    expect(textOf(html)).toContain(messages.ar.catalogs.versions.title);
  });
});
