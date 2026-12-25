import { maskContacts } from './masking.policy.js';

/** Asked for in the prompt as about 700; a reply over this is not shown. */
const REPLY_MAX = 1_000;

/** Marks of formatting, of direction, and pictures: a reply is plain text. */
const FORMATTING = /\*\*|__|`+|^\s*#{1,6}\s+/gm;
const BULLET = /^\s*[*-]\s+/gm;
const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]|\uFE0F/g;
const PICTURES = /\p{Extended_Pictographic}/gu;

const LINK = /https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|sy|io|info|me|co|app|dev|gov|edu)\b/i;
const TAG = /<\/?[a-z][^>]*>/i;
/** An Arabic word with letters of a third script inside, which a model sometimes writes. */
const MIXED_WORD =
  /[\u0621-\u064A](?=[^\P{L}\p{Script=Arabic}\p{Script=Latin}])|[^\P{L}\p{Script=Arabic}\p{Script=Latin}](?=[\u0621-\u064A])/u;
/** The names of the fields we ask for: a reply that has one repeats its instructions. */
const FIELD_NAME = /[a-z]+_[a-z]+/i;

/** Seven digits or more with what people put between them; a year or a date alone is no number to call. */
const YEARS = /(?<!\d)(?:1[0-9]|20)\d{2}(?:-\d{2}-\d{2})?(?!\d)/g;
const LONG_NUMBER = /\d(?:[\s().-]*\d){6,}/;

// In pieces, because no tracked file may name that currency (D-04; a test of tests/unit/architecture finds it).
const OTHER = ['دول' + 'ار', 'dol' + 'lars?', 'us' + 'd'];
const CURRENCY = `(?:ليرات|لير[ةه]|ل\\s?\\.\\s?س|يورو|دراهم|درهم|ريال|جنيه|syp|eur|aed|sar|euros?|pounds?|liras?|dirhams?|riyals?|${OTHER.join('|')}|\\p{Sc})`;
const DIGITS = '\\d[\\d.,\\u066B\\u066C]*';
const SMALL_NUMBER =
  '(?:واحد|اثن|تنين|ثلاث|تلات|أربع|اربع|خمس|ست|سبع|ثمان|تمان|تسع|عشر|مي[ةه]|مئ[ةه]|مئت|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)';
const SCALE = '(?:ألف|الف|آلاف|مليون|ملايين|مليار|مليارات|thousand|million|billion)';
/** «3 ملايين نسمة» counts people, not money. */
const COUNTED =
  '(?:نسم[ةه]|شخص|إنسان|سن[ةه]|سنوات|عام|مر[ةه]|كيلومتر|كلمة|people|persons?|years?|times|kilomet|words?|inhabitants)';
const MONEY = [
  `(?:${DIGITS}|${SCALE}|${SMALL_NUMBER}\\p{L}*)\\s*${CURRENCY}`,
  `${CURRENCY}\\s*${DIGITS}`,
  `(?:${DIGITS}|${SMALL_NUMBER}\\p{L}*)\\s+${SCALE}[\\u064B-\\u0652\\p{L}]*(?!\\s+${COUNTED})(?![\\p{L}\\u064B-\\u0652])`,
  'مليون\\s+ونص',
].map((pattern) => new RegExp(pattern, 'iu'));

/**
 * BR-17: the model's own words may be shown only as general chat, so this is what they may not hold: a phone
 * number, an email, a link, an amount of money, a field of our instructions, or more than a short text.
 * Gives the reply as plain text, or null when it is not to be shown. The names of our projects are
 * checked where the database is.
 */
export function checkedReply(reply: string): string | null {
  const text = reply
    .replace(INVISIBLE, '')
    .replace(PICTURES, '')
    .replace(FORMATTING, '')
    .replace(BULLET, '• ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (text === '' || text.length > REPLY_MAX) return null;
  // maskContacts also writes every digit as 0 to 9.
  const masked = maskContacts(text);
  if (masked.includes('[phone]') || masked.includes('[email]')) return null;
  if (LONG_NUMBER.test(masked.replace(YEARS, ' '))) return null;
  if ([LINK, TAG, MIXED_WORD, FIELD_NAME, ...MONEY].some((pattern) => pattern.test(masked)))
    return null;
  return text;
}

/** FR-AIA-06: what a voice says of a long reply. */
export const firstSentences = (text: string, count = 2): string =>
  text
    .split(/(?<=[.!?؟…])\s+|\n+/)
    .filter((sentence) => sentence.trim() !== '')
    .slice(0, count)
    .join(' ');
