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
  h?: number; // zone-fit height % (only when fit === 'zone')
  fit?: 'zone'; // stretch art exactly into the slot zone box
  z: number;
  // Admin editor (DB overrides): custom layer art as a data URI, and a
  // disabled flag (not buyable/equippable; existing owners keep the item).
  art?: string;
  disabled?: boolean;
  deleted?: boolean; // fully removed, including from owners
  replaceHead?: boolean; // hide base head while equipped (item includes a head)
  gender?: 'male' | 'female' | 'both'; // which base it fits (default both)
  thumb?: string; // optional collection display image (data URI)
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

// Fixed slot zones on the base canvas (% of width/height). An item with
// fit:'zone' is stretched exactly into its slot zone, so any uploaded
// pants/top/hat image lands in the same place at the same size.
// Measured on the live base sprites (male 400x1000, female 520x1300):
// head top ~3%, shirt 25-48%, waist ~46-48%, ankles ~88%, feet to ~97%.
export const COSMETIC_ZONES: Record<CosmeticSlot, { x: number; y: number; w: number; h: number }> = {
  hat: { x: 30, y: 1, w: 42, h: 15 },
  top: { x: 24, y: 23, w: 54, h: 26 },
  bottom: { x: 31, y: 46, w: 52, h: 44.4 }, // calibrated by Yahav on the jeans via the editor joystick
  shoes: { x: 20, y: 86, w: 62, h: 12 },
  accessory: { x: 32, y: 10, w: 38, h: 14 },
};

export const COSMETICS: CosmeticItem[] = [
  {
    id: 'hat-christmas', slot: 'hat', he: 'כובע קריסמס', en: 'Christmas Hat',
    desc: 'כובע חג אדום עם פונפון. מריח כמו חורף ומתנות.',
    rarity: 'event', silver: 0, gold: 60,
    bonusKind: 'trainer_xp', bonusPct: 8,x: 30, y: 1, w: 42, h: 15, fit: 'zone', z: 40,
  },
  {
    id: 'top-hoodie-blue', slot: 'top', he: 'קפוצ׳ון כחול', en: 'Blue Hoodie',
    desc: 'קפוצ׳ון רוכסן כחול מלכותי, נוח למסעות ארוכים.',
    rarity: 'common', silver: 4000, gold: 0,
    bonusKind: 'friendship', bonusPct: 6,x: 24, y: 23, w: 54, h: 26, fit: 'zone', z: 30,
  },
  {
    id: 'bottom-jeans', slot: 'bottom', he: 'ג׳ינס כהה', en: 'Dark Jeans',
    desc: 'ג׳ינס סלים כהה עם תפרים מודגשים. קלאסיקה של מאמנים.',
    rarity: 'common', silver: 3500, gold: 0,
    bonusKind: 'luck', bonusPct: 4,x: 31, y: 46, w: 52, h: 44.4, fit: 'zone', z: 20,
  },
  {
    id: 'shoes-sneakers-red', slot: 'shoes', he: 'נעלי ריצה אדומות', en: 'Red Sneakers',
    desc: 'נעלי ריצה קלות עם סוליה לבנה. רצים מהר, מרוויחים יותר.',
    rarity: 'rare', silver: 6000, gold: 0,
    bonusKind: 'money', bonusPct: 6,x: 20, y: 86, w: 62, h: 12, fit: 'zone', z: 10,
  },
  {
    id: 'bottom-joggers', slot: 'bottom', he: 'מכנסי ג׳וגר כהים', en: 'Dark Joggers',
    desc: 'מכנסי ג׳וגר כהים ונוחים עם גומי בקרסול. למסעות ארוכים בלי לחשוב פעמיים.',
    rarity: 'common', silver: 3200, gold: 0,
    bonusKind: 'luck', bonusPct: 5,x: 31, y: 46, w: 52, h: 44.4, fit: 'zone', z: 20,
  },
  {
    id: 'hat-trainer-cap', slot: 'hat', he: 'כובע מאמן', en: 'Trainer Cap',
    desc: 'כובע אדום־לבן קלאסי של מאמנים. כל מסע מתחיל בכובע טוב.',
    rarity: 'rare', silver: 5000, gold: 0,
    bonusKind: 'trainer_xp', bonusPct: 6,x: 30, y: 1, w: 42, h: 15, fit: 'zone', z: 40,
  },
  {
    id: 'top-hoodie-royal', slot: 'top', he: 'קפוצ׳ון מלכותי', en: 'Royal Hoodie',
    desc: 'קפוצ׳ון רוכסן כחול מלכותי מעל חולצה לבנה. מראה של אלוף.',
    rarity: 'rare', silver: 6500, gold: 0,
    bonusKind: 'friendship', bonusPct: 8,x: 24, y: 23, w: 54, h: 26, fit: 'zone', z: 30,
  },
];

// ---------- admin editor overrides (persisted in game_settings) ----------
// The static catalog above is the default. Admin edits live in one JSON
// blob: { items: { [id]: full item }, bases: { male?: art, female?: art } }.
// An override item replaces the static one with the same id; unknown ids
// are brand-new items. Loaded into memory at startup, refreshed on save.
export interface CosmeticOverrides {
  items: Record<string, CosmeticItem>;
  // 'female-bald': alternate female body shown while a hat is equipped
  // (long hair would poke through hats), admin-replaceable like bases.
  bases: Partial<Record<'male' | 'female' | 'female-bald', string>>;
  baseOffsets?: Partial<Record<'male' | 'female', { x: number; y: number }>>;
}
export const COSMETIC_RARITIES = ['common', 'rare', 'epic', 'event'] as const;
export const COSMETIC_ART_MAX = 1_500_000; // data-uri chars (~1.1MB binary)
const SLOT_IDS = COSMETIC_SLOTS.map(s => s.id) as string[];
const BONUS_KINDS = Object.keys(COSMETIC_BONUS_HE);

export const isValidCosmeticArt = (v: any) =>
  typeof v === 'string' && v.length <= COSMETIC_ART_MAX &&
  /^data:image\/(png|webp|jpeg|gif);base64,[A-Za-z0-9+/=]+$/.test(v);

const numIn = (v: any, lo: number, hi: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};

// Validate + normalize one editor item. Returns { item } or { error }.
export function validateCosmeticItem(input: any): { item?: CosmeticItem; error?: string } {
  const id = String(input?.id || '').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,47}$/.test(id)) return { error: 'מזהה פריט לא תקין (אותיות קטנות, ספרות ומקפים)' };
  if (!SLOT_IDS.includes(input?.slot)) return { error: 'משבצת לא תקינה' };
  if (!COSMETIC_RARITIES.includes(input?.rarity)) return { error: 'דרגת נדירות לא תקינה' };
  if (!BONUS_KINDS.includes(input?.bonusKind)) return { error: 'סוג בונוס לא תקין' };
  const he = String(input?.he || '').trim().slice(0, 60);
  if (!he) return { error: 'חסר שם בעברית' };
  const silver = numIn(input?.silver, 0, 10_000_000);
  const gold = numIn(input?.gold, 0, 1_000_000);
  const bonusPct = numIn(input?.bonusPct, 0, 50);
  const x = numIn(input?.x, -50, 100);
  const y = numIn(input?.y, -50, 100);
  const w = numIn(input?.w, 1, 150);
  const z = numIn(input?.z, 0, 100);
  if ([silver, gold, bonusPct, x, y, w, z].some(v => v === null))
    return { error: 'ערך מספרי מחוץ לטווח המותר' };
  const item: CosmeticItem = {
    id, slot: input.slot, he,
    en: String(input?.en || '').trim().slice(0, 60) || he,
    desc: String(input?.desc || '').trim().slice(0, 240),
    rarity: input.rarity, silver: Math.round(silver!), gold: Math.round(gold!),
    bonusKind: input.bonusKind, bonusPct: bonusPct!,
    x: x!, y: y!, w: w!, z: Math.round(z!),
  };
  if (input?.fit === 'zone') {
    const zone = COSMETIC_ZONES[input.slot as CosmeticSlot];
    item.fit = 'zone'; item.x = zone.x; item.y = zone.y; item.w = zone.w; item.h = zone.h;
  }
  if (input?.disabled) item.disabled = true;
  if (input?.deleted) item.deleted = true;
  if (input?.replaceHead) item.replaceHead = true;
  if (['male','female','both'].includes(input?.gender)) item.gender = input.gender;
  if (input?.art) {
    if (!isValidCosmeticArt(input.art)) return { error: 'תמונה לא תקינה או גדולה מדי (עד ~1.5MB)' };
    item.art = input.art;
  }
  if (input?.thumb) {
    if (!isValidCosmeticArt(input.thumb)) return { error: 'תמונת תצוגה לא תקינה או גדולה מדי (עד ~1.5MB)' };
    item.thumb = input.thumb;
  }
  return { item };
}

export function sanitizeCosmeticOverrides(raw: any): CosmeticOverrides {
  const out: CosmeticOverrides = { items: {}, bases: {}, baseOffsets: {} };
  const src = raw && typeof raw === 'object' ? raw : {};
  if (src.items && typeof src.items === 'object') {
    for (const [id, v] of Object.entries(src.items)) {
      const { item } = validateCosmeticItem({ ...(v as any), id });
      if (item) out.items[item.id] = item;
    }
  }
  if (src.bases && typeof src.bases === 'object') {
    for (const b of ['male', 'female', 'female-bald'] as const)
      if (isValidCosmeticArt(src.bases[b])) out.bases[b] = src.bases[b];
  }
  if (src.baseOffsets && typeof src.baseOffsets === 'object') {
    for (const b of ['male', 'female'] as const) {
      const o = src.baseOffsets[b];
      const x = numIn(o?.x, -30, 30), y = numIn(o?.y, -30, 30);
      if (x !== null && y !== null) out.baseOffsets![b] = { x, y };
    }
  }
  return out;
}

let overrides: CosmeticOverrides = { items: {}, bases: {}, baseOffsets: {} };
export const getCosmeticOverrides = () => overrides;
export function setCosmeticOverrides(raw: any) {
  overrides = sanitizeCosmeticOverrides(raw);
  return overrides;
}

// Effective catalog: static items with overrides applied, then new items.
export function cosmeticCatalog(): CosmeticItem[] {
  const merged = COSMETICS.map(c => overrides.items[c.id] || c).filter(c => !c.deleted);
  const known = new Set(COSMETICS.map(c => c.id));
  for (const item of Object.values(overrides.items))
    if (!known.has(item.id)) merged.push(item);
  return merged;
}
export const isStaticCosmetic = (id: string) => COSMETICS.some(c => c.id === id);
export const cosmeticById = (id: string) =>
  cosmeticCatalog().find(c => c.id === id) || null;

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
    base: isCosmeticBase(u?.cosmetic_base) ? u.cosmetic_base : (u?.gender === 'female' ? 'female' : 'male'),
    gender: u?.gender === 'female' ? 'female' : 'male',
    bases: COSMETIC_BASES.map(b => ({ ...b, ...(overrides.bases[b.id] ? { art: overrides.bases[b.id] } : {}), offset: overrides.baseOffsets?.[b.id] || { x: 0, y: 0 } })),
    baldBase: overrides.bases['female-bald'] || '',
    slots: COSMETIC_SLOTS,
    zones: COSMETIC_ZONES,
    catalog: cosmeticCatalog().map(c => ({ ...c, bonusHe: COSMETIC_BONUS_HE[c.bonusKind] })),
    owned: ownedCosmeticIds(u),
    equipped: equippedCosmetics(u),
    snapshot: typeof u?.cosmetic_snapshot === 'string' ? u.cosmetic_snapshot : '',
    bonuses: cosmeticBonuses(u),
    capPct: COSMETIC_BONUS_CAP_PCT,
  };
}
