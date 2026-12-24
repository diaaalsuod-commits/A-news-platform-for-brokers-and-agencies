import { type AssistantMap, type AssistantResponse, MARKET } from '@reih/contracts';
import { ApiError } from '../api/errors';
import { type DisplayPrefs, type ExploreFilters, type MapView, MIN_ZOOM } from './explore-model';

/*
 * The assistant's panel as pure functions (AI-4, UC-02.10): the filters and the view behind "Show on map",
 * and which limit a refused message has met. No React here, so every rule has a unit test.
 */

/** One question of the broker with its answer. */
export interface AssistantTurn {
  id: number;
  question: string;
  answer: AssistantResponse;
}

/** The map's filters for the units of an answer: they replace the ones that were set. */
export const mapFilters = (map: AssistantMap): ExploreFilters => ({
  location: map.locations,
  developerIds: map.developerId ? [map.developerId] : [],
  priceMin: map.priceMin ?? '',
  priceMax: map.priceMax ?? '',
  handoverFrom: map.handoverFrom ?? '',
  handoverTo: map.handoverTo ?? '',
  ready: false,
  stages: map.stages,
  propertyTypeIds: map.propertyTypeIds,
  layoutIds: map.layoutIds,
  sizeMin: map.sizeMin ?? '',
  sizeMax: map.sizeMax ?? '',
});

/** How many degrees must fit on the shorter side of the map. */
const SPAN = { district: 0.05, nearby: 0.14, governorate: 0.9, country: 7.5 };
/** MapLibre draws the whole world, 360 degrees, on 512 pixels at zoom 0. */
const WORLD_PX = 512;

/** Where the map goes: the map loads only what it shows, so the whole area has to be on screen. */
export function mapViewOf({ view }: AssistantMap, shorterSidePx: number): MapView {
  const { west, east, south, north } = MARKET.bounds;
  const center = view ?? { lng: (west + east) / 2, lat: (south + north) / 2 };
  const zoom = Math.log2((360 * shorterSidePx) / (WORLD_PX * SPAN[view?.area ?? 'country']));
  return { lng: center.lng, lat: center.lat, zoom: Math.max(MIN_ZOOM, Math.floor(zoom)) };
}

/**
 * BR-03: a price filter counts in the display currency. After a change of it, or without a rate for it, the
 * amounts of an older answer would mean something else, so that answer cannot be shown on the map.
 */
export const fitsMap = (map: AssistantMap, prefs: DisplayPrefs): boolean =>
  (map.priceMin === null && map.priceMax === null) || map.currency === prefs.currency;

/** FR-AIA-07: the limit of the hour says when it ends; the one of the day ends with the day. */
export function limitOf(error: unknown): { minutes: number } | 'day' | null {
  if (!(error instanceof ApiError) || error.status !== 429) return null;
  if (error.retryAfterSeconds === null) return 'day';
  return { minutes: Math.max(1, Math.ceil(error.retryAfterSeconds / 60)) };
}
