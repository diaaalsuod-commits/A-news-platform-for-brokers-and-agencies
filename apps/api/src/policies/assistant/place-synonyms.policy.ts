import { plainLetters } from './letters.policy.js';

/** What Syrians call a place that has another name in the database. The whole list; the owner adds to it. */
const SYNONYMS: Readonly<Record<string, string>> = {
  الشام: 'دمشق',
  'ريف الشام': 'ريف دمشق',
};
const BY_LETTERS = new Map(
  Object.entries(SYNONYMS).map(([said, name]) => [plainLetters(said), name]),
);

/** The name to look up for a place as the broker wrote it. Any other name stays as it is. */
export const placeName = (text: string): string => BY_LETTERS.get(plainLetters(text)) ?? text;
