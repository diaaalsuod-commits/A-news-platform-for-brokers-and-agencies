import type { AreaUnit, Money, MoneyRange } from '@reih/contracts';
import { Decimal } from 'decimal.js';
import { convertFromAed, sqmToSqft } from '../../../../support/localization/index.js';

// FR-LOC-01, FR-LOC-02, BR-03, BR-04: how stored AED amounts and m² are shown. Amounts are decimal
// strings; every result is computed from the stored values and rounded once, at the end.

/** The user's display choice, with the rate to convert with (null: AED only). */
export interface Display {
  areaUnit: AreaUnit;
  rate: { code: string; aedPerUnit: string } | null;
}

// A price × 100, an area and a rate of 18 digits each need more than the default 20 digits.
const Precise = Decimal.clone({ precision: 60 });

/** BR-03: the AED price, with the converted one next to it. */
export function money(aed: string, { rate }: Display): Money {
  return {
    aed,
    converted: rate ? { currency: rate.code, amount: convertFromAed(aed, rate.aedPerUnit) } : null,
  };
}

/** The ends of a price range, or null when there is no price. */
export function moneyRange(
  range: { min: string; max: string } | null,
  display: Display,
): MoneyRange | null {
  return range && { min: money(range.min, display), max: money(range.max, display) };
}

/** FR-LOC-02, BR-04: a stored area in the chosen unit: m² with two decimals, ft² whole. */
export function area(sqm: string, unit: AreaUnit): string {
  return unit === 'sqft'
    ? new Precise(sqmToSqft(sqm)).toFixed(0, Decimal.ROUND_HALF_UP)
    : new Precise(sqm).toFixed(2, Decimal.ROUND_HALF_UP);
}

/**
 * FR-LOC-02: an AED amount per m² or per ft². amountAed is for the whole of areaSqm: a unit's price
 * and its internal area, or a service charge and 1 m².
 */
export function moneyPerArea(
  { amountAed, areaSqm }: { amountAed: string; areaSqm: string },
  { areaUnit, rate }: Display,
): Money {
  const size = new Precise(areaUnit === 'sqft' ? sqmToSqft(areaSqm) : areaSqm);
  const per = (divisor: Decimal) =>
    new Precise(amountAed).dividedBy(divisor).toFixed(2, Decimal.ROUND_HALF_UP);
  return {
    aed: per(size),
    converted: rate ? { currency: rate.code, amount: per(size.times(rate.aedPerUnit)) } : null,
  };
}
