import { describe, expect, it } from 'vitest';
import {
  isFutureMarketDate,
  MARKET,
  marketDate,
  marketDayStart,
  marketToday,
  marketWallClock,
  wholeBaseAmount,
} from './market.js';

describe('the market module (Phase S, D-04)', () => {
  it('S1 keeps the UAE values until S6 switches them; S2c makes SYP the base currency', () => {
    expect(MARKET).toEqual({
      countryCode: 'AE',
      timeZone: 'Asia/Dubai',
      utcOffsetMinutes: 240,
      bounds: { west: 51.4, east: 56.6, south: 22.4, north: 26.5 },
      startView: { lng: 55.2708, lat: 25.2048, zoom: 10 },
      baseCurrency: 'SYP',
      defaultLanguage: 'en',
      intlLocales: { ar: 'ar-AE-u-nu-latn', en: 'en-AE' },
      phoneExample: '+971501234567',
    });
  });

  it.each([
    '2022-07-15T12:00:00Z',
    '2022-12-15T12:00:00Z',
    '2026-01-15T12:00:00Z',
    '2026-07-15T12:00:00Z',
  ])('NFR-06 the fixed offset matches Intl for MARKET.timeZone on %s', (iso) => {
    const instant = new Date(iso);
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: MARKET.timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(instant);
    const part = (type: string) => parts.find((p) => p.type === type)?.value;
    const intl = `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`;
    expect(marketWallClock(instant).slice(0, 16)).toBe(intl);
  });

  it('NFR-06 a calendar day of the market starts at 00:00 market time', () => {
    const start = marketDayStart('2026-11-09');
    expect(marketDate(start)).toBe('2026-11-09');
    expect(marketDate(new Date(start.getTime() - 1))).toBe('2026-11-08');
  });

  it('NFR-06 today is not in the future, tomorrow is', () => {
    const now = new Date('2026-11-08T12:00:00Z');
    expect(marketToday(now)).toBe(marketDate(now));
    expect(isFutureMarketDate(marketToday(now), now)).toBe(false);
    expect(isFutureMarketDate('2026-11-09', now)).toBe(true);
  });

  it('BR-03 the base currency is shown in whole pounds, rounded half up from the exact string', () => {
    expect(wholeBaseAmount('1250000.00')).toBe('1250000');
    expect(wholeBaseAmount('1250000.50')).toBe('1250001');
    expect(wholeBaseAmount('1250000.49')).toBe('1250000');
    expect(wholeBaseAmount('99.5')).toBe('100');
    expect(wholeBaseAmount('0.40')).toBe('0');
    expect(wholeBaseAmount('750000')).toBe('750000');
    // Past 2^53, where a float would lose the last digits.
    expect(wholeBaseAmount('9007199254740993.50')).toBe('9007199254740994');
    expect(wholeBaseAmount('3672500.12345678')).toBe('3672500');
    expect(wholeBaseAmount('not a price')).toBe('not a price');
  });
});
