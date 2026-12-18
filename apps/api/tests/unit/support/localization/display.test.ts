import { describe, expect, it } from 'vitest';
import {
  area,
  type Display,
  money,
  moneyPerArea,
  moneyRange,
} from '../../../../src/support/localization/display.js';

const eur = { code: 'EUR', sypPerUnit: '3.6725' };
const inSyp: Display = { rate: null };
const inEur: Display = { rate: eur };

describe('how amounts and areas are shown', () => {
  it('BR-03 FR-LOC-01 a converted price always comes with its SYP price', () => {
    expect(money('1500000.00', inEur)).toEqual({
      syp: '1500000.00',
      converted: { currency: 'EUR', amount: '408441.12' },
    });
    expect(money('1500000.00', inSyp)).toEqual({ syp: '1500000.00', converted: null });
  });

  it('FR-PRJ-02 a range converts both ends, and no price stays no price', () => {
    expect(moneyRange({ min: '3672.50', max: '7345.00' }, inEur)).toEqual({
      min: { syp: '3672.50', converted: { currency: 'EUR', amount: '1000.00' } },
      max: { syp: '7345.00', converted: { currency: 'EUR', amount: '2000.00' } },
    });
    expect(moneyRange(null, inEur)).toBeNull();
  });

  it('FR-LOC-02 BR-04 areas are always m², with two decimals', () => {
    expect(area('100.00')).toBe('100.00');
    expect(area('85.5')).toBe('85.50');
  });

  it('FR-LOC-02 BR-04 the price per area is always per m²', () => {
    const unit = { amountSyp: '1500000.00', areaSqm: '100.00' };
    expect(moneyPerArea(unit, inSyp)).toEqual({ syp: '15000.00', converted: null });
    expect(moneyPerArea(unit, inEur)).toEqual({
      syp: '15000.00',
      converted: { currency: 'EUR', amount: '4084.41' },
    });
  });

  it('BR-03 a converted price per area is rounded once, not from the rounded SYP one', () => {
    // 100 ÷ 3 = 33.333…; at 0.01 SYP a unit the rounded 33.33 would give 3333.00.
    expect(
      moneyPerArea(
        { amountSyp: '100.00', areaSqm: '3.00' },
        { rate: { code: 'XXX', sypPerUnit: '0.01' } },
      ),
    ).toEqual({ syp: '33.33', converted: { currency: 'XXX', amount: '3333.33' } });
  });

  it('FR-PRJ-02 a service charge is per m²', () => {
    expect(moneyPerArea({ amountSyp: '161.46', areaSqm: '1' }, inSyp).syp).toBe('161.46');
  });
});
