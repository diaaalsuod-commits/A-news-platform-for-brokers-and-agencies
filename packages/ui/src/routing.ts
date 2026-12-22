import { defaultLocale, locales } from '@reih/i18n';
import { defineRouting } from 'next-intl/routing';

/** The language cookie the switch and the middleware share. */
export const LOCALE_COOKIE = 'NEXT_LOCALE';
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/**
 * Before login the language is the one in the address, then the saved choice (the cookie), then
 * defaultLocale; the proxy (./proxy) leaves the browser's language out. The cookie lasts a year, so the
 * last language survives logout and a closed browser.
 */
export const routing = defineRouting({
  locales,
  defaultLocale,
  localePrefix: 'always',
  // Not HttpOnly: rememberLocale (api/hooks.tsx) writes it in the browser, and it holds no secret.
  localeCookie: {
    name: LOCALE_COOKIE,
    maxAge: LOCALE_COOKIE_MAX_AGE,
    sameSite: 'lax',
    secure: true,
  },
});
