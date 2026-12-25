import type { ProjectStage } from '@reih/contracts';
import type { SaidQuarter, Search } from './conversation.policy.js';
import type { SypRange } from './price.policy.js';

/** A layout or property type of the reference data, as far as a filter needs it. */
export interface LayoutOption {
  id: string;
  bedrooms: number | null;
}
export interface PropertyTypeOption {
  id: string;
  code: string | null;
}

/** The same shape as content's AvailableUnitsFilter, with amounts in SYP and m² (BR-03, BR-04). */
export interface UnitFilter {
  projectId: string | null;
  governorateIds: string[];
  districtIds: string[];
  developerIds: string[];
  stages: ProjectStage[];
  handover: { from: number | null; to: number | null; ready: boolean } | null;
  unit: {
    priceMinSyp: string | null;
    priceMaxSyp: string | null;
    propertyTypeIds: string[];
    layoutIds: string[];
    sizeMinSqm: string | null;
    sizeMaxSqm: string | null;
  };
}

/** C12: a broker who says «شقة» accepts all three. */
const APARTMENTS = ['apartment', 'garden_apartment', 'roof_apartment'];
/** The last layout stands for 6 bedrooms or more. */
const MANY_BEDROOMS = 6;

export const STAGES: Record<NonNullable<Search['stage']>, ProjectStage> = {
  UPCOMING: 'upcoming',
  UNDER_CONSTRUCTION: 'under_construction',
  READY: 'ready',
};

export function propertyTypeIds(search: Search, types: readonly PropertyTypeOption[]): string[] {
  if (search.propertyType === null) return [];
  const codes = search.propertyType === 'apartment' ? APARTMENTS : [search.propertyType];
  return types.filter(({ code }) => code !== null && codes.includes(code)).map(({ id }) => id);
}

export function layoutIds(search: Search, layouts: readonly LayoutOption[]): string[] {
  const { bedroomsMin, bedroomsMax } = search;
  if (bedroomsMin === null && bedroomsMax === null) return [];
  const least = bedroomsMin ?? 0;
  const most = bedroomsMax === null || bedroomsMax >= MANY_BEDROOMS ? Infinity : bedroomsMax;
  return layouts
    .filter(({ bedrooms }) => bedrooms !== null && bedrooms >= least && bedrooms <= most)
    .map(({ id }) => id);
}

/** FR-FLT-05: year × 4 + quarter − 1, the number content compares. A year alone is all of it. */
const ordinal = ({ year, quarter }: SaidQuarter, whole: 1 | 4) => year * 4 + (quarter ?? whole) - 1;

/** The bound as the map's filter writes it, "2027Q1". */
export const quarterText = (bound: SaidQuarter | null, whole: 1 | 4): string | null =>
  bound && `${bound.year}Q${bound.quarter ?? whole}`;

/**
 * What content is asked for, or null when nothing can match: a type or a number of bedrooms that no
 * reference item has. An empty list would mean "any".
 */
export function unitFilter(
  search: Search,
  price: SypRange,
  types: readonly PropertyTypeOption[],
  layouts: readonly LayoutOption[],
): UnitFilter | null {
  const typeIds = propertyTypeIds(search, types);
  const bedrooms = layoutIds(search, layouts);
  if (search.propertyType !== null && typeIds.length === 0) return null;
  if ((search.bedroomsMin !== null || search.bedroomsMax !== null) && bedrooms.length === 0) {
    return null;
  }
  const { places, handoverFrom, handoverTo } = search;
  const idsOf = (level: 'governorate' | 'district') =>
    places.filter((place) => place.level === level).map(({ id }) => id);
  return {
    projectId: search.project?.id ?? null,
    // Content takes a project in any of them (FR-FLT-02).
    governorateIds: idsOf('governorate'),
    districtIds: idsOf('district'),
    developerIds: search.developer ? [search.developer.id] : [],
    stages: search.stage ? [STAGES[search.stage]] : [],
    handover:
      handoverFrom || handoverTo
        ? {
            from: handoverFrom && ordinal(handoverFrom, 1),
            to: handoverTo && ordinal(handoverTo, 4),
            ready: false,
          }
        : null,
    unit: {
      priceMinSyp: price.min,
      priceMaxSyp: price.max,
      propertyTypeIds: typeIds,
      layoutIds: bedrooms,
      sizeMinSqm: search.areaMin === null ? null : String(search.areaMin),
      sizeMaxSqm: search.areaMax === null ? null : String(search.areaMax),
    },
  };
}

/** Whether the search asks anything of the units themselves, and not only of their project. */
export const hasUnitFilter = ({ unit }: UnitFilter): boolean =>
  Object.values(unit).some((value) => (Array.isArray(value) ? value.length > 0 : value !== null));

/** How many degrees of the map show a district, a district with its neighbours, and a governorate. */
const SPAN = { district: 0.05, nearby: 0.14, governorate: 0.9 };

/** Where "Show on map" goes: the middle of the places, with all of them on the screen. */
export function mapView(
  places: Search['places'],
  nearby: boolean,
): { lng: number; lat: number; span: number } | null {
  if (places.length === 0) return null;
  const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;
  const extent = (values: number[]) => Math.max(...values) - Math.min(...values);
  const [lngs, lats] = [places.map((p) => p.center.lng), places.map((p) => p.center.lat)];
  const around = nearby
    ? SPAN.nearby
    : Math.max(
        ...places.map(({ level }) => (level === 'district' ? SPAN.district : SPAN.governorate)),
      );
  return {
    lng: middle(lngs),
    lat: middle(lats),
    span: Math.max(extent(lngs), extent(lats)) + around,
  };
}
