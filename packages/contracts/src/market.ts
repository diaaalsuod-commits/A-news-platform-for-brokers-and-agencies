/**
 * D-04, FR-LOC-04, NFR-06: the one market of v1.0. Every value that depends on the market lives here,
 * so the API, the web apps and the PDF worker read the same ones (Phase S, docs/plans/phase-s-syria.md).
 *
 * S1 moved the values here unchanged: they are still the UAE's until S6 switches them to Syria.
 */
export const MARKET = {
  /** ISO 3166-1 alpha-2 code written on every area (FR-LOC-04). */
  countryCode: 'AE',
  /** IANA time zone of the market's calendar day (NFR-06). */
  timeZone: 'Asia/Dubai',
  /** The time zone's offset from UTC, in minutes. Fixed: the zone has no daylight saving. */
  utcOffsetMinutes: 240,
  /**
   * Every point the content module stores lies inside this box, in WGS 84 degrees: the country's
   * extent (about 51.5 to 56.4 east, 22.6 to 26.1 north) with a small margin. A box is not the
   * border: it also covers strips of the neighbouring countries, so it catches gross mistakes, not
   * a point just across the border.
   */
  bounds: { west: 51.4, east: 56.6, south: 22.4, north: 26.5 },
  /** FR-MAP-01: where the map explorer opens when no view is saved. */
  startView: { lng: 55.2708, lat: 25.2048, zoom: 10 },
  /** BR-03: prices are stored in this currency, which needs no rate. */
  baseCurrency: 'AED',
  /** The language of a new user and a new catalog. */
  defaultLanguage: 'en',
  /** NFR-06: Intl locales of the two languages; digits are Latin (0-9) in both. */
  intlLocales: { ar: 'ar-AE-u-nu-latn', en: 'en-AE' },
  /** The phone number the forms show as an example of the international format (E.164). */
  phoneExample: '+971501234567',
} as const;

const OFFSET_MS = MARKET.utcOffsetMinutes * 60_000;
const DAY_MS = 24 * 60 * 60_000;

/** "+04:00" for an offset of 240 minutes. */
function offsetSuffix(minutes: number): string {
  const sign = minutes < 0 ? '-' : '+';
  const whole = Math.abs(minutes);
  const hours = String(Math.floor(whole / 60)).padStart(2, '0');
  return `${sign}${hours}:${String(whole % 60).padStart(2, '0')}`;
}

/**
 * The instant as an ISO string whose fields read as the market's wall-clock time
 * ("YYYY-MM-DDTHH:mm:ss.sssZ"; the Z is not a time zone here, only the format's).
 */
export function marketWallClock(instant: Date): string {
  return new Date(instant.getTime() + OFFSET_MS).toISOString();
}

/** NFR-06: the market's calendar day of an instant, as YYYY-MM-DD (compares correctly as text). */
export function marketDate(instant: Date): string {
  return marketWallClock(instant).slice(0, 10);
}

/** Today's calendar day in the market. */
export function marketToday(now: Date = new Date()): string {
  return marketDate(now);
}

/** The instant a calendar day of the market starts (00:00 market time). */
export function marketDayStart(day: string): Date {
  return new Date(`${day}T00:00:00${offsetSuffix(MARKET.utcOffsetMinutes)}`);
}

/** True when the day is after today in the market; today and earlier are not in the future. */
export function isFutureMarketDate(day: string, now: Date): boolean {
  return day > marketDate(now);
}

/** Whole calendar days of the market from one instant's day to another's (0 on the same day). */
export function marketDaysBetween(from: Date, to: Date): number {
  return Math.round(
    (marketDayStart(marketDate(to)).getTime() - marketDayStart(marketDate(from)).getTime()) /
      DAY_MS,
  );
}
