/** An item of one of admin's lists, as far as its place in the list goes. */
export interface ListItem {
  id: string;
  nameEn: string;
  sortOrder: number | null;
  bedrooms: number | null;
}

/**
 * The order of admin's lists (FR-ADM-04): its sort order, then the bedrooms of a layout, so a
 * studio comes before one bedroom (FR-UNT-01), then the English name.
 */
export function byListOrder(a: ListItem, b: ListItem): number {
  return (
    (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
    (a.bedrooms ?? 0) - (b.bedrooms ?? 0) ||
    a.nameEn.localeCompare(b.nameEn, 'en') ||
    a.id.localeCompare(b.id)
  );
}
