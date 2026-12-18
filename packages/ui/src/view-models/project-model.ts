import {
  BASE_CURRENCY,
  MARKET,
  type Money,
  type MoneyRange,
  projectUnitSortValues,
  type UnitStatus,
  unitStatusSchema,
  wholeBaseAmount,
} from '@reih/contracts';
import { z } from 'zod';
import { ApiError } from '../api/errors';
import { fromHundredths, sumHundredths } from '../utils/decimal';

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

/** MARKET.intlLocales, as the API's own formatters; the digits are Latin in both languages. */
const NUMBER_LOCALE: Record<string, string> = MARKET.intlLocales;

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

/**
 * BR-03: an amount in its currency. The base currency is shown in whole pounds (wholeBaseAmount,
 * rounded half up: "1450000.50" → "1,450,001"); a converted amount keeps its decimals.
 */
export function formatMoneyAmount(text: string, currency: string, locale: string): string {
  return formatAmount(currency === BASE_CURRENCY ? wholeBaseAmount(text) : text, locale);
}

/** A rate as the Platform Admin entered it: "3.67250000" → "3.6725". */
export function formatRate(text: string): string {
  return text.includes('.') ? text.replace(/\.?0+$/, '') : text;
}

/** A percentage of a payment plan: "10.00" → "10%", "33.33" → "33.33%". */
export const formatPercent = (text: string): string => `${formatRate(text)}%`;

/** BR-02: the milestones added up exactly, without floats: "100.00". */
export const plansTotal = (milestones: readonly { percentage: string }[]): string =>
  fromHundredths(sumHundredths(milestones.map(({ percentage }) => percentage)).total);

/** FR-PRJ-02: a handover quarter, written the same in both languages (the map's handover tag). */
export const handoverText = ({ quarter, year }: { quarter: number; year: number }): string =>
  `Q${quarter} ${year}`;

/** The two ends of a range, or one value when they are the same. */
export function rangeEnds(range: MoneyRange): Money | MoneyRange {
  return range.min.syp === range.max.syp ? range.min : range;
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
  /** The unit card open in the Units tab; null shows the groups (FR-UNT-01, FR-UNT-02). */
  unitId: string | null;
  /** On a phone: the full-screen card, not only the card at the bottom of the map. */
  full: boolean;
}

/** Never a number or an email of a sales contact: those stay in the open screen only (FR-CNT-01). */
export const openProjectSchema = z.object({
  id: z.uuid(),
  tab: z.enum(PROJECT_TABS),
  unitId: z.uuid().nullable().catch(null),
  full: z.boolean(),
});

/* ------------------------------------------------------------------ seller (FR-PRJ-07, FR-CNT-01) */

/**
 * BR-10: the refusals that asking again cannot change, for the whole agency or for this contact.
 * Null for any other failure (too many attempts, no connection), where the user can try again.
 */
export function refusalOf(error: unknown): 'agency' | 'contact' | null {
  if (!(error instanceof ApiError)) return null;
  if (error.code === 'AGENCY_SUSPENDED') return 'agency';
  if (error.code === 'CONTACT_NOT_AVAILABLE') return 'contact';
  return null;
}

/** FR-CNT-03: a WhatsApp chat with an E.164 number: "+971501234567" → wa.me/971501234567. */
export const whatsappLink = (number: string): string =>
  `https://wa.me/${number.replace(/\D/g, '')}`;

/** A sales manager's languages by name; a code the browser does not know is shown as it is. */
export function languageNames(codes: readonly string[], locale: string): string[] {
  const names = new Intl.DisplayNames([locale], { type: 'language' });
  return codes.map((code) => {
    try {
      return names.of(code) ?? code;
    } catch {
      return code;
    }
  });
}

/** Two letters instead of a logo (reference 06): "Sahil Developments" → "SD". */
export const initials = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toUpperCase();

/* ------------------------------------------------------------------ units (FR-UNT-01, FR-UNT-03) */

/** How many units a group of the Units tab lists; the full list has every unit. */
export const GROUP_UNITS = 20;
export const UNITS_PAGE_SIZE = 20;

/** The full units list as the broker left it: its filter, sort and page, and the open unit card. */
export interface UnitsListState {
  status: UnitStatus | 'all';
  sort: (typeof projectUnitSortValues)[number];
  order: 'asc' | 'desc';
  page: number;
  unitId: string | null;
}

/** It opens on the available units, from the lowest floor up (B, G, M, 1, 2 …). */
export const UNITS_LIST_START: UnitsListState = {
  status: 'available',
  sort: 'floor',
  order: 'asc',
  page: 1,
  unitId: null,
};

export const UNITS_STORAGE_KEY = 'reih.units.v1';

const savedUnitsSchema = z.object({
  projectId: z.uuid(),
  list: z.object({
    status: z.union([unitStatusSchema, z.literal('all')]),
    sort: z.enum(projectUnitSortValues),
    order: z.enum(['asc', 'desc']),
    page: z.number().int().min(1),
    unitId: z.uuid().nullable(),
  }),
});

/** What the tab kept of this project's list; another project's list, or a bad value, starts anew. */
export function parseUnitsList(text: string | null, projectId: string): UnitsListState {
  if (!text) return UNITS_LIST_START;
  try {
    const saved = savedUnitsSchema.safeParse(JSON.parse(text));
    return saved.success && saved.data.projectId === projectId ? saved.data.list : UNITS_LIST_START;
  } catch {
    return UNITS_LIST_START;
  }
}

export const serializeUnitsList = (projectId: string, list: UnitsListState): string =>
  JSON.stringify({ projectId, list });

/** The query of GET /projects/:id/units for the full list; "all" sends no status. */
export function unitsListSearch({ status, sort, order, page }: UnitsListState): string {
  const search = new URLSearchParams({ sort, order, page: String(page) });
  search.set('pageSize', String(UNITS_PAGE_SIZE));
  if (status !== 'all') search.set('status', status);
  return search.toString();
}

/** The query of one open group: the first available units of a layout, from the lowest floor up. */
export const groupSearch = (layoutId: string): string =>
  new URLSearchParams({
    status: 'available',
    layoutId,
    sort: 'floor',
    pageSize: String(GROUP_UNITS),
  }).toString();
