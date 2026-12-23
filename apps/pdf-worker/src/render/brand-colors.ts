/**
 * NFR-14: the colours of an agency as text on the white page. An agency chooses its colours freely
 * (FR-AGY-01), and the default gold is 2.4:1 on white, too pale to read. Pure: only what a new PDF is
 * drawn with is chosen here; the saved branding does not change.
 */

/** WCAG 2.1 AA: large text (18 pt, or 14 pt bold), and all other text. */
export const LARGE_TEXT = 3;
export const SMALL_TEXT = 4.5;

/** The colour of the ordinary text of the page, 14.7:1 on white. */
export const DARK_TEXT = '#1f2937';

function luminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** The contrast of a #RRGGBB colour on white, from 1 to 21. */
export const contrastOnWhite = (hex: string): number => 1.05 / (luminance(hex) + 0.05);

/** The colour itself when it can be read, otherwise the primary colour, otherwise the dark text. */
export function readableOnWhite(color: string, primary: string, minimum: number): string {
  return [color, primary].find((candidate) => contrastOnWhite(candidate) >= minimum) ?? DARK_TEXT;
}
