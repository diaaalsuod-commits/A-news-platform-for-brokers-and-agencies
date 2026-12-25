import { Injectable } from '@nestjs/common';
import {
  ASSISTANT_ITEMS_MAX,
  type AssistantItem,
  type AssistantMap,
  type ReferenceItem,
} from '@reih/contracts';
import type { Locale } from '@reih/i18n';
import {
  type LatestRate,
  RatesReader,
  ReferenceDataReader,
  SettingsReader,
} from '../admin/index.js';
import {
  type AvailableUnit,
  isStale,
  type NearbyDistrict,
  ProjectReadModel,
} from '../content/index.js';
import {
  alternativesText,
  noResultsText,
  placesNote,
  type RequestNames,
  requestText,
  resultsText,
  type TriedRules,
} from '../../policies/assistant/answer-text.policy.js';
import type { NamedRef, Search } from '../../policies/assistant/conversation.policy.js';
import {
  raisedRange,
  type SypRange,
  toDisplayRange,
} from '../../policies/assistant/price.policy.js';
import {
  layoutIds,
  mapView,
  propertyTypeIds,
  quarterText,
  STAGES,
  type UnitFilter,
  unitFilter,
} from '../../policies/assistant/unit-filter.policy.js';
import { area, marketDate, money, pickName } from '../../support/localization/index.js';
import type { Answer } from './answer.js';

/** FR-AIA-03: the nearest districts that are offered, and how far away they may be. */
const NEARBY = { districts: 3, meters: 5_000 };
const SORTS = {
  PRICE_ASC: 'cheapest',
  PRICE_DESC: 'dearest',
  AREA_ASC: 'smallest',
  AREA_DESC: 'largest',
  NEWEST: 'newest',
} as const;

export interface Display {
  language: Locale;
  /** The rate of the user's display currency, or null for SYP only (FR-LOC-01). */
  rate: LatestRate | null;
}

/**
 * FR-AIA-01, FR-AIA-03: the units of a search, or what lies nearest to it. Every price, name and count
 * comes from content's answer (BR-17).
 */
@Injectable()
export class UnitAnswerService {
  constructor(
    private readonly readModel: ProjectReadModel,
    private readonly reference: ReferenceDataReader,
    private readonly settings: SettingsReader,
    private readonly rates: RatesReader,
  ) {}

  async answer(search: Search, price: SypRange, display: Display): Promise<Answer> {
    const { language } = display;
    const { filter, names, types, layouts } = await this.filterOf(search, price, language);
    const request = requestText(search, names, price, language);
    const { project } = search;
    const base = {
      general: false,
      notes: [] as string[],
      data: null,
      options: [],
      project: project && { id: project.id, name: pickName(project, language) },
    };
    /** The map for the units that are listed, whichever rule found them. */
    const map = (range: SypRange, nearby?: readonly NearbyDistrict[]) =>
      project ? null : mapOf(search, range, types, layouts, display, nearby);
    const find = async (filter: UnitFilter) => {
      const sort = SORTS[search.sort ?? 'PRICE_ASC'];
      const found = await this.readModel.searchAvailableUnits(filter, sort, ASSISTANT_ITEMS_MAX);
      return { total: found.total, items: await this.items(found.items, display) };
    };
    const rate = display.rate && {
      currency: display.rate.code,
      sypPerUnit: display.rate.sypPerUnit,
      effectiveDate: display.rate.effectiveDate,
    };

    /** FR-AIA-01: which of several places have units, and which have none. */
    const inEachPlace = async (all: UnitFilter): Promise<string[]> => {
      if (search.places.length < 2) return [];
      const counted = search.places.map(async (place) => {
        const only = unitFilter({ ...search, places: [place] }, price, types, layouts);
        const one = only && { ...only, unit: all.unit };
        const units = one
          ? (await this.readModel.searchAvailableUnits(one, 'cheapest', 1)).total
          : 0;
        return { name: pickName(place, language), units };
      });
      return [placesNote(await Promise.all(counted), language)];
    };

    const tried: TriedRules = { price: false, nearbyDistricts: null };
    if (filter) {
      const found = await find(filter);
      if (found.total > 0) {
        const text = resultsText(found, request, language);
        const notes = await inEachPlace(filter);
        return { ...base, ...found, notes, rate, map: map(price), kind: 'RESULTS', text };
      }

      // Rule 1: the same place, the maximum price raised by 20%.
      const raised = raisedRange(price);
      if (raised?.max) {
        tried.price = true;
        const unit = { ...filter.unit, priceMaxSyp: raised.max };
        const wider = { ...filter, unit };
        const dearer = await find(wider);
        if (dearer.total > 0) {
          const alternative = { rule: 'price', maxSyp: raised.max } as const;
          const text = alternativesText(dearer, request, alternative, language);
          const notes = await inEachPlace(wider);
          return { ...base, ...dearer, notes, rate, map: map(raised), kind: 'ALTERNATIVES', text };
        }
      }

      // Rule 2: the nearest districts of the one that was asked for, at the same price. A project has one place
      // only, and several places were a choice already.
      const [place, another] = search.places;
      if (place?.level === 'district' && !another && !search.project) {
        const near = await this.readModel.nearbyDistricts(
          place.id,
          NEARBY.meters,
          NEARBY.districts,
        );
        tried.nearbyDistricts = near.length;
        if (near.length > 0) {
          const around = await find({ ...filter, districtIds: near.map(({ id }) => id) });
          if (around.total > 0) {
            const text = alternativesText(around, request, { rule: 'nearby' }, language);
            return { ...base, ...around, rate, map: map(price, near), kind: 'ALTERNATIVES', text };
          }
        }
      }
    }
    return {
      ...base,
      kind: 'NO_RESULTS',
      text: noResultsText(request, tried, language),
      items: [],
      total: 0,
      map: null,
      rate: null,
    };
  }

  /** What content is asked for, with the names of the database for everything that was named. */
  async filterOf(search: Search, price: SypRange, language: Locale) {
    const [types, layouts] = await this.references();
    const type = types.find(({ code }) => code !== null && code === search.propertyType);
    const nameOf = (ref: NamedRef | null) => ref && pickName(ref, language);
    const names: RequestNames = {
      places: search.places.map((place) => pickName(place, language)),
      project: nameOf(search.project),
      developer: nameOf(search.developer),
      propertyType: type ? pickName(type, language) : null,
    };
    return { filter: unitFilter(search, price, types, layouts), names, types, layouts };
  }

  /** The currencies a price may be said in, for the text that refuses another one (FR-LOC-01). */
  async currencies(): Promise<string[]> {
    const { items } = await this.rates.listEnabledCurrencies({ page: 1, pageSize: 100 });
    return items.map(({ code }) => code);
  }

  /** Active items, and inactive ones that available units still have, as the map's filters offer them. */
  private async references(): Promise<[ReferenceItem[], ReferenceItem[]]> {
    const used = await this.readModel.usedUnitReferenceIds();
    const offered = async (kind: 'property-types' | 'layouts', ids: string[]) => {
      const [active, also] = await Promise.all([
        this.reference.listActive(kind),
        this.reference.findByIds(kind, ids),
      ]);
      return [...new Map([...active, ...also].map((item) => [item.id, item])).values()];
    };
    return Promise.all([
      offered('property-types', used.propertyTypeIds),
      offered('layouts', used.layoutIds),
    ]);
  }

  private async items(
    units: readonly AvailableUnit[],
    { language, rate }: Display,
  ): Promise<AssistantItem[]> {
    if (units.length === 0) return [];
    const [types, layouts, { staleThresholdDays }] = await Promise.all([
      this.reference.findByIds(
        'property-types',
        units.map((unit) => unit.propertyTypeId),
      ),
      this.reference.findByIds(
        'layouts',
        units.map((unit) => unit.layoutId),
      ),
      this.settings.get(),
    ]);
    const named = (row: { id: string; nameAr: string; nameEn: string }) => ({
      id: row.id,
      name: pickName(row, language),
    });
    const item = (items: ReferenceItem[], id: string) => {
      const found = items.find((candidate) => candidate.id === id);
      // The foreign keys of units make this impossible.
      if (!found) throw new Error(`Reference item ${id} is missing`);
      return named(found);
    };
    const now = new Date();
    return units.map((unit) => ({
      unitId: unit.id,
      unitNumber: unit.unitNumber,
      project: {
        ...named(unit.project),
        stage: unit.project.stage,
        preliminary: unit.project.stage === 'upcoming',
      },
      district: named(unit.district),
      propertyType: item(types, unit.propertyTypeId),
      layout: item(layouts, unit.layoutId),
      size: area(unit.internalAreaSqm),
      price: money(unit.priceSyp, { rate }),
      lastVerifiedOn: marketDate(unit.lastVerifiedAt),
      stale: isStale(unit.lastVerifiedAt, staleThresholdDays, now),
    }));
  }
}

/** "Show on map", in the user's display currency; `nearby` are the districts instead of the one asked for. */
function mapOf(
  search: Search,
  price: SypRange,
  types: ReferenceItem[],
  layouts: ReferenceItem[],
  { rate }: Display,
  nearby?: readonly NearbyDistrict[],
): AssistantMap {
  const places = nearby
    ? nearby.map(({ id, governorateId }) => ({ id, governorateId, whole: false }))
    : search.places.map((place) => ({ ...place, whole: place.level === 'governorate' }));
  const governorates = [...new Set(places.map(({ governorateId }) => governorateId))];
  const shown = toDisplayRange(price, rate?.sypPerUnit ?? null);
  return {
    locations: governorates.map((governorateId) => {
      const own = places.filter((place) => place.governorateId === governorateId);
      // A whole governorate holds the districts that were named beside it.
      return {
        governorateId,
        districtIds: own.some(({ whole }) => whole) ? [] : own.map(({ id }) => id),
      };
    }),
    view: mapView(search.places, nearby !== undefined),
    developerId: search.developer?.id ?? null,
    currency: rate?.code ?? 'SYP',
    priceMin: shown.min,
    priceMax: shown.max,
    handoverFrom: quarterText(search.handoverFrom, 1),
    handoverTo: quarterText(search.handoverTo, 4),
    stages: search.stage ? [STAGES[search.stage]] : [],
    propertyTypeIds: propertyTypeIds(search, types),
    layoutIds: layoutIds(search, layouts),
    sizeMin: search.areaMin === null ? null : String(search.areaMin),
    sizeMax: search.areaMax === null ? null : String(search.areaMax),
  };
}
