import { BASE_CURRENCY, type LangCode, MARKET, type Money, wholeBaseAmount } from '@reih/contracts';

// NFR-06: numbers, amounts and dates of a catalog in its language. Digits are 0-9 in both languages
// (decision of 2026-12-05), times are shown in the market's time (MARKET.timeZone). The API has already done the money
// math (exact decimal strings); these functions only lay the strings out.

const locales: Record<LangCode, string> = MARKET.intlLocales;

/** Escapes text for HTML. Every value from a snapshot goes through it (or through ltr()). */
export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** A Latin token inside Arabic text, isolated left to right (CLAUDE.md, web and PDF). */
export function ltr(value: string): string {
  return `<bdi dir="ltr">${escapeHtml(value)}</bdi>`;
}

/** What a line never breaks in two: a unit number, a size, one amount with its currency. */
export const whole = (html: string): string => `<span class="whole">${html}</span>`;

/**
 * A decimal string with group separators, without float math: the integer part is grouped as a
 * string, and the fraction is kept when it is not zero.
 */
export function formatDecimal(value: string, language: LangCode, fractionDigits = 2): string {
  const negative = value.startsWith('-');
  const [whole = '0', fraction = ''] = (negative ? value.slice(1) : value).split('.');
  const separator =
    new Intl.NumberFormat(locales[language])
      .formatToParts(1000)
      .find((part) => part.type === 'group')?.value ?? ',';
  const decimal =
    new Intl.NumberFormat(locales[language])
      .formatToParts(1.5)
      .find((part) => part.type === 'decimal')?.value ?? '.';
  const grouped = whole.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, separator);
  const shown = fraction.slice(0, fractionDigits).replace(/0+$/, '');
  return `${negative ? '-' : ''}${grouped}${shown ? `${decimal}${shown}` : ''}`;
}

/**
 * NFR-06: a percentage as people write it, without trailing zeros and the same in both languages
 * (Latin digits, "." decimal): "60.00" -> "60%", "12.50" -> "12.5%", "33.33" -> "33.33%".
 */
export function formatPercent(value: string, language: LangCode): string {
  return `${formatDecimal(value, language, 2)}%`;
}

/**
 * An amount with its currency: "SYP 2,180,000" in English, "2,180,000 ل.س" in Arabic. The base
 * currency is printed in whole pounds (wholeBaseAmount, rounded half up, BR-03); a converted amount
 * keeps its decimals.
 */
export function formatAmount(
  amount: string,
  currency: string,
  language: LangCode,
  sypLabel: string,
): string {
  // Money has two decimals or none, as on the screens: "1,968.50", never "1,968.5".
  const number = formatDecimal(
    currency === BASE_CURRENCY ? wholeBaseAmount(amount) : amount,
    language,
  ).replace(/\.\d$/, '$&0');
  if (language === 'en') return escapeHtml(`${currency} ${number}`);
  return currency === BASE_CURRENCY
    ? `${ltr(number)} ${escapeHtml(sypLabel)}`
    : ltr(`${currency} ${number}`);
}

/** BR-03: the SYP amount, with the converted one beside it; a line may break between the two only. */
export function formatMoney(money: Money, language: LangCode, sypLabel: string): string {
  const syp = whole(formatAmount(money.syp, BASE_CURRENCY, language, sypLabel));
  if (!money.converted) return syp;
  const converted = formatAmount(
    money.converted.amount,
    money.converted.currency,
    language,
    sypLabel,
  );
  return `${syp} <span class="converted whole">≈ ${converted}</span>`;
}

/** An area in m² (BR-04), with the unit's label. */
export function formatArea(value: string, language: LangCode, label: string): string {
  const number = formatDecimal(value, language, 2);
  return whole(
    language === 'ar' ? `${ltr(number)} ${escapeHtml(label)}` : escapeHtml(`${number} ${label}`),
  );
}

/**
 * A date inside a sentence or a list, isolated in its own direction: next to a name in Latin letters, its
 * day would otherwise join the name ("Marina Heights 9 …").
 */
export const isolated = (text: string): string => `<bdi>${escapeHtml(text)}</bdi>`;

/** A calendar day (YYYY-MM-DD) as "21 October 2026" / "21 تشرين الأول 2026". */
export function formatDay(day: string, language: LangCode): string {
  const date = new Date(`${day}T12:00:00Z`);
  return new Intl.DateTimeFormat(locales[language], {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: MARKET.timeZone,
  }).format(date);
}

/** An instant as its calendar day in the market. */
export function formatInstantDay(iso: string, language: LangCode): string {
  return new Intl.DateTimeFormat(locales[language], {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: MARKET.timeZone,
  }).format(new Date(iso));
}

/** {name}-style placeholders of packages/i18n, with the values already safe for HTML. */
export function fill(template: string, values: Record<string, string | number>): string {
  return escapeHtml(template).replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  );
}
