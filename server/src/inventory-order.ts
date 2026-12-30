// Stable inventory ordering: every item keeps its catalog slot forever.
// DB row order is NOT stable (an UPDATE can relocate the row in
// Postgres), which made balls/items shuffle places after every throw
// or use. Sorting by the catalog order (shop_items.sort, id) means a
// depleted item disappears, the rest advance, and a restocked item
// returns to its original slot.
export function sortByCatalog<T extends { itemId: string }>(
  rows: T[], catalogIds: string[],
): T[] {
  const rank = new Map(catalogIds.map((id, i) => [id, i]));
  return [...rows].sort((a, b) => {
    const ra = rank.get(a.itemId), rb = rank.get(b.itemId);
    if (ra !== undefined && rb !== undefined) return ra - rb;
    if (ra !== undefined) return -1;
    if (rb !== undefined) return 1;
    return a.itemId.localeCompare(b.itemId);
  });
}
