import { MARKET } from '@reih/contracts';
import { defaultLocale } from '@reih/i18n';
import { describe, expect, it } from 'vitest';
import { formatNumber } from '../../../../src/support/localization/index.js';

describe('the market module as the API uses it (Phase S, D-04)', () => {
  it('the default language of new users and catalogs is the interface default of packages/i18n', () => {
    expect(MARKET.defaultLanguage).toBe(defaultLocale);
  });

  it('NFR-06 numbers keep Latin digits in both languages', () => {
    expect(formatNumber('1234567.5', 'ar')).toBe('1,234,567.5');
    expect(formatNumber('1234567.5', 'en')).toBe('1,234,567.5');
  });
});
