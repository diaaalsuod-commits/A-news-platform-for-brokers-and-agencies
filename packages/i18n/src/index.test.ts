import { describe, expect, it } from 'vitest';
import { defaultLocale, isLocale, localeDirection, messages } from './index.js';

function keys(value: object, prefix = ''): string[] {
  return Object.entries(value).flatMap(([key, child]) =>
    typeof child === 'object' && child !== null
      ? keys(child as object, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );
}

/** Every message with its key. */
function keyed(value: object, prefix = ''): [string, string][] {
  return Object.entries(value).flatMap(([key, child]) =>
    typeof child === 'object' && child !== null
      ? keyed(child as object, `${prefix}${key}.`)
      : [[`${prefix}${key}`, String(child)] as [string, string]],
  );
}

describe('i18n', () => {
  it('Arabic and English define the same keys', () => {
    expect(keys(messages.ar).sort()).toEqual(keys(messages.en).sort());
  });

  it('Arabic is right to left and English is left to right', () => {
    expect(localeDirection('ar')).toBe('rtl');
    expect(localeDirection('en')).toBe('ltr');
  });

  it('D-04 opens in, and falls back to, Arabic', () => {
    expect(defaultLocale).toBe('ar');
  });

  it('NFR-06 FR-LOC-03 an Arabic message keeps a mixed Latin token inside <ltr>', () => {
    // Unwrapped, the bidi algorithm reorders it on an Arabic page: "2 MB" shows as "MB 2" and
    // "https://" as "//:https". A lone Latin word (PNG, REIH) or a plain number keeps its order.
    const mixed = /\d[\d.,]*\s+[A-Za-z]|[A-Za-z]+\s+\d|#[0-9A-Fa-f]{3,}|:\/\//;
    const found = keyed(messages.ar).filter(([, text]) => {
      const outside = text
        .replace(/<ltr>[\s\S]*?<\/ltr>/g, '')
        .replace(/\{[a-zA-Z]+, (?:plural|select|selectordinal),/g, '{')
        .replace(/\{[a-zA-Z0-9_]+\}/g, '');
      return mixed.test(outside);
    });
    expect(found).toEqual([]);
  });

  it('recognises only supported locales', () => {
    expect(isLocale('ar')).toBe(true);
    expect(isLocale('fr')).toBe(false);
  });
});
