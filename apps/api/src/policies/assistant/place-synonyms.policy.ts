/** What Syrians call a place that has another name in the database. The whole list; the owner adds to it. */
const SYNONYMS: Readonly<Record<string, string>> = {
  الشام: 'دمشق',
  'ريف الشام': 'ريف دمشق',
};

/** The name to look up for a place as the broker wrote it. Any other name stays as it is. */
export function placeName(text: string): string {
  const name = text
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return Object.hasOwn(SYNONYMS, name) ? (SYNONYMS[name] as string) : text;
}
