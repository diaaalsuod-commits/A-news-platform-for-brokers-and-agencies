import ar from './messages/ar.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };

export const locales = ['en', 'ar'] as const;
export type Locale = (typeof locales)[number];

/**
 * The interface opens in Arabic (D-04): on a first visit, whatever the browser's language, and in the
 * API's messages when the caller names neither Arabic nor English.
 */
export const defaultLocale: Locale = 'ar';

export const messages: Record<Locale, typeof en> = { ar, en };

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

export function localeDirection(locale: Locale): 'rtl' | 'ltr' {
  return locale === 'ar' ? 'rtl' : 'ltr';
}

export { arabicCount, type CountedNoun } from './arabic-number.js';
