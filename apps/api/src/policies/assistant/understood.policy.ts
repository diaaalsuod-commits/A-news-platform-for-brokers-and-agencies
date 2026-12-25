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
  ['PRICE_ASC', word('رخيص[ةه]?|رخاص|اقتصادي[ةه]?|cheap|affordable|inexpensive')],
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
  const room = ROOM.exec(message)?.[1];
  const upToOneBedroom = set.bedrooms_max === 1 && !set.bedrooms_min;
  return [
    ...(room && upToOneBedroom ? [fill(copy.room, { word: isolated(room) })] : []),
    ...(used ? [fill(copy[used.sort], { word: used.word })] : []),
    // One order at a time: the other word is not quietly dropped.
    ...(used
      ? said
          .filter((other) => other !== used)
          .map((other) => fill(copy.secondOrder, { word: other.word }))
      : []),
  ];
}

const WISHES_MAX = 3;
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
  return wishes.slice(0, WISHES_MAX);
}

/** Says plainly which wish was not used, and why. */
export function wishNotes(wishes: readonly string[], language: Locale): string[] {
  const copy = messages[language].assistant.understood;
  const list = (part: readonly string[]) =>
    part.map((wish) => `«${isolated(wish)}»`).join(messages[language].assistant.separator);
  const onCard = wishes.filter((wish) => ON_THE_CARD.test(wish));
  const unknown = wishes.filter((wish) => !ON_THE_CARD.test(wish));
  return [
    ...(unknown.length > 0 ? [fill(copy.notStored, { wishes: list(unknown) })] : []),
    ...(onCard.length > 0 ? [fill(copy.onTheCard, { wishes: list(onCard) })] : []),
  ];
}
