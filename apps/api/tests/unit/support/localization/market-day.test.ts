import { describe, expect, it } from 'vitest';
import {
  isFutureMarketDate,
  marketDate,
  marketDayStart,
  marketDaysBetween,
} from '../../../../src/support/localization/index.js';

describe('Syria calendar day', () => {
  it('NFR-06 the Syria day starts at 21:00 UTC the evening before', () => {
    expect(marketDate(new Date('2026-11-08T20:59:59Z'))).toBe('2026-11-08');
    expect(marketDate(new Date('2026-11-08T21:00:00Z'))).toBe('2026-11-09');
  });

  it('NFR-06 a day starts at 00:00 Syria time', () => {
    expect(marketDayStart('2026-11-08').toISOString()).toBe('2026-11-07T21:00:00.000Z');
  });

  it('NFR-06 a day after today in Syria is in the future; today and earlier are not', () => {
    const now = new Date('2026-11-08T21:00:00Z'); // already 9 November in Syria
    expect(isFutureMarketDate('2026-11-10', now)).toBe(true);
    expect(isFutureMarketDate('2026-11-09', now)).toBe(false);
    expect(isFutureMarketDate('2025-01-01', now)).toBe(false);
  });

  it('NFR-06 counts whole Syria days, not 24-hour periods', () => {
    // 23:59 and 00:01 Syria time on consecutive days are one day apart.
    expect(
      marketDaysBetween(new Date('2026-11-08T20:59:00Z'), new Date('2026-11-08T21:01:00Z')),
    ).toBe(1);
    // 00:01 and 23:59 Syria time on the same day are zero days apart.
    expect(
      marketDaysBetween(new Date('2026-11-07T21:01:00Z'), new Date('2026-11-08T20:59:00Z')),
    ).toBe(0);
    expect(marketDaysBetween(marketDayStart('2026-01-01'), marketDayStart('2026-03-01'))).toBe(59);
  });
});
