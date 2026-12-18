import {
  type AreaUnit,
  MARKET,
  mapFiltersSchema,
  type ProjectStage,
  projectStageValues,
} from '@reih/contracts';
import { z } from 'zod';
import { type OpenProject, openProjectSchema } from './project-model';

/*
 * The map explorer's state as pure functions (P5.2): the filters a broker sets, what the API gets
 * for them, the chips' counts and the removable tags, and what is kept in sessionStorage. No React
 * and no MapLibre here, so every rule has a unit test.
 */

/** FR-FLT-02: a ticked governorate with the districts ticked under it (none: the whole governorate). */
export interface LocationChoice {
  governorateId: string;
  districtIds: string[];
}

/** The filters on screen. Amounts and areas are the text typed, '' when empty. */
export interface ExploreFilters {
  location: LocationChoice[];
  developerIds: string[];
  /** FR-FLT-04: in the display currency (BR-03); converted to SYP on the server. */
  priceMin: string;
  priceMax: string;
  /** FR-FLT-05: "2027Q1", or ''. */
  handoverFrom: string;
  handoverTo: string;
  ready: boolean;
  stages: ProjectStage[];
  propertyTypeIds: string[];
  layoutIds: string[];
  /** FR-FLT-07: the internal area, in the area unit (BR-04). */
  sizeMin: string;
  sizeMax: string;
}

export const EMPTY_FILTERS: ExploreFilters = {
  location: [],
  developerIds: [],
  priceMin: '',
  priceMax: '',
  handoverFrom: '',
  handoverTo: '',
  ready: false,
  stages: [],
  propertyTypeIds: [],
  layoutIds: [],
  sizeMin: '',
  sizeMax: '',
};

/** The display preferences a filter is typed in (FR-ACC-06). */
export interface DisplayPrefs {
  currency: string;
  areaUnit: AreaUnit;
}

/** The six Must filter groups (FR-FLT-02 to FR-FLT-07), in the order of the chips. */
export const FILTER_GROUPS = [
  'location',
  'developer',
  'price',
  'handover',
  'stage',
  'unit',
] as const;
export type FilterGroup = (typeof FILTER_GROUPS)[number];

/**
 * The query the API gets for the filters (GET /map/projects, /count), key by key, lists joined by
 * commas. FR-FLT-02: a governorate is sent only when none of its districts is ticked. The currency
 * goes with a price and the area unit with a size, as nothing else uses them.
 */
export function filterQuery(filters: ExploreFilters, prefs: DisplayPrefs): Record<string, string> {
  const query: Record<string, string> = {};
  const list = (key: string, values: readonly string[]) => {
    if (values.length > 0) query[key] = values.join(',');
  };
  list(
    'governorateIds',
    filters.location
      .filter((item) => item.districtIds.length === 0)
      .map((item) => item.governorateId),
  );
  list(
    'districtIds',
    filters.location.flatMap((item) => item.districtIds),
  );
  list('developerIds', filters.developerIds);
  const priceMin = filters.priceMin.trim();
  const priceMax = filters.priceMax.trim();
  if (priceMin) query.priceMin = priceMin;
  if (priceMax) query.priceMax = priceMax;
  if (priceMin || priceMax) query.currency = prefs.currency;
  if (filters.handoverFrom) query.handoverFrom = filters.handoverFrom;
  if (filters.handoverTo) query.handoverTo = filters.handoverTo;
  if (filters.ready) query.ready = 'true';
  list('stages', filters.stages);
  list('propertyTypeIds', filters.propertyTypeIds);
  list('layoutIds', filters.layoutIds);
  const sizeMin = filters.sizeMin.trim();
  const sizeMax = filters.sizeMax.trim();
  if (sizeMin) query.sizeMin = sizeMin;
  if (sizeMax) query.sizeMax = sizeMax;
  if (sizeMin || sizeMax) query.areaUnit = prefs.areaUnit;
  return query;
}

/** The query as a URL search string, keys in a fixed order so equal filters give equal keys. */
export function filterSearch(filters: ExploreFilters, prefs: DisplayPrefs): string {
  const query = filterQuery(filters, prefs);
  return Object.keys(query)
    .sort()
    .map((key) => `${key}=${encodeURIComponent(query[key]!)}`)
    .join('&');
}

/** A field of a filter that the contracts refuse, with the reason ("less_than_min", "invalid"). */
export type FilterIssues = Partial<
  Record<'priceMin' | 'priceMax' | 'handoverTo' | 'sizeMin' | 'sizeMax', string>
>;

/**
 * The filters checked with the contracts' own schema (packages/contracts explore.ts), so the screen
 * refuses what the API would: a malformed amount, a minimum above the maximum, a handover range
 * that ends before it starts.
 */
export function filterIssues(filters: ExploreFilters, prefs: DisplayPrefs): FilterIssues {
  const result = mapFiltersSchema.safeParse(filterQuery(filters, prefs));
  if (result.success) return {};
  const issues: FilterIssues = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (
      field === 'priceMin' ||
      field === 'priceMax' ||
      field === 'handoverTo' ||
      field === 'sizeMin' ||
      field === 'sizeMax'
    ) {
      issues[field] ??=
        issue.message === 'less_than_min' || issue.message === 'before_from'
          ? issue.message
          : 'invalid';
    }
  }
  return issues;
}

/** How many choices a group holds: the number on its chip ("Location · 3"). */
export function groupCount(filters: ExploreFilters, group: FilterGroup): number {
  switch (group) {
    case 'location':
      return filters.location.reduce((sum, item) => sum + Math.max(1, item.districtIds.length), 0);
    case 'developer':
      return filters.developerIds.length;
    case 'price':
      return filters.priceMin.trim() || filters.priceMax.trim() ? 1 : 0;
    case 'handover':
      return (filters.handoverFrom || filters.handoverTo ? 1 : 0) + (filters.ready ? 1 : 0);
    case 'stage':
      return filters.stages.length;
    case 'unit':
      return (
        filters.propertyTypeIds.length +
        filters.layoutIds.length +
        (filters.sizeMin.trim() || filters.sizeMax.trim() ? 1 : 0)
      );
  }
}

export function activeCount(filters: ExploreFilters): number {
  return FILTER_GROUPS.reduce((sum, group) => sum + groupCount(filters, group), 0);
}

/** The group with its choices removed. */
export function clearGroup(filters: ExploreFilters, group: FilterGroup): ExploreFilters {
  switch (group) {
    case 'location':
      return { ...filters, location: [] };
    case 'developer':
      return { ...filters, developerIds: [] };
    case 'price':
      return { ...filters, priceMin: '', priceMax: '' };
    case 'handover':
      return { ...filters, handoverFrom: '', handoverTo: '', ready: false };
    case 'stage':
      return { ...filters, stages: [] };
    case 'unit':
      return { ...filters, propertyTypeIds: [], layoutIds: [], sizeMin: '', sizeMax: '' };
  }
}

/** A removable tag under the chips (reference 05): one choice of one group. */
export type FilterTag =
  | { kind: 'governorate'; governorateId: string }
  | { kind: 'district'; governorateId: string; districtId: string }
  | { kind: 'developer'; id: string }
  | { kind: 'price' }
  | { kind: 'handover' }
  | { kind: 'ready' }
  | { kind: 'stage'; stage: ProjectStage }
  | { kind: 'propertyType'; id: string }
  | { kind: 'layout'; id: string }
  | { kind: 'size' };

/** The tags, in the order of the chips; the chip counts and the tags always agree. */
export function filterTags(filters: ExploreFilters): FilterTag[] {
  const tags: FilterTag[] = [];
  for (const item of filters.location) {
    if (item.districtIds.length === 0) {
      tags.push({ kind: 'governorate', governorateId: item.governorateId });
    }
    for (const districtId of item.districtIds) {
      tags.push({ kind: 'district', governorateId: item.governorateId, districtId });
    }
  }
  for (const id of filters.developerIds) tags.push({ kind: 'developer', id });
  if (groupCount(filters, 'price')) tags.push({ kind: 'price' });
  if (filters.handoverFrom || filters.handoverTo) tags.push({ kind: 'handover' });
  if (filters.ready) tags.push({ kind: 'ready' });
  for (const stage of filters.stages) tags.push({ kind: 'stage', stage });
  for (const id of filters.propertyTypeIds) tags.push({ kind: 'propertyType', id });
  for (const id of filters.layoutIds) tags.push({ kind: 'layout', id });
  if (filters.sizeMin.trim() || filters.sizeMax.trim()) tags.push({ kind: 'size' });
  return tags;
}

export const tagKey = (tag: FilterTag): string =>
  [
    tag.kind,
    'id' in tag ? tag.id : '',
    'governorateId' in tag ? tag.governorateId : '',
    'districtId' in tag ? tag.districtId : '',
    'stage' in tag ? tag.stage : '',
  ].join(':');

/** The filters without one tag. Removing the last district of a governorate keeps the governorate. */
export function removeTag(filters: ExploreFilters, tag: FilterTag): ExploreFilters {
  const without = (values: readonly string[], value: string) =>
    values.filter((item) => item !== value);
  switch (tag.kind) {
    case 'governorate':
      return {
        ...filters,
        location: filters.location.filter((item) => item.governorateId !== tag.governorateId),
      };
    case 'district':
      return {
        ...filters,
        location: filters.location.map((item) =>
          item.governorateId === tag.governorateId
            ? { ...item, districtIds: without(item.districtIds, tag.districtId) }
            : item,
        ),
      };
    case 'developer':
      return { ...filters, developerIds: without(filters.developerIds, tag.id) };
    case 'price':
      return { ...filters, priceMin: '', priceMax: '' };
    case 'handover':
      return { ...filters, handoverFrom: '', handoverTo: '' };
    case 'ready':
      return { ...filters, ready: false };
    case 'stage':
      return { ...filters, stages: filters.stages.filter((stage) => stage !== tag.stage) };
    case 'propertyType':
      return { ...filters, propertyTypeIds: without(filters.propertyTypeIds, tag.id) };
    case 'layout':
      return { ...filters, layoutIds: without(filters.layoutIds, tag.id) };
    case 'size':
      return { ...filters, sizeMin: '', sizeMax: '' };
  }
}

/** Ticks or unticks a value in a list, keeping the order it was ticked in. */
export function toggled<T>(values: readonly T[], value: T, on: boolean): T[] {
  const rest = values.filter((item) => item !== value);
  return on ? [...rest, value] : rest;
}

/** Ticks or unticks a governorate; unticking it drops its districts too. */
export function toggleGovernorate(
  location: readonly LocationChoice[],
  governorateId: string,
  on: boolean,
): LocationChoice[] {
  const rest = location.filter((item) => item.governorateId !== governorateId);
  return on
    ? [
        ...rest,
        {
          governorateId,
          districtIds:
            location.find((item) => item.governorateId === governorateId)?.districtIds ?? [],
        },
      ]
    : rest;
}

/** Ticks or unticks a district; ticking one ticks its governorate. */
export function toggleDistrict(
  location: readonly LocationChoice[],
  governorateId: string,
  districtId: string,
  on: boolean,
): LocationChoice[] {
  const current = location.find((item) => item.governorateId === governorateId);
  const districtIds = toggled(current?.districtIds ?? [], districtId, on);
  if (current) {
    return location.map((item) =>
      item.governorateId === governorateId ? { ...item, districtIds } : item,
    );
  }
  return on ? [...location, { governorateId, districtIds }] : [...location];
}

/* ------------------------------------------------------------------ the map view */

/** Where the map is: its centre and zoom (kept between visits in the tab, answer 9). */
export interface MapView {
  lng: number;
  lat: number;
  zoom: number;
}

/** FR-MAP-01: where the map opens when no view is saved (MARKET.startView). */
export const MARKET_START_VIEW: MapView = { ...MARKET.startView };
export const MIN_ZOOM = 4;
/** The deepest zoom; a cluster still standing there cannot be split (change G). */
export const MAX_ZOOM = 18;

const SIX_DECIMALS = 1e6;

/**
 * FR-MAP-04: the visible rectangle as "minLng,minLat,maxLng,maxLat", rounded outwards to six
 * decimals so a project on the edge stays inside, and kept inside WGS 84.
 */
export function bboxParam(bounds: {
  west: number;
  south: number;
  east: number;
  north: number;
}): string {
  const down = (value: number) => Math.floor(value * SIX_DECIMALS) / SIX_DECIMALS;
  const up = (value: number) => Math.ceil(value * SIX_DECIMALS) / SIX_DECIMALS;
  const clamp = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value));
  let west = clamp(down(bounds.west), 180);
  let east = clamp(up(bounds.east), 180);
  if (bounds.east - bounds.west >= 360 || west > east) {
    west = -180;
    east = 180;
  }
  const south = clamp(down(bounds.south), 90);
  const north = clamp(up(bounds.north), 90);
  return [west, south, east, north].join(',');
}

/* ------------------------------------------------------------------ sessionStorage (answer 9) */

/**
 * Versioned: a change of the saved shape takes a new name, so a tab never reads a state of another
 * shape. v2 (Phase S): the location is governorates and districts.
 */
export const EXPLORE_STORAGE_KEY = 'reih.explore.v2';

const id = z.uuid();
const amountText = z.string().max(20);
const savedSchema = z.object({
  filters: z.object({
    location: z.array(z.object({ governorateId: id, districtIds: z.array(id).max(200) })).max(50),
    developerIds: z.array(id).max(200),
    priceMin: amountText,
    priceMax: amountText,
    handoverFrom: z.string().max(6),
    handoverTo: z.string().max(6),
    ready: z.boolean(),
    stages: z.array(z.enum(projectStageValues)).max(3),
    propertyTypeIds: z.array(id).max(200),
    layoutIds: z.array(id).max(200),
    sizeMin: amountText,
    sizeMax: amountText,
  }),
  currency: z.string().length(3),
  areaUnit: z.enum(['sqm', 'sqft']),
  view: z
    .object({
      lng: z.number().min(-180).max(180),
      lat: z.number().min(-90).max(90),
      zoom: z.number().min(MIN_ZOOM).max(MAX_ZOOM),
    })
    .nullable(),
  // Missing in a state saved before P6.3, and dropped alone when it is not valid: the filters and
  // the view are still good.
  project: openProjectSchema.nullable().catch(null),
});

export interface ExploreState {
  filters: ExploreFilters;
  view: MapView | null;
  /** The open project card (SRS 3.1: switching language keeps the current screen). */
  project: OpenProject | null;
}

/** What is kept for the tab: the filters, the units they were typed in, the view and the open card. */
export function serializeState(state: ExploreState, prefs: DisplayPrefs): string {
  return JSON.stringify({
    filters: state.filters,
    currency: prefs.currency,
    areaUnit: prefs.areaUnit,
    view: state.view,
    project: state.project,
  });
}

/**
 * The kept state, or the start (no filter, no view) when there is none or it is not valid. The
 * filters must pass the contracts' schema too. A price typed in another currency is dropped, and a
 * size typed in the other area unit, as changing the preference clears them (answer 8).
 */
export function parseState(text: string | null, prefs: DisplayPrefs): ExploreState {
  const start: ExploreState = { filters: EMPTY_FILTERS, view: null, project: null };
  if (!text) return start;
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return start;
  }
  const parsed = savedSchema.safeParse(json);
  if (!parsed.success) return start;
  const { view, project } = parsed.data;
  let filters: ExploreFilters = parsed.data.filters;
  if (parsed.data.currency !== prefs.currency) filters = clearPrice(filters);
  if (parsed.data.areaUnit !== prefs.areaUnit) filters = clearSize(filters);
  if (Object.keys(filterIssues(filters, prefs)).length > 0) {
    return { filters: EMPTY_FILTERS, view, project };
  }
  return { filters, view, project };
}

export const clearPrice = (filters: ExploreFilters): ExploreFilters => ({
  ...filters,
  priceMin: '',
  priceMax: '',
});
export const clearSize = (filters: ExploreFilters): ExploreFilters => ({
  ...filters,
  sizeMin: '',
  sizeMax: '',
});

/* ------------------------------------------------------------------ prices on the pins (answer 2) */

/** SYP amounts in hundredths, as BigInt. */
const SYP_THOUSAND = 100_000n;
const SYP_MILLION = 100_000_000n;
const SYP_BILLION = 100_000_000_000n;

/** value / step, rounded half up, in whole numbers. */
const roundedDiv = (value: bigint, step: bigint) => (value + step / 2n) / step;
const twoDecimals = (hundredths: bigint) =>
  `${hundredths / 100n}.${String(hundredths % 100n).padStart(2, '0')}`;

/**
 * An SYP price for a pin ("1450000.00" → "1.45M", "850000" → "850K", "1100000" → "1.10M"): the
 * decimal string is read as whole hundredths with BigInt, so no float math touches the amount
 * (CLAUDE.md data rules). Millions and billions keep two decimals and thousands none, rounded half up; a
 * value that rounds to 1,000 of a unit is shown in the next one ("1.00M", not "1000K"). Null when
 * the text is not a price.
 */
export function compactSyp(text: string): string | null {
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const hundredths = BigInt(match[1]!) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
  const millions = roundedDiv(hundredths, SYP_MILLION / 100n);
  if (millions >= 100_000n) return `${twoDecimals(roundedDiv(hundredths, SYP_BILLION / 100n))}B`;
  if (millions >= 100n) return `${twoDecimals(millions)}M`;
  if (hundredths >= SYP_THOUSAND) return `${roundedDiv(hundredths, SYP_THOUSAND)}K`;
  return String(roundedDiv(hundredths, 100n));
}

/* ------------------------------------------------------------------ search (FR-FLT-01) */

/**
 * The suggestion the arrow keys move to: Down from the box goes to the first, Up to the last, and
 * both wrap around. -1 is the box itself (nothing highlighted).
 */
export function moveActive(current: number, count: number, step: 1 | -1): number {
  if (count === 0) return -1;
  if (current < 0 || current >= count) return step > 0 ? 0 : count - 1;
  return (current + step + count) % count;
}

/**
 * A typed amount or area for a tag, its whole part grouped by thousands and its decimals as typed
 * ("1000000" → "1,000,000", "85.5" → "85.5"). Read as text, so no float rounding (BR-03).
 */
export function groupAmount(text: string): string {
  const match = /^(\d+)(\.\d+)?$/.exec(text.trim());
  if (!match) return text.trim();
  return `${match[1]!.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${match[2] ?? ''}`;
}
