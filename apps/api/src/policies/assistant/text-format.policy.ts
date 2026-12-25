import { MARKET, marketDate, type Money, wholeBaseAmount } from '@reih/contracts';
import { arabicCount, type CountedNoun, type Locale, messages } from '@reih/i18n';
import { formatNumber } from '../../support/localization/index.js';

// How the assistant writes numbers, amounts and days (NFR-06, BR-03, BR-04). Its texts are plain, so the
// <ltr> and <auto> tags of the messages become Unicode isolates, the text form of <bdi>.

const LTR = '\u2066';
const AUTO = '\u2068';
const END = '\u2069';

/** A name of the database, which may be Arabic or Latin, in its own direction. */
export const isolated = (text: string): string => `${AUTO}${text}${END}`;
const ltr = (text: string, language: Locale): string =>
  language === 'ar' ? `${LTR}${text}${END}` : text;

/** Fills a message. The tags go first, so a value of the database can never be read as one. */
export function fill(message: string, values: Record<string, string | number> = {}): string {
  return message
    .replace(/<ltr>/g, LTR)
    .replace(/<auto>/g, AUTO)
    .replace(/<\/(?:ltr|auto)>/g, END)
    .replace(/\{(\w+)\}/g, (_all, name: string) => {
      const value = values[name];
      // A forgotten value would show "{price}" to a broker.
      if (value === undefined) throw new Error(`The message has no value for {${name}}`);
      return String(value);
    });
}

/** For speech: the isolates are for the eye, and some voices read them. */
export const spoken = (text: string): string => text.replace(/[\u2066-\u2069]/g, '');

/** "95 م²" */
export const areaText = (sqm: string, language: Locale): string =>
  `${ltr(formatNumber(sqm, language), language)} ${messages[language].units.sqm}`;

/** "27,500,000 ل.س" and "SYP 27,500,000", in whole pounds (owner decision of 2026-12-18). */
export function sypText(syp: string, language: Locale): string {
  const amount = ltr(formatNumber(wholeBaseAmount(syp), language, 0), language);
  const { syp: label } = messages[language].catalogPdf;
  return language === 'ar' ? `${amount} ${label}` : `${label} ${amount}`;
}

/** An amount in another currency: "EUR 1,234.50", with two decimals or none. */
export const foreignText = (amount: string, currency: string, language: Locale): string =>
  ltr(`${currency} ${formatNumber(amount, language).replace(/\.\d$/, '$&0')}`, language);

/** BR-03: the SYP price, with the converted one beside it. */
export function moneyText({ syp, converted }: Money, language: Locale): string {
  const price = sypText(syp, language);
  if (!converted) return price;
  return `${price} (${foreignText(converted.amount, converted.currency, language)})`;
}

const MONTHS: Record<Locale, Intl.DateTimeFormat> = {
  ar: new Intl.DateTimeFormat(MARKET.intlLocales.ar, { month: 'long', timeZone: 'UTC' }),
  en: new Intl.DateTimeFormat(MARKET.intlLocales.en, { month: 'short', timeZone: 'UTC' }),
};
/** A day of Syria (YYYY-MM-DD) as "15 كانون الأول 2026" or "15 Dec 2026". */
export function dayText(day: string, language: Locale): string {
  const date = new Date(`${day}T00:00:00Z`);
  return `${date.getUTCDate()} ${MONTHS[language].format(date)} ${date.getUTCFullYear()}`;
}

/** "4 وحدات", «3 مشاريع»: the form of the noun follows the number. */
export function countText(
  noun: keyof (typeof messages)['en']['assistant']['counts'],
  count: number,
  language: Locale,
): string {
  const { counts } = messages[language].assistant;
  const forms: Partial<Record<Intl.LDMLPluralRule, string>> = counts[noun];
  const rule = new Intl.PluralRules(language).select(count);
  return fill(forms[rule] ?? counts[noun].other, {
    count: formatNumber(String(count), language, 0),
  });
}
export const unitCount = (count: number, language: Locale) => countText('units', count, language);

const feminine = (noun: Omit<CountedNoun, 'feminine'>): CountedNoun => ({
  ...noun,
  feminine: true,
});

/** An instant in Syria (NFR-06): "25 كانون الأول 2026، 11:00". */
export function timeText(time: Date, language: Locale): string {
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: MARKET.timeZone,
    hour: '2-digit',
    minute: '2-digit',
  }).format(time);
  return `${dayText(marketDate(time), language)}${messages[language].assistant.separator}${clock}`;
}

/** The count for a voice: in words in Arabic, where voices misread digits. */
export function spokenUnitCount(count: number, language: Locale): string {
  return language === 'ar'
    ? arabicCount(BigInt(count), feminine(messages.ar.assistant.unitNoun))
    : unitCount(count, language);
}

/** The SYP price for a voice, in whole pounds: the same amount as on the screen. */
export function spokenSyp(syp: string, language: Locale): string {
  const pounds = wholeBaseAmount(syp);
  return language === 'ar'
    ? arabicCount(BigInt(pounds), feminine(messages.ar.assistant.poundNoun))
    : `${formatNumber(pounds, language, 0)} ${messages.en.assistant.poundNoun.many}`;
}
