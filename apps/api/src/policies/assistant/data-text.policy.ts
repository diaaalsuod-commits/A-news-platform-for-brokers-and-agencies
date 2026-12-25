import type { AssistantDataTopic } from '@reih/contracts';
import { type Locale, messages } from '@reih/i18n';
import type { AnswerText } from './answer-text.policy.js';
import { countText, fill, isolated, moneyText, spoken } from './text-format.policy.js';

type Money = { syp: string; converted: { currency: string; amount: string } | null };

/** The figures of one place, or of everything that was asked about. */
export interface Figures {
  projects: number;
  units: number;
  price: { min: Money; max: Money } | null;
}
export interface PlaceFigures extends Figures {
  name: string;
}

export interface DataFigures {
  /** What the question was about, by the names of the database; null for all of REIH. */
  scope: string | null;
  all: Figures;
  /** The 2 or 3 places that were asked about; empty otherwise. */
  asked: readonly PlaceFigures[];
  /** How many districts have an available unit, and the first by price for the two place questions. */
  districts: number;
  first: PlaceFigures | null;
  developers: number;
}

const pricesOf = ({ price }: Figures, language: Locale) => {
  const copy = messages[language].assistant.data;
  if (!price) return null;
  const [min, max] = [moneyText(price.min, language), moneyText(price.max, language)];
  return min === max ? min : fill(copy.fromTo, { min, max });
};

/** «المزة: 3 مشاريع، 40 وحدة متاحة، من … إلى …» */
function placeLine(place: PlaceFigures, language: Locale): string {
  const copy = messages[language].assistant.data;
  const values = {
    place: isolated(place.name),
    projects: countText('projects', place.projects, language),
  };
  if (place.units === 0) return fill(copy.placeEmpty, values);
  return fill(copy.place, {
    ...values,
    units: countText('units', place.units, language),
    prices: pricesOf(place, language) ?? '',
  });
}

/**
 * The answer to a general question about REIH's data. Every figure is a query's (BR-17); "the cheapest place"
 * is the one with the lowest price of an available unit, and the text says so.
 */
export function dataText(
  topic: AssistantDataTopic,
  figures: DataFigures,
  language: Locale,
): AnswerText {
  const copy = messages[language].assistant.data;
  const { all, asked, first } = figures;
  const scope = figures.scope ?? copy.everything;
  const lines: string[] = [];

  if (all.projects === 0) {
    lines.push(fill(copy.nothing, { scope }));
  } else if (
    all.units === 0 &&
    !['PROJECT_COUNT', 'PROJECT_LIST', 'DEVELOPER_LIST'].includes(topic)
  ) {
    lines.push(fill(copy.noUnits, { scope }));
  } else {
    const values = {
      scope,
      projects: countText('projects', all.projects, language),
      units: countText('units', all.units, language),
      developers: countText('developers', figures.developers, language),
      districts: countText('districts', figures.districts, language),
      prices: pricesOf(all, language) ?? '',
      place: first ? isolated(first.name) : '',
      price: first?.price
        ? moneyText(topic === 'DEAREST_PLACE' ? first.price.max : first.price.min, language)
        : '',
    };
    lines.push(fill(copy.topics[topic], values));
  }
  const more = topic === 'OVERVIEW' ? [copy.askMore] : [];
  // The panel shows each place as a card; a voice has no cards.
  const places = asked.length > 1 ? asked.map((place) => placeLine(place, language)) : [];
  return {
    displayText: [...lines, ...more].join('\n'),
    speechText: spoken([...lines, ...places, ...more].join(' ')),
  };
}
