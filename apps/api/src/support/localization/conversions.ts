import { Decimal } from 'decimal.js';

// numeric(14,2) divided by numeric(18,8) needs more digits than the default 20 to stay exact.
const Precise = Decimal.clone({ precision: 40 });

/** The display amount of an SYP price (BR-03), as a decimal string with two places. */
export function convertFromSyp(amountSyp: string, sypPerUnit: string): string {
  const rate = new Precise(sypPerUnit);
  if (!rate.isPositive() || rate.isZero()) {
    throw new RangeError('sypPerUnit must be greater than zero');
  }
  return new Precise(amountSyp).dividedBy(rate).toFixed(2, Decimal.ROUND_HALF_UP);
}

/**
 * An amount typed in a display currency, in SYP (BR-03: filtering uses SYP), exactly: the product
 * of two decimals always ends, so nothing is rounded (at most 14 + 18 digits fit in 40).
 */
export function convertToSyp(amount: string, sypPerUnit: string): string {
  const rate = new Precise(sypPerUnit);
  if (!rate.isPositive() || rate.isZero()) {
    throw new RangeError('sypPerUnit must be greater than zero');
  }
  return new Precise(amount).times(rate).toFixed();
}
