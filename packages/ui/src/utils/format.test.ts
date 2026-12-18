import { describe, expect, it } from 'vitest';
import { formatDateTime, marketToday } from './format';

describe('Syria dates', () => {
  it('NFR-06 FR-ADM-05 today is the Syria calendar day, which starts at 21:00 UTC', () => {
    expect(marketToday(new Date('2026-11-08T20:59:59Z'))).toBe('2026-11-08');
    expect(marketToday(new Date('2026-11-08T21:00:00Z'))).toBe('2026-11-09');
  });

  it('NFR-06 a time is shown in Syria time, 24-hour, with Latin digits', () => {
    expect(formatDateTime('2026-11-08T21:30:00Z')).toBe('2026-11-09 00:30');
    expect(formatDateTime('2026-11-08T07:05:00.000Z')).toBe('2026-11-08 10:05');
    expect(formatDateTime(null)).toBe('');
  });
});
