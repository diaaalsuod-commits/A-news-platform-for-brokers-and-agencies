import type { AssistantModelOutput } from '@reih/contracts';
import { type Locale, messages } from '@reih/i18n';
import { plainLetters } from './letters.policy.js';
import { maskContacts } from './masking.policy.js';
import { fill, isolated } from './text-format.policy.js';

type Sort = Exclude<NonNullable<AssistantModelOutput['set']['sort']>, 'NEWEST'>;

/** Before an Arabic word: "and", "in", "the". */
const PREFIX = '(?:[وبل]?ال|[وبل])?';
const word = (pattern: string) => new RegExp(`(?<!\\p{L})${PREFIX}(${pattern})(?!\\p{L})`, 'iu');
/** Words that say no number. They become an order, never a limit that nobody named. */
const VAGUE: readonly [Sort, RegExp][] = [
  ['AREA_ASC', word('[صز]غير[ةه]?|[صز]غار|small|little|tiny|compact')],
  ['AREA_DESC', word('كبير[ةه]?|كبار|واسع[ةه]?|big|large|spacious')],
  [
    'PRICE_ASC',
    word('رخيص[ةه]?|رخاص|اقتصادي[ةه]?|معقول[ةه]?|cheap|affordable|inexpensive|reasonable'),
  ],
  ['PRICE_DESC', word('غالي[ةه]?|expensive')],
];
const ROOM = word('غرف[ةه](?!\\s+نوم\\s+واحد)|room');

/** How a vague word was read, so that a broker can say it otherwise: «فهمت "صغيرة" على أنها الأصغر مساحة». */
export function vagueNotes(
  message: string,
  { set }: AssistantModelOutput,
  language: Locale,
): string[] {
  const copy = messages[language].assistant.understood;
  const said = VAGUE.flatMap(([sort, pattern]) => {
    const found = pattern.exec(message)?.[1];
    return found ? [{ sort, word: isolated(found) }] : [];
  });
  const used = said.find(({ sort }) => sort === set.sort);
  // What the message says of a price or a size with a number, or with the order that was taken, is not lost.
  const heard = { AREA: set.area_min_m2 ?? set.area_max_m2, PRICE: set.price_min ?? set.price_max };
  const dropped = said.filter(({ sort }) => {
    const about = sort.startsWith('AREA') ? 'AREA' : 'PRICE';
    return heard[about] == null && !set.sort?.startsWith(about);
  });
  const room = ROOM.exec(message)?.[1];
  const upToOneBedroom = set.bedrooms_max === 1 && !set.bedrooms_min;
  return [
    ...(room && upToOneBedroom ? [fill(copy.room, { word: isolated(room) })] : []),
    ...(used ? [fill(copy[used.sort], { word: used.word })] : []),
    // One order at a time: the other word is not quietly dropped.
    ...dropped.map(({ word: other }) =>
      fill(set.sort ? copy.secondOrder : copy.notUsed, { word: other }),
    ),
  ];
}

const WISHES_MAX = 3;
/** REIH sells. A question about renting must never be answered as if it had not been one. */
const RENT = /(?<!\p{L})(?:و?(?:بال|ال|لل|ب|ل))?([إاأآ]ي?جار|استئجار|rent|rental|lease)(?!\p{L})/iu;
/** "Anywhere but Damascus": no filter leaves something out. */
const EXCEPT = /(?<!\p{L})(?:غير|ما ?عدا|except|other than|not in|but not)(?!\p{L})/iu;
/** Stored with a unit and shown on its card, but no filter of the search. */
const ON_THE_CARD = /إطلال|اطلال|مطل|مفروش|فرش|view|overlook|furnish/i;

/**
 * Wishes the model found and no filter has. Its words are taken only when the broker wrote them (BR-17), with
 * no phone number or email in them.
 */
export function acceptedWishes(message: string, words: readonly string[] | null | undefined) {
  const said = plainLetters(message);
  const wishes = [...new Set((words ?? []).map((wish) => maskContacts(wish.trim())))].filter(
    (wish) => {
      const letters = plainLetters(wish);
      return letters.length >= 2 && said.includes(letters);
    },
  );
  const rent = RENT.exec(message)?.[1];
  // The model may spell it in another way than the broker, or forget it.
  if (rent && !wishes.some((wish) => RENT.test(wish))) wishes.unshift(rent);
  return wishes.slice(0, WISHES_MAX);
}

/** Says plainly which wish was not used, and why. */
export function wishNotes(wishes: readonly string[], language: Locale): string[] {
  const copy = messages[language].assistant.understood;
  const list = (part: readonly string[]) =>
    part
      .map((wish) => fill(copy.quoted, { words: isolated(wish) }))
      .join(messages[language].assistant.separator);
  const except = wishes.filter((wish) => EXCEPT.test(wish));
  const others = wishes.filter((wish) => !EXCEPT.test(wish));
  const onCard = others.filter((wish) => ON_THE_CARD.test(wish));
  const unknown = others.filter((wish) => !ON_THE_CARD.test(wish));
  return [
    ...(except.length > 0 ? [fill(copy.exception, { wishes: list(except) })] : []),
    ...(unknown.length > 0 ? [fill(copy.notStored, { wishes: list(unknown) })] : []),
    ...(onCard.length > 0 ? [fill(copy.onTheCard, { wishes: list(onCard) })] : []),
  ];
}
