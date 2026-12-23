import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderIn } from '../catalog/test-render';
import { ActivateScreen } from './activate';
import { LoginScreen } from './login';
import { ForgotPasswordScreen, ResetPasswordScreen } from './password-reset';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: () => undefined }) }));
vi.mock('../../navigation', () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  usePathname: () => '/login',
}));

/** The submit buttons of the HTML the server sends, before any script runs. */
const submitButtons = (html: string) =>
  [...html.matchAll(/<button\b[^>]*type="submit"[^>]*>/g)].map(([tag]) => tag);

describe('forms before the page is ready (rendered as the server does)', () => {
  it.each([
    ['login', <LoginScreen key="login" />],
    ['forgot password', <ForgotPasswordScreen key="forgot" />],
  ])('FR-ACC-02 NFR-08 %s: the submit button is disabled, busy, and says why', (_name, screen) => {
    for (const [locale, reason] of [
      ['ar', 'جارٍ التحميل…'],
      ['en', 'Loading…'],
    ] as const) {
      const html = renderIn(locale, screen);
      const [button, ...others] = submitButtons(html);
      expect(others).toEqual([]);
      expect(button).toContain(' disabled=""');
      expect(button).toContain('aria-busy="true"');
      const id = /aria-describedby="([^"]+)"/.exec(button ?? '')?.[1];
      expect(html).toContain(`<span id="${id}" hidden="">${reason}</span>`);
    }
  });

  it.each([
    ['activation', <ActivateScreen key="activate" />],
    ['reset password', <ResetPasswordScreen key="reset" />],
  ])(
    'FR-ACC-01 FR-ACC-03 %s: the server sends no form at all, its link is read first',
    (_name, screen) => {
      expect(renderIn('ar', screen)).not.toContain('<form');
    },
  );
});
