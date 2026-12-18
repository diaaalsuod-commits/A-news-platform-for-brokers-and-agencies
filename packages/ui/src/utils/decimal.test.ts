import { describe, expect, it } from 'vitest';
import {
  fromHundredths,
  groupDecimal,
  groupWhole,
  PLAN_TOTAL_HUNDREDTHS,
  sumHundredths,
  toHundredths,
} from './decimal';

describe('decimal strings in hundredths (CLAUDE.md, Data rules)', () => {
  it('BR-02 33.33 + 33.33 + 33.34 is exactly 100.00', () => {
    const { total, invalid } = sumHundredths(['33.33', '33.33', '33.34']);
    expect(invalid).toBe(false);
    expect(total).toBe(PLAN_TOTAL_HUNDREDTHS);
    expect(fromHundredths(total)).toBe('100.00');
  });

  it('0.1 + 0.2 is 0.30, not a float sum', () => {
    expect(0.1 + 0.2).not.toBe(0.3);
    expect(fromHundredths(sumHundredths(['0.1', '0.2']).total)).toBe('0.30');
  });

  it('refuses three decimals and other text', () => {
    for (const text of ['33.333', '1.', '.5', '-1', '1e2', '1,000', '', 'abc', '1234567890123']) {
      expect(toHundredths(text), text).toBeNull();
    }
    expect(sumHundredths(['50', '33.333'])).toEqual({ total: 5000, invalid: true });
  });

  it('reads whole numbers, one and two decimals, and surrounding spaces', () => {
    expect(toHundredths('10')).toBe(1000);
    expect(toHundredths('10.5')).toBe(1050);
    expect(toHundredths(' 10.05 ')).toBe(1005);
    expect(toHundredths('0')).toBe(0);
    expect(toHundredths('999999999999.99')).toBe(99_999_999_999_999);
    expect(fromHundredths(5)).toBe('0.05');
    expect(fromHundredths(-150)).toBe('-1.50');
  });

  it('groups SYP by thousands with two decimals, from the string', () => {
    expect(groupDecimal('1250000')).toBe('1,250,000.00');
    expect(groupDecimal('1250000.5')).toBe('1,250,000.50');
    expect(groupDecimal('999.99')).toBe('999.99');
    expect(groupDecimal('1000')).toBe('1,000.00');
    expect(groupDecimal('999999999999.99')).toBe('999,999,999,999.99');
    expect(groupDecimal('0.10')).toBe('0.10');
    expect(groupDecimal('n/a')).toBe('n/a');
  });

  it('BR-03 groups SYP in whole pounds, rounded half up from the string', () => {
    expect(groupWhole('1250000.00')).toBe('1,250,000');
    expect(groupWhole('1250000.50')).toBe('1,250,001');
    expect(groupWhole('1250000.49')).toBe('1,250,000');
    expect(groupWhole('3672500.12345678')).toBe('3,672,500');
    expect(groupWhole('999')).toBe('999');
    expect(groupWhole('n/a')).toBe('n/a');
  });
});
