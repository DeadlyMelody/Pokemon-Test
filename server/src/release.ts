// Bulk release planning (PC "שחרר נבחרים"): pure logic so the safety
// rules are unit-tested. The server only ever deletes rows this returns.
export type ReleaseRow = {
  id: string; user_id: string; species_id: number; nickname?: string;
  level?: number; shiny?: number; location: string;
  // How it was obtained: a ball item id, or egg/starter/admin/wild/''.
  origin?: string | null;
};
export type ReleaseSkip = { id: string; reason: string };
export type ReturnedBall = { itemId: string; qty: number };

export const MAX_BULK_RELEASE = 300;

// Only the owner's PC pokemon can be released in bulk: never the team
// (so never the lead), never market listings, never pokemon locked in a
// pending trade, and never somebody else's pokemon.
export function planBulkRelease(
  rows: ReleaseRow[], userId: string, rawIds: unknown,
  lockedIds: ReadonlySet<string> = new Set(),
): { release: ReleaseRow[]; skipped: ReleaseSkip[]; ids: string[] } {
  const ids = [...new Set((Array.isArray(rawIds) ? rawIds : [])
    .map(id => String(id || '').trim()).filter(Boolean))].slice(0, MAX_BULK_RELEASE);
  const byId = new Map(rows.map(r => [String(r.id), r]));
  const release: ReleaseRow[] = [];
  const skipped: ReleaseSkip[] = [];
  for (const id of ids) {
    const row = byId.get(id);
    if (!row || String(row.user_id) !== String(userId)) {
      skipped.push({ id, reason: 'לא נמצא או לא בבעלותך' });
    } else if (row.location === 'team') {
      skipped.push({ id, reason: 'בשישייה — העבר ל-PC קודם' });
    } else if (row.location === 'market') {
      skipped.push({ id, reason: 'במודעת שוק פתוחה' });
    } else if (row.location !== 'pc') {
      skipped.push({ id, reason: 'לא נמצא ב-PC' });
    } else if (lockedIds.has(id)) {
      skipped.push({ id, reason: 'מעורב בהצעת מסחר ממתינה' });
    } else {
      release.push(row);
    }
  }
  return { release, skipped, ids };
}

// Releasing hands back the exact ball the pokemon was caught with. Only a
// real ball item from the catalog counts: egg/starter/admin/wild/unknown
// origins (and any stale/non-ball origin value) return nothing. Callers
// pass only rows that were actually deleted, inside the same transaction,
// so a skipped or failed release can never mint a ball.
export function summarizeReturnedBalls(
  rows: Pick<ReleaseRow, 'origin'>[],
  validBallIds: ReadonlySet<string>,
): ReturnedBall[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const origin = String(row.origin || '').trim();
    if (!origin || !validBallIds.has(origin)) continue;
    counts.set(origin, (counts.get(origin) || 0) + 1);
  }
  return [...counts.entries()].map(([itemId, qty]) => ({ itemId, qty }));
}
