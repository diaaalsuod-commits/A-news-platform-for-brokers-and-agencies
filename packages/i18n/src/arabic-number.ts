/** A noun as Arabic counts it. */
export interface CountedNoun {
  one: string;
  two: string;
  /** After 3 to 10. */
  few: string;
  /** After 11 to 99. */
  many: string;
  feminine: boolean;
}

interface Scale extends CountedNoun {
  /** The dual before the counted noun: «مليونا ليرة». */
  twoOf: string;
}

const HUNDREDS = [
  '',
  'مئة',
  'مئتان',
  'ثلاثمئة',
  'أربعمئة',
  'خمسمئة',
  'ستمئة',
  'سبعمئة',
  'ثمانمئة',
  'تسعمئة',
];
const TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
/** Beside a masculine noun; the numbers 3 to 10 take the opposite form of their noun. */
const MASCULINE = [
  '',
  'واحد',
  'اثنان',
  'ثلاثة',
  'أربعة',
  'خمسة',
  'ستة',
  'سبعة',
  'ثمانية',
  'تسعة',
  'عشرة',
  'أحد عشر',
  'اثنا عشر',
];
const FEMININE = [
  '',
  'واحدة',
  'اثنتان',
  'ثلاث',
  'أربع',
  'خمس',
  'ست',
  'سبع',
  'ثماني',
  'تسع',
  'عشر',
  'إحدى عشرة',
  'اثنتا عشرة',
];

const SCALES: readonly [bigint, Scale][] = [
  [
    1_000_000_000n,
    {
      one: 'مليار',
      two: 'ملياران',
      twoOf: 'مليارا',
      few: 'مليارات',
      many: 'مليارًا',
      feminine: false,
    },
  ],
  [
    1_000_000n,
    {
      one: 'مليون',
      two: 'مليونان',
      twoOf: 'مليونا',
      few: 'ملايين',
      many: 'مليونًا',
      feminine: false,
    },
  ],
  [
    1_000n,
    { one: 'ألف', two: 'ألفان', twoOf: 'ألفا', few: 'آلاف', many: 'ألفًا', feminine: false },
  ],
];

/** 1 to 99 */
function belowHundred(value: number, feminine: boolean): string {
  const words = feminine ? FEMININE : MASCULINE;
  const small = words[value];
  if (small !== undefined) return small;
  const unit = words[value % 10] as string;
  if (value < 20) return `${unit} ${feminine ? 'عشرة' : 'عشر'}`;
  const ten = TENS[Math.floor(value / 10)] as string;
  return unit ? `${unit} و${ten}` : ten;
}

/**
 * 1 to 999 of a noun. `before` is true when the counted noun follows the scale word, which then has no
 * ending of its own: «خمسة وعشرون مليون ليرة», but «خمسة وعشرون مليونًا وألف ليرة».
 */
function counted(value: number, noun: CountedNoun & { twoOf?: string }, before: boolean): string {
  const hundreds = Math.floor(value / 100);
  const rest = value % 100;
  const two = before ? (noun.twoOf ?? noun.two) : noun.two;
  // «مئتا مليون»: the dual loses its ending before a noun.
  const roundHundreds = hundreds === 2 ? 'مئتا' : (HUNDREDS[hundreds] as string);
  if (rest === 0) return `${roundHundreds} ${noun.one}`;
  if (rest <= 2) {
    const last = rest === 1 ? noun.one : two;
    return hundreds === 0 ? last : `${roundHundreds} ${noun.one} و${last}`;
  }
  const words = belowHundred(rest, noun.feminine);
  const whole = hundreds === 0 ? words : `${HUNDREDS[hundreds]} و${words}`;
  if (rest <= 10) return `${whole} ${noun.few}`;
  return `${whole} ${before ? noun.one : noun.many}`;
}

/**
 * FR-AIA-06: a whole number with its noun in Arabic words, for speech: 27,500,000 of «ليرة سورية» is
 * «سبعة وعشرون مليونًا وخمسمئة ألف ليرة سورية». Up to 999,999,999,999.
 */
export function arabicCount(value: bigint, noun: CountedNoun): string {
  if (value < 0n || value >= 1_000_000_000_000n) throw new RangeError('Number out of range');
  if (value === 0n) return `صفر ${noun.one}`;
  if (value === 1n) return `${noun.one} ${noun.feminine ? 'واحدة' : 'واحد'}`;

  const parts: string[] = [];
  let left = value;
  for (const [size, scale] of SCALES) {
    const count = Number(left / size);
    left %= size;
    if (count > 0) parts.push(counted(count, scale, left === 0n));
  }
  if (left === 0n) return `${parts.join(' و')} ${noun.one}`;
  const last = Number(left);
  // «ألف ليرة وليرة»: after a round number, 1 and 2 are said with the noun again.
  if (parts.length > 0 && last <= 2) {
    const [round, tail] = [arabicCount(value - left, noun), last === 1 ? noun.one : noun.two];
    return `${round} و${tail}`;
  }
  // Nothing follows the noun, so it keeps its ending.
  return [...parts, counted(last, noun, false)].join(' و');
}
