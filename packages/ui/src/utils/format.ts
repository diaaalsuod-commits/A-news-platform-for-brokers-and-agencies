import { MARKET, marketToday, marketWallClock } from '@reih/contracts';

/** Times are shown in the market's time (NFR-06): packages/contracts' MARKET.timeZone. */
export const MARKET_TIME_ZONE = MARKET.timeZone;

/** Today's calendar day in the market as YYYY-MM-DD: the latest date a new exchange rate may have. */
export { marketToday };

/**
 * A date and time in the market's time as "YYYY-MM-DD HH:mm" (24-hour), the same in both languages. A
 * localized Arabic date carries its own direction marks and comes out scrambled inside the
 * <bdi dir="ltr"> that numbers need in Arabic text, so one numeric form is used everywhere.
 */
export function formatDateTime(iso: string | null): string {
  if (!iso) return '';
  const text = marketWallClock(new Date(iso));
  return `${text.slice(0, 10)} ${text.slice(11, 16)}`;
}
