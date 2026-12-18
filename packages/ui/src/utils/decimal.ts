/*
 * Money and percentages on screen without float math (CLAUDE.md, Data rules): a decimal string with
 * up to two decimals becomes a whole number of hundredths, which adds exactly. 0.1 + 0.2 is 0.30
 * here, never 0.30000000000000004. The API checks every value again with decimal.js.
 */

import { wholeBaseAmount } from '@reih/contracts';

/** Up to 12 digits, then up to 2 decimals: SYP numeric(14,2), and percentages numeric(5,2). */
const DECIMAL = /^(\d{1,12})(?:\.(\d{1,2}))?$/;

/** A decimal string as a whole number of hundredths ("33.3" → 3330), or null when it is not one. */
export function toHundredths(text: string): number | null {
  const match = DECIMAL.exec(text.trim());
  if (!match) return null;
  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? '').padEnd(2, '0'));
  return whole * 100 + fraction;
}

/** Hundredths as a decimal string with two decimals (10000 → "100.00"). */
export function fromHundredths(hundredths: number): string {
  const sign = hundredths < 0 ? '-' : '';
  const absolute = Math.abs(hundredths);
  const whole = Math.floor(absolute / 100);
  const fraction = String(absolute % 100).padStart(2, '0');
  return `${sign}${whole}.${fraction}`;
}

/**
 * The total of some decimal strings in hundredths. invalid is true when any value is not a decimal
 * with at most two decimals; those values count as zero, so the total still shows while typing.
 */
export function sumHundredths(values: readonly string[]): { total: number; invalid: boolean } {
  let total = 0;
  let invalid = false;
  for (const value of values) {
    const hundredths = toHundredths(value);
    if (hundredths === null) invalid = true;
    else total += hundredths;
  }
  return { total, invalid };
}

/** BR-02: a payment plan's milestones add up to exactly 100.00. */
export const PLAN_TOTAL_HUNDREDTHS = 10_000;

/**
 * A stored decimal string with its whole part grouped by thousands and two decimals
 * ("1250000.5" → "1,250,000.50"), read as text, so no float rounding. Latin digits in both
 * languages; inside Arabic text it goes in <bdi dir="ltr">. A string that is not a decimal is
 * returned as it is.
 */
export function groupDecimal(text: string): string {
  const hundredths = toHundredths(text);
  if (hundredths === null) return text;
  const [whole, fraction] = fromHundredths(hundredths).split('.') as [string, string];
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${fraction}`;
}

/**
 * BR-03: an amount of the base currency in whole pounds, grouped by thousands ("1250000.50" →
 * "1,250,001"), rounded half up from the string (wholeBaseAmount). A string that is not a decimal is
 * returned as it is.
 */
export function groupWhole(text: string): string {
  const whole = wholeBaseAmount(text);
  return /^-?\d+$/.test(whole) ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : text;
}
