import { MARKET } from '@reih/contracts';
import type { ReactNode } from 'react';

/**
 * Rich-text tags for next-intl's t.rich() (CLAUDE.md, Frontend conventions). <ltr> wraps numbers and
 * Latin tokens inside Arabic text in <bdi dir="ltr">. <auto> wraps a date or a quarter, which holds words
 * of the screen's language, in <bdi>: it is isolated and keeps the direction of its own text.
 */
export const richTags = {
  ltr: (chunks: ReactNode) => <bdi dir="ltr">{chunks}</bdi>,
  auto: (chunks: ReactNode) => <bdi>{chunks}</bdi>,
  strong: (chunks: ReactNode) => <strong>{chunks}</strong>,
};

/** richTags with the market's example phone number, for the {example} of the phone hints. */
export const phoneHintValues = { ...richTags, example: MARKET.phoneExample };

/**
 * richTags with the market's bounding box, for the {west} {east} {south} {north} of the point hints.
 * Strings, not numbers: next-intl would format a number in the page's locale (Arabic digits in ar).
 */
export const boundsHintValues = {
  ...richTags,
  west: String(MARKET.bounds.west),
  east: String(MARKET.bounds.east),
  south: String(MARKET.bounds.south),
  north: String(MARKET.bounds.north),
};

const LEFT_TO_RIGHT_ISOLATE = String.fromCharCode(0x2066);
const POP_DIRECTIONAL_ISOLATE = String.fromCharCode(0x2069);

/**
 * The same <ltr> tag for t.markup(), whose result is text: a tagged message used as a value of
 * another message (t.rich takes only text values). The Unicode isolate characters do what
 * <bdi dir="ltr"> does.
 */
export const ltrMarkup = {
  ltr: (chunks: string) => `${LEFT_TO_RIGHT_ISOLATE}${chunks}${POP_DIRECTIONAL_ISOLATE}`,
};

/** A number or Latin token placed inside text of either language (a date: components/dates.tsx). */
export function Ltr({ children }: { children: ReactNode }) {
  return <bdi dir="ltr">{children}</bdi>;
}
