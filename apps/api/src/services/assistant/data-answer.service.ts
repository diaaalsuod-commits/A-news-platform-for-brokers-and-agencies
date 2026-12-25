import { Injectable } from '@nestjs/common';
import type { AssistantData, AssistantDataTopic } from '@reih/contracts';
import { Decimal } from 'decimal.js';
import { type DistrictFigures, ProjectReadModel } from '../content/index.js';
import { requestText } from '../../policies/assistant/answer-text.policy.js';
import {
  EMPTY_SEARCH,
  isEmptySearch,
  type PlaceRef,
  type Search,
} from '../../policies/assistant/conversation.policy.js';
import { dataText, type Figures } from '../../policies/assistant/data-text.policy.js';
import type { SypRange } from '../../policies/assistant/price.policy.js';
import { hasUnitFilter } from '../../policies/assistant/unit-filter.policy.js';
import { money, pickName } from '../../support/localization/index.js';
import type { Answer } from './answer.js';
import { type Display, UnitAnswerService } from './unit-answer.service.js';

/** Rows of a list: what a panel can show without scrolling for long. */
const LIST_MAX = 8;

/**
 * FR-AIA-04: general questions about all projects and units: counts, prices, lists and places. Every figure
 * is a query of content's, with the rules of the search (BR-08, BR-09, BR-17).
 */
@Injectable()
export class DataAnswerService {
  constructor(
    private readonly readModel: ProjectReadModel,
    private readonly units: UnitAnswerService,
  ) {}

  async answer(
    search: Search,
    price: SypRange,
    topic: AssistantDataTopic,
    display: Display,
  ): Promise<Answer> {
    const { language } = display;
    const { filter: found, names } = await this.units.filterOf(search, price, language);
    // A type or a layout that no reference item has: nothing can match.
    const filter = found && { ...found, unit: hasUnitFilter(found) ? found.unit : null };
    const rows = filter ? await this.readModel.figuresByDistrict(filter) : [];
    const figures = (part: readonly DistrictFigures[]) => figuresOf(part, display);
    const isIn = (place: PlaceRef) => (row: DistrictFigures) =>
      place.level === 'district' ? row.district.id === place.id : row.governorateId === place.id;

    // Several places stand side by side; otherwise the districts are the places.
    const several = search.places.length > 1;
    const asked = several
      ? search.places.map((place) => ({
          id: place.id,
          name: pickName(place, language),
          rows: rows.filter(isIn(place)),
        }))
      : rows
          .filter(({ units }) => units > 0)
          .map((row) => ({
            id: row.district.id,
            name: pickName(row.district, language),
            rows: [row],
          }));
    const ranked = asked
      .filter(({ rows: own }) => own.some(({ units }) => units > 0))
      .sort((a, b) => ORDER[topic](sumOf(a.rows), sumOf(b.rows)));
    const shown = (several ? asked : ranked).slice(0, LIST_MAX);
    const places: AssistantData['places'] = shown.map(({ id, name, rows: own }) => ({
      id,
      name,
      ...figures(own),
    }));

    const projects =
      filter && topic === 'PROJECT_LIST'
        ? await this.readModel.figuresByProject(filter, LIST_MAX)
        : [];
    const developers =
      filter && topic === 'DEVELOPER_LIST'
        ? await this.readModel.figuresByDeveloper(filter, LIST_MAX)
        : { items: [], total: 0 };
    const winner = ranked[0];
    const text = dataText(
      topic,
      {
        scope: isEmptySearch(search)
          ? null
          : requestText({ ...search, sort: EMPTY_SEARCH.sort }, names, price, language),
        all: figures(rows),
        asked: several ? places : [],
        districts: rows.filter(({ units }) => units > 0).length,
        first: winner ? { name: winner.name, ...figures(winner.rows) } : null,
        developers: developers.total,
      },
      language,
    );
    const placesShown = several || PLACE_TOPICS.has(topic);
    return {
      kind: 'DATA_INFO',
      general: false,
      text,
      notes: [],
      items: [],
      total: 0,
      options: [],
      project: null,
      map: null,
      data: {
        places: placesShown ? places : [],
        projects: projects.map(({ id, district, units, minPriceSyp, ...name }) => ({
          id,
          name: pickName(name, language),
          district: pickName(district, language),
          units,
          from: minPriceSyp === null ? null : money(minPriceSyp, { rate: display.rate }),
        })),
        developers: developers.items.map(({ id, projects: count, ...name }) => ({
          id,
          name: pickName(name, language),
          projects: count,
        })),
      },
      rate: display.rate && {
        currency: display.rate.code,
        sypPerUnit: display.rate.sypPerUnit,
        effectiveDate: display.rate.effectiveDate,
      },
    };
  }
}

const PLACE_TOPICS = new Set<AssistantDataTopic>(['PLACE_LIST', 'CHEAPEST_PLACE', 'DEAREST_PLACE']);

interface Sum {
  projects: number;
  units: number;
  min: string | null;
  max: string | null;
}

/** Amounts stay exact strings: Decimal only compares them. */
function sumOf(rows: readonly DistrictFigures[]): Sum {
  const pick = (values: (string | null)[], better: 'lessThan' | 'greaterThan') =>
    values
      .filter((value) => value !== null)
      .reduce<string | null>(
        (best, value) => (best === null || new Decimal(value)[better](best) ? value : best),
        null,
      );
  return {
    projects: rows.reduce((sum, row) => sum + row.projects, 0),
    units: rows.reduce((sum, row) => sum + row.units, 0),
    min: pick(
      rows.map((row) => row.minPriceSyp),
      'lessThan',
    ),
    max: pick(
      rows.map((row) => row.maxPriceSyp),
      'greaterThan',
    ),
  };
}

function figuresOf(rows: readonly DistrictFigures[], { rate }: Display): Figures {
  const { projects, units, min, max } = sumOf(rows);
  return {
    projects,
    units,
    price:
      min !== null && max !== null
        ? { min: money(min, { rate }), max: money(max, { rate }) }
        : null,
  };
}

const byUnits = (a: Sum, b: Sum) => b.units - a.units;
/** Which place comes first: the most units, the lowest price, or the highest one. */
const ORDER: Record<AssistantDataTopic, (a: Sum, b: Sum) => number> = {
  PROJECT_COUNT: byUnits,
  UNIT_COUNT: byUnits,
  PRICE_RANGE: byUnits,
  PROJECT_LIST: byUnits,
  DEVELOPER_LIST: byUnits,
  PLACE_LIST: byUnits,
  OVERVIEW: byUnits,
  CHEAPEST_PLACE: (a, b) => new Decimal(a.min ?? 0).comparedTo(b.min ?? 0),
  DEAREST_PLACE: (a, b) => new Decimal(b.max ?? 0).comparedTo(a.max ?? 0),
};
