import type { AssistantModelOutput } from '@reih/contracts';

const MARKS = /[\u064B-\u0652\u0640\u2066-\u2069]/g;
/** A word of its own, also right after a digit: «30 ل.س», "30SYP"; never inside "compound". */
const word = (pattern: string) => `(?<!\\p{L})(?:${pattern})(?!\\p{L})`;
const POUND = new RegExp(
  [
    // «ليرة», «بالليرة», «ليرات», «ليرتين»; اليرموك has the same first letters.
    'لير[ةهات]',
    word('ل\\s?\\.?\\s?س'),
    word('liras?|lire|pounds?|syp|s\\.?p|l\\.?s'),
    '[£₤]',
  ].join('|'),
  'iu',
);

/** Whether a message names the lira or the pound, in a word, a symbol or a code. */
export const namesPound = (message: string): boolean => POUND.test(message.replace(MARKS, ''));

/**
 * The models sometimes answer SYP for a currency nobody named. In a follow-up of a search in euros that
 * would turn 120 thousand euros into pounds, so without such a word it is NOT_SAID. Any other currency of
 * the model stays.
 */
export const withSaidCurrency = (
  output: AssistantModelOutput,
  message: string,
): AssistantModelOutput =>
  output.price_currency === 'SYP' && !namesPound(message)
    ? { ...output, price_currency: 'NOT_SAID' }
    : output;
