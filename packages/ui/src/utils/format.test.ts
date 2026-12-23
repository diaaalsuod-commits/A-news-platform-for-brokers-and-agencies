import { describe, expect, it } from 'vitest';
import { formatDateTime, formatDay, marketToday } from './format';

describe('Syria dates', () => {
  it('NFR-06 FR-ADM-05 today is the Syria calendar day, which starts at 21:00 UTC', () => {
    expect(marketToday(new Date('2026-11-08T20:59:59Z'))).toBe('2026-11-08');
    expect(marketToday(new Date('2026-11-08T21:00:00Z'))).toBe('2026-11-09');
  });

  it('NFR-06 a time is shown in Syria time, 24-hour, with Latin digits and the month in words', () => {
    expect(formatDateTime('2026-11-08T21:30:00Z', 'ar')).toBe('9 تشرين الثاني 2026، 00:30');
    expect(formatDateTime('2026-11-08T21:30:00Z', 'en')).toBe('9 Nov 2026, 00:30');
    expect(formatDateTime('2026-12-31T21:05:00.000Z', 'en')).toBe('1 Jan 2027, 00:05');
  });

  it('NFR-06 a calendar day keeps its day in every time zone and has the Syrian month names', () => {
    const months = Array.from({ length: 12 }, (_, index) =>
      formatDay(`2027-${String(index + 1).padStart(2, '0')}-01`, 'ar'),
    );
    expect(months).toEqual([
      '1 كانون الثاني 2027',
      '1 شباط 2027',
      '1 آذار 2027',
      '1 نيسان 2027',
      '1 أيار 2027',
      '1 حزيران 2027',
      '1 تموز 2027',
      '1 آب 2027',
      '1 أيلول 2027',
      '1 تشرين الأول 2027',
      '1 تشرين الثاني 2027',
      '1 كانون الأول 2027',
    ]);
    expect(formatDay('2027-03-31', 'en')).toBe('31 Mar 2027');
  });

  it('NFR-06 the text has no direction marks: the isolate around it decides', () => {
    for (const locale of ['ar', 'en']) {
      expect(formatDateTime('2026-11-08T21:30:00Z', locale)).not.toMatch(
        /[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/,
      );
    }
  });
});
