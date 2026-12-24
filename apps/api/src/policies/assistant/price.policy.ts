import { Decimal } from 'decimal.js';
import { convertToSyp } from '../../support/localization/index.js';
import type { SaidPrice } from './conversation.policy.js';

const Precise = Decimal.clone({ precision: 60 });
/** 1 new Syrian pound is 100 old ones (SRS 1.5). */
const OLD_POUNDS = 100;
/** R8: an amount this many times the highest price is probably in old pounds. */
const SUSPICIOUS = 10;
/** FR-AIA-03 */
const RAISED = '1.2';

export interface SypRange {
  min: string | null;
  max: string | null;
}

/** BR-03: the price as SYP, exactly. The rate is that of the said currency, null for SYP. */
export function toSypRange(price: SaidPrice | null, sypPerUnit: string | null): SypRange {
  const syp = (amount: number | null | undefined): string | null => {
    if (amount === null || amount === undefined) return null;
    const whole = String(amount);
    if (sypPerUnit !== null) return convertToSyp(whole, sypPerUnit);
    return price?.unit === 'OLD_POUND' ? new Precise(whole).dividedBy(OLD_POUNDS).toFixed() : whole;
  };
  return { min: syp(price?.min), max: syp(price?.max) };
}

/** R8: worth asking «هل تقصد بالليرة القديمة؟». Never for an amount whose unit or currency is certain. */
export function mayBeOldPounds(price: SaidPrice | null, highestPriceSyp: string | null): boolean {
  if (!price || price.unit !== 'UNSPECIFIED' || price.currency !== 'SYP') return false;
  if (highestPriceSyp === null) return false;
  const limit = new Precise(highestPriceSyp).times(SUSPICIOUS);
  return [price.min, price.max].some((amount) => amount !== null && limit.lessThan(amount));
}

/** FR-AIA-03: the maximum price raised by 20%, or null when there is none. */
export function raisedRange({ min, max }: SypRange): SypRange | null {
  return max === null ? null : { min, max: new Precise(max).times(RAISED).toFixed() };
}

/**
 * The SYP range as the map's price filter takes it, in the display currency with 2 decimals: the maximum
 * rounded up and the minimum down, so no unit of the answer is missing on the map.
 */
export function toDisplayRange({ min, max }: SypRange, sypPerUnit: string | null): SypRange {
  const shown = (syp: string | null, rounding: Decimal.Rounding) => {
    if (syp === null) return null;
    const amount =
      sypPerUnit === null ? new Precise(syp) : new Precise(syp).dividedBy(new Precise(sypPerUnit));
    return amount.toDecimalPlaces(2, rounding).toFixed();
  };
  return { min: shown(min, Decimal.ROUND_DOWN), max: shown(max, Decimal.ROUND_UP) };
}
