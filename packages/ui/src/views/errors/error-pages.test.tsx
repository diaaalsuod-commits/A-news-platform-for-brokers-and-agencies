import { messages } from '@reih/i18n';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { renderIn, textOf } from '../catalog/test-render';
import { CrashScreen, NotFoundScreen } from './error-pages';
import { LayoutCrashDocument } from './layout-crash';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: () => undefined }) }));
vi.mock('../../navigation', () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  usePathname: () => '/',
}));
vi.mock('../../font', () => ({ fontClassName: 'fonts' }));

describe('pages for an unknown address and for a crash (SRS 3.1)', () => {
  it.each(['ar', 'en'] as const)(
    'SRS 3.1 NFR-06 both say what happened and offer a way on (%s)',
    (lang) => {
      const text = messages[lang].errorPages;
      const unknown = textOf(renderIn(lang, <NotFoundScreen />));
      for (const part of [text.notFound.title, text.notFound.body, text.home]) {
        expect(unknown).toContain(part);
      }
      const crash = textOf(renderIn(lang, <CrashScreen onRetry={() => undefined} />));
      for (const part of [text.crash.title, text.crash.body, text.retry, text.home]) {
        expect(crash).toContain(part);
      }
    },
  );

  it('SRS 3.1 when the layout breaks, a document of its own says it in both languages', () => {
    const html = renderToStaticMarkup(<LayoutCrashDocument onRetry={() => undefined} />);
    expect(html).toMatch(/^<html lang="ar" dir="rtl"/);
    for (const [lang, dir] of [
      ['ar', 'rtl'],
      ['en', 'ltr'],
    ] as const) {
      const text = messages[lang].errorPages;
      expect(html).toContain(`<section lang="${lang}" dir="${dir}"`);
      for (const part of [text.crash.title, text.crash.body, text.retry]) {
        expect(textOf(html)).toContain(part);
      }
      expect(html).toContain(`<a href="/${lang}">${text.home}</a>`);
    }
  });
});
