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
export type CosmeticAvailability = 'available' | 'event' | 'premium' | 'unavailable';
export type CosmeticObtainType = 'direct' | 'mission' | 'event' | 'premium' | 'unavailable';
export type CosmeticCriterionStat = 'field_battles' | 'field_wins' | 'catches';
export const COSMETIC_OBTAIN_HE: Record<CosmeticObtainType,string> = {
  direct: 'רכישה ישירה', mission: 'משימה', event: 'חנות אירוע', premium: 'חנות פרימיום', unavailable: 'לא זמין יותר להשגה',
};
export const COSMETIC_CRITERION_HE: Record<CosmeticCriterionStat,string> = {
  field_battles: 'קרבות שדה', field_wins: 'ניצחונות בקרבות שדה', catches: 'תפיסות',
};
export interface CosmeticUnlockStats { field_battles: number; field_wins: number; catches: number }

// Free-text obtain instructions like "השלם 10,000 קרבות שדה" ARE a
// mission criterion even when the admin forgot to switch the obtain
// type from direct purchase: parse the stat + target out of the text
// so progress shows and buying stays locked until it is met.
const CRITERION_NUM = String.raw`(\d{1,3}(?:[,.]\d{3})+|\d+)\s*(אלף|[kK])?`;
export function parseCosmeticCriterionText(text: unknown):
  { stat: CosmeticCriterionStat; target: number } | null {
  const t = String(text || '');
  if (!t) return null;
  const patterns: [CosmeticCriterionStat, RegExp][] = [
    ['field_wins', new RegExp(String.raw`(?:ניצחונות|נצחונות)\s+ב?קרבות\s+שדה\s*[:\-]?\s*` + CRITERION_NUM)],
    ['field_wins', new RegExp(CRITERION_NUM + String.raw`\s+(?:ניצחונות|נצחונות)\s+ב?קרבות\s+שדה`)],
    ['field_wins', new RegExp(String.raw`(?:נצח|לנצח|ניצח)\s+ב?-?\s*` + CRITERION_NUM + String.raw`\s+קרבות\s+שדה`)],
    ['field_battles', new RegExp(CRITERION_NUM + String.raw`\s+קרבות\s+שדה`)],
    ['field_battles', new RegExp(String.raw`קרבות\s+שדה\s*[:\-]\s*` + CRITERION_NUM)],
    ['catches', new RegExp(CRITERION_NUM + String.raw`\s+תפיסות`)],
    ['catches', new RegExp(String.raw`תפיסות\s*[:\-]\s*` + CRITERION_NUM)],
    ['catches', new RegExp(String.raw`(?:תפוס|לתפוס)\s+` + CRITERION_NUM + String.raw`\s+פוקימונים`)],
  ];
  for (const [stat, re] of patterns) {
    const m = t.match(re);
    if (!m) continue;
    let target = Number(m[1].replace(/[,.]/g, ''));
    if (m[2] && target < 1000) target *= 1000;
    if (target > 0 && target <= 10_000_000) return { stat, target: Math.round(target) };
  }
  return null;
}
// Stamp a text-derived criterion onto an item/piece being saved (or
// loaded from overrides), unless an explicit mission target or an
// event/premium/unavailable type already governs obtainability.
function applyCriterionText<T extends { obtainType?: CosmeticObtainType;
  criterionStat?: CosmeticCriterionStat; criterionTarget?: number }>(obj: T, text: unknown): T {
  const parsed = parseCosmeticCriterionText(text);
  if (!parsed) return obj;
  if (obj.obtainType === 'event' || obj.obtainType === 'premium' || obj.obtainType === 'unavailable')
    return obj;
  if (obj.obtainType === 'mission' && (obj.criterionTarget || 0) > 0) return obj;
  obj.obtainType = 'mission'; obj.criterionStat = parsed.stat; obj.criterionTarget = parsed.target;
  return obj;
}
export const COSMETIC_AVAILABILITY_HE: Record<CosmeticAvailability,string> = {
  available: 'זמין להשגה', event: 'בלעדי לאירוע', premium: 'בלעדי לפרימיום', unavailable: 'לא זמין יותר להשגה',
};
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
  availability?: CosmeticAvailability; // legacy obtainability
  obtainText?: string;
  obtainType?: CosmeticObtainType;
  criterionStat?: CosmeticCriterionStat;
  criterionTarget?: number;
  obtainRoute?: string; // target view for event/premium (e.g. winter/premium)
  obtainEventId?: string;
  obtainStartsAt?: string; obtainEndsAt?: string; // availability window ISO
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
    rarity: 'event', silver: 0, gold: 60, availability: 'event', obtainText: 'זמין לרכישה בחנות אירוע החורף',
    bonusKind: 'trainer_xp', bonusPct: 8,x: 30, y: 1, w: 42, h: 15, fit: 'zone', z: 40,
  },
  {
    id: 'top-hoodie-blue', slot: 'top', he: 'קפוצ׳ון כחול', en: 'Blue Hoodie',
    desc: 'קפוצ׳ון רוכסן כחול מלכותי, נוח למסעות ארוכים.',
    rarity: 'common', silver: 4000, gold: 0, availability: 'available', obtainText: 'משימות, קרבות שדה והשלמת זירות',
    bonusKind: 'friendship', bonusPct: 6,x: 24, y: 23, w: 54, h: 26, fit: 'zone', z: 30,
  },
  {
    id: 'bottom-jeans', slot: 'bottom', he: 'ג׳ינס כהה', en: 'Dark Jeans',
    desc: 'ג׳ינס סלים כהה עם תפרים מודגשים. קלאסיקה של מאמנים.',
    rarity: 'common', silver: 3500, gold: 0, availability: 'available', obtainText: 'משימות, קרבות שדה והשלמת זירות',
    bonusKind: 'luck', bonusPct: 4,x: 31, y: 46, w: 52, h: 44.4, fit: 'zone', z: 20,
  },
  {
    id: 'shoes-sneakers-red', slot: 'shoes', he: 'נעלי ריצה אדומות', en: 'Red Sneakers',
    desc: 'נעלי ריצה קלות עם סוליה לבנה. רצים מהר, מרוויחים יותר.',
    rarity: 'rare', silver: 6000, gold: 0, availability: 'available', obtainText: 'משימות, קרבות שדה והשלמת זירות',
    bonusKind: 'money', bonusPct: 6,x: 20, y: 86, w: 62, h: 12, fit: 'zone', z: 10,
  },
  {
    id: 'bottom-joggers', slot: 'bottom', he: 'מכנסי ג׳וגר כהים', en: 'Dark Joggers',
    desc: 'מכנסי ג׳וגר כהים ונוחים עם גומי בקרסול. למסעות ארוכים בלי לחשוב פעמיים.',
    rarity: 'common', silver: 3200, gold: 0, availability: 'available', obtainText: 'משימות, קרבות שדה והשלמת זירות',
    bonusKind: 'luck', bonusPct: 5,x: 31, y: 46, w: 52, h: 44.4, fit: 'zone', z: 20,
  },
  {
    id: 'hat-trainer-cap', slot: 'hat', he: 'כובע מאמן', en: 'Trainer Cap',
    desc: 'כובע אדום־לבן קלאסי של מאמנים. כל מסע מתחיל בכובע טוב.',
    rarity: 'rare', silver: 5000, gold: 0, availability: 'available', obtainText: 'משימות, קרבות שדה והשלמת זירות',
    bonusKind: 'trainer_xp', bonusPct: 6,x: 30, y: 1, w: 42, h: 15, fit: 'zone', z: 40,
  },
  {
    id: 'top-hoodie-royal', slot: 'top', he: 'קפוצ׳ון מלכותי', en: 'Royal Hoodie',
    desc: 'קפוצ׳ון רוכסן כחול מלכותי מעל חולצה לבנה. מראה של אלוף.',
    rarity: 'rare', silver: 6500, gold: 0, availability: 'available', obtainText: 'משימות, קרבות שדה והשלמת זירות',
    bonusKind: 'friendship', bonusPct: 8,x: 24, y: 23, w: 54, h: 26, fit: 'zone', z: 30,
  },
];

// ---------- magazine sets ----------
// A set is one magazine page: one piece per slot, with a male and a
// female variant per piece (same id when the item fits both). Owning
// either variant counts as owning the piece, so a gender switch shows
// the same set in its other-gender version. Completing + wearing the
// full set grants the set bonus on top of the piece bonuses.
export interface CosmeticSetPiece { male?: string; female?: string; source?: string;
  availability?: CosmeticAvailability; obtainText?: string; desc?: string;
  obtainType?: CosmeticObtainType; criterionStat?: CosmeticCriterionStat; criterionTarget?: number;
  silver?: number; gold?: number;
  obtainRoute?: string; obtainEventId?: string; obtainStartsAt?: string; obtainEndsAt?: string }
export interface CosmeticSet {
  id: string;
  he: string;
  en: string;
  desc: string;
  collection: string; // collection name the set belongs to
  rarity: CosmeticItem['rarity'];
  order: number; // magazine page order
  source: string; // how pieces are obtained (missions/pass/dungeon/...)
  bonusKind: CosmeticBonusKind;
  bonusPct: number; // full-set bonus, admin-tunable
  pieces: Partial<Record<CosmeticSlot, CosmeticSetPiece>>;
  slotOrder?: CosmeticSlot[]; // display order of pieces on the page
  disabled?: boolean; // hidden draft (not published in the magazine)
}

// A magazine collection groups issues (sets). Sets reference it by name;
// the admin can create/rename/reorder collections and assign sets.
export interface CosmeticCollection { name: string; order: number; desc?: string }
export interface MagazineSettings { title: string; hint: string }
export const DEFAULT_MAGAZINE_SETTINGS: MagazineSettings = {
  title: 'PokeNerds STYLE',
  hint: 'עוברים עמודים עם החצים או מקשי החצים במקלדת · פריט אפור עדיין לא הושג',
};

export const COSMETIC_SETS: CosmeticSet[] = [
  {
    id: 'set-trainer-classic', he: 'סט המאמן הקלאסי', en: 'Classic Trainer Set',
    desc: 'המראה שכל מסע מתחיל איתו: כובע אדום־לבן, קפוצ׳ון מלכותי וג׳ינס כהה.',
    collection: 'קולקציית פתיחה', rarity: 'rare', order: 1,
    source: 'משימות, קרבות שדה והשלמת זירות',
    bonusKind: 'trainer_xp', bonusPct: 10,
    pieces: {
      hat: { male: 'hat-trainer-cap', female: 'hat-trainer-cap' },
      top: { male: 'top-hoodie-royal', female: 'top-hoodie-royal' },
      bottom: { male: 'bottom-jeans', female: 'bottom-jeans' },
      shoes: { male: 'shoes-sneakers-red', female: 'shoes-sneakers-red' },
    },
  },
  {
    id: 'set-winter-fest', he: 'סט חורף חגיגי', en: 'Winter Fest Set',
    desc: 'כובע קריסמס, קפוצ׳ון כחול וג׳וגר כהה — חם, חגיגי ומוכן לשלג.',
    collection: 'קולקציית חורף', rarity: 'event', order: 2,
    source: 'אירוע חורף, פאס עונתי ודאנג׳נים',
    bonusKind: 'luck', bonusPct: 10,
    pieces: {
      hat: { male: 'hat-christmas', female: 'hat-christmas' },
      top: { male: 'top-hoodie-blue', female: 'top-hoodie-blue' },
      bottom: { male: 'bottom-joggers', female: 'bottom-joggers' },
      shoes: { male: 'shoes-sneakers-red', female: 'shoes-sneakers-red' },
    },
  },
  {
    id: 'set-blue-street', he: 'סט רחוב כחול', en: 'Blue Street Set',
    desc: 'כחול על כחול: קפוצ׳ון, ג׳ינס ונעלי ריצה אדומות לשבירה.',
    collection: 'קולקציית פתיחה', rarity: 'common', order: 3,
    source: 'קרבות שדה ומשימות יומיות',
    bonusKind: 'money', bonusPct: 8,
    pieces: {
      hat: { male: 'hat-trainer-cap', female: 'hat-trainer-cap' },
      top: { male: 'top-hoodie-blue', female: 'top-hoodie-blue' },
      bottom: { male: 'bottom-jeans', female: 'bottom-jeans' },
      shoes: { male: 'shoes-sneakers-red', female: 'shoes-sneakers-red' },
    },
  },
];

// ---------- admin editor overrides (persisted in game_settings) ----------
// The static catalog above is the default. Admin edits live in one JSON
// blob: { items: { [id]: full item }, bases: { male?: art, female?: art } }.
// An override item replaces the static one with the same id; unknown ids
// are brand-new items. Loaded into memory at startup, refreshed on save.
export interface CosmeticOverrides {
  items: Record<string, CosmeticItem>;
  // Magazine sets: override replaces the static set with the same id,
  // unknown ids are new sets, null deletes a static set.
  sets?: Record<string, CosmeticSet | null>;
  collections?: CosmeticCollection[];
  magazine?: MagazineSettings;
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
  if (['available','event','premium','unavailable'].includes(input?.availability)) item.availability = input.availability;
  const obtainText = String(input?.obtainText || '').trim().slice(0, 240);
  if (obtainText) item.obtainText = obtainText;
  if (['direct','mission','event','premium','unavailable'].includes(input?.obtainType)) item.obtainType = input.obtainType;
  if (['field_battles','field_wins','catches'].includes(input?.criterionStat)) item.criterionStat = input.criterionStat;
  const ct = numIn(input?.criterionTarget, 0, 10_000_000);
  if (ct !== null && ct > 0) item.criterionTarget = Math.round(ct);
  applyCriterionText(item, obtainText);
  const route = String(input?.obtainRoute || '').trim().toLowerCase();
  if (/^[a-z][a-z0-9-]{0,39}$/.test(route)) item.obtainRoute = route;
  const ev = String(input?.obtainEventId || '').trim().slice(0, 60);
  if (ev) item.obtainEventId = ev;
  for (const k of ['obtainStartsAt','obtainEndsAt'] as const) {
    const v = String(input?.[k] || '').trim();
    if (v && !Number.isNaN(Date.parse(v))) item[k] = new Date(v).toISOString();
  }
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

const SET_ID_RE = /^[a-z0-9][a-z0-9-]{1,47}$/;
// Structural validation of one magazine set. Piece item ids are only
// format-checked here (the catalog may not be loaded yet during
// sanitize); the admin endpoint additionally checks they exist, sit in
// the right slot and fit the variant gender.
export function validateCosmeticSet(input: any): { set?: CosmeticSet; error?: string } {
  const id = String(input?.id || '').trim().toLowerCase();
  if (!SET_ID_RE.test(id)) return { error: 'מזהה סט לא תקין (אותיות קטנות, ספרות ומקפים)' };
  const he = String(input?.he || '').trim().slice(0, 60);
  if (!he) return { error: 'חסר שם סט בעברית' };
  if (!COSMETIC_RARITIES.includes(input?.rarity)) return { error: 'דרגת נדירות לא תקינה' };
  if (!BONUS_KINDS.includes(input?.bonusKind)) return { error: 'סוג בונוס סט לא תקין' };
  const bonusPct = numIn(input?.bonusPct, 0, 50);
  const order = numIn(input?.order, -1000, 1000);
  if (bonusPct === null || order === null) return { error: 'ערך מספרי מחוץ לטווח המותר' };
  const pieces: CosmeticSet['pieces'] = {};
  const rawPieces = input?.pieces && typeof input.pieces === 'object' ? input.pieces : {};
  for (const slot of SLOT_IDS as CosmeticSlot[]) {
    const p = rawPieces[slot];
    if (!p || typeof p !== 'object') continue;
    const piece: CosmeticSetPiece = {};
    for (const g of ['male', 'female'] as const) {
      const v = String(p[g] || '').trim().toLowerCase();
      if (v) {
        if (!SET_ID_RE.test(v)) return { error: `מזהה פריט לא תקין במשבצת ${slot}` };
        piece[g] = v;
      }
    }
    const source = String(p.source || '').trim().slice(0, 160);
    if (source) piece.source = source;
    if (['available','event','premium','unavailable'].includes(p.availability)) piece.availability = p.availability;
    const obtainText = String(p.obtainText || '').trim().slice(0, 240);
    if (obtainText) piece.obtainText = obtainText;
    const pieceDesc = String(p.desc || '').trim().slice(0, 300);
    if (pieceDesc) piece.desc = pieceDesc;
    if (['direct','mission','event','premium','unavailable'].includes(p.obtainType)) piece.obtainType = p.obtainType;
    if (['field_battles','field_wins','catches'].includes(p.criterionStat)) piece.criterionStat = p.criterionStat;
    const pct2 = numIn(p.criterionTarget, 0, 10_000_000);
    if (pct2 !== null && pct2 > 0) piece.criterionTarget = Math.round(pct2);
    applyCriterionText(piece, obtainText || source);
    const ps = numIn(p.silver, 0, 10_000_000); if (ps !== null && p.silver !== '' && p.silver != null) piece.silver = Math.round(ps);
    const pg = numIn(p.gold, 0, 1_000_000); if (pg !== null && p.gold !== '' && p.gold != null) piece.gold = Math.round(pg);
    const pr = String(p.obtainRoute || '').trim().toLowerCase();
    if (/^[a-z][a-z0-9-]{0,39}$/.test(pr)) piece.obtainRoute = pr;
    const pev = String(p.obtainEventId || '').trim().slice(0, 60);
    if (pev) piece.obtainEventId = pev;
    for (const k of ['obtainStartsAt','obtainEndsAt'] as const) {
      const v = String(p[k] || '').trim();
      if (v && !Number.isNaN(Date.parse(v))) piece[k] = new Date(v).toISOString();
    }
    if (piece.male || piece.female) pieces[slot] = piece;
  }
  const set: CosmeticSet = {
    id, he,
    en: String(input?.en || '').trim().slice(0, 60) || he,
    desc: String(input?.desc || '').trim().slice(0, 300),
    collection: String(input?.collection || '').trim().slice(0, 60) || 'קולקציה כללית',
    rarity: input.rarity, order: Math.round(order),
    source: String(input?.source || '').trim().slice(0, 200),
    bonusKind: input.bonusKind, bonusPct, pieces,
  };
  if (input?.disabled) set.disabled = true;
  if (Array.isArray(input?.slotOrder)) {
    const seen = new Set<string>();
    const order = input.slotOrder.filter((x: any) =>
      SLOT_IDS.includes(x) && !seen.has(x) && seen.add(x)) as CosmeticSlot[];
    for (const slot of SLOT_IDS as CosmeticSlot[]) if (!seen.has(slot)) order.push(slot);
    set.slotOrder = order;
  }
  return { set };
}

export function sanitizeCosmeticOverrides(raw: any): CosmeticOverrides {
  const out: CosmeticOverrides = { items: {}, sets: {}, bases: {}, baseOffsets: {}, collections: [] };
  const src = raw && typeof raw === 'object' ? raw : {};
  if (src.items && typeof src.items === 'object') {
    for (const [id, v] of Object.entries(src.items)) {
      const { item } = validateCosmeticItem({ ...(v as any), id });
      if (item) out.items[item.id] = item;
    }
  }
  if (src.sets && typeof src.sets === 'object') {
    for (const [id, v] of Object.entries(src.sets)) {
      if (v === null) { if (SET_ID_RE.test(id)) out.sets![id] = null; continue; }
      const { set } = validateCosmeticSet({ ...(v as any), id });
      if (set) out.sets![set.id] = set;
    }
  }
  if (Array.isArray(src.collections)) {
    const seen = new Set<string>();
    for (const c of src.collections) {
      const name = String(c?.name || '').trim().slice(0, 60);
      const order = numIn(c?.order, -1000, 1000);
      if (!name || seen.has(name)) continue;
      seen.add(name);
      out.collections!.push({ name, order: Math.round(order ?? 99),
        ...(String(c?.desc || '').trim() ? { desc: String(c.desc).trim().slice(0, 200) } : {}) });
    }
  }
  if (src.magazine && typeof src.magazine === 'object') {
    out.magazine = {
      title: String(src.magazine.title || '').trim().slice(0, 60) || DEFAULT_MAGAZINE_SETTINGS.title,
      hint: String(src.magazine.hint || '').trim().slice(0, 200),
    };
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

let overrides: CosmeticOverrides = { items: {}, sets: {}, bases: {}, baseOffsets: {}, collections: [] };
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

// Effective magazine sets: static seeds with admin overrides applied,
// sorted by page order. Disabled sets stay listed for the admin editor
// but are filtered out of the player payload.
export function cosmeticSets(): CosmeticSet[] {
  const ov = overrides.sets || {};
  const merged = COSMETIC_SETS
    .map(s => (s.id in ov ? ov[s.id] : s))
    .filter((s): s is CosmeticSet => !!s);
  const known = new Set(COSMETIC_SETS.map(s => s.id));
  for (const set of Object.values(ov))
    if (set && !known.has(set.id)) merged.push(set);
  return merged.sort((a, b) => a.order - b.order || a.he.localeCompare(b.he, 'he'));
}
export const isStaticCosmeticSet = (id: string) => COSMETIC_SETS.some(s => s.id === id);
export const cosmeticSetById = (id: string) =>
  cosmeticSets().find(s => s.id === id) || null;

export const magazineSettings = (): MagazineSettings =>
  overrides.magazine || { ...DEFAULT_MAGAZINE_SETTINGS };

// Effective collections: admin-defined ones plus any collection a set
// references (so existing sets never lose their grouping), ordered.
export function cosmeticCollections(): (CosmeticCollection & { setIds: string[] })[] {
  const byName = new Map<string, CosmeticCollection & { setIds: string[] }>();
  for (const c of overrides.collections || [])
    byName.set(c.name, { ...c, setIds: [] });
  for (const set of cosmeticSets()) {
    if (!byName.has(set.collection))
      byName.set(set.collection, { name: set.collection, order: set.order, setIds: [] });
    byName.get(set.collection)!.setIds.push(set.id);
  }
  return [...byName.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'he'));
}

const ensureSetsOv = () => { overrides.sets = overrides.sets || {}; return overrides.sets; };
const persistSet = (set: CosmeticSet) => { ensureSetsOv()[set.id] = JSON.parse(JSON.stringify(set)); };

// --- magazine admin operations (pure over overrides; endpoints persist) ---
export function reorderCosmeticSets(ids: string[]): { error?: string } {
  const all = cosmeticSets();
  const known = new Set(all.map(s => s.id));
  const clean = [...new Set(ids.filter(id => known.has(id)))];
  for (const s of all) if (!clean.includes(s.id)) clean.push(s.id);
  clean.forEach((id, i) => {
    const set = cosmeticSetById(id)!;
    if (set.order !== i + 1) persistSet({ ...set, order: i + 1 });
  });
  return {};
}
export function setCosmeticSetPublished(id: string, published: boolean): { error?: string } {
  const set = cosmeticSetById(id);
  if (!set) return { error: 'סט לא מוכר' };
  const next = { ...set };
  if (published) delete next.disabled; else next.disabled = true;
  persistSet(next);
  return {};
}
export function duplicateCosmeticSet(id: string): { set?: CosmeticSet; error?: string } {
  const src = cosmeticSetById(id);
  if (!src) return { error: 'סט לא מוכר' };
  let newId = `${id}-copy`.slice(0, 48);
  for (let n = 2; cosmeticSetById(newId); n++) newId = `${id}-copy${n}`.slice(0, 48);
  const maxOrder = Math.max(0, ...cosmeticSets().map(s => s.order));
  const copy: CosmeticSet = { ...JSON.parse(JSON.stringify(src)), id: newId,
    he: `${src.he} (עותק)`.slice(0, 60), order: maxOrder + 1, disabled: true };
  persistSet(copy);
  return { set: copy };
}
export function upsertCosmeticCollection(input: any): { error?: string } {
  const name = String(input?.name || '').trim().slice(0, 60);
  if (!name) return { error: 'חסר שם קולקציה' };
  const renameFrom = String(input?.renameFrom || '').trim();
  const order = numIn(input?.order, -1000, 1000);
  overrides.collections = overrides.collections || [];
  if (renameFrom && renameFrom !== name) {
    if (cosmeticCollections().some(c => c.name === name))
      return { error: 'כבר יש קולקציה בשם הזה' };
    for (const set of cosmeticSets())
      if (set.collection === renameFrom) persistSet({ ...set, collection: name });
    overrides.collections = overrides.collections.filter(c => c.name !== renameFrom);
  }
  const existing = overrides.collections.find(c => c.name === name);
  const entry: CosmeticCollection = { name,
    order: Math.round(order ?? existing?.order ??
      (Math.max(0, ...cosmeticCollections().map(c => c.order)) + 1)),
    ...(String(input?.desc ?? existing?.desc ?? '').trim()
      ? { desc: String(input?.desc ?? existing?.desc).trim().slice(0, 200) } : {}) };
  overrides.collections = [...overrides.collections.filter(c => c.name !== name), entry];
  return {};
}
export function deleteCosmeticCollection(name: string): { error?: string; moved?: number } {
  const col = cosmeticCollections().find(c => c.name === name);
  if (!col) return { error: 'קולקציה לא מוכרת' };
  let moved = 0;
  for (const set of cosmeticSets())
    if (set.collection === name) { persistSet({ ...set, collection: 'קולקציה כללית' }); moved++; }
  overrides.collections = (overrides.collections || []).filter(c => c.name !== name);
  return { moved };
}
export function reorderCosmeticCollections(names: string[]): { error?: string } {
  const all = cosmeticCollections();
  const known = new Set(all.map(c => c.name));
  const clean = [...new Set(names.filter(n => known.has(n)))];
  for (const c of all) if (!clean.includes(c.name)) clean.push(c.name);
  overrides.collections = clean.map((name, i) => {
    const c = all.find(x => x.name === name)!;
    return { name, order: i + 1, ...(c.desc ? { desc: c.desc } : {}) };
  });
  return {};
}
export function setMagazineSettings(input: any): MagazineSettings {
  overrides.magazine = {
    title: String(input?.title || '').trim().slice(0, 60) || DEFAULT_MAGAZINE_SETTINGS.title,
    hint: String(input?.hint ?? '').trim().slice(0, 200),
  };
  return overrides.magazine;
}

// Items carry their own gender (item editor: male/female/both). When a
// set piece has no variant for a gender — or points at an item defined
// for the other gender — resolve the counterpart from the catalog:
// same slot, explicit target gender, matching id stem or name
// (hat-cap-male <-> hat-cap-female, same Hebrew/English name). A lone
// explicit-gender candidate in the slot also maps. Ambiguous = none.
const GENDER_TOKENS = ['male', 'female', 'man', 'woman', 'boy', 'girl', 'm', 'f'];
const idStem = (id: string) => id.split('-').filter(t => !GENDER_TOKENS.includes(t)).join('-');
const nameKey = (s: string) => (s || '').toLowerCase()
  .replace(/\b(male|female|man|woman|boy|girl)\b/g, '')
  .replace(/מאמנת|מאמן|גבר|אישה/g, '')
  .replace(/[^a-z0-9\u0590-\u05ff]+/g, ' ').trim();
export function cosmeticCounterpart(id: string, gender: 'male' | 'female'): CosmeticItem | null {
  const src = cosmeticById(id)
    || overrides.items[id] || COSMETICS.find(c => c.id === id) || null;
  if (!src) return null;
  const candidates = cosmeticCatalog().filter(c =>
    c.id !== id && c.slot === src.slot && c.gender === gender && !c.disabled && !c.deleted);
  if (!candidates.length) return null;
  const scored = candidates.map(c => {
    let score = 0;
    if (idStem(c.id) && idStem(c.id) === idStem(id)) score = Math.max(score, 100);
    if (nameKey(c.en) && nameKey(c.en) === nameKey(src.en)) score = Math.max(score, 90);
    if (nameKey(c.he) && nameKey(c.he) === nameKey(src.he)) score = Math.max(score, 90);
    return { c, score };
  }).sort((a, b) => b.score - a.score);
  if (scored[0].score >= 90 && (scored.length === 1 || scored[1].score < scored[0].score))
    return scored[0].c;
  // Only one explicit-gender item in this slot: it is the counterpart.
  if (candidates.length === 1 && src.gender && src.gender !== 'both' && src.gender !== gender)
    return candidates[0];
  return null;
}
const fitsGender = (item: CosmeticItem | null, gender: 'male' | 'female') =>
  !!item && (!item.gender || item.gender === 'both' || item.gender === gender);

// Resolve one set piece for a gender: mapped variant when it fits,
// else the catalog counterpart of the other variant, else null
// (missing variant — never the other gender's item).
export function resolveSetPiece(piece: CosmeticSetPiece | undefined, gender: 'male' | 'female'):
  { item: CosmeticItem | null; autoMapped: boolean } {
  if (!piece) return { item: null, autoMapped: false };
  const mapped = piece[gender] ? cosmeticById(piece[gender]!) : null;
  if (mapped && fitsGender(mapped, gender)) {
    // A both-gender item with an explicit-gender counterpart: the
    // edition shows its own gender's item.
    if (!mapped.gender || mapped.gender === 'both') {
      const cp = cosmeticCounterpart(mapped.id, gender);
      if (cp) return { item: cp, autoMapped: true };
    }
    return { item: mapped, autoMapped: false };
  }
  const otherId = piece[gender === 'female' ? 'male' : 'female'] || piece[gender] || '';
  const cp = otherId ? cosmeticCounterpart(otherId, gender) : null;
  return { item: cp, autoMapped: !!cp };
}

// The variant of an item for a gender, via its set piece or catalog
// counterpart (itself when it already fits or has no counterpart).
export function cosmeticVariantForGender(id: string, gender: 'male' | 'female'): string {
  for (const set of cosmeticSets())
    for (const piece of Object.values(set.pieces)) {
      if (!piece || (piece.male !== id && piece.female !== id)) continue;
      const { item } = resolveSetPiece(piece, gender);
      if (item && item.id !== id) return item.id;
    }
  const item = cosmeticById(id);
  if (item && !fitsGender(item, gender)) {
    const cp = cosmeticCounterpart(id, gender);
    if (cp) return cp.id;
  }
  return id;
}

// The other-gender variant of an item inside any set piece, if any.
function counterpartIds(id: string): string[] {
  const out: string[] = [];
  for (const set of cosmeticSets())
    for (const piece of Object.values(set.pieces)) {
      if (!piece) continue;
      if (piece.male === id && piece.female && piece.female !== id) out.push(piece.female);
      if (piece.female === id && piece.male && piece.male !== id) out.push(piece.male);
    }
  const item = cosmeticById(id);
  if (item?.gender === 'male' || item?.gender === 'female') {
    const cp = cosmeticCounterpart(id, item.gender === 'male' ? 'female' : 'male');
    if (cp) out.push(cp.id);
  }
  return out;
}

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
  const owned = new Set<string>(
    raw.filter((id: any) => typeof id === 'string' && cosmeticById(id)));
  // Set pieces are owned as a piece, not as a gender variant: owning
  // the male version also owns the female version (and vice versa), so
  // a gender switch keeps the completed set.
  for (const id of [...owned])
    for (const other of counterpartIds(id))
      if (cosmeticById(other)) owned.add(other);
  return [...owned];
}

// Equipped map, sanitized: only known items, each in its own slot, and
// only items the user actually owns.
export function equippedCosmetics(u: any): Partial<Record<CosmeticSlot, string>> {
  const raw = parseJson(u?.equipped_cosmetics, {});
  const owned = new Set(ownedCosmeticIds(u));
  const gender = u?.gender === 'female' || u?.cosmetic_base === 'female' ? 'female' : 'male';
  const out: Partial<Record<CosmeticSlot, string>> = {};
  if (raw && typeof raw === 'object') {
    for (const slot of COSMETIC_SLOTS) {
      const id = raw[slot.id];
      const item = typeof id === 'string' ? cosmeticById(id) : null;
      if (!item || item.slot !== slot.id || !owned.has(item.id)) continue;
      // Wearing the other gender's item after a switch: swap to the
      // counterpart for this gender when one exists.
      if (!fitsGender(item, gender)) {
        const variantId = cosmeticVariantForGender(item.id, gender);
        const variant = variantId !== item.id ? cosmeticById(variantId) : null;
        if (variant && owned.has(variant.id)) { out[slot.id] = variant.id; continue; }
      }
      out[slot.id] = item.id;
    }
  }
  return out;
}

// Full sets currently worn: every defined piece of the set equipped
// (either gender variant). Sets with an empty slot (piece not designed
// yet) count only their defined pieces. Shared by the set-bonus math
// and the admin boosts breakdown so they can never diverge.
export function cosmeticFullSets(u: any): CosmeticSet[] {
  const equipped = equippedCosmetics(u);
  const out: CosmeticSet[] = [];
  for (const set of cosmeticSets()) {
    if (set.disabled || set.bonusPct <= 0) continue;
    const slots = COSMETIC_SLOTS.map(s => s.id).filter(slot => set.pieces[slot]);
    if (!slots.length) continue;
    const full = slots.every(slot => {
      const piece = set.pieces[slot]!;
      const ids = [piece.male, piece.female,
        resolveSetPiece(piece, 'male').item?.id,
        resolveSetPiece(piece, 'female').item?.id];
      return !!equipped[slot] && ids.includes(equipped[slot]);
    });
    if (full) out.push(set);
  }
  return out;
}

// Full-set bonus for one kind, on top of the piece bonuses.
export function cosmeticSetBonusPct(u: any, kind: CosmeticBonusKind): number {
  return cosmeticFullSets(u)
    .filter(set => set.bonusKind === kind)
    .reduce((sum, set) => sum + set.bonusPct, 0);
}

export function cosmeticBonusPct(u: any, kind: CosmeticBonusKind): number {
  const equipped = equippedCosmetics(u);
  let sum = 0;
  for (const id of Object.values(equipped)) {
    const item = id ? cosmeticById(id) : null;
    if (item && item.bonusKind === kind) sum += item.bonusPct;
  }
  sum += cosmeticSetBonusPct(u, kind);
  return Math.min(COSMETIC_BONUS_CAP_PCT, sum);
}

export const cosmeticBonusMult = (u: any, kind: CosmeticBonusKind) =>
  1 + cosmeticBonusPct(u, kind) / 100;

export function cosmeticBonuses(u: any) {
  return (Object.keys(COSMETIC_BONUS_HE) as CosmeticBonusKind[])
    .map(kind => ({ kind, he: COSMETIC_BONUS_HE[kind], pct: cosmeticBonusPct(u, kind) }))
    .filter(b => b.pct > 0);
}

export function cosmeticObtain(item: CosmeticItem | null, piece?: CosmeticSetPiece | null,
  stats: CosmeticUnlockStats = { field_battles: 0, field_wins: 0, catches: 0 }, now = Date.now()) {
  const legacy = piece?.availability || item?.availability;
  let obtainType: CosmeticObtainType = piece?.obtainType || item?.obtainType
    || (legacy === 'event' ? 'event' : legacy === 'premium' ? 'premium'
      : legacy === 'unavailable' ? 'unavailable' : 'direct');
  let criterionStat = piece?.criterionStat || item?.criterionStat || 'field_battles';
  let criterionTarget = Math.max(0, Math.round(piece?.criterionTarget ?? item?.criterionTarget ?? 0));
  // A criterion written in the free obtain text ("השלם 10,000 קרבות
  // שדה") is enforced even if the type was left on direct purchase —
  // existing items saved that way lock correctly with no migration.
  const parsed = parseCosmeticCriterionText(piece?.obtainText || item?.obtainText || piece?.source);
  let criterionFromText = false;
  if (parsed && obtainType !== 'event' && obtainType !== 'premium' && obtainType !== 'unavailable'
    && !(obtainType === 'mission' && criterionTarget > 0)) {
    obtainType = 'mission'; criterionStat = parsed.stat; criterionTarget = parsed.target;
    criterionFromText = true;
  }
  const silver = Math.max(0, Math.round(piece?.silver ?? item?.silver ?? 0));
  const gold = Math.max(0, Math.round(piece?.gold ?? item?.gold ?? 0));
  const progress = criterionTarget > 0 ? Math.max(0, Math.round(stats[criterionStat] || 0)) : 0;
  const criterionMet = criterionTarget <= 0 || progress >= criterionTarget;
  const startsAt = piece?.obtainStartsAt || item?.obtainStartsAt || '';
  const endsAt = piece?.obtainEndsAt || item?.obtainEndsAt || '';
  const notYet = !!startsAt && now < Date.parse(startsAt);
  const ended = !!endsAt && now > Date.parse(endsAt);
  const route = piece?.obtainRoute || item?.obtainRoute
    || (obtainType === 'event' ? 'winter' : obtainType === 'premium' ? 'premium' : '');
  const eventId = piece?.obtainEventId || item?.obtainEventId || '';
  const link = (obtainType === 'event' || obtainType === 'premium') && !ended && !notYet && route
    ? { route, eventId, label: obtainType === 'event' ? 'לעמוד האירוע' : 'לחנות הפרימיום' } : null;
  const effectiveType: CosmeticObtainType = ended && obtainType !== 'direct' && obtainType !== 'mission'
    ? 'unavailable' : obtainType;
  const wardrobeBuyable = (obtainType === 'direct' || obtainType === 'mission') && criterionMet && !ended && !notYet;
  return { obtainType: effectiveType, obtainTypeHe: COSMETIC_OBTAIN_HE[effectiveType], criterionStat,
    criterionStatHe: COSMETIC_CRITERION_HE[criterionStat], criterionTarget, progress, criterionFromText,
    criterionMet, wardrobeBuyable, silver, gold, link, startsAt, endsAt, ended, notYet,
    lockedReason: ended ? 'האירוע הסתיים — לא ניתן להשיג יותר'
      : notYet ? 'עדיין לא זמין להשגה'
      : obtainType === 'event' ? 'ניתן להשיג רק דרך עמוד האירוע'
      : obtainType === 'premium' ? 'ניתן להשיג רק דרך חנות הפרימיום'
      : obtainType === 'unavailable' ? 'לא ניתן להשיג יותר'
      : !criterionMet ? `יש להשלים ${criterionTarget.toLocaleString('he-IL')} ${COSMETIC_CRITERION_HE[criterionStat]} לפני הרכישה [${Math.min(progress, criterionTarget).toLocaleString('he-IL')}/${criterionTarget.toLocaleString('he-IL')}]` : '' };
}

// Magazine sets resolved for this user: the variant matching their
// gender, owned/equipped per piece and completion progress.
export function cosmeticSetsPayload(u: any, unlockStats: CosmeticUnlockStats = { field_battles: 0, field_wins: 0, catches: 0 }) {
  const gender = u?.gender === 'female' || u?.cosmetic_base === 'female' ? 'female' : 'male';
  const owned = new Set(ownedCosmeticIds(u));
  const equipped = equippedCosmetics(u);
  return cosmeticSets().filter(s => !s.disabled).map(set => {
    const slotList = (set.slotOrder?.length ? set.slotOrder : COSMETIC_SLOTS.map(x => x.id))
      .map(id => COSMETIC_SLOTS.find(x => x.id === id)!).filter(Boolean);
    const pieces = slotList.map(slot => {
      const piece = set.pieces[slot.id];
      // A defined piece counts toward the set even when its item was
      // deleted/disabled or only the other-gender variant is mapped.
      // NEVER fall back to the other gender's item: the female edition
      // must not show male items (and vice versa). A missing variant
      // is a gray locked slot ("גרסת מאמנת בקרוב"), still counted.
      const defined = !!(piece && (piece.male || piece.female));
      // Resolve by item gender: mapped variant if it fits this gender,
      // else its catalog counterpart (female item for female edition).
      const { item, autoMapped } = resolveSetPiece(piece, gender);
      const variantMissing = defined && !item;
      const itemId = item?.id || '';
      // Owning either variant owns the piece.
      const pieceOwned = !!item && [item.id, piece?.male, piece?.female]
        .some(id => !!id && owned.has(id));
      return {
        slot: slot.id, slotHe: slot.he,
        defined, variantMissing, autoMapped, gender,
        itemId,
        available: !!item && !item.disabled,
        item: item ? {
          id: item.id, slot: item.slot, he: item.he, en: item.en,
          desc: piece?.desc || item.desc || '',
          rarity: item.rarity, gender: item.gender || 'both',
          silver: item.silver, gold: item.gold,
          bonusKind: item.bonusKind,
          bonusPct: item.bonusPct, bonusHe: COSMETIC_BONUS_HE[item.bonusKind],
          art: item.art || '', thumb: (item as any).thumb || '',
        } : null,
        // Magazine info panel: piece overrides item, item overrides set source.
        availability: piece?.availability || item?.availability
          || (item?.rarity === 'event' ? 'event' : 'available'),
        availabilityHe: COSMETIC_AVAILABILITY_HE[piece?.availability || item?.availability
          || (item?.rarity === 'event' ? 'event' : 'available')],
        obtainText: piece?.obtainText || item?.obtainText || piece?.source || set.source,
        desc: piece?.desc || item?.desc || '',
        obtain: cosmeticObtain(item, piece, unlockStats),
        owned: pieceOwned,
        equipped: !!item && (equipped[slot.id] === item.id
          || equipped[slot.id] === piece?.male || equipped[slot.id] === piece?.female),
        source: piece?.source || set.source,
      };
    });
    const defined = pieces.filter(p => p.defined);
    const ownedCount = defined.filter(p => p.owned).length;
    return {
      id: set.id, he: set.he, en: set.en, desc: set.desc,
      collection: set.collection, rarity: set.rarity, order: set.order,
      source: set.source,
      bonusKind: set.bonusKind, bonusPct: set.bonusPct,
      bonusHe: COSMETIC_BONUS_HE[set.bonusKind],
      pieces, ownedCount, totalPieces: defined.length,
      complete: defined.length > 0 && ownedCount === defined.length,
      wearingFull: defined.length > 0 && defined.every(p => p.equipped),
    };
  });
}

export function cosmeticsPayload(u: any, unlockStats?: CosmeticUnlockStats) {
  return {
    base: isCosmeticBase(u?.cosmetic_base) ? u.cosmetic_base : (u?.gender === 'female' ? 'female' : 'male'),
    gender: u?.gender === 'female' ? 'female' : 'male',
    bases: COSMETIC_BASES.map(b => ({ ...b, ...(overrides.bases[b.id] ? { art: overrides.bases[b.id] } : {}), offset: overrides.baseOffsets?.[b.id] || { x: 0, y: 0 } })),
    baldBase: overrides.bases['female-bald'] || '',
    slots: COSMETIC_SLOTS,
    zones: COSMETIC_ZONES,
    catalog: cosmeticCatalog().map(c => ({ ...c, bonusHe: COSMETIC_BONUS_HE[c.bonusKind],
      obtain: cosmeticObtain(c, null, unlockStats) })),
    sets: cosmeticSetsPayload(u, unlockStats), unlockStats: unlockStats || null,
    collections: cosmeticCollections(),
    magazine: magazineSettings(),
    owned: ownedCosmeticIds(u),
    equipped: equippedCosmetics(u),
    snapshot: typeof u?.cosmetic_snapshot === 'string' ? u.cosmetic_snapshot : '',
    bonuses: cosmeticBonuses(u),
    capPct: COSMETIC_BONUS_CAP_PCT,
  };
}
