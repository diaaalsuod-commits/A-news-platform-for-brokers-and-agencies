/**
 * D-04, FR-LOC-04, NFR-06: the one market of v1.0. Every value that depends on the market lives here,
 * so the API, the web apps and the PDF worker read the same ones (Phase S, docs/plans/phase-s-syria.md).
 *
 * Syria, opening on Damascus.
 */
export const MARKET = {
  /** ISO 3166-1 alpha-2 code written on every area (FR-LOC-04). */
  countryCode: 'SY',
  /** IANA time zone of the market's calendar day (NFR-06). */
  timeZone: 'Asia/Damascus',
  /**
   * The time zone's offset from UTC, in minutes. Fixed: Syria has stayed on UTC+3 all year since
   * October 2022 (market.test.ts compares it with Intl); a winter before that is one hour off.
   */
  utcOffsetMinutes: 180,
  /**
   * Every point the content module stores lies inside this box, in WGS 84 degrees: the country's
   * extent (about 35.7 to 42.4 east, 32.3 to 37.3 north) with a small margin. A box is not the
   * border: it also covers parts of the neighbouring countries, so it catches gross mistakes, not
   * a point just across the border. Its two ranges overlap (35.5 to 37.4), so it catches a swapped
   * longitude and latitude only when the swapped point falls outside. A location is picked on the
   * map (FR-DAT-04), where the operator sees the marker before saving.
   */
  bounds: { west: 35.5, east: 42.5, south: 32.2, north: 37.4 },
  /**
   * FR-MAP-01: Damascus, where the map explorer opens when no view is saved, and the map of the
   * area and project forms when no point is set. The zoom shows the city and its near suburbs.
   */
  startView: { lng: 36.2919, lat: 33.5132, zoom: 11 },
  /** BR-03: prices are stored in this currency, which needs no rate. */
  baseCurrency: 'SYP',
  /** The language of a new user and a new catalog. */
  defaultLanguage: 'ar',
  /**
   * NFR-06: Intl locales of the two languages; digits are Latin (0-9) in both. Plain ar-SY would
   * write Arabic-Indic digits, so the -u-nu-latn extension is never dropped.
   */
  intlLocales: { ar: 'ar-SY-u-nu-latn', en: 'en-GB' },
  /**
   * The phone number the forms show as an example of the international format (E.164). It is
   * nobody's: Syria's numbering plan does not use 097 (ITU communication of 17 June 2026).
   */
  phoneExample: '+963970000000',
} as const;

/**
 * BR-03 (owner decision of 2026-12-18): an amount of the base currency as the screens and the PDF
 * show it, in whole pounds. The decimal string is rounded half up to a whole number as text, so no
 * float math touches it ("1250000.50" -> "1250001", "99.49" -> "99"). Storage, sorting and
 * filtering keep the exact value; converted currencies keep their 2 decimals. A string that is not
 * a decimal is returned as it is.
 */
export function wholeBaseAmount(text: string): string {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text.trim());
  if (!match) return text;
  const [, sign = '', whole = '0', fraction = ''] = match;
  const rounded = BigInt(whole) + (fraction.charAt(0) >= '5' ? 1n : 0n);
  return rounded === 0n ? '0' : `${sign}${rounded}`;
}

const OFFSET_MS = MARKET.utcOffsetMinutes * 60_000;
const DAY_MS = 24 * 60 * 60_000;

/** "+03:00" for an offset of 180 minutes. */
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
