import { z } from 'zod';
import { areaUnitSchema, projectStageSchema } from './enums.js';
import { MARKET } from './market.js';

// Map and search (SRS 4.3, 4.4): what the Broker and the Agency Admin read to explore published
// projects, under /api/v1/map and /api/v1/search. Prices are SYP decimal strings (BR-03), areas m²
// (BR-04); a filter amount may be entered in the display currency or in ft² and is converted on the
// server.

/** FR-FLT-01: suggestions start after 2 characters. */
export const SEARCH_MIN_LENGTH = 2;
export const SEARCH_MAX_LENGTH = 100;
/** FR-FLT-01: at most this many suggestions of each kind. */
export const SEARCH_LIMIT_PER_KIND = 8;
/** Ids in one filter list: more than any screen can tick, few enough to keep a URL short. */
export const FILTER_IDS_MAX = 200;

/**
 * A list in the query: comma-separated ("a,b"), repeated keys ("x=a&x=b"), or both. An empty value
 * is an empty list.
 */
function queryList<T extends z.ZodType>(item: T, max: number) {
  return z
    .preprocess((value) => {
      if (value === undefined) return undefined;
      const parts = (Array.isArray(value) ? value : [value]).flatMap((part) =>
        typeof part === 'string' ? part.split(',') : [part],
      );
      return parts.map((part) => (typeof part === 'string' ? part.trim() : part)).filter(Boolean);
    }, z.array(item).max(max))
    .optional();
}

const idList = queryList(z.uuid(), FILTER_IDS_MAX);

/** An amount typed in a filter: up to 12 digits, then up to 2 decimals, never a float. */
export const filterAmountSchema = z
  .string()
  .trim()
  .regex(/^\d{1,12}(\.\d{1,2})?$/);

/** An area typed in a filter, in m² or ft²: up to 8 digits, then up to 2 decimals. */
export const filterAreaSchema = z
  .string()
  .trim()
  .regex(/^\d{1,8}(\.\d{1,2})?$/);

/** WGS 84, west-south-east-north. */
export interface Bbox {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

/** FR-MAP-04: the visible area as "minLng,minLat,maxLng,maxLat". */
export const bboxSchema = z
  .string()
  .trim()
  .transform((value, context): Bbox => {
    const parts = value.split(',');
    const numbers = parts.map((part) => (/^-?\d+(\.\d+)?$/.test(part.trim()) ? Number(part) : NaN));
    const [minLng, minLat, maxLng, maxLat] = numbers as [number, number, number, number];
    const valid =
      numbers.length === 4 &&
      numbers.every(Number.isFinite) &&
      minLng >= -180 &&
      maxLng <= 180 &&
      minLat >= -90 &&
      maxLat <= 90 &&
      minLng <= maxLng &&
      minLat <= maxLat;
    if (!valid) {
      context.addIssue({ code: 'custom', message: 'invalid_bbox' });
      return z.NEVER;
    }
    return { minLng, minLat, maxLng, maxLat };
  });

/** FR-FLT-05: a year and quarter written "2027Q1". */
export interface YearQuarter {
  year: number;
  quarter: number;
}

export const yearQuarterSchema = z
  .string()
  .trim()
  .regex(/^\d{4}Q[1-4]$/)
  .transform((value): YearQuarter => ({
    year: Number(value.slice(0, 4)),
    quarter: Number(value[5]),
  }));

const ordinal = ({ year, quarter }: YearQuarter) => year * 4 + quarter - 1;

const trueFalse = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .optional();

/** FR-FLT-02 to FR-FLT-07: the Must filter groups. Groups combine with AND. */
const filterFields = {
  /** FR-FLT-02: whole governorates. The screen sends a governorate only when none of its districts is ticked. */
  governorateIds: idList,
  districtIds: idList,
  /** FR-FLT-03 */
  developerIds: idList,
  /** FR-FLT-04: in the display currency (BR-03), converted to SYP with the latest rate. */
  priceMin: filterAmountSchema.optional(),
  priceMax: filterAmountSchema.optional(),
  currency: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/)
    .transform((value) => value.toUpperCase())
    .default(MARKET.baseCurrency),
  /** FR-FLT-05: the expected handover only (BR-05); Ready keeps ready projects; the two are OR-ed. */
  handoverFrom: yearQuarterSchema.optional(),
  handoverTo: yearQuarterSchema.optional(),
  ready: trueFalse,
  /** FR-FLT-06 */
  stages: queryList(projectStageSchema, 3),
  /** FR-FLT-07, BR-09: matched by one available unit together with the price. */
  propertyTypeIds: idList,
  layoutIds: idList,
  /** FR-FLT-07: the internal area, in areaUnit (BR-04). */
  sizeMin: filterAreaSchema.optional(),
  sizeMax: filterAreaSchema.optional(),
  areaUnit: areaUnitSchema.default('sqm'),
};

function checkRanges(
  query: {
    priceMin?: string;
    priceMax?: string;
    sizeMin?: string;
    sizeMax?: string;
    handoverFrom?: YearQuarter;
    handoverTo?: YearQuarter;
  },
  context: z.RefinementCtx,
) {
  const reversed = (min?: string, max?: string) =>
    min !== undefined && max !== undefined && Number(min) > Number(max);
  // Both are short decimal strings (at most 14 digits), so Number compares them exactly enough to
  // order them; the comparison with prices is done in SQL on the exact values.
  if (reversed(query.priceMin, query.priceMax)) {
    context.addIssue({ code: 'custom', path: ['priceMax'], message: 'less_than_min' });
  }
  if (reversed(query.sizeMin, query.sizeMax)) {
    context.addIssue({ code: 'custom', path: ['sizeMax'], message: 'less_than_min' });
  }
  if (
    query.handoverFrom &&
    query.handoverTo &&
    ordinal(query.handoverFrom) > ordinal(query.handoverTo)
  ) {
    context.addIssue({ code: 'custom', path: ['handoverTo'], message: 'before_from' });
  }
}

/** GET /map/projects and GET /map/projects/count (FR-MAP-04, FR-FLT-09). */
export const mapProjectsQuerySchema = z
  .object({ bbox: bboxSchema, ...filterFields })
  .superRefine(checkRanges);
export type MapProjectsQuery = z.infer<typeof mapProjectsQuerySchema>;

/** The filters alone, as the screen keeps them (P5.2, sessionStorage). */
export const mapFiltersSchema = z.object(filterFields).superRefine(checkRanges);
export type MapFilters = z.infer<typeof mapFiltersSchema>;

/** FR-MAP-02: a published project on the map. */
export const mapProjectFeatureSchema = z.object({
  type: z.literal('Feature'),
  geometry: z.object({
    type: z.literal('Point'),
    coordinates: z.tuple([z.number(), z.number()]),
  }),
  properties: z.object({
    id: z.uuid(),
    /** In the caller's language, or the other one when it is missing (FR-LOC-03). */
    name: z.string(),
    stage: projectStageSchema,
    /**
     * The lowest price in SYP of an available unit that matches the unit filters (BR-03, BR-09);
     * null when there is none.
     */
    minPriceSyp: z.string().nullable(),
  }),
});
export type MapProjectFeature = z.infer<typeof mapProjectFeatureSchema>;

/** FR-FLT-04, FR-LOC-01: the price filter as applied, when it was entered in another currency. */
export const appliedPriceFilterSchema = z.object({
  currency: z.string().length(3),
  sypPerUnit: z.string(),
  effectiveDate: z.iso.date(),
  minSyp: z.string().nullable(),
  maxSyp: z.string().nullable(),
});
export type AppliedPriceFilter = z.infer<typeof appliedPriceFilterSchema>;

/** A GeoJSON FeatureCollection, with the number of matching projects (FR-FLT-09). */
export const mapProjectsResponseSchema = z.object({
  type: z.literal('FeatureCollection'),
  total: z.number().int().min(0),
  features: z.array(mapProjectFeatureSchema),
  priceFilter: appliedPriceFilterSchema.nullable(),
});
export type MapProjectsResponse = z.infer<typeof mapProjectsResponseSchema>;

export const mapProjectsCountResponseSchema = z.object({ total: z.number().int().min(0) });
export type MapProjectsCountResponse = z.infer<typeof mapProjectsCountResponseSchema>;

const lngLatSchema = z.object({ lng: z.number(), lat: z.number() });
const bilingual = { nameAr: z.string(), nameEn: z.string() };

export const filterDistrictSchema = z.object({ id: z.uuid(), ...bilingual, center: lngLatSchema });
export const filterGovernorateSchema = z.object({
  id: z.uuid(),
  ...bilingual,
  center: lngLatSchema,
  districts: z.array(filterDistrictSchema),
});

/** GET /map/filter-options (FR-FLT-02, FR-FLT-03, FR-FLT-07). */
export const mapFilterOptionsResponseSchema = z.object({
  governorates: z.array(filterGovernorateSchema),
  developers: z.array(z.object({ id: z.uuid(), ...bilingual })),
  propertyTypes: z.array(z.object({ id: z.uuid(), code: z.string().nullable(), ...bilingual })),
  layouts: z.array(
    z.object({
      id: z.uuid(),
      code: z.string().nullable(),
      bedrooms: z.number().int(),
      ...bilingual,
    }),
  ),
});
export type MapFilterOptionsResponse = z.infer<typeof mapFilterOptionsResponseSchema>;

/** GET /search?q= (FR-FLT-01). */
export const searchQuerySchema = z.object({
  q: z.string().trim().min(SEARCH_MIN_LENGTH).max(SEARCH_MAX_LENGTH),
});
export type SearchQuery = z.infer<typeof searchQuerySchema>;

export const searchResponseSchema = z.object({
  projects: z.array(
    z.object({
      id: z.uuid(),
      ...bilingual,
      /** BR-06: an upcoming project carries the Preliminary label in the suggestions too. */
      stage: projectStageSchema,
      developer: z.object(bilingual),
      district: z.object(bilingual),
      location: lngLatSchema,
    }),
  ),
  districts: z.array(
    z.object({
      id: z.uuid(),
      ...bilingual,
      governorate: z.object(bilingual),
      center: lngLatSchema,
    }),
  ),
  developers: z.array(z.object({ id: z.uuid(), ...bilingual })),
});
export type SearchResponse = z.infer<typeof searchResponseSchema>;
