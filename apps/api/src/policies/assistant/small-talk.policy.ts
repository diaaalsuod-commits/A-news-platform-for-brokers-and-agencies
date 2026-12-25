import type { Locale } from '@reih/i18n';
import { plainLetters } from './letters.policy.js';

/** What gets a fixed warm reply when no language model answers; normally the model says it in its own words. */
export type SmallTalk = 'greeting' | 'howAreYou' | 'name' | 'thanks' | 'goodbye' | 'help';

/** In the order of what a message is about: "hello, who are you?" asks for a name. */
const PHRASES: readonly [SmallTalk, readonly string[]][] = [
  [
    'help',
    [
      'ساعدني',
      'مساعدة',
      'بدي مساعدة',
      'ماذا تستطيع',
      'ماذا تستطيع أن تفعل',
      'شو بتعمل',
      'شو بتقدر تعمل',
      'كيف بتساعدني',
      'كيف فيك تساعدني',
      'help',
      'help me',
      'what can you do',
      'how can you help',
      'how can you help me',
    ],
  ],
  [
    'name',
    [
      'ما اسمك',
      'شو اسمك',
      'من أنت',
      'مين أنت',
      'مين انتي',
      'مين حضرتك',
      'what is your name',
      'whats your name',
      'who are you',
    ],
  ],
  [
    'howAreYou',
    [
      'كيف حالك',
      'كيف الحال',
      'كيفك',
      'كيفكم',
      'كيفكن',
      'شلونك',
      'شو أخبارك',
      'شو الأخبار',
      'how are you',
      'how are you doing',
      'how is it going',
    ],
  ],
  [
    'thanks',
    [
      'شكرا',
      'شكرا لك',
      'شكرا جزيلا',
      'مشكور',
      'يسلمو',
      'تسلم',
      'يعطيك العافية',
      'thanks',
      'thank you',
      'many thanks',
    ],
  ],
  [
    'goodbye',
    [
      'مع السلامة',
      'وداعا',
      'إلى اللقاء',
      'باي',
      'تصبح على خير',
      'خاطرك',
      'bye',
      'goodbye',
      'good night',
      'see you',
    ],
  ],
  [
    'greeting',
    [
      'مرحبا',
      'مراحب',
      'أهلا',
      'أهلا وسهلا',
      'أهلين',
      'هلا',
      'هاي',
      'هلو',
      'سلام',
      'السلام عليكم',
      'صباح الخير',
      'مساء الخير',
      'يسعد صباحك',
      'يسعد مساك',
      'hi',
      'hello',
      'hey',
      'good morning',
      'good afternoon',
      'good evening',
    ],
  ],
];
const FILLERS = new Set(
  ['يا', 'صديقي', 'أخي', 'كتير', 'جدا', 'اليوم', 'so', 'much', 'there', 'very', 'today'].map(
    plainLetters,
  ),
);

export const wordsOf = (message: string): string[] =>
  message
    .replace(/['’]/g, '')
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .map(plainLetters)
    .filter((word) => word !== '');

const LONGEST = 5;
const KIND_OF = new Map(
  PHRASES.flatMap(([kind, phrases]) =>
    phrases.map((phrase) => [wordsOf(phrase).join(' '), kind] as const),
  ),
);
/** The words of a greeting may stand before a question. */
export const greetingLength = (words: readonly string[]): number => {
  for (let length = Math.min(LONGEST, words.length); length > 0; length -= 1) {
    if (KIND_OF.get(words.slice(0, length).join(' ')) === 'greeting') return length;
  }
  return 0;
};

/** What a message is, when it is small talk and nothing else; null when a single word is anything more. */
export function smallTalk(message: string): SmallTalk | null {
  const found = new Set<SmallTalk>();
  let words = wordsOf(message);
  while (words.length > 0) {
    let taken = 0;
    for (let length = Math.min(LONGEST, words.length); length > 0 && taken === 0; length -= 1) {
      const kind = KIND_OF.get(words.slice(0, length).join(' '));
      if (!kind) continue;
      found.add(kind);
      taken = length;
    }
    if (taken === 0 && FILLERS.has(words[0] as string)) taken = 1;
    if (taken === 0) return null;
    words = words.slice(taken);
  }
  return PHRASES.find(([kind]) => found.has(kind))?.[0] ?? null;
}

/** The language a message is written in. */
export const languageOf = (message: string): Locale =>
  /[\u0621-\u064A]/.test(message) ? 'ar' : 'en';
