// Battle drops config — every reward a battle can drop, admin-editable
// in the dedicated "דרופים" admin tab. Stored inside game config as
// `drops`; legacy chances that used to live in round3 (mega/primal/plate/
// form/evo/apricorn) are inherited when `drops` was never saved.
// Admin-added field-battle item drops (edited from the battle page's
// in-page editor): each entry rolls independently on win/catch.
export interface CustomDropItem {
  itemId: string;
  chancePct: number;
  qty: number;
}
export interface DropsConfig {
  wildSilverPerLevel: number;   // field-battle silver = foe level x this
  wildSilverChancePct: number;  // chance silver drops at all (100 = always, legacy)
  wildSilverVariancePct: number; // ± random spread around that amount
  pvpSilver: number;             // async PvP win silver
  goldChancePct: number; goldMin: number; goldMax: number;
  candiesChancePct: number; candiesMin: number; candiesMax: number;
  regularItemChancePct: number; regularItemQty: number;
  megaStoneDropPct: number; megaStoneQty: number;
  primalDropPct: number; primalQty: number;
  plateDropPct: number; plateQty: number;
  formItemDropPct: number; formItemQty: number;
  evoItemDropPct: number; evoItemQty: number;
  apricornChancePct: number; apricornQty: number;
  customItems: CustomDropItem[];
}
export const DEFAULT_DROPS: DropsConfig = {
  wildSilverPerLevel: 8, wildSilverChancePct: 100, wildSilverVariancePct: 0, pvpSilver: 1000,
  goldChancePct: 5, goldMin: 1, goldMax: 2,
  candiesChancePct: 5, candiesMin: 1, candiesMax: 3,
  regularItemChancePct: 8, regularItemQty: 1,
  megaStoneDropPct: 2, megaStoneQty: 1,
  primalDropPct: 1, primalQty: 1,
  plateDropPct: 2, plateQty: 1,
  formItemDropPct: 3, formItemQty: 1,
  evoItemDropPct: 5, evoItemQty: 1,
  apricornChancePct: 15, apricornQty: 1,
  customItems: [],
};
export const MAX_CUSTOM_DROPS = 50;
// Keep only well-formed entries: slug item ids, clamped chance/qty,
// one entry per item (a later duplicate replaces the earlier one).
export function sanitizeCustomDrops(input: any): CustomDropItem[] {
  if (!Array.isArray(input)) return [];
  const byId = new Map<string, CustomDropItem>();
  for (const raw of input) {
    const itemId = String(raw?.itemId || '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(itemId)) continue;
    byId.set(itemId, {
      itemId,
      chancePct: num(raw?.chancePct, 0, 100, 0),
      qty: Math.round(num(raw?.qty, 1, 99, 1)),
    });
    if (byId.size >= MAX_CUSTOM_DROPS && !byId.has(itemId)) break;
  }
  return [...byId.values()].slice(0, MAX_CUSTOM_DROPS);
}
// Ordinary consumables that can drop in field battles.
export const REGULAR_DROP_ITEMS = ['poke-ball', 'great-ball', 'potion',
  'super-potion', 'oran-berry', 'sitrus-berry', 'antidote', 'paralyze-heal',
  'awakening', 'burn-heal', 'ice-heal', 'revive', 'rare-candy'];
const num = (v: any, lo: number, hi: number, fb: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fb;
};
export function sanitizeDrops(input: any, legacyRound3?: any): DropsConfig {
  const d = DEFAULT_DROPS;
  const src = (input && typeof input === 'object') ? input : {};
  const leg = (legacyRound3 && typeof legacyRound3 === 'object') ? legacyRound3 : {};
  const pct = (k: keyof DropsConfig, legacyKey?: string) =>
    num(src[k] ?? (legacyKey ? leg[legacyKey] : undefined), 0, 100, d[k] as number);
  const qty = (k: keyof DropsConfig) => Math.round(num(src[k], 1, 99, d[k] as number));
  const range = (minK: keyof DropsConfig, maxK: keyof DropsConfig) => {
    const min = Math.round(num(src[minK], 0, 100000, d[minK] as number));
    const max = Math.max(min, Math.round(num(src[maxK], 0, 100000, d[maxK] as number)));
    return { min, max };
  };
  const gold = range('goldMin', 'goldMax');
  const candies = range('candiesMin', 'candiesMax');
  return {
    wildSilverPerLevel: num(src.wildSilverPerLevel, 0, 10000, d.wildSilverPerLevel),
    wildSilverChancePct: num(src.wildSilverChancePct, 0, 100, d.wildSilverChancePct),
    wildSilverVariancePct: num(src.wildSilverVariancePct, 0, 100, d.wildSilverVariancePct),
    pvpSilver: Math.round(num(src.pvpSilver, 0, 1000000, d.pvpSilver)),
    goldChancePct: pct('goldChancePct'), goldMin: gold.min, goldMax: gold.max,
    candiesChancePct: pct('candiesChancePct'), candiesMin: candies.min, candiesMax: candies.max,
    regularItemChancePct: pct('regularItemChancePct'), regularItemQty: qty('regularItemQty'),
    megaStoneDropPct: pct('megaStoneDropPct', 'megaStoneDropPct'), megaStoneQty: qty('megaStoneQty'),
    primalDropPct: pct('primalDropPct', 'primalDropPct'), primalQty: qty('primalQty'),
    plateDropPct: pct('plateDropPct', 'plateDropPct'), plateQty: qty('plateQty'),
    formItemDropPct: pct('formItemDropPct', 'formItemDropPct'), formItemQty: qty('formItemQty'),
    evoItemDropPct: pct('evoItemDropPct', 'evoItemDropPct'), evoItemQty: qty('evoItemQty'),
    apricornChancePct: pct('apricornChancePct', 'battleApricornChancePct'), apricornQty: qty('apricornQty'),
    customItems: sanitizeCustomDrops(src.customItems),
  };
}
// Field-battle silver for a foe of this level, with optional ± variance.
export function wildSilver(level: number, cfg: DropsConfig, rand = Math.random): number {
  const chance = cfg.wildSilverChancePct ?? 100;
  if (chance <= 0 || (chance < 100 && rand() * 100 >= chance)) return 0;
  const base = Math.max(0, level) * cfg.wildSilverPerLevel;
  if (!cfg.wildSilverVariancePct) return Math.round(base);
  const spread = base * cfg.wildSilverVariancePct / 100;
  return Math.max(0, Math.round(base - spread + rand() * spread * 2));
}
// Roll a chance% drop of min..max units; 0 = no drop.
export function rollAmount(chancePct: number, min: number, max: number, rand = Math.random): number {
  if (chancePct <= 0 || rand() * 100 >= chancePct) return 0;
  return min + Math.floor(rand() * (Math.max(min, max) - min + 1));
}
export const rollChance = (chancePct: number, rand = Math.random) =>
  chancePct > 0 && rand() * 100 < chancePct;
// Roll every admin-added drop independently; returns the ones that hit.
export function rollCustomDrops(cfg: DropsConfig, rand = Math.random): CustomDropItem[] {
  return (cfg.customItems || []).filter(d => rollChance(d.chancePct, rand));
}
