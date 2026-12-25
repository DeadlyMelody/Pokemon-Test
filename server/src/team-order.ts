// Team order: slot 0 is the lead (first into battle). A reorder must
// name exactly the current team — no additions, removals or duplicates —
// so a stale client can never drop or invent a teammate.
export function validateTeamOrder(currentIds: string[], requested: unknown):
  { ok: true; ids: string[] } | { ok: false; error: string } {
  if (!Array.isArray(requested) || requested.some(id => typeof id !== 'string' || !id))
    return { ok: false, error: 'סדר שישייה לא תקין' };
  const ids = requested as string[];
  if (ids.length !== currentIds.length || new Set(ids).size !== ids.length
    || ids.some(id => !currentIds.includes(id)))
    return { ok: false, error: 'השישייה השתנתה בינתיים — רענן ונסה שוב' };
  return { ok: true, ids };
}
