const ARABIC_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;
/** The ends are loose: masking a word too much costs nothing. */
const EMAIL = /[^\s@<>()،,;]+@[^\s@<>()،,;]+\.[^\s@<>()،,;]+/g;

/** What people put between the digits of a phone number. A slash or a comma is a date or an amount. */
const GAP = '[\\s().-]*';
const digits = (least: number, most: number) => `(?:${GAP}\\d){${least},${most}}(?!\\d)`;
const PHONES = [
  // +963 944 123 456, 00963 11 222 3344; then any other international number.
  `(?:\\+|(?<!\\d)00)${GAP}963${digits(8, 9)}`,
  `(?:\\+|(?<!\\d)00)${GAP}\\d${digits(6, 13)}`,
  // 0944 123 456, (011) 222 3344: no amount starts with a zero.
  `\\(?(?<![\\d.,])0\\d${digits(5, 8)}`,
  // 963 944 123 456 and 944 123 456, without the plus or the zero. 900 000 000 is an amount.
  `(?<!\\d)(?:963[\\s-]*)?9\\d{2}[\\s-]?\\d{3}[\\s-]?(?!000)\\d{3}(?!\\d)`,
  // 222-3344, 11-222-3344. A range has longer halves: 2027-2028, 100000-200000.
  `(?<!\\d)(?:\\d{1,4}-)?\\d{3}-\\d{4}(?!\\d)`,
].map((pattern) => new RegExp(pattern, 'g'));

/**
 * NFR-18: what leaves the server holds no phone number and no email address. Digits become 0 to 9, the
 * same amount in every spelling. «30000000», «30 000 000» and "30,000,000" stay.
 */
export function maskContacts(message: string): string {
  const latin = message.replace(ARABIC_DIGITS, (digit) => String(digit.charCodeAt(0) & 0xf));
  return PHONES.reduce(
    (text, phone) => text.replace(phone, '[phone]'),
    latin.replace(EMAIL, '[email]'),
  );
}
