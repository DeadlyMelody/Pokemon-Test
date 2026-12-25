// Shop purchase quantity + bag capacity rules.
// Bag capacity itself lives in the expansion config (bagBaseSlots,
// admin-editable) plus per-user expansion slots (bag_slots_extra,
// bought in the shop services tab) — see serviceState() in index.ts.
// Used slots = total item quantity in the bag.

export const MAX_SHOP_BUY_QTY = 100;

/** Parse a requested purchase quantity. Returns null when invalid
 *  (not a whole number, below 1, or above the per-purchase cap). */
export function parseBuyQty(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === '') return 1;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > MAX_SHOP_BUY_QTY) return null;
  return n;
}

export interface BagFullInfo {
  used: number;
  capacity: number;
  requested: number;
  free: number;
}

/** Null when the purchase fits, otherwise the occupancy details for
 *  the "אין מקום בתיק" popup. */
export function bagFullInfo(used: number, capacity: number, qty: number): BagFullInfo | null {
  const u = Math.max(0, Math.floor(Number(used) || 0));
  const cap = Math.max(0, Math.floor(Number(capacity) || 0));
  if (u + qty <= cap) return null;
  return { used: u, capacity: cap, requested: qty, free: Math.max(0, cap - u) };
}

export function bagFullMessage(info: BagFullInfo): string {
  return `אין מקום בתיק — תפוסה ${info.used}/${info.capacity}, `
    + `ניסית לקנות ${info.requested} ויש מקום לעוד ${info.free} בלבד. `
    + 'אפשר להרחיב את התיק בלשונית שדרוגים';
}
