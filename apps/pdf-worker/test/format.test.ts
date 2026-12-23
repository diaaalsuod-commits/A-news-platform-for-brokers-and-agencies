import { describe, expect, it } from 'vitest';
import {
  escapeHtml,
  fill,
  formatArea,
  formatDay,
  formatDecimal,
  formatInstantDay,
  formatMoney,
  formatPercent,
} from '../src/render/format.js';

describe('catalog formats (NFR-06, BR-03, BR-04)', () => {
  it('NFR-06 numbers are grouped with Latin digits in both languages, without float math', () => {
    expect(formatDecimal('2180000.00', 'en')).toBe('2,180,000');
    expect(formatDecimal('2180000.00', 'ar')).toBe('2,180,000');
    expect(formatDecimal('593601.09', 'en')).toBe('593,601.09');
    expect(formatDecimal('12345678901234.5', 'en')).toBe('12,345,678,901,234.5');
    expect(formatDecimal('0.10', 'en')).toBe('0.1');
    expect(formatDecimal('1012', 'en', 0)).toBe('1,012');
  });

  it('BR-03 the SYP amount always comes first, the converted one beside it', () => {
    const money = { syp: '2180000.00', converted: { currency: 'EUR', amount: '593601.09' } };
    expect(formatMoney(money, 'en', 'SYP')).toBe(
      '<span class="whole">SYP 2,180,000</span> <span class="converted whole">≈ EUR 593,601.09</span>',
    );
    expect(formatMoney(money, 'ar', 'ل.س')).toBe(
      '<span class="whole"><bdi dir="ltr">2,180,000</bdi> ل.س</span> <span class="converted whole">≈ <bdi dir="ltr">EUR 593,601.09</bdi></span>',
    );
    expect(formatMoney({ syp: '5', converted: null }, 'en', 'SYP')).toBe(
      '<span class="whole">SYP 5</span>',
    );
  });

  it('BR-03 SYP is printed in whole pounds, rounded half up; the converted amount keeps decimals', () => {
    const money = { syp: '2180000.50', converted: { currency: 'EUR', amount: '15571.43' } };
    expect(formatMoney(money, 'en', 'SYP')).toBe(
      '<span class="whole">SYP 2,180,001</span> <span class="converted whole">≈ EUR 15,571.43</span>',
    );
    expect(formatMoney({ syp: '2180000.49', converted: null }, 'ar', 'ل.س')).toBe(
      '<span class="whole"><bdi dir="ltr">2,180,000</bdi> ل.س</span>',
    );
  });

  it('BR-03 a converted amount has two decimals or none, as on the screens', () => {
    const converted = (amount: string) =>
      formatMoney({ syp: '250000', converted: { currency: 'EUR', amount } }, 'en', 'SYP');
    expect(converted('1968.50')).toContain('EUR 1,968.50<');
    expect(converted('1968.00')).toContain('EUR 1,968<');
  });

  it('BR-04 areas are always in m², with decimals when needed', () => {
    expect(formatArea('94.00', 'en', 'm²')).toBe('<span class="whole">94 m²</span>');
    expect(formatArea('94.50', 'ar', 'م²')).toBe(
      '<span class="whole"><bdi dir="ltr">94.5</bdi> م²</span>',
    );
    expect(formatArea('1012.00', 'en', 'm²')).toBe('<span class="whole">1,012 m²</span>');
  });

  it('NFR-06 dates are Syria days in the catalog language, with Latin digits', () => {
    expect(formatDay('2026-10-21', 'en')).toBe('21 October 2026');
    expect(formatDay('2026-10-21', 'ar')).toBe('21 تشرين الأول 2026');
    // 21:30 UTC is already the next day in Damascus (UTC+3).
    expect(formatInstantDay('2026-10-21T21:30:00.000Z', 'en')).toBe('22 October 2026');
  });

  it('NFR-08 text is escaped; placeholders take values already safe for HTML', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
    expect(fill('Prepared for {name} <b>', { name: '<bdi>Sami</bdi>' })).toBe(
      'Prepared for <bdi>Sami</bdi> &lt;b&gt;',
    );
  });

  it('NFR-06 percentages print without trailing zeros, the same in Arabic and English', () => {
    for (const language of ['en', 'ar'] as const) {
      expect(formatPercent('60.00', language)).toBe('60%');
      expect(formatPercent('12.50', language)).toBe('12.5%');
      expect(formatPercent('33.33', language)).toBe('33.33%');
      expect(formatPercent('100', language)).toBe('100%');
      expect(formatPercent('5.0', language)).toBe('5%');
    }
  });
});
