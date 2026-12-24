// One notification per battle for EVERY reward it paid out — silver,
// gold, candies, item drops (mega/form/evo/apricorn), badge, caught
// pokemon — so the bell is a complete record, not only form items.
export interface BattleRewards {
  silver?: number; gold?: number; candies?: number;
  items?: { he: string; qty?: number }[];
  badge?: string | null; caughtName?: string | null;
}
export function battleRewardLines(r: BattleRewards): string[] {
  const lines: string[] = [];
  if (r.caughtName) lines.push(`תפסת את ${r.caughtName}`);
  if ((r.silver || 0) > 0) lines.push(`+${r.silver} כסף`);
  if ((r.gold || 0) > 0) lines.push(`+${r.gold} זהב`);
  if ((r.candies || 0) > 0) lines.push(`+${r.candies} ממתקים`);
  for (const it of r.items || []) if (it?.he) lines.push(`${it.he} ×${it.qty || 1}`);
  if (r.badge) lines.push(`תג ${r.badge}`);
  return lines;
}
export function battleRewardBody(kind: string, r: BattleRewards): string | null {
  const lines = battleRewardLines(r);
  if (!lines.length) return null;
  const where = kind === 'wild' ? 'קרב שדה' : kind === 'gym' ? 'קרב מכון'
    : kind === 'league' ? 'קרב ליגה' : kind === 'pvp' ? 'קרב PvP' : 'קרב מאמן';
  return `💎 דרופים מ${where}: ${lines.join(' · ')}`;
}
export const battleRewardKind = (kind: string) =>
  kind === 'pvp' ? 'pvp' : kind === 'gym' || kind === 'league' ? 'achievements' : 'drops';
