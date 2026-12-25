import type { AssistantModelOutput } from '@reih/contracts';
import type { PromptState } from './system-prompt.policy.js';

/** A place, project or developer of the database, with the name it had when it was found. */
export interface NamedRef {
  id: string;
  nameAr: string;
  nameEn: string;
}

export interface PlaceRef extends NamedRef {
  level: 'governorate' | 'district';
  governorateId: string;
  center: { lng: number; lat: number };
}

export type SaidCurrency = Exclude<AssistantModelOutput['price_currency'], 'NOT_SAID'>;

/** A price as it was said: it is converted when it is used, with the rate of that moment (BR-03). */
export interface SaidPrice {
  min: number | null;
  max: number | null;
  unit: AssistantModelOutput['price_unit'];
  currency: SaidCurrency;
}

/** A handover bound; without a quarter it is the whole year. */
export interface SaidQuarter {
  year: number;
  quarter: number | null;
}

/** The filters of a conversation (FR-AIA-02). */
export interface Search {
  /** Up to three: any of them will do. Empty when no place was named. */
  places: PlaceRef[];
  project: NamedRef | null;
  developer: NamedRef | null;
  propertyType: string | null;
  bedroomsMin: number | null;
  bedroomsMax: number | null;
  price: SaidPrice | null;
  areaMin: number | null;
  areaMax: number | null;
  stage: NonNullable<AssistantModelOutput['set']['stage']> | null;
  handoverFrom: SaidQuarter | null;
  handoverTo: SaidQuarter | null;
  sort: NonNullable<AssistantModelOutput['set']['sort']> | null;
}

export const EMPTY_SEARCH: Search = {
  places: [],
  project: null,
  developer: null,
  propertyType: null,
  bedroomsMin: null,
  bedroomsMax: null,
  price: null,
  areaMin: null,
  areaMax: null,
  stage: null,
  handoverFrom: null,
  handoverTo: null,
  sort: null,
};

/** What each word of "clear" empties. */
const CLEARED: Record<AssistantModelOutput['clear'][number], Partial<Search>> = {
  place: { places: [] },
  project: { project: null },
  developer: { developer: null },
  property_type: { propertyType: null },
  bedrooms: { bedroomsMin: null, bedroomsMax: null },
  price: { price: null },
  area: { areaMin: null, areaMax: null },
  stage: { stage: null },
  handover: { handoverFrom: null, handoverTo: null },
  sort: { sort: null },
};

const isSaid = <T>(value: T | null | undefined): value is T =>
  value !== null && value !== undefined;

/**
 * Two bounds of one filter. A new bound replaces the old one and keeps the other, unless the two no longer
 * make a range: "over 90" after "under 80" means over 90 alone.
 */
function bounds(
  [oldMin, oldMax]: [number | null, number | null],
  newMin: number | null | undefined,
  newMax: number | null | undefined,
): [number | null, number | null] {
  const min = isSaid(newMin) ? newMin : oldMin;
  const max = isSaid(newMax) ? newMax : oldMax;
  if (min === null || max === null || min <= max || (isSaid(newMin) && isSaid(newMax))) {
    return [min, max];
  }
  return isSaid(newMin) ? [min, null] : [null, max];
}

/**
 * The price after this message. A follow-up that names no currency and no unit keeps those of the state:
 * "make it 120 thousand" after a price in euros is in euros. Bounds in another currency are not kept.
 */
function mergePrice(old: SaidPrice | null, answer: AssistantModelOutput): SaidPrice | null {
  const { price_min: newMin, price_max: newMax } = answer.set;
  const said = answer.price_currency;
  const unit = answer.price_unit === 'UNSPECIFIED' ? null : answer.price_unit;
  if (!isSaid(newMin) && !isSaid(newMax)) {
    // «قصدي بالقديمة»: the amounts stay, their unit or currency is corrected. Old and new pounds are SYP.
    if (!old || (said === 'NOT_SAID' && !unit)) return old;
    return {
      ...old,
      currency: said === 'NOT_SAID' ? (unit ? 'SYP' : old.currency) : said,
      unit: unit ?? old.unit,
    };
  }
  const currency = said === 'NOT_SAID' ? (unit ? 'SYP' : (old?.currency ?? 'SYP')) : said;
  const sameMoney = old?.currency === currency && (unit === null || unit === old.unit);
  const [min, max] = bounds(sameMoney && old ? [old.min, old.max] : [null, null], newMin, newMax);
  return { min, max, currency, unit: unit ?? (sameMoney && old ? old.unit : 'UNSPECIFIED') };
}

/**
 * FR-AIA-02: the filters after the model's answer, names aside: a name is found in the database first.
 * NEW starts from nothing; REFINE changes only what the message says.
 */
export function mergeSearch(previous: Search, answer: AssistantModelOutput): Search {
  const { set } = answer;
  const start = answer.mode === 'NEW' ? EMPTY_SEARCH : previous;
  const kept: Search = Object.assign({}, start, ...answer.clear.map((word) => CLEARED[word]));

  // A new number of rooms replaces the old one whole: "3 rooms" after "a studio" is not 3 to 0.
  const roomsSaid = isSaid(set.bedrooms_min) || isSaid(set.bedrooms_max);
  const [areaMin, areaMax] = bounds([kept.areaMin, kept.areaMax], set.area_min_m2, set.area_max_m2);
  const quarter = (year?: number | null, value?: number | null): SaidQuarter | null =>
    isSaid(year) ? { year, quarter: value ?? null } : null;
  const from = quarter(set.handover_from_year, set.handover_from_quarter);
  const to = quarter(set.handover_to_year, set.handover_to_quarter);
  return {
    ...kept,
    propertyType: set.property_type ?? kept.propertyType,
    bedroomsMin: roomsSaid ? (set.bedrooms_min ?? null) : kept.bedroomsMin,
    bedroomsMax: roomsSaid ? (set.bedrooms_max ?? null) : kept.bedroomsMax,
    price: mergePrice(kept.price, answer),
    areaMin,
    areaMax,
    stage: set.stage ?? kept.stage,
    // The two ends belong together: "by 2027" after "in 2028" leaves no 2028 behind.
    handoverFrom: from || to ? from : kept.handoverFrom,
    handoverTo: from || to ? to : kept.handoverTo,
    sort: set.sort ?? kept.sort,
  };
}

/** Nothing to search by: an order alone is no filter. */
export const isEmptySearch = ({ sort: _sort, places, ...rest }: Search): boolean =>
  places.length === 0 && Object.values(rest).every((value) => value === null);

/** NFR-18: what the model sees of the conversation: names and numbers, never an id. Null when empty. */
export function searchByName(
  search: Search,
  /** What the last general question was about, or null after a search. */
  topic: string | null = null,
): PromptState | null {
  const name = (ref: NamedRef | null) => ref?.nameAr || ref?.nameEn || null;
  const { price, handoverFrom, handoverTo } = search;
  const state = {
    places: search.places.length > 0 ? search.places.map((place) => name(place) ?? '') : null,
    project: name(search.project),
    developer: name(search.developer),
    property_type: search.propertyType,
    bedrooms_min: search.bedroomsMin,
    bedrooms_max: search.bedroomsMax,
    price_min: price?.min ?? null,
    price_max: price?.max ?? null,
    price_currency: price?.currency ?? null,
    price_unit: price && price.unit !== 'UNSPECIFIED' ? price.unit : null,
    area_min_m2: search.areaMin,
    area_max_m2: search.areaMax,
    stage: search.stage,
    handover_from_year: handoverFrom?.year ?? null,
    handover_from_quarter: handoverFrom?.quarter ?? null,
    handover_to_year: handoverTo?.year ?? null,
    handover_to_quarter: handoverTo?.quarter ?? null,
    sort: search.sort,
    question: topic,
  };
  const said = Object.entries(state).filter(
    (entry): entry is [string, string | number | string[]] => entry[1] !== null,
  );
  return said.length === 0 ? null : Object.fromEntries(said);
}
