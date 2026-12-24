/** A stored name that may be the one meant. `similarity` is of the normalised letters, 0 to 1. */
export interface NameCandidate {
  exact: boolean;
  similarity: number;
}

export type NameMatch<T> =
  { outcome: 'found'; value: T } | { outcome: 'ambiguous'; options: T[] } | { outcome: 'none' };

/**
 * Below this a name has nothing to do with what was asked. Short Arabic names share few trigrams: «المزعة» is
 * 0.29 from «المزة» and 0.38 from «المزرعة», and either may be meant.
 */
export const SIMILARITY_FLOOR = 0.25;
/** From this on, a name far ahead of the others is taken without asking. */
const SURE = 0.5;
const AHEAD = 0.15;
const OPTIONS_MAX = 3;

/**
 * C8 of docs/plans/ai-assistant.md: the same normalised letters first; otherwise the most similar name,
 * when it is similar enough and no other comes close; otherwise the broker is asked (FR-AIA-05).
 */
export function matchName<T extends NameCandidate>(candidates: readonly T[]): NameMatch<T> {
  const exact = candidates.filter((candidate) => candidate.exact);
  const [only, ...others] = exact;
  if (only && others.length === 0) return { outcome: 'found', value: only };
  if (only) return { outcome: 'ambiguous', options: exact.slice(0, OPTIONS_MAX) };

  const similar = candidates
    .filter(({ similarity }) => similarity >= SIMILARITY_FLOOR)
    .sort((a, b) => b.similarity - a.similarity);
  const [best, second] = similar;
  if (!best) return { outcome: 'none' };
  if (best.similarity >= SURE && best.similarity - (second?.similarity ?? 0) >= AHEAD) {
    return { outcome: 'found', value: best };
  }
  return { outcome: 'ambiguous', options: similar.slice(0, OPTIONS_MAX) };
}
