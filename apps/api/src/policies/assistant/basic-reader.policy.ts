import type { AssistantModelOutput } from '@reih/contracts';
import { Decimal } from 'decimal.js';
import { plainLetters } from './letters.policy.js';
import { placeName } from './place-synonyms.policy.js';
import { greetingLength, wordsOf } from './small-talk.policy.js';

const letters = (...phrases: string[]) => phrases.map((phrase) => wordsOf(phrase).join(' '));

/** Words that ask, and say nothing about which home. */
const FILLERS = new Set(
  letters(
    ...[
      'هل',
      'هناك',
      'هنالك',
      'في',
      'فيه',
      'يوجد',
      'توجد',
      'موجود',
      'موجودة',
      'شو',
      'أي',
      'شي',
      'لي',
    ],
    ...[
      'عندك',
      'عندكم',
      'عندكن',
      'لديك',
      'لديكم',
      'معكم',
      'بدي',
      'أريد',
      'أبحث',
      'عن',
      'أحتاج',
      'محتاج',
    ],
    ...[
      'دورلي',
      'لاقيلي',
      'اعرض',
      'ورجيني',
      'فرجيني',
      'أعطيني',
      'هات',
      'لو سمحت',
      'من فضلك',
      'رجاء',
    ],
    ...[
      'حي',
      'بحي',
      'منطقة',
      'بمنطقة',
      'مدينة',
      'بمدينة',
      'محافظة',
      'بمحافظة',
      'متاحة',
      'متاح',
      'متوفرة',
    ],
    ...[
      'للبيع',
      'is',
      'there',
      'are',
      'any',
      'a',
      'an',
      'the',
      'do',
      'you',
      'have',
      'i',
      'im',
      'want',
      'need',
    ],
    ...[
      'looking',
      'look',
      'for',
      'show',
      'me',
      'find',
      'please',
      'in',
      'at',
      'with',
      'available',
      'sale',
      'got',
    ],
  ),
);
const HOMES = new Map<string, string | null>([
  ...letters('شقة', 'شقق', 'شقه', 'apartment', 'apartments', 'flat', 'flats').map(
    (word) => [word, 'apartment'] as const,
  ),
  ...letters('شقة روف', 'شقق روف', 'روف', 'roof apartment', 'roof apartments').map(
    (word) => [word, 'roof_apartment'] as const,
  ),
  ...letters('شقة أرضية', 'شقق أرضية', 'شقة أرضية مع حديقة', 'شقة أرضية مع جنينة').map(
    (word) => [word, 'garden_apartment'] as const,
  ),
  ...letters('فيلا', 'فيللا', 'فيلات', 'فلل', 'villa', 'villas').map(
    (word) => [word, 'villa'] as const,
  ),
  ...letters('فيلا متلاصقة', 'فيلات متلاصقة', 'attached villa', 'attached villas').map(
    (word) => [word, 'attached_villa'] as const,
  ),
  // No type of ours: any home.
  ...letters('بيت', 'بيوت', 'منزل', 'منازل', 'وحدة', 'وحدات', 'عقار', 'عقارات').map(
    (word) => [word, null] as const,
  ),
  ...letters('home', 'homes', 'house', 'houses', 'unit', 'units').map(
    (word) => [word, null] as const,
  ),
]);
const STUDIOS = new Set(letters('استوديو', 'ستوديو', 'استديو', 'studio', 'studios'));

const NUMBERS = new Map(
  (
    [
      [1, 'واحد', 'واحدة', 'one'],
      [2, 'اثنين', 'تنين', 'two'],
      [3, 'ثلاث', 'ثلاثة', 'تلات', 'تلاتة', 'three'],
      [4, 'أربع', 'أربعة', 'four'],
      [5, 'خمس', 'خمسة', 'five'],
      [6, 'ست', 'ستة', 'six'],
      [7, 'سبع', 'سبعة', 'seven'],
      [8, 'ثماني', 'ثمانية', 'تمن', 'تمانية', 'eight'],
      [9, 'تسع', 'تسعة', 'nine'],
      [10, 'عشر', 'عشرة', 'ten'],
      [20, 'عشرين', 'عشرون', 'twenty'],
      [30, 'ثلاثين', 'ثلاثون', 'تلاتين', 'thirty'],
      [40, 'أربعين', 'أربعون', 'forty'],
      [50, 'خمسين', 'خمسون', 'fifty'],
      [60, 'ستين', 'ستون', 'sixty'],
      [70, 'سبعين', 'سبعون', 'seventy'],
      [80, 'ثمانين', 'ثمانون', 'تمانين', 'eighty'],
      [90, 'تسعين', 'تسعون', 'ninety'],
      [100, 'مية', 'مئة', 'مائة', 'hundred'],
    ] as const
  ).flatMap(([value, ...words]) => letters(...words).map((word) => [word, value] as const)),
);
const SCALES = new Map([
  ...letters('ألف', 'آلاف', 'thousand', 'k').map((word) => [word, 1_000] as const),
  ...letters('مليون', 'ملايين', 'million', 'millions', 'm').map(
    (word) => [word, 1_000_000] as const,
  ),
  ...letters('مليار', 'مليارات', 'billion').map((word) => [word, 1_000_000_000] as const),
]);
const AT_MOST = new Set(
  letters(
    ...['أقل من', 'بأقل من', 'تحت', 'لحد', 'لحدود', 'حتى', 'لا يتجاوز', 'لا تتجاوز', 'ما بتتجاوز'],
    ...[
      'بسعر أقل من',
      'سعرها أقل من',
      'under',
      'below',
      'up to',
      'less than',
      'for less than',
      'at most',
    ],
  ),
);
const AT_LEAST = new Set(
  letters(
    'أكثر من',
    'أكتر من',
    'بأكثر من',
    'فوق',
    'من فوق',
    'over',
    'above',
    'more than',
    'at least',
  ),
);
const MOST_AFTER = new Set(
  letters('كحد أقصى', 'حد أقصى', 'بالكتير', 'على الأكثر', 'max', 'maximum'),
);
const LEAST_AFTER = new Set(letters('كحد أدنى', 'حد أدنى', 'على الأقل', 'minimum'));
const POUNDS = new Set(
  letters(
    'ليرة سورية',
    'ليرات سورية',
    'ليرة',
    'ليرات',
    'ل س',
    'syrian pounds',
    'pounds',
    'liras',
    'lira',
    'syp',
  ),
);
const ROOMS = new Set(letters('غرف', 'غرف نوم', 'غرفة نوم', 'bedroom', 'bedrooms', 'rooms'));
const TWO_ROOMS = new Set(letters('غرفتين', 'غرفتان', 'غرفتين نوم', 'بغرفتين', 'غرفتي نوم'));
const SALON = new Set(letters('وصالون', 'وصالة', 'and salon', 'and a salon'));
const ROOMS_MAX = 6;
/** A price without «مليون» or «ألف» is written out; a smaller number is something else. */
const WRITTEN_OUT = 100_000;
const LONGEST = 5;

export interface BasicNames {
  /** The names of the offered places, in Arabic and English. */
  places: readonly string[];
  /** The codes of the active property types. */
  types: readonly string[];
}

const withoutArticle = (name: string) => name.replace(/^\s*(?:ال|al[ -]|el[ -])/i, '');

/**
 * Reads a plain search without a language model, for when none answers: a place, a kind of home, rooms, and one
 * price in pounds. STRICT: null as soon as one word is not understood, so it declines other currencies, old
 * pounds, vague words, several places, project questions and follow-ups, and never guesses.
 */
export function basicReading(
  message: string,
  { places, types }: BasicNames,
  /** A conversation that has filters: only a message that names a home again stands alone. */
  hasSearch: boolean,
): AssistantModelOutput | null {
  const placeOf = new Map(places.map((name) => [plainLetters(withoutArticle(name)), name]));
  // «1.5 مليون» and «30,000,000» are one word each; «ل.س» is two.
  const text = message
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) & 0xf))
    .replace(/(\d)[,٬](?=\d{3})/g, '$1')
    .replace(/(\d)[.٫](?=\d)/g, '$1D')
    .replace(/(\d)(?=\p{L})(?!D\d)/gu, '$1 ');
  let words = text
    .split(/\s+/)
    .flatMap((part) => part.split(/[^\p{L}\p{M}\p{N}]+/u))
    .filter((word) => word !== '');
  words = words.slice(greetingLength(words.map(plainLetters)));

  const set: AssistantModelOutput['set'] = {};
  let named = false;
  let home = false;
  let pounds = false;

  /** The longest phrase at this point that `match` knows; its words are then used up. */
  const take = <T>(match: (phrase: string) => T | undefined, from = 0): T | undefined => {
    for (let length = Math.min(LONGEST, words.length - from); length > 0; length -= 1) {
      const phrase = words
        .slice(from, from + length)
        .map(plainLetters)
        .join(' ');
      const value = match(phrase);
      if (value === undefined) continue;
      words = [...words.slice(0, from), ...words.slice(from + length)];
      return value;
    }
    return undefined;
  };
  const oneOf = (phrases: ReadonlySet<string>) => (phrase: string) =>
    phrases.has(phrase) ? true : undefined;
  const number = (): Decimal | undefined =>
    take((phrase) => {
      if (/^\d+(?:d\d+)?$/.test(phrase)) return new Decimal(phrase.replace('d', '.'));
      const value = NUMBERS.get(phrase) ?? NUMBERS.get(phrase.replace(/^ب/, ''));
      return value === undefined ? undefined : new Decimal(value);
    });
  /** 30 million pounds; null when it is not a whole price. */
  const amount = (): number | null => {
    const value =
      number() ?? (SCALES.has(plainLetters(words[0] ?? '')) ? new Decimal(1) : undefined);
    if (value === undefined) return null;
    const scale = take((phrase) => SCALES.get(phrase));
    const price = value.times(scale ?? 1);
    if (!price.isInteger() || (scale === undefined && price.lessThan(WRITTEN_OUT))) return null;
    if (take(oneOf(POUNDS))) pounds = true;
    return price.toNumber();
  };
  /** One bound of the price; a second one of the same kind is not a plain search. */
  const bound = (field: 'price_min' | 'price_max', value: number | null): boolean => {
    if (value === null || set[field] !== undefined) return false;
    set[field] = value;
    named = true;
    return true;
  };

  while (words.length > 0) {
    // A place first: «ريف دمشق» before دمشق, and with «ب» or «في» before it.
    const place = take((phrase) => {
      const together = phrase.replaceAll(' ', '');
      for (const name of [together, together.replace(/^ب/, '')]) {
        const known =
          placeOf.get(name) ??
          placeOf.get(name.replace(/^(?:ال|al)/, '')) ??
          placeOf.get(plainLetters(withoutArticle(placeName(name))));
        if (known) return known;
      }
      return undefined;
    });
    if (place !== undefined) {
      if (set.places) return null;
      set.places = [place];
      named = true;
      continue;
    }

    const type = take((phrase) => HOMES.get(phrase));
    if (type !== undefined) {
      if (home || (type !== null && !types.includes(type))) return null;
      home = true;
      if (type !== null) set.property_type = type;
      continue;
    }
    if (take(oneOf(STUDIOS))) {
      if (set.bedrooms_min !== undefined) return null;
      Object.assign(set, { bedrooms_min: 0, bedrooms_max: 0 });
      home = true;
      continue;
    }
    if (take(oneOf(TWO_ROOMS))) {
      if (set.bedrooms_min !== undefined) return null;
      set.bedrooms_min = 2;
      named = true;
      take(oneOf(SALON));
      continue;
    }
    if (take(oneOf(AT_MOST))) {
      if (!bound('price_max', amount())) return null;
      continue;
    }
    if (take(oneOf(AT_LEAST))) {
      if (!bound('price_min', amount())) return null;
      continue;
    }

    // A number is rooms, or a price with «كحد أقصى» after it. Anything else about it would be a guess.
    const before = words;
    const count = number();
    if (count !== undefined) {
      if (take(oneOf(ROOMS))) {
        if (set.bedrooms_min !== undefined || !count.isInteger() || count.greaterThan(ROOMS_MAX)) {
          return null;
        }
        set.bedrooms_min = count.toNumber();
        named = true;
        take(oneOf(SALON));
        continue;
      }
      words = before;
      const price = amount();
      const field = take(oneOf(MOST_AFTER))
        ? 'price_max'
        : take(oneOf(LEAST_AFTER))
          ? 'price_min'
          : null;
      if (field === null || !bound(field, price)) return null;
      continue;
    }
    if (take(oneOf(FILLERS))) continue;
    return null;
  }

  if (!home && !named) return null;
  if (hasSearch && !home) return null;
  if (set.price_min != null && set.price_max != null && set.price_min > set.price_max) return null;
  return {
    intent: 'SEARCH_UNITS',
    mode: 'NEW',
    set,
    clear: [],
    topic: null,
    price_unit: 'UNSPECIFIED',
    price_currency: pounds ? 'SYP' : 'NOT_SAID',
  };
}
