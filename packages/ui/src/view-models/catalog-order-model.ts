/**
 * FR-CAT-02, NFR-14: the order of one level of a catalog (its projects, or the units of one
 * project). Drag and drop and the up and down buttons both end here, so the two ways give the same
 * order, and the API receives every item of the level once (PUT /catalogs/:id/items/order).
 */

export type MoveDirection = 'up' | 'down';

/** The level's ids with `id` one place up or down; null at the edge or for an unknown id. */
export function moveItem(
  ids: readonly string[],
  id: string,
  direction: MoveDirection,
): string[] | null {
  const from = ids.indexOf(id);
  if (from === -1) return null;
  const to = direction === 'up' ? from - 1 : from + 1;
  if (to < 0 || to >= ids.length) return null;
  const next = [...ids];
  next[from] = ids[to]!;
  next[to] = id;
  return next;
}

/**
 * The level's ids after `dragged` is dropped before or after `target`; null when nothing changes
 * (dropped on itself, in the same place, or an id of another level).
 */
export function dropItem(
  ids: readonly string[],
  dragged: string,
  target: string,
  place: 'before' | 'after',
): string[] | null {
  if (dragged === target || !ids.includes(dragged) || !ids.includes(target)) return null;
  const rest = ids.filter((id) => id !== dragged);
  const at = rest.indexOf(target) + (place === 'after' ? 1 : 0);
  const next = [...rest.slice(0, at), dragged, ...rest.slice(at)];
  return next.every((id, index) => id === ids[index]) ? null : next;
}

/** Whether the item can move up and down; a button at the edge stays focusable but does nothing. */
export function moveLimits(ids: readonly string[], id: string): { up: boolean; down: boolean } {
  const index = ids.indexOf(id);
  return { up: index > 0, down: index !== -1 && index < ids.length - 1 };
}

/** Where the pointer is over a dragged-over item: its first half drops before it. */
export function dropPlace(pointer: number, start: number, size: number): 'before' | 'after' {
  return pointer < start + size / 2 ? 'before' : 'after';
}

/** The order shown: the order just sent, until the reloaded catalog has it. */
export function shownOrder(loaded: readonly string[], sent: readonly string[] | null): string[] {
  if (!sent) return [...loaded];
  const same =
    sent.length === loaded.length && [...sent].sort().join() === [...loaded].sort().join();
  return same ? [...sent] : [...loaded];
}

/** Puts items in the order of `ids`; items whose id is not there keep their place at the end. */
export function inOrder<T>(
  items: readonly T[],
  ids: readonly string[],
  idOf: (item: T) => string,
): T[] {
  const rank = new Map(ids.map((id, index) => [id, index]));
  return [...items].sort(
    (a, b) =>
      (rank.get(idOf(a)) ?? Number.MAX_SAFE_INTEGER) -
      (rank.get(idOf(b)) ?? Number.MAX_SAFE_INTEGER),
  );
}
