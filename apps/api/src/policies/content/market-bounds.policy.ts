import { MARKET } from '@reih/contracts';

/**
 * FR-LOC-04: the market is the only one, so every point the content module stores lies inside this
 * box: an area's center now, a project's location in FR-DAT-05.
 *
 * The box is packages/contracts' MARKET.bounds, in WGS 84 degrees. A box is not the border: it catches
 * gross mistakes, not a point just across the border. A longitude and latitude entered the wrong way
 * round are refused only when the swapped point falls outside the box (docs/decisions.md, S6).
 */
export const MARKET_BOUNDS = MARKET.bounds;

export interface LngLat {
  lng: number;
  lat: number;
}

/** True when the point lies inside the market's bounding box. */
export function isInsideMarket({ lng, lat }: LngLat): boolean {
  return (
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lng >= MARKET_BOUNDS.west &&
    lng <= MARKET_BOUNDS.east &&
    lat >= MARKET_BOUNDS.south &&
    lat <= MARKET_BOUNDS.north
  );
}
