// Trainer cosmetics: a layered dress-up system. The character is a base
// body sprite (male/female, generation 6-8 trainer proportions) and each
// clothing item is a transparent layer anchored to the same canvas, so
// items mix freely. Every item also carries one small gameplay bonus;
// bonuses from equipped items stack per kind, capped, and multiply with
// the existing timed boosts (boostMult in index.ts).
//
// Ownership follows the profile-frames pattern (owned_frames): a JSON list
// on the user row, not inventory items, so clothing cannot be sold/traded
// by accident. Equipped state is a JSON map slot -> itemId.

export type CosmeticSlot = 'hat' | 'top' | 'bottom' | 'shoes' | 'accessory';
export type CosmeticBonusKind = 'trainer_xp' | 'pokemon_xp' | 'money' | 'luck' | 'friendship';

export interface CosmeticItem {
  id: string;
  slot: CosmeticSlot;
  he: string;
  en: string;
  desc: string;
  rarity: 'common' | 'rare' | 'epic' | 'event';
  silver: number; // 0 = not sold for silver
  gold: number;   // 0 = not sold for gold
  bonusKind: CosmeticBonusKind;
  bonusPct: number;
  // Layer placement on the base canvas, in percent of canvas width/height.
  x: number; y: number; w: number;
  z: number;
}

export const COSMETIC_SLOTS: { id: CosmeticSlot; he: string }[] = [
  { id: 'hat', he: 'כובע' },
  { id: 'top', he: 'עליון' },
  { id: 'bottom', he: 'תחתון' },
  { id: 'shoes', he: 'נעליים' },
  { id: 'accessory', he: 'אביזר' },
];

export const COSMETIC_BONUS_HE: Record<CosmeticBonusKind, string> = {
  trainer_xp: 'EXP למאמן',
  pokemon_xp: 'EXP לפוקימון',
  money: 'כסף מקרבות',
  luck: 'מזל למפגשים נדירים',
  friendship: 'חברות',
};

// Per-kind stacking cap so a full outfit stays a nudge, not a rewrite of
// the economy next to the x2 timed boosts.
export const COSMETIC_BONUS_CAP_PCT = 25;

export const COSMETICS: CosmeticItem[] = [
  {
    id: 'hat-christmas', slot: 'hat', he: 'כובע קריסמס', en: 'Christmas Hat',
    desc: 'כובע חג אדום עם פונפון. מריח כמו חורף ומתנות.',
    rarity: 'event', silver: 0, gold: 60,
    bonusKind: 'trainer_xp', bonusPct: 8,
    x: 41.88, y: 1.06, w: 46.56, z: 40,
  },
  {
    id: 'top-hoodie-blue', slot: 'top', he: 'קפוצ׳ון כחול', en: 'Blue Hoodie',
    desc: 'קפוצ׳ון רוכסן כחול מלכותי, נוח למסעות ארוכים.',
    rarity: 'common', silver: 4000, gold: 0,
    bonusKind: 'friendship', bonusPct: 6,
    x: 18.28, y: 21.81, w: 74.69, z: 30,
  },
  {
    id: 'bottom-jeans', slot: 'bottom', he: 'ג׳ינס כהה', en: 'Dark Jeans',
    desc: 'ג׳ינס סלים כהה עם תפרים מודגשים. קלאסיקה של מאמנים.',
    rarity: 'common', silver: 3500, gold: 0,
    bonusKind: 'luck', bonusPct: 4,
    x: 25.73, y: 47.62, w: 63.38, z: 20,
  },
  {
    id: 'shoes-sneakers-red', slot: 'shoes', he: 'נעלי ריצה אדומות', en: 'Red Sneakers',
    desc: 'נעלי ריצה קלות עם סוליה לבנה. רצים מהר, מרוויחים יותר.',
    rarity: 'rare', silver: 6000, gold: 0,
    bonusKind: 'money', bonusPct: 6,
    x: 14.37, y: 81.81, w: 76.72, z: 10,
  },
  {
    id: 'bottom-joggers', slot: 'bottom', he: 'מכנסי ג׳וגר כהים', en: 'Dark Joggers',
    desc: 'מכנסי ג׳וגר כהים ונוחים עם גומי בקרסול. למסעות ארוכים בלי לחשוב פעמיים.',
    rarity: 'common', silver: 3200, gold: 0,
    bonusKind: 'luck', bonusPct: 5,
    x: 13.59, y: 43.75, w: 73.20, z: 20,
  },
];

export const cosmeticById = (id: string) => COSMETICS.find(c => c.id === id) || null;

export const COSMETIC_BASES = [
  { id: 'male', he: 'מאמן' },
  { id: 'female', he: 'מאמנת' },
] as const;
export const isCosmeticBase = (v: any) => v === 'male' || v === 'female';

const parseJson = (v: any, fallback: any) => {
  if (v == null) return fallback;
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch { return fallback; }
};

export function ownedCosmeticIds(u: any): string[] {
  const raw = parseJson(u?.owned_cosmetics, []);
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((id: any) => typeof id === 'string' && cosmeticById(id)))];
}

// Equipped map, sanitized: only known items, each in its own slot, and
// only items the user actually owns.
export function equippedCosmetics(u: any): Partial<Record<CosmeticSlot, string>> {
  const raw = parseJson(u?.equipped_cosmetics, {});
  const owned = new Set(ownedCosmeticIds(u));
  const out: Partial<Record<CosmeticSlot, string>> = {};
  if (raw && typeof raw === 'object') {
    for (const slot of COSMETIC_SLOTS) {
      const id = raw[slot.id];
      const item = typeof id === 'string' ? cosmeticById(id) : null;
      if (item && item.slot === slot.id && owned.has(item.id)) out[slot.id] = item.id;
    }
  }
  return out;
}

export function cosmeticBonusPct(u: any, kind: CosmeticBonusKind): number {
  const equipped = equippedCosmetics(u);
  let sum = 0;
  for (const id of Object.values(equipped)) {
    const item = id ? cosmeticById(id) : null;
    if (item && item.bonusKind === kind) sum += item.bonusPct;
  }
  return Math.min(COSMETIC_BONUS_CAP_PCT, sum);
}

export const cosmeticBonusMult = (u: any, kind: CosmeticBonusKind) =>
  1 + cosmeticBonusPct(u, kind) / 100;

export function cosmeticBonuses(u: any) {
  return (Object.keys(COSMETIC_BONUS_HE) as CosmeticBonusKind[])
    .map(kind => ({ kind, he: COSMETIC_BONUS_HE[kind], pct: cosmeticBonusPct(u, kind) }))
    .filter(b => b.pct > 0);
}

export function cosmeticsPayload(u: any) {
  return {
    base: isCosmeticBase(u?.cosmetic_base) ? u.cosmetic_base : '',
    bases: COSMETIC_BASES,
    slots: COSMETIC_SLOTS,
    catalog: COSMETICS.map(c => ({ ...c, bonusHe: COSMETIC_BONUS_HE[c.bonusKind] })),
    owned: ownedCosmeticIds(u),
    equipped: equippedCosmetics(u),
    bonuses: cosmeticBonuses(u),
    capPct: COSMETIC_BONUS_CAP_PCT,
  };
}
