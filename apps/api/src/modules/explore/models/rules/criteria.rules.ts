import type { AppliedPriceFilter, MapFilters, ProjectStage, YearQuarter } from '@reih/contracts';
import { convertToAed, sqftToSqm } from '../../../../support/localization/index.js';

/**
 * What the map asks content for (FR-MAP-04, FR-FLT-02 to FR-FLT-07): the same shape as content's
 * PublishedProjectFilter, with amounts already in AED and m² (BR-03, BR-04).
 */
export interface ExploreCriteria {
  bbox: { minLng: number; minLat: number; maxLng: number; maxLat: number };
  emirateIds: string[];
  communityIds: string[];
  developerIds: string[];
  stages: ProjectStage[];
  handover: { from: number | null; to: number | null; ready: boolean } | null;
  unit: {
    priceMinAed: string | null;
    priceMaxAed: string | null;
    propertyTypeIds: string[];
    layoutIds: string[];
    sizeMinSqm: string | null;
    sizeMaxSqm: string | null;
  } | null;
}

/** The latest rate of the display currency (RatesReader.latest), null for AED. */
export interface RateForFilter {
  code: string;
  aedPerUnit: string;
  effectiveDate: string;
}

/** FR-FLT-05: a year and quarter as one comparable number (year × 4 + quarter − 1). */
export function quarterOrdinal({ year, quarter }: YearQuarter): number {
  return year * 4 + quarter - 1;
}

/** Whether the query filters on price, so it needs the display currency's rate (BR-03). */
export function hasPriceFilter(filters: Pick<MapFilters, 'priceMin' | 'priceMax'>): boolean {
  return filters.priceMin !== undefined || filters.priceMax !== undefined;
}

/**
 * The criteria for a query. A price typed in another currency is converted to AED exactly with the
 * given rate (BR-03, no rounding before the comparison); a size typed in ft² to m² (BR-04).
 * A unit filter group exists only when one of its fields is given (BR-09).
 */
export function toCriteria(
  query: MapFilters & { bbox: ExploreCriteria['bbox'] },
  rate: RateForFilter | null,
): ExploreCriteria {
  const toAed = (amount: string | undefined): string | null =>
    amount === undefined ? null : rate ? convertToAed(amount, rate.aedPerUnit) : amount;
  const toSqm = (area: string | undefined): string | null =>
    area === undefined ? null : query.areaUnit === 'sqft' ? sqftToSqm(area) : area;

  const unit = {
    priceMinAed: toAed(query.priceMin),
    priceMaxAed: toAed(query.priceMax),
    propertyTypeIds: query.propertyTypeIds ?? [],
    layoutIds: query.layoutIds ?? [],
    sizeMinSqm: toSqm(query.sizeMin),
    sizeMaxSqm: toSqm(query.sizeMax),
  };
  const hasUnitFilter =
    unit.priceMinAed !== null ||
    unit.priceMaxAed !== null ||
    unit.propertyTypeIds.length > 0 ||
    unit.layoutIds.length > 0 ||
    unit.sizeMinSqm !== null ||
    unit.sizeMaxSqm !== null;

  const from = query.handoverFrom ? quarterOrdinal(query.handoverFrom) : null;
  const to = query.handoverTo ? quarterOrdinal(query.handoverTo) : null;
  const ready = query.ready === true;

  return {
    bbox: query.bbox,
    emirateIds: query.emirateIds ?? [],
    communityIds: query.communityIds ?? [],
    developerIds: query.developerIds ?? [],
    stages: query.stages ?? [],
    handover: from !== null || to !== null || ready ? { from, to, ready } : null,
    unit: hasUnitFilter ? unit : null,
  };
}

/** FR-LOC-01: the price filter as applied, echoed when it was typed in another currency. */
export function appliedPriceFilter(
  criteria: ExploreCriteria,
  rate: RateForFilter | null,
): AppliedPriceFilter | null {
  if (!rate || !criteria.unit) return null;
  const { priceMinAed, priceMaxAed } = criteria.unit;
  if (priceMinAed === null && priceMaxAed === null) return null;
  return {
    currency: rate.code,
    aedPerUnit: rate.aedPerUnit,
    effectiveDate: rate.effectiveDate,
    minAed: priceMinAed,
    maxAed: priceMaxAed,
  };
}
