import { describe, expect, it } from 'vitest';
import {
  area,
  type Display,
  money,
  moneyPerArea,
  moneyRange,
} from '../../../src/policies/projects/display.policy.js';

const usd = { code: 'USD', aedPerUnit: '3.6725' };
const aedSqm: Display = { areaUnit: 'sqm', rate: null };
const usdSqm: Display = { areaUnit: 'sqm', rate: usd };
const usdSqft: Display = { areaUnit: 'sqft', rate: usd };

describe('how amounts and areas are shown', () => {
  it('BR-03 FR-LOC-01 a converted price always comes with its AED price', () => {
    expect(money('1500000.00', usdSqm)).toEqual({
      aed: '1500000.00',
      converted: { currency: 'USD', amount: '408441.12' },
    });
    expect(money('1500000.00', aedSqm)).toEqual({ aed: '1500000.00', converted: null });
  });

  it('FR-PRJ-02 a range converts both ends, and no price stays no price', () => {
    expect(moneyRange({ min: '3672.50', max: '7345.00' }, usdSqm)).toEqual({
      min: { aed: '3672.50', converted: { currency: 'USD', amount: '1000.00' } },
      max: { aed: '7345.00', converted: { currency: 'USD', amount: '2000.00' } },
    });
    expect(moneyRange(null, usdSqm)).toBeNull();
  });

  it('FR-LOC-02 BR-04 100 m² is shown as 1076 ft², and m² keep two decimals', () => {
    expect(area('100.00', 'sqft')).toBe('1076');
    expect(area('100.00', 'sqm')).toBe('100.00');
    expect(area('85.5', 'sqm')).toBe('85.50');
    expect(area('46.45', 'sqft')).toBe('500');
  });

  it('FR-LOC-02 the price per area follows the chosen unit', () => {
    const unit = { amountAed: '1500000.00', areaSqm: '100.00' };
    expect(moneyPerArea(unit, aedSqm)).toEqual({ aed: '15000.00', converted: null });
    expect(moneyPerArea(unit, usdSqft)).toEqual({
      // 1,500,000 ÷ 1,076.39 ft², from the exact area and not from the whole ft² shown.
      aed: '1393.55',
      converted: { currency: 'USD', amount: '379.45' },
    });
  });

  it('BR-03 a converted price per area is rounded once, not from the rounded AED one', () => {
    // 100 ÷ 3 = 33.333…; at 0.01 AED a unit the rounded 33.33 would give 3333.00.
    expect(
      moneyPerArea(
        { amountAed: '100.00', areaSqm: '3.00' },
        { areaUnit: 'sqm', rate: { code: 'XXX', aedPerUnit: '0.01' } },
      ),
    ).toEqual({ aed: '33.33', converted: { currency: 'XXX', amount: '3333.33' } });
  });

  it('FR-PRJ-02 a service charge per m² is shown per ft² too', () => {
    const charge = { amountAed: '161.46', areaSqm: '1' };
    expect(moneyPerArea(charge, aedSqm).aed).toBe('161.46');
    expect(moneyPerArea(charge, { areaUnit: 'sqft', rate: null }).aed).toBe('15.00');
  });
});
