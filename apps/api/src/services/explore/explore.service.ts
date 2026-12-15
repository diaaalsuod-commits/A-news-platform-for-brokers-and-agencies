import { HttpStatus, Injectable } from '@nestjs/common';
import {
  BASE_CURRENCY,
  type MapFilterOptionsResponse,
  type MapProjectsCountResponse,
  type MapProjectsQuery,
  type MapProjectsResponse,
  type ReferenceItem,
  type ReferenceKind,
  SEARCH_LIMIT_PER_KIND,
  type SearchResponse,
} from '@reih/contracts';
import type { Locale } from '@reih/i18n';
import { RatesReader, ReferenceDataReader } from '../../modules/admin/index.js';
import { ProjectReadModel } from '../../modules/content/index.js';
import { AppError } from '../../support/http/index.js';
import { pickName } from '../../support/localization/index.js';
import {
  appliedPriceFilter,
  hasPriceFilter,
  type RateForFilter,
  toCriteria,
} from '../../policies/explore/criteria.policy.js';

/**
 * UC-02.1 to UC-02.3: the map, its filters and search for the Broker and the Agency Admin. Owns no
 * table: everything is read through content's ProjectReadModel (published projects only, BR-08),
 * the display currency's rate through admin's RatesReader (BR-03) and the unit reference lists
 * through admin's ReferenceDataReader.
 */
@Injectable()
export class ExploreService {
  constructor(
    private readonly readModel: ProjectReadModel,
    private readonly rates: RatesReader,
    private readonly reference: ReferenceDataReader,
  ) {}

  /** FR-MAP-01 to FR-MAP-04, FR-FLT-02 to FR-FLT-09: the matching projects of the visible area. */
  async projects(query: MapProjectsQuery, language: Locale): Promise<MapProjectsResponse> {
    const rate = await this.rateFor(query);
    const criteria = toCriteria(query, rate);
    const markers = await this.readModel.findInBounds(criteria);
    return {
      type: 'FeatureCollection',
      total: markers.length,
      features: markers.map((marker) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [marker.lng, marker.lat] },
        properties: {
          id: marker.id,
          name: pickName(marker, language),
          stage: marker.stage,
          minPriceAed: marker.minPriceAed,
        },
      })),
      priceFilter: appliedPriceFilter(criteria, rate),
    };
  }

  /** FR-FLT-09: the number of matching projects, for "Show N projects" before a filter applies. */
  async count(query: MapProjectsQuery): Promise<MapProjectsCountResponse> {
    const rate = await this.rateFor(query);
    return { total: await this.readModel.countInBounds(toCriteria(query, rate)) };
  }

  /** FR-FLT-02, FR-FLT-03, FR-FLT-07: what the filter groups offer (Phase 5 answer 1). */
  async filterOptions(): Promise<MapFilterOptionsResponse> {
    const [emirates, developers, used] = await Promise.all([
      this.readModel.listFilterAreas(),
      this.readModel.listFilterDevelopers(),
      this.readModel.usedUnitReferenceIds(),
    ]);
    const [propertyTypes, layouts] = await Promise.all([
      this.offered('property-types', used.propertyTypeIds),
      this.offered('layouts', used.layoutIds),
    ]);
    return {
      emirates,
      developers,
      propertyTypes: propertyTypes.map(({ id, code, nameAr, nameEn }) => ({
        id,
        code,
        nameAr,
        nameEn,
      })),
      layouts: layouts.map(({ id, code, bedrooms, nameAr, nameEn }) => ({
        id,
        code,
        bedrooms: bedrooms ?? 0,
        nameAr,
        nameEn,
      })),
    };
  }

  /** FR-FLT-01: up to 8 suggestions of each kind. */
  search(q: string): Promise<SearchResponse> {
    return this.readModel.suggest(q, SEARCH_LIMIT_PER_KIND);
  }

  /**
   * BR-03: the rate a price filter typed in another currency is converted with. A currency that is
   * not enabled (or has no rate) cannot be used for a price filter: 400 CURRENCY_NOT_ENABLED.
   */
  private async rateFor(query: MapProjectsQuery): Promise<RateForFilter | null> {
    if (query.currency === BASE_CURRENCY || !hasPriceFilter(query)) return null;
    const rate = await this.rates.latest(query.currency);
    if (!rate) throw new AppError('CURRENCY_NOT_ENABLED', HttpStatus.BAD_REQUEST);
    return { code: rate.code, aedPerUnit: rate.aedPerUnit, effectiveDate: rate.effectiveDate };
  }

  /** Active items, and inactive ones still used by available units of published projects. */
  private async offered(kind: ReferenceKind, usedIds: string[]): Promise<ReferenceItem[]> {
    const [active, used] = await Promise.all([
      this.reference.listActive(kind),
      this.reference.findByIds(kind, usedIds),
    ]);
    const byId = new Map<string, ReferenceItem>();
    for (const item of [...active, ...used]) byId.set(item.id, item);
    return [...byId.values()].sort(
      (a, b) =>
        (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
        (a.bedrooms ?? 0) - (b.bedrooms ?? 0) ||
        a.nameEn.localeCompare(b.nameEn, 'en') ||
        a.id.localeCompare(b.id),
    );
  }
}
