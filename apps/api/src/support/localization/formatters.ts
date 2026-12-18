import { MARKET } from '@reih/contracts';
import { type Locale, messages } from '@reih/i18n';

const INTL_LOCALE: Record<Locale, string> = MARKET.intlLocales;
const TIME_ZONE = MARKET.timeZone; // NFR-06

// Intl formats a decimal string exactly; passing it through a number would lose digits.
const decimal = (value: string) => value as Intl.StringNumericLiteral;

export function formatNumber(value: string, lang: Locale, maximumFractionDigits = 2): string {
  return new Intl.NumberFormat(INTL_LOCALE[lang], { maximumFractionDigits }).format(decimal(value));
}

export function formatCurrency(amount: string, currencyCode: string, lang: Locale): string {
  return new Intl.NumberFormat(INTL_LOCALE[lang], {
    style: 'currency',
    currency: currencyCode,
  }).format(decimal(amount));
}

/** An area in m², the only area unit (FR-LOC-02, BR-04). */
export function formatArea(sqm: string, lang: Locale): string {
  return `${formatNumber(sqm, lang)} ${messages[lang].units.sqm}`;
}

export function formatDate(date: Date, lang: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[lang], {
    dateStyle: 'medium',
    timeZone: TIME_ZONE,
  }).format(date);
}

export function formatDateTime(date: Date, lang: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[lang], {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: TIME_ZONE,
  }).format(date);
}
