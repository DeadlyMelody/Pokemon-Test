// EXP split by damage dealt (owner rule, 2026-12-30): when an
// opponent faints (or is caught), its EXP pool is divided between the
// team members who damaged it, in proportion to the damage each one
// actually dealt. A member who dealt no damage gets nothing. Damage
// is recorded as HP actually removed, so overkill past the remaining
// HP never inflates a share.

export type DamageBy = Record<string, Record<string, number>>;

// Record HP removed from one foe by one team member. `before`/`after`
// are the foe's HP around a single damage application; healing or a
// no-op records nothing, and the floor at 0 caps overkill.
export function recordDamage(map: DamageBy, foeKey: string,
  instanceId: string | null | undefined, before: number, after: number): number {
  if (!foeKey || !instanceId) return 0;
  const dealt = Math.max(0, Math.floor(before) - Math.max(0, Math.floor(after)));
  if (dealt <= 0) return 0;
  const per = (map[foeKey] ||= {});
  per[instanceId] = (per[instanceId] || 0) + dealt;
  return dealt;
}

export interface ExpShare { instanceId: string; damage: number; pct: number; exp: number }

// Divide `totalExp` proportionally to recorded damage. Largest-
// remainder rounding keeps the shares summing exactly to the pool.
// With no recorded damage (foe fainted to its own recoil/confusion,
// weather, …) the fallback member — the active pokemon, as before —
// receives the whole pool so EXP is never silently lost.
export function splitExp(totalExp: number,
  damage: Record<string, number> | undefined,
  fallbackId?: string | null): ExpShare[] {
  const total = Math.max(0, Math.floor(totalExp) || 0);
  const entries = Object.entries(damage || {})
    .map(([instanceId, d]) => ({ instanceId, damage: Math.max(0, Math.floor(d) || 0) }))
    .filter(e => e.damage > 0)
    .sort((a, b) => b.damage - a.damage);
  const dealt = entries.reduce((s, e) => s + e.damage, 0);
  if (!entries.length || dealt <= 0)
    return fallbackId && total > 0
      ? [{ instanceId: fallbackId, damage: 0, pct: 100, exp: total }] : [];
  const raw = entries.map(e => ({ ...e, exact: total * e.damage / dealt }));
  let assigned = 0;
  for (const r of raw) { (r as any).exp = Math.floor(r.exact); assigned += (r as any).exp; }
  const byRemainder = [...raw].sort((a, b) =>
    (b.exact - Math.floor(b.exact)) - (a.exact - Math.floor(a.exact)));
  for (let i = 0; assigned < total && byRemainder.length; i++, assigned++)
    (byRemainder[i % byRemainder.length] as any).exp++;
  return raw.map(r => ({ instanceId: r.instanceId, damage: r.damage,
    pct: Math.round(r.damage * 100 / dealt), exp: (r as any).exp }));
}
