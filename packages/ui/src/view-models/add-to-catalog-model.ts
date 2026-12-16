import type { CatalogItemAdded, CatalogSummary } from '@reih/contracts';

/** The catalog chosen last in this browser tab, chosen again the next time (two clicks per unit). */
export const LAST_CATALOG_KEY = 'reih.catalogs.last';

/** The dialog's choice: one of the broker's catalogs, or a new one. */
export type CatalogChoice = { kind: 'existing'; id: string } | { kind: 'new' };

/**
 * FR-CAT-01: the choice the dialog opens with: the catalog used last when it is still listed, else
 * the most recently changed one, else a new catalog.
 */
export function initialChoice(
  catalogs: readonly Pick<CatalogSummary, 'id'>[],
  remembered: string | null,
): CatalogChoice {
  if (remembered && catalogs.some((catalog) => catalog.id === remembered)) {
    return { kind: 'existing', id: remembered };
  }
  const first = catalogs[0];
  return first ? { kind: 'existing', id: first.id } : { kind: 'new' };
}

/** The radio value of a choice; "new" can never be a catalog id (ids are UUIDs). */
export function choiceValue(choice: CatalogChoice): string {
  return choice.kind === 'new' ? 'new' : choice.id;
}

export function choiceFrom(value: string): CatalogChoice {
  return value === 'new' ? { kind: 'new' } : { kind: 'existing', id: value };
}

/** FR-CAT-01: the catalog's counter after an add, every project and unit item. */
export function itemCount(added: Pick<CatalogItemAdded, 'projectCount' | 'unitCount'>): number {
  return added.projectCount + added.unitCount;
}
