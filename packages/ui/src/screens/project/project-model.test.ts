import { describe, expect, it } from 'vitest';
import {
  displaySearch,
  formatAmount,
  formatRate,
  handoverText,
  LINK_MAX_AGE_MS,
  linksAreOld,
  openProjectSchema,
  rangeEnds,
} from './project-model';

const money = (aed: string) => ({ aed, converted: null });

describe('amounts on the project card (FR-LOC-01, BR-03)', () => {
  it.each(['en', 'ar'])('BR-03 groups thousands with Latin digits and drops only .00 (%s)', (l) => {
    expect(formatAmount('1450000.00', l)).toBe('1,450,000');
    expect(formatAmount('394826.41', l)).toBe('394,826.41');
    expect(formatAmount('18.50', l)).toBe('18.50');
    expect(formatAmount('1076', l)).toBe('1,076');
    expect(formatAmount('0.00', l)).toBe('0');
  });

  it('BR-03 the largest stored amount keeps every digit (no float)', () => {
    expect(formatAmount('999999999999.99', 'en')).toBe('999,999,999,999.99');
    expect(formatAmount('100000000000.01', 'ar')).toBe('100,000,000,000.01');
  });

  it('a text that is not an amount is shown as it is', () => {
    expect(formatAmount('', 'en')).toBe('');
    expect(formatAmount('n/a', 'ar')).toBe('n/a');
  });

  it('FR-LOC-01 a rate shows no trailing zeros', () => {
    expect(formatRate('3.67250000')).toBe('3.6725');
    expect(formatRate('4.00000000')).toBe('4');
    expect(formatRate('10')).toBe('10');
  });

  it('FR-PRJ-02 a range whose ends are equal is one price', () => {
    expect(rangeEnds({ min: money('900000.00'), max: money('900000.00') })).toEqual(
      money('900000.00'),
    );
    const range = { min: money('1.00'), max: money('2.00') };
    expect(rangeEnds(range)).toBe(range);
  });
});

describe('the card query and its links', () => {
  it('FR-LOC-01 FR-LOC-02 asks for the display currency and the area unit', () => {
    expect(displaySearch({ currency: 'USD', areaUnit: 'sqft' })).toBe('currency=USD&areaUnit=sqft');
  });

  it('FR-PRJ-02 a handover is its quarter and year', () => {
    expect(handoverText({ quarter: 4, year: 2027 })).toBe('Q4 2027');
  });

  it('FR-PRJ-06 links are old four minutes after the card arrived, or when the clock went back', () => {
    const at = 1_000_000;
    expect(linksAreOld(at, at)).toBe(false);
    expect(linksAreOld(at, at + LINK_MAX_AGE_MS - 1)).toBe(false);
    expect(linksAreOld(at, at + LINK_MAX_AGE_MS)).toBe(true);
    expect(linksAreOld(at, at - 1)).toBe(true);
  });
});

describe('the open card kept for the tab', () => {
  it('FR-CNT-01 keeps the project, its tab and nothing else', () => {
    const open = { id: '00000000-0000-4000-8000-000000000001', tab: 'seller', full: false };
    expect(openProjectSchema.parse({ ...open, phone: '+971500000000' })).toEqual(open);
    expect(openProjectSchema.safeParse({ ...open, tab: 'history' }).success).toBe(false);
  });
});
