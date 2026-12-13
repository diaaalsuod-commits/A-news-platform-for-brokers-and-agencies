import type { Money, MoneyRange } from '@reih/contracts';
import { z } from 'zod';

/*
 * The project card's rules as pure functions (P6.3): how amounts and quarters are written, how old a
 * signed link may be, the card's query, and what the tab keeps of an open card. No React here, so
 * every rule has a unit test.
 */

/** The six tabs of the card, in the order of reference 06 (SRS 3.1, Project panel). */
export const PROJECT_TABS = [
  'information',
  'units',
  'amenities',
  'plans',
  'documents',
  'seller',
] as const;
export type ProjectTab = (typeof PROJECT_TABS)[number];

/** ar-AE and en-AE, as the API's own formatters; the digits are Latin in both languages. */
const NUMBER_LOCALE: Record<string, string> = { ar: 'ar-AE-u-nu-latn', en: 'en-AE' };

/**
 * An amount or an area of the API, grouped by thousands: "1450000.00" → "1,450,000", "18.50" →
 * "18.50". Only ".00" is dropped: the API has already rounded, and rounding twice would show an
 * amount it never sent. Intl reads the decimal string itself, so no float touches it (BR-03).
 */
export function formatAmount(text: string, locale: string): string {
  if (!/^\d+(\.\d+)?$/.test(text)) return text;
  const digits = /\.(\d*[1-9])?0*$/.exec(text)?.[1] ? 2 : 0;
  return new Intl.NumberFormat(NUMBER_LOCALE[locale] ?? NUMBER_LOCALE.en, {
    minimumFractionDigits: digits,
    maximumFractionDigits: Math.max(digits, text.split('.')[1]?.length ?? 0),
  }).format(text as Intl.StringNumericLiteral);
}

/** A rate as the Platform Admin entered it: "3.67250000" → "3.6725". */
export function formatRate(text: string): string {
  return text.includes('.') ? text.replace(/\.?0+$/, '') : text;
}

/** FR-PRJ-02: a handover quarter, written the same in both languages (the map's handover tag). */
export const handoverText = ({ quarter, year }: { quarter: number; year: number }): string =>
  `Q${quarter} ${year}`;

/** The two ends of a range, or one value when they are the same. */
export function rangeEnds(range: MoneyRange): Money | MoneyRange {
  return range.min.aed === range.max.aed ? range.min : range;
}

/**
 * The query of GET /projects/:id and of its units: the display currency and area unit (FR-LOC-01,
 * FR-LOC-02). The numbers come back converted, so the browser computes nothing.
 */
export const displaySearch = (prefs: { currency: string; areaUnit: string }): string =>
  `currency=${encodeURIComponent(prefs.currency)}&areaUnit=${encodeURIComponent(prefs.areaUnit)}`;

/* ------------------------------------------------------------------ signed links (SRS 3.2) */

/**
 * A signed link works for at least five minutes after the API sends it. Its age is counted from when
 * the card arrived, by the browser's own clock, so a wrong clock does not matter.
 */
export const LINK_MAX_AGE_MS = 4 * 60_000;

export const linksAreOld = (arrivedAt: number, now: number): boolean =>
  now - arrivedAt >= LINK_MAX_AGE_MS || now < arrivedAt;

/* ------------------------------------------------------------------ the open card, kept for the tab */

/** The open project of the map, kept in sessionStorage beside the filters and the view. */
export interface OpenProject {
  id: string;
  tab: ProjectTab;
  /** On a phone: the full-screen card, not only the card at the bottom of the map. */
  full: boolean;
}

/** Never a number or an email of a sales contact: those stay in the open screen only (FR-CNT-01). */
export const openProjectSchema = z.object({
  id: z.uuid(),
  tab: z.enum(PROJECT_TABS),
  full: z.boolean(),
});
