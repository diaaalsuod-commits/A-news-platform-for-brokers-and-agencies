import { MARKET, marketDate, marketToday, marketWallClock } from '@reih/contracts';

/** Times are shown in the market's time (NFR-06): packages/contracts' MARKET.timeZone. */
export const MARKET_TIME_ZONE = MARKET.timeZone;

/** Today's calendar day in the market as YYYY-MM-DD: the latest date a new exchange rate may have. */
export { marketToday };

/** "تشرين الثاني" and "Nov": the month in full in Arabic, short in English. */
const monthNames = {
  ar: new Intl.DateTimeFormat(MARKET.intlLocales.ar, { month: 'long', timeZone: 'UTC' }),
  en: new Intl.DateTimeFormat(MARKET.intlLocales.en, { month: 'short', timeZone: 'UTC' }),
};

/**
 * NFR-06 (owner decision of 2026-12-22): a calendar day (YYYY-MM-DD) as "9 تشرين الثاني 2026" or
 * "9 Nov 2026". It holds a word, so it is shown in an isolate of its own direction (<bdi>, the <auto> tag
 * of a message), never in <bdi dir="ltr">, which would turn the Arabic one around. It does not sort:
 * a list sorts by the date itself.
 */
export function formatDay(day: string, locale: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  const month = monthNames[locale === 'ar' ? 'ar' : 'en'].format(date);
  return `${date.getUTCDate()} ${month} ${date.getUTCFullYear()}`;
}

/** An instant in the market's time, 24-hour: "9 تشرين الثاني 2026، 00:30" or "9 Nov 2026, 00:30". */
export function formatDateTime(iso: string, locale: string): string {
  const instant = new Date(iso);
  const time = marketWallClock(instant).slice(11, 16);
  return `${formatDay(marketDate(instant), locale)}${locale === 'ar' ? '،' : ','} ${time}`;
}
