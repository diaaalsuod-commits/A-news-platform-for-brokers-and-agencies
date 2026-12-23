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

  it('NFR-06 a date or a quarter is isolated in its own direction, never forced left to right', () => {
    for (const language of [messages.ar, messages.en]) {
      const all = keyed(language).filter(([key]) => !key.startsWith('catalogPdf.'));
      expect(all.filter(([, text]) => /<ltr>\{(date|quarter)\}/.test(text))).toEqual([]);
      const dated = all.filter(([, text]) => text.includes('{date}'));
      expect(dated.length).toBeGreaterThan(8);
      expect(dated.filter(([, text]) => !text.includes('<auto>{date}</auto>'))).toEqual([]);
    }
  });

  it('D-04 no message names the old market, its licenses, its ownership types or square feet', () => {
    const old =
      /\bUAE\b|emirat|dubai|dirham|communit|\bORN\b|\bBRN\b|trade licen|freehold|leasehold|ft²|square f[eo]{2}t|الإمارات|إمارة|دبي|درهم|الرخصة التجارية|تملّك حر|حق انتفاع|قدم مربع/i;
    for (const language of [messages.ar, messages.en]) {
      expect(keyed(language).filter(([, text]) => old.test(text))).toEqual([]);
    }
  });

  it('FR-DAT-08 the Arabic units list names the pound as the rest of the Arabic interface', () => {
    expect(messages.ar.content.projects.units.syp).toBe('<ltr>{price}</ltr> ل.س');
  });

  it('recognises only supported locales', () => {
    expect(isLocale('ar')).toBe(true);
    expect(isLocale('fr')).toBe(false);
  });
});
