import type { ReactNode } from 'react';

/**
 * Rich-text tags for next-intl's t.rich(). <ltr> wraps numbers, dates and Latin tokens inside
 * Arabic text in <bdi dir="ltr"> (CLAUDE.md, Frontend conventions).
 */
export const richTags = {
  ltr: (chunks: ReactNode) => <bdi dir="ltr">{chunks}</bdi>,
  strong: (chunks: ReactNode) => <strong>{chunks}</strong>,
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

/** A number, date or Latin token placed inside text of either language. */
export function Ltr({ children }: { children: ReactNode }) {
  return <bdi dir="ltr">{children}</bdi>;
}
