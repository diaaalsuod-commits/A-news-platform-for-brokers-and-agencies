// FR-CAT-01, FR-CAT-02: how a catalog's items hang together. Pure: no Nest, no database.
//
// A project item (no unit) is a section of the catalog and carries the payment plan shown and a
// note. A unit item belongs under its project's item. Positions order the project items among
// themselves, and each project's unit items among themselves.

export interface ItemShape {
  id: string;
  projectId: string;
  unitId: string | null;
  position: number;
}

export interface ProjectGroup<T extends ItemShape> {
  project: T;
  units: T[];
}

const byPosition = <T extends ItemShape>(a: T, b: T) => a.position - b.position;

/**
 * The items as sections: projects in their order, each with its units in theirs. A unit whose project
 * item is missing (never written by the API) is left out rather than shown loose.
 */
export function groupItems<T extends ItemShape>(items: readonly T[]): ProjectGroup<T>[] {
  const projects = items.filter((item) => item.unitId === null).sort(byPosition);
  return projects.map((project) => ({
    project,
    units: items
      .filter((item) => item.unitId !== null && item.projectId === project.projectId)
      .sort(byPosition),
  }));
}

/** The items one level holds: the project items, or the unit items of one project. */
export function levelOf<T extends ItemShape>(items: readonly T[], projectItem: T | null): T[] {
  return projectItem === null
    ? items.filter((item) => item.unitId === null)
    : items.filter((item) => item.unitId !== null && item.projectId === projectItem.projectId);
}

/** The position a new item takes: after the last one of its level. */
export function nextPosition(level: readonly ItemShape[]): number {
  return level.reduce((highest, item) => Math.max(highest, item.position + 1), 0);
}

/** FR-CAT-02: a new order must name every item of the level exactly once, and nothing else. */
export function isExactOrder(level: readonly ItemShape[], itemIds: readonly string[]): boolean {
  if (new Set(itemIds).size !== itemIds.length || itemIds.length !== level.length) return false;
  const ids = new Set(level.map((item) => item.id));
  return itemIds.every((id) => ids.has(id));
}

/** The items a removal takes: a project item takes its units with it. */
export function removedWith<T extends ItemShape>(items: readonly T[], removed: T): T[] {
  return removed.unitId === null
    ? items.filter((item) => item.projectId === removed.projectId)
    : [removed];
}
