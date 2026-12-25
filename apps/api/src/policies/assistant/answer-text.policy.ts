import type { AssistantItem, AssistantModelOutput, ProjectStage } from '@reih/contracts';
import { type Locale, messages } from '@reih/i18n';
import type { SaidPrice, SaidQuarter, Search } from './conversation.policy.js';
import type { SmallTalk } from './small-talk.policy.js';
import type { SypRange } from './price.policy.js';
import {
  areaText,
  dayText,
  fill,
  foreignText,
  isolated,
  moneyText,
  spoken,
  spokenSyp,
  spokenUnitCount,
  sypText,
  timeText,
  unitCount,
} from './text-format.policy.js';
import { formatNumber } from '../../support/localization/index.js';

/** What the broker reads and what a voice says (FR-AIA-06). */
export interface AnswerText {
  displayText: string;
  speechText: string;
}

const both = (text: string): AnswerText => ({ displayText: text, speechText: spoken(text) });
const copyOf = (language: Locale) => messages[language].assistant;

/* ------------------------------------------------------------------ the request, as it was understood */

/** The names of the database for what was asked, in the language of the answer. */
export interface RequestNames {
  places: string[];
  project: string | null;
  developer: string | null;
  propertyType: string | null;
}

function range(min: string | null, max: string | null, language: Locale): string {
  const copy = copyOf(language).range;
  if (min !== null && max !== null) return min === max ? min : fill(copy.both, { min, max });
  return min !== null ? fill(copy.min, { min }) : fill(copy.max, { max: max ?? '' });
}

/** The price as it was said, always with its SYP amount (BR-03). */
function priceText(price: SaidPrice, syp: SypRange, language: Locale): string {
  const copy = copyOf(language);
  const amount = (said: number | null, inSyp: string | null) => {
    if (said === null || inSyp === null) return null;
    const pounds = sypText(inSyp, language);
    const own =
      price.unit === 'OLD_POUND'
        ? fill(copy.oldPounds, { amount: formatNumber(String(said), language, 0) })
        : price.currency === 'SYP'
          ? null
          : foreignText(String(said), price.currency, language);
    return own === null ? pounds : fill(copy.inSyp, { said: own, syp: pounds });
  };
  return range(amount(price.min, syp.min), amount(price.max, syp.max), language);
}

export function quarterName(bound: SaidQuarter, language: Locale): string {
  return isolated(
    bound.quarter === null
      ? String(bound.year)
      : fill(messages[language].dates.quarter, { quarter: bound.quarter, year: bound.year }),
  );
}

/** Everything the search asks for, so a broker sees at once what was understood. */
export function requestText(
  search: Search,
  names: RequestNames,
  price: SypRange,
  language: Locale,
): string {
  const copy = copyOf(language);
  const { bedroomsMin: least, bedroomsMax: most, handoverFrom, handoverTo } = search;
  const named = (name: string | null) => (name === null ? null : isolated(name));
  const plain = (value: number | null) => (value === null ? null : String(value));
  const size = (value: number | null) =>
    value === null ? null : areaText(String(value), language);
  const quarter = (bound: SaidQuarter | null) => bound && quarterName(bound, language);
  const sorts = {
    PRICE_ASC: copy.request.cheapest,
    PRICE_DESC: copy.request.dearest,
    AREA_ASC: copy.request.smallest,
    AREA_DESC: copy.request.largest,
    NEWEST: copy.request.newest,
  };
  const stages = { UPCOMING: 'upcoming', UNDER_CONSTRUCTION: 'under_construction', READY: 'ready' };

  const parts = [
    named(names.project),
    names.places.length > 0 ? names.places.map(isolated).join(copy.or) : null,
    named(names.developer),
    names.propertyType,
    least === 0 && most === 0
      ? copy.request.studio
      : least !== null || most !== null
        ? fill(copy.request.bedrooms, { range: range(plain(least), plain(most), language) })
        : null,
    search.price && fill(copy.request.price, { range: priceText(search.price, price, language) }),
    search.areaMin !== null || search.areaMax !== null
      ? fill(copy.request.area, {
          range: range(size(search.areaMin), size(search.areaMax), language),
        })
      : null,
    search.stage && stageName(stages[search.stage] as ProjectStage, language),
    handoverFrom || handoverTo
      ? fill(copy.request.handover, {
          range: range(quarter(handoverFrom), quarter(handoverTo), language),
        })
      : null,
    search.sort && sorts[search.sort],
  ].filter((part): part is string => part !== null);
  return parts.length === 0 ? copy.request.all : parts.join(copy.separator);
}

export const stageName = (stage: ProjectStage, language: Locale): string =>
  messages[language].catalogPdf.stages[stage];

/* ------------------------------------------------------------------ units */

/** The units themselves are in the answer as data: the panel shows each as a card. */
interface UnitList {
  items: readonly AssistantItem[];
  total: number;
}

/** The first unit of the list for a voice, with its age (BR-07). */
function spokenFirst([first]: readonly AssistantItem[], language: Locale): string[] {
  if (!first) return [];
  const copy = copyOf(language).speech;
  return [
    fill(copy.first, {
      type: first.propertyType.name,
      project: first.project.name,
      price: spokenSyp(first.price.syp, language),
      date: dayText(first.lastVerifiedOn, language),
    }),
    ...(first.stale ? [copy.stale] : []),
  ];
}

/** FR-AIA-01 */
export function resultsText(list: UnitList, request: string, language: Locale): AnswerText {
  const copy = copyOf(language);
  return {
    displayText: fill(copy.found, { count: unitCount(list.total, language), request }),
    speechText: spoken(
      [
        fill(copy.speech.found, { count: spokenUnitCount(list.total, language) }),
        ...spokenFirst(list.items, language),
      ].join(' '),
    ),
  };
}

/** FR-AIA-03: what is offered lies outside the request, and the text says so before anything else. */
export type Alternative = { rule: 'price'; maxSyp: string } | { rule: 'nearby' };

export function alternativesText(
  list: UnitList,
  request: string,
  alternative: Alternative,
  language: Locale,
): AnswerText {
  const copy = copyOf(language);
  const count = unitCount(list.total, language);
  const but =
    alternative.rule === 'price'
      ? fill(copy.butPrice, { count, price: sypText(alternative.maxSyp, language) })
      : fill(copy.butNearby, { count });
  const spokenBut = alternative.rule === 'price' ? copy.speech.butPrice : copy.speech.butNearby;
  return {
    displayText: `${fill(copy.notFound, { request })}${copy.separator}${but}`,
    speechText: spoken(
      [
        copy.speech.notFound,
        fill(spokenBut, { count: spokenUnitCount(list.total, language) }),
        ...spokenFirst(list.items, language),
      ].join(' '),
    ),
  };
}

/** «المزة: 12 وحدة، درعا: لا توجد وحدات»: which of several places have units. */
export const placesNote = (
  places: readonly { name: string; units: number }[],
  language: Locale,
): string =>
  places
    .map(({ name, units }) =>
      units === 0
        ? fill(copyOf(language).placeWithout, { place: isolated(name) })
        : fill(copyOf(language).placeWith, {
            place: isolated(name),
            count: unitCount(units, language),
          }),
    )
    .join(copyOf(language).separator);

/** What was tried in vain; null when the rule did not apply. */
export interface TriedRules {
  price: boolean;
  /** How many districts lie within the distance, or null when no district was asked for. */
  nearbyDistricts: number | null;
}

export function noResultsText(request: string, tried: TriedRules, language: Locale): AnswerText {
  const copy = copyOf(language);
  const reasons = [
    fill(copy.notFound, { request }),
    ...(tried.price ? [fill(copy.norPrice)] : []),
    ...(tried.nearbyDistricts === null
      ? []
      : [fill(tried.nearbyDistricts === 0 ? copy.noNearby : copy.norNearby)]),
  ];
  return {
    displayText: `${reasons.join(copy.separator)}. ${copy.tryOther}`,
    speechText: spoken(`${copy.speech.notFound} ${copy.tryOther}`),
  };
}

/* ------------------------------------------------------------------ one project (FR-AIA-04) */

/** Any topic; one of all projects together is "other" for a single one. */
export type ProjectTopic = AssistantModelOutput['topic'];

/** What is stored about a project, with names in the language of the answer. */
export interface ProjectFacts {
  name: string;
  stage: ProjectStage;
  expectedLaunch: string | null;
  expectedHandover: { quarter: number; year: number } | null;
  actualHandover: string | null;
  developer: string;
  ownership: keyof (typeof messages)['en']['catalogPdf']['ownershipTypes'];
  serviceCharge: { syp: string; converted: { currency: string; amount: string } | null } | null;
  amenities: string[];
  plan: { name: string; milestones: PlanMilestone[] } | null;
  prices: { min: Money; max: Money; available: number } | null;
  verifiedOn: string;
  stale: boolean;
}
type Money = NonNullable<ProjectFacts['serviceCharge']>;
export interface PlanMilestone {
  label: string;
  percentage: string;
  timing: 'on_booking' | 'on_date' | 'construction_stage' | 'on_handover' | 'after_handover';
  dueDate: string | null;
  constructionPct: number | null;
  monthsAfterHandover: number | null;
}

function whenText(milestone: PlanMilestone, language: Locale): string {
  const { timing } = messages[language].catalogPdf;
  switch (milestone.timing) {
    case 'on_date':
      return fill(timing.on_date, {
        date: isolated(dayText(milestone.dueDate ?? '', language)),
      });
    case 'construction_stage':
      return fill(timing.construction_stage, { pct: `${milestone.constructionPct ?? 0}%` });
    case 'after_handover':
      return fill(timing.after_handover, { months: milestone.monthsAfterHandover ?? 0 });
    default:
      return timing[milestone.timing];
  }
}

function topicText(topic: ProjectTopic, facts: ProjectFacts, language: Locale): string {
  const { info, separator } = copyOf(language);
  const project = isolated(facts.name);
  switch (topic) {
    case 'HANDOVER':
      return (
        [
          facts.expectedHandover &&
            fill(info.expectedHandover, {
              project,
              quarter: fill(messages[language].dates.quarter, facts.expectedHandover),
            }),
          facts.actualHandover &&
            fill(info.actualHandover, { project, date: dayText(facts.actualHandover, language) }),
        ]
          .filter((line) => line !== null)
          .join(' ') || fill(info.noHandover, { project })
      );
    case 'STAGE':
      return [
        fill(info.stage, { project, stage: stageName(facts.stage, language) }),
        ...(facts.expectedLaunch
          ? [fill(info.launch, { date: dayText(facts.expectedLaunch, language) })]
          : []),
      ].join(' ');
    case 'PAYMENT_PLAN': {
      if (!facts.plan) return fill(info.noPlan, { project });
      const milestones = facts.plan.milestones.map((milestone) =>
        fill(info.milestone, {
          percentage: `${formatNumber(milestone.percentage, language)}%`,
          label: isolated(milestone.label),
          when: whenText(milestone, language),
        }),
      );
      return fill(info.plan, {
        project,
        name: isolated(facts.plan.name),
        milestones: milestones.join(separator),
      });
    }
    case 'DEVELOPER':
      return fill(info.developer, { project, developer: isolated(facts.developer) });
    case 'OWNERSHIP':
      return fill(info.ownership, {
        project,
        ownership: messages[language].catalogPdf.ownershipTypes[facts.ownership],
      });
    case 'SERVICE_CHARGE':
      return facts.serviceCharge
        ? fill(info.serviceCharge, { project, price: moneyText(facts.serviceCharge, language) })
        : fill(info.noServiceCharge, { project });
    case 'AMENITIES':
      return facts.amenities.length > 0
        ? fill(info.amenities, {
            project,
            amenities: facts.amenities.map(isolated).join(separator),
          })
        : fill(info.noAmenities, { project });
    case 'PRICES':
      return facts.prices
        ? fill(info.prices, {
            project,
            range: range(
              moneyText(facts.prices.min, language),
              moneyText(facts.prices.max, language),
              language,
            ),
            count: unitCount(facts.prices.available, language),
          })
        : fill(info.noPrices, { project });
    default:
      return info.other;
  }
}

export function projectText(
  topic: ProjectTopic,
  facts: ProjectFacts,
  language: Locale,
): AnswerText {
  const copy = copyOf(language);
  if (topic === null || topic === 'OTHER') return both(copy.info.other);
  return both(
    [
      topicText(topic, facts, language),
      fill(copy.info.verified, { date: dayText(facts.verifiedOn, language) }),
      ...(facts.stale ? [copy.stale] : []),
      ...(facts.stage === 'upcoming' ? [copy.preliminary] : []),
    ].join(' '),
  );
}

/* ------------------------------------------------------------------ everything else */

export type FixedText =
  'whichProject' | 'whichFilter' | 'askOldPounds' | 'choiceExpired' | 'chatReplaced';

export const fixedText = (key: FixedText, language: Locale): AnswerText =>
  both(fill(copyOf(language)[key]));

/** FR-AIA-07: why nobody answers. The quota has a time when it is there again; a fault has none. */
export const unavailableText = (returnsAt: Date | null, language: Locale): AnswerText =>
  both(
    returnsAt
      ? fill(copyOf(language).unavailableUntil, { time: isolated(timeText(returnsAt, language)) })
      : copyOf(language).unavailable,
  );

/** Fixed words for small talk, when no language model answers. */
export const smallTalkText = (kind: SmallTalk, language: Locale): AnswerText =>
  both(fill(copyOf(language).smallTalk[kind]));

export type NameField = 'place' | 'project' | 'developer';
export const whichText = (field: NameField, language: Locale): AnswerText =>
  both(copyOf(language).which[field]);
export const unknownText = (field: NameField, language: Locale): AnswerText =>
  both(copyOf(language).unknown[field]);

export const currencyText = (currencies: readonly string[], language: Locale): AnswerText =>
  both(
    fill(copyOf(language).currencyUnavailable, {
      currencies: currencies.map(isolated).join(copyOf(language).separator),
    }),
  );
