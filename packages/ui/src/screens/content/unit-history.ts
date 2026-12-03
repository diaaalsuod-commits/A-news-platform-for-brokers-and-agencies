import type { UnitHistoryEntry } from '@reih/contracts';

/**
 * Who made a unit history entry, as the History dialog says it (FR-DAT-09, P4.4 rule 5): "you" for
 * the logged-in user, otherwise the display name the API sent, otherwise "an operator" (no name set).
 */
export type HistoryAuthor = { kind: 'you' } | { kind: 'name'; name: string } | { kind: 'operator' };

export function historyAuthor(
  entry: Pick<UnitHistoryEntry, 'changedBy' | 'changedByName'>,
  me: string | null | undefined,
): HistoryAuthor {
  if (me && entry.changedBy === me) return { kind: 'you' };
  const name = entry.changedByName?.trim();
  return name ? { kind: 'name', name } : { kind: 'operator' };
}
