/**
 * A text by its letters alone, as content's name search compares names (plainName in project-read.repository.ts):
 * without the spelling differences of ة/ه, أ إ آ/ا, ى/ي, and without marks, spaces and signs.
 */
export const plainLetters = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/[^\p{L}\p{N}]/gu, '');
