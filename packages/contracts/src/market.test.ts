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
  it('D-04 holds the values of the Syrian market', () => {
    expect(MARKET).toEqual({
      countryCode: 'SY',
      timeZone: 'Asia/Damascus',
      utcOffsetMinutes: 180,
      bounds: { west: 35.5, east: 42.5, south: 32.2, north: 37.4 },
      startView: { lng: 36.2919, lat: 33.5132, zoom: 11 },
      baseCurrency: 'SYP',
      defaultLanguage: 'ar',
      intlLocales: { ar: 'ar-SY-u-nu-latn', en: 'en-GB' },
      phoneExample: '+963970000000',
    });
  });

  it('FR-MAP-01 the map opens inside the box', () => {
    const { bounds, startView } = MARKET;
    expect(startView.lng).toBeGreaterThan(bounds.west);
    expect(startView.lng).toBeLessThan(bounds.east);
    expect(startView.lat).toBeGreaterThan(bounds.south);
    expect(startView.lat).toBeLessThan(bounds.north);
  });

  it.each([
    // Syria stopped changing its clocks in October 2022: no winter time that year or since.
    '2022-11-15T12:00:00Z',
    '2024-02-29T21:30:00Z',
    '2026-01-15T12:00:00Z',
    // Around the days the clocks used to change, late March and late October.
    '2026-03-27T00:30:00Z',
    '2026-07-15T12:00:00Z',
    '2026-10-30T00:30:00Z',
    '2026-12-31T21:00:00Z',
    '2027-01-31T20:59:00Z',
    '2030-07-15T23:15:00Z',
  ])('NFR-06 the fixed offset matches Intl for Asia/Damascus on %s', (iso) => {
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
