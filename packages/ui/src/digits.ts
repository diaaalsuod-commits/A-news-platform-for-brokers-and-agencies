/**
 * Number fields are text fields with an inputMode, never type="number": Chromium shows the value of
 * a number input with the digits of the browser's own language, so on an Arabic Windows "2029"
 * appears as "٢٠٢٩" even on an English page (docs/decisions.md, 2026-12-05). A number input also
 * turned the digits an Arabic keyboard types into Latin ones; a text field does not, so these
 * helpers do it before the value reaches the schema.
 */

const ARABIC_INDIC_ZERO = 0x0660;
const EXTENDED_ARABIC_INDIC_ZERO = 0x06f0;
const ARABIC_DECIMAL_SEPARATOR = '\u066B';

/** Arabic-Indic and extended Arabic-Indic digits as 0–9, and the Arabic decimal separator as ".". */
export function latinDigits(text: string): string {
  return text.replace(/[\u0660-\u0669\u06F0-\u06F9\u066B]/g, (char) => {
    if (char === ARABIC_DECIMAL_SEPARATOR) return '.';
    const code = char.charCodeAt(0);
    const zero =
      code >= EXTENDED_ARABIC_INDIC_ZERO ? EXTENDED_ARABIC_INDIC_ZERO : ARABIC_INDIC_ZERO;
    return String(code - zero);
  });
}

const isEmpty = (value: unknown) => value === '' || value === null || value === undefined;

/** The number typed in a field; NaN when it is not one, for the schema to refuse. */
export function fieldNumber(value: unknown): number {
  return Number(latinDigits(String(value).trim()));
}

/** An empty number field is "not set" (undefined); anything else is a number for the schema. */
export const asOptionalNumber = (value: unknown) =>
  isEmpty(value) ? undefined : fieldNumber(value);

/** An empty number field clears its value (null), unlike leaving a PATCH field out. */
export const asNullableNumber = (value: unknown) => (isEmpty(value) ? null : fieldNumber(value));
