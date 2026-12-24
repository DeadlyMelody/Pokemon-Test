// Round-3 expansion: gender, PC capacity, happiness/trade evolution,
// move master, Apricorn workshop queue, farm helper/upgrades.
// Pure data + pure helpers; index.ts wires DB + routes, db.ts migrates.

// ---------- gender ----------
export type Gender = 'male' | 'female' | 'genderless';
export const GENDERS: Gender[] = ['male', 'female', 'genderless'];
export const GENDER_HE: Record<string, string> = {
  male: 'זכר', female: 'נקבה', genderless: 'חסר־מין',
};
export const GENDER_SYMBOL: Record<string, string> = {
  male: '♂', female: '♀', genderless: '⚲',
};
export const sanitizeGender = (g: any): Gender | null =>
  GENDERS.includes(g) ? g : null;

// Species with no gender at all (common/canonical cases; the PokeAPI
// gender_rate sync, when present, is authoritative over this table).
const GENDERLESS = new Set([
  81, 82, 100, 101, 120, 121, 132, 137, 144, 145, 146, 150, 151, 201, 233,
  243, 244, 245, 249, 250, 251, 292, 337, 338, 343, 344, 374, 375, 376,
  377, 378, 379, 380, 381, 382, 383, 384, 385, 386, 436, 437, 462, 474,
  479, 480, 481, 482, 483, 484, 486, 487, 488, 489, 490, 491, 492, 493,
  494, 599, 600, 601, 615, 622, 623, 638, 639, 640, 643, 644, 646, 647,
  648, 649, 681, 703, 718, 719, 720, 721, 774, 781, 789, 790, 791, 792,
  793, 794, 795, 796, 797, 798, 799, 800, 801, 802, 803, 804, 805, 806,
  807, 808, 809, 854, 855, 870, 880, 881, 882, 883, 888, 889, 890,
  891, 893, 894, 895, 896, 897, 898, 999, 1000, 1001, 1002, 1003, 1004,
  1005, 1006, 1007, 1008, 1009,
  1010, 1011, 1012, 1013, 1014, 1015, 1016, 1017, 1018, 1019, 1020, 1021,
  1022, 1023, 1024, 1025,
]);
const FEMALE_ONLY = new Set([
  29, 30, 31, 113, 115, 124, 238, 241, 242, 314, 413, 416, 440, 478, 548,
  549, 629, 630, 669, 670, 671, 758, 761, 762, 763, 856, 857, 858, 869,
  905, 957, 958, 959,
]);
const MALE_ONLY = new Set([
  32, 33, 34, 106, 107, 128, 237, 313, 414, 475, 538, 539, 627, 628, 641,
  642, 645, 859, 860, 861, 892, 934, 935, 936,
]);
// Female chance in eighths for species that are not 50/50 (canonical).
const FEMALE_EIGHTHS: Record<number, number> = {};
const setRate = (rate: number, ids: number[]) => { for (const id of ids) FEMALE_EIGHTHS[id] = rate; };
// 1/8 female: starters, Eevee line, fossils, Snorlax, Togepi, Riolu, Combee…
setRate(1, [1, 2, 3, 4, 5, 6, 7, 8, 9, 133, 134, 135, 136, 138, 139, 140, 141,
  142, 143, 152, 153, 154, 155, 156, 157, 158, 159, 160, 175, 176, 196, 197,
  252, 253, 254, 255, 256, 257, 258, 259, 260, 345, 346, 347, 348, 387, 388,
  389, 390, 391, 392, 393, 394, 395, 408, 409, 410, 411, 415, 446, 447, 448,
  470, 471, 495, 496, 497, 498, 499, 500, 501, 502, 503, 564, 565, 566, 567,
  650, 651, 652, 653, 654, 655, 656, 657, 658, 696, 697, 698, 699, 700,
  722, 723, 724, 725, 726, 727, 728, 729, 730, 757, 810, 811, 812, 813, 814,
  815, 816, 817, 818, 906, 907, 908, 909, 910, 911, 912, 913, 914]);
// 3/4 female: Clefairy/Jigglypuff/Skitty/Luvdisc/Glameow/Minccino/Gothita…
setRate(6, [35, 36, 39, 40, 173, 174, 300, 301, 370, 431, 432, 572, 573,
  574, 575, 576, 682, 683, 684, 685, 742, 743]);
// 1/4 female: Abra/Machop/Geodude/Growlithe/Rhyhorn/Electabuzz/Magmar…
setRate(2, [58, 59, 63, 64, 65, 66, 67, 68, 74, 75, 76, 111, 112, 125, 126,
  239, 240, 466, 467, 532, 533, 534, 554, 555, 559, 560, 619, 620, 674, 675,
  831, 832, 843, 844, 845, 846, 847]);

// Female probability 0..1, or null for genderless. `genderRate` is the
// PokeAPI value (-1 genderless, 0..8 female eighths) when synced.
export function femaleRate(speciesId: number, genderRate?: number | null): number | null {
  if (genderRate != null && Number.isFinite(Number(genderRate))) {
    const r = Number(genderRate);
    if (r < 0) return null;
    return Math.max(0, Math.min(8, r)) / 8;
  }
  const id = Number(speciesId);
  if (GENDERLESS.has(id)) return null;
  if (FEMALE_ONLY.has(id)) return 1;
  if (MALE_ONLY.has(id)) return 0;
  if (FEMALE_EIGHTHS[id] != null) return FEMALE_EIGHTHS[id] / 8;
  return 0.5;
}
export function rollGender(speciesId: number, genderRate?: number | null,
  rng: () => number = Math.random): Gender {
  const rate = femaleRate(speciesId, genderRate);
  if (rate == null) return 'genderless';
  if (rate >= 1) return 'female';
  if (rate <= 0) return 'male';
  return rng() < rate ? 'female' : 'male';
}
// Legacy instances (created before gender existed) get a stable gender
// derived from their instance id — same answer on every read/migration.
export function hashUnit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}
export function deterministicGender(instanceId: string, speciesId: number,
  genderRate?: number | null): Gender {
  return rollGender(speciesId, genderRate, () => hashUnit(String(instanceId)));
}
export const genderOf = (row: any, species?: any): Gender =>
  sanitizeGender(row?.gender)
  || deterministicGender(row?.id || '', row?.species_id ?? species?.id ?? 0,
    species?.genderRate ?? row?.gender_rate ?? null);
// Attract / Love Ball only work between opposite genders.
export const oppositeGenders = (a: any, b: any) =>
  (a === 'male' && b === 'female') || (a === 'female' && b === 'male');

// ---------- PC capacity ----------
// capacity = base (admin config) + shop expansions, unless the admin set
// a per-user override (>= 0). Admins themselves are never blocked.
export function pcCapacity(baseSlots: number, extraSlots: number, override?: number | null): number {
  const o = Number(override);
  if (override != null && Number.isFinite(o) && o >= 0) return Math.floor(o);
  return Math.max(0, Math.floor(Number(baseSlots) || 0) + Math.floor(Number(extraSlots) || 0));
}
export const pcHasRoom = (used: number, capacity: number, isAdmin = false) =>
  !!isAdmin || Number(used) < Number(capacity);

// ---------- evolution ----------
export const HAPPINESS_EVO_THRESHOLD = 220;
export interface EvoContext {
  level: number; happiness: number; isDay: boolean;
  knownMoveTypes?: string[]; // types of currently known moves (Sylveon)
  knownMoves?: string[];     // known move ids (Ancient Power, Rollout…)
  heldItem?: string | null;  // item the receiver holds (trade evolutions)
  gender?: string;           // male/female (Kirlia, Snorunt, Combee…)
  partySpecies?: number[];   // species ids in the team (Mantyke)
  partyTypes?: string[];     // types present in the team (Pancham)
  atk?: number; def?: number; // Tyrogue relative stats
  beauty?: number; affection?: number;
  isRaining?: boolean;       // Goodra / Sliggoo
  location?: string | null;  // zone id (special-rock / location evolutions)
  refused?: number[];        // species ids the player refused forever
  nature?: string;           // Toxtricity form by nature
}
export interface EvoOption {
  evo: any; to: number; kind: 'level' | 'happiness' | 'stone' | 'trade' | 'other';
  ready: boolean; reasonHe: string;
}
export function evoKind(evo: any): EvoOption['kind'] {
  const m = evo?.method || '';
  if (m === 'trade') return 'trade';
  if (m === 'use-item' || m === 'stone') return 'stone';
  if (evo?.happiness || m === 'happiness') return 'happiness';
  if (m === 'level-up' || m === 'level') return 'level';
  return 'other';
}
export const happinessThreshold = (evo: any) =>
  Math.max(HAPPINESS_EVO_THRESHOLD, Number(evo?.happiness) || 0);
// Is this single evolution satisfied right now (ignoring the trigger)?
// Stone/trade are never "ready" on their own — they need the item/trade.
// Extra canonical conditions carried on the evo record (from the full
// PokeAPI audit): gender, known move, party, relative stats, beauty,
// affection, rain, location, held item on level-up (Gligar/Sneasel/
// Happiny). Returns a Hebrew blocker or null when satisfied/unknown.
export function evoConditionBlocker(evo: any, ctx: EvoContext): string | null {
  if (evo.gender && ctx.gender && evo.gender !== ctx.gender)
    return evo.gender === 'female' ? 'מתפתח רק כנקבה' : 'מתפתח רק כזכר';
  if (evo.knownMove && !(ctx.knownMoves || []).includes(evo.knownMove))
    return `צריך לדעת את המהלך ${evo.knownMove}`;
  if (evo.partySpecies && !(ctx.partySpecies || []).includes(Number(evo.partySpecies)))
    return 'צריך פוקימון מסוים בצוות';
  if (evo.partyType && !(ctx.partyTypes || []).includes(evo.partyType))
    return `צריך פוקימון מטיפוס ${evo.partyType} בצוות`;
  if (evo.relativeStats != null && ctx.atk != null && ctx.def != null) {
    const rel = ctx.atk > ctx.def ? 1 : ctx.atk < ctx.def ? -1 : 0;
    if (rel !== Number(evo.relativeStats))
      return Number(evo.relativeStats) > 0 ? 'צריך התקפה גבוהה מהגנה'
        : Number(evo.relativeStats) < 0 ? 'צריך הגנה גבוהה מהתקפה'
        : 'צריך התקפה שווה להגנה';
  }
  if (evo.beauty && (ctx.beauty ?? ctx.happiness) < Number(evo.beauty))
    return `צריך יופי/חברות ${evo.beauty}+`;
  if (evo.affection && ctx.happiness < 220)
    return 'צריך חברות גבוהה מאוד';
  if (evo.rain && !ctx.isRaining)
    return 'מתפתח רק בגשם (מזג אוויר באזור)';
  if (evo.location && ctx.location && evo.location !== ctx.location)
    return 'מתפתח רק במקום מיוחד';
  if (evo.heldItem && evoKind(evo) === 'level' && ctx.heldItem !== evo.heldItem)
    return `צריך להחזיק ${evo.heldItem} בעליית רמה`;
  if (evo.allowedNatures?.length && ctx.nature && !evo.allowedNatures.includes(ctx.nature))
    return 'הצורה הזו לא מתאימה למצב (Nature) של הפוקימון';
  if (evo.upsideDown)
    return 'מתפתח בהיפוך — אשר בחלונית ההתפתחות';
  return null;
}
export function evoReady(evo: any, ctx: EvoContext): { ready: boolean; reasonHe: string } {
  const kind = evoKind(evo);
  if ((ctx.refused || []).includes(Number(evo.to)))
    return { ready: false, reasonHe: 'סירבת להתפתחות הזו — היא לא תוצע שוב לעולם' };
  if (kind === 'level') {
    if (evo.level && ctx.level < evo.level)
      return { ready: false, reasonHe: `צריך רמה ${evo.level} (אתה ברמה ${ctx.level})` };
    if (evo.time && (evo.time === 'day') !== ctx.isDay)
      return { ready: false, reasonHe: evo.time === 'day' ? 'מתפתח רק ביום (שעון המשחק)' : 'מתפתח רק בלילה (שעון המשחק)' };
    const blocker = evoConditionBlocker(evo, ctx);
    if (blocker && !evo.upsideDown) return { ready: false, reasonHe: blocker };
    return { ready: true, reasonHe: 'מוכן להתפתחות!' };
  }
  if (kind === 'happiness') {
    const need = happinessThreshold(evo);
    if (ctx.happiness < need)
      return { ready: false, reasonHe: `צריך חברות ${need}+ (עכשיו ${ctx.happiness})` };
    if (evo.moveType && !(ctx.knownMoveTypes || []).includes(evo.moveType))
      return { ready: false, reasonHe: `צריך לדעת מהלך ${evo.moveType === 'fairy' ? 'פיה' : evo.moveType}` };
    if (evo.time && (evo.time === 'day') !== ctx.isDay)
      return { ready: false, reasonHe: evo.time === 'day' ? 'חברות מספיקה — אבל מתפתח רק ביום' : 'חברות מספיקה — אבל מתפתח רק בלילה' };
    const blocker = evoConditionBlocker(evo, ctx);
    if (blocker && !evo.upsideDown) return { ready: false, reasonHe: blocker };
    return { ready: true, reasonHe: 'מוכן להתפתחות חברות!' };
  }
  if (kind === 'stone')
    return { ready: false, reasonHe: 'מתפתח עם פריט התפתחות מהתיק' };
  if (kind === 'trade')
    return { ready: false, reasonHe: evo.item
      ? `מתפתח בהחלפה עם שחקן כשהוא מחזיק ${evo.item}`
      : 'מתפתח בהחלפה עם שחקן (מסחר/שוק)' };
  return { ready: false, reasonHe: 'תנאי התפתחות מיוחד' };
}
export function evolutionOptions(evolutions: any[], ctx: EvoContext): EvoOption[] {
  return (evolutions || []).map(evo => {
    const { ready, reasonHe } = evoReady(evo, ctx);
    return { evo, to: Number(evo.to), kind: evoKind(evo), ready, reasonHe };
  });
}
// Pick the evolution for a trigger. Happiness evolutions that need a
// move type (Sylveon) win over plain day/night ones, like the games.
export function pickEvolution(evolutions: any[], trigger: string, ctx: EvoContext,
  itemId?: string, rng: () => number = Math.random): any | null {
  const list = [...(evolutions || [])].sort((a, b) =>
    (b.moveType ? 1 : 0) - (a.moveType ? 1 : 0));
  if (trigger === 'level') {
    const ready = list.filter(evo => !(ctx.refused || []).includes(Number(evo.to))
      && (evoKind(evo) === 'level' || evoKind(evo) === 'happiness')
      && evoReady(evo, ctx).ready);
    // Personality-value branches (Wurmple, Dunsparce): weighted by the
    // canonical percentage chance.
    if (ready.length > 1 && ready.some(e => e.condition?.chance != null)) {
      const total = ready.reduce((sum, e) => sum + (Number(e.condition?.chance) || 0), 0) || ready.length;
      let roll = rng() * total;
      for (const e of ready) {
        roll -= Number(e.condition?.chance) || (total / ready.length);
        if (roll <= 0) return e;
      }
      return ready[ready.length - 1];
    }
    if (ready.length) return ready[0];
    return null;
  }
  for (const evo of list) {
    if ((ctx.refused || []).includes(Number(evo.to))) continue;
    const kind = evoKind(evo);
    if (trigger === 'level' && (kind === 'level' || kind === 'happiness')
      && evoReady(evo, ctx).ready) return evo;
    if (trigger === 'happiness' && kind === 'happiness'
      && evoReady(evo, ctx).ready) return evo;
    if (trigger === 'stone' && kind === 'stone' && evo.item === itemId) return evo;
    // Held-item level evolutions via using the item (Razor Fang/Claw,
    // Oval Stone): time-of-day still enforced.
    if (trigger === 'stone' && kind === 'level' && evo.heldItem === itemId
      && evoReady(evo, { ...ctx, heldItem: itemId }).ready) return evo;
    // Linking Cord evolves trade pokemon without a trade.
    if (trigger === 'stone' && itemId === 'linking-cord' && kind === 'trade'
      && !evo.item && !evo.heldItem) return evo;
    if (trigger === 'trade' && kind === 'trade') {
      // Held-item trade evolutions (Metal Coat, Dragon Scale…) require
      // the receiver to actually hold that item; it is consumed.
      if (evo.item && ctx.heldItem !== evo.item) continue;
      return evo;
    }
  }
  return null;
}
// Fairy moves (for Sylveon) — static fallback so evolution checks never
// depend on a network fetch for the move's type.
export const FAIRY_MOVES = new Set([
  'fairy-wind', 'moonblast', 'play-rough', 'dazzling-gleam',
  'disarming-voice', 'draining-kiss', 'misty-terrain', 'floral-healing',
  "nature's-madness", 'geomancy', 'light-of-ruin', 'baby-doll-eyes',
  'charm', 'sweet-kiss', 'aromatic-mist', 'crafty-shield', 'fairy-lock',
  'flower-shield', 'misty-explosion', 'spirit-break', 'strange-steam',
  'fleur-cannon', 'twinkle-tackle', 'let\'s-snuggle-forever',
  'guardian-of-alola', 'alluring-voice',
]);
export function knownMoveTypes(moves: string[],
  typeOf?: (move: string) => string | undefined): string[] {
  const out = new Set<string>();
  for (const m of moves || []) {
    if (FAIRY_MOVES.has(m)) out.add('fairy');
    const t = typeOf?.(m);
    if (t) out.add(t);
  }
  return [...out];
}
// Items that trigger trade evolutions when held (also sold in the shop).
export const TRADE_HELD_ITEMS = [
  'metal-coat', 'dragon-scale', 'kings-rock', 'up-grade', 'dubious-disc',
  'electirizer', 'magmarizer', 'protector', 'reaper-cloth', 'prism-scale',
  'sachet', 'whipped-dream', 'oval-stone', 'razor-claw', 'razor-fang',
];

// ---------- move master ----------
export function relearnableMoves(learnset: any[], level: number, known: string[]) {
  const best = new Map<string, number>();
  for (const l of learnset || []) {
    if (!l?.move || Number(l.level) > level) continue;
    if (!best.has(l.move) || Number(l.level) < best.get(l.move)!)
      best.set(l.move, Number(l.level) || 1);
  }
  return [...best.entries()]
    .filter(([move]) => !(known || []).includes(move))
    .map(([move, lvl]) => ({ move, level: lvl }))
    .sort((a, b) => a.level - b.level || a.move.localeCompare(b.move));
}
export function forgetMove(moves: string[], move: string): string[] | null {
  const list = [...new Set((moves || []).filter(Boolean))];
  if (!list.includes(move) || list.length <= 1) return null;
  return list.filter(m => m !== move);
}
export function reorderMoves(moves: string[], order: string[]): string[] | null {
  const list = [...new Set((moves || []).filter(Boolean))];
  const next = [...new Set((order || []).filter(Boolean))];
  if (next.length !== list.length || !list.every(m => next.includes(m))) return null;
  return next;
}

// ---------- workshop: Apricorns + recipes ----------
export const APRICORNS = [
  { id: 'red-apricorn', color: 'red', he: 'אפריקורן אדום', ball: 'level-ball' },
  { id: 'blue-apricorn', color: 'blue', he: 'אפריקורן כחול', ball: 'lure-ball' },
  { id: 'yellow-apricorn', color: 'yellow', he: 'אפריקורן צהוב', ball: 'moon-ball' },
  { id: 'green-apricorn', color: 'green', he: 'אפריקורן ירוק', ball: 'friend-ball' },
  { id: 'pink-apricorn', color: 'pink', he: 'אפריקורן ורוד', ball: 'love-ball' },
  { id: 'white-apricorn', color: 'white', he: 'אפריקורן לבן', ball: 'fast-ball' },
  { id: 'black-apricorn', color: 'black', he: 'אפריקורן שחור', ball: 'heavy-ball' },
] as const;
export const APRICORN_IDS = APRICORNS.map(a => a.id) as unknown as string[];
export interface RecipeDef {
  id: string; // output item id
  cost: Record<string, number>; silver: number; minutes: number;
  kind: 'ball' | 'item';
}
export const RECIPES: RecipeDef[] = [
  // Kurt's Apricorn balls: 1 Apricorn of the matching colour each.
  ...APRICORNS.map(a => ({
    id: a.ball, cost: { [a.id]: 1 }, silver: 100, minutes: 10, kind: 'ball' as const,
  })),
  // Legacy workshop recipes (now also go through the production queue).
  { id: 'great-ball', cost: { 'poke-ball': 3 }, silver: 200, minutes: 2, kind: 'ball' },
  { id: 'ultra-ball', cost: { 'great-ball': 2 }, silver: 400, minutes: 5, kind: 'ball' },
  { id: 'super-potion', cost: { potion: 3 }, silver: 150, minutes: 1, kind: 'item' },
  { id: 'hyper-potion', cost: { 'super-potion': 2, 'sitrus-berry': 1 }, silver: 300, minutes: 3, kind: 'item' },
  { id: 'max-potion', cost: { 'hyper-potion': 2, 'lum-berry': 1 }, silver: 600, minutes: 6, kind: 'item' },
  { id: 'full-heal', cost: { 'lum-berry': 2 }, silver: 200, minutes: 3, kind: 'item' },
  { id: 'lemonade', cost: { 'oran-berry': 3 }, silver: 0, minutes: 1, kind: 'item' },
  { id: 'moomoo-milk', cost: { 'sitrus-berry': 2, honey: 1 }, silver: 150, minutes: 4, kind: 'item' },
];
export const recipeById = (id: string) => RECIPES.find(r => r.id === id) || null;
// Production time after admin multiplier + workshop level upgrades
// (each level shaves 20%, floor 40% of the base time).
export function craftMinutes(recipe: RecipeDef, cfg: Round3Config, workshopLevel = 0): number {
  const base = cfg.recipeMinutes[recipe.id] ?? recipe.minutes;
  const levelFactor = Math.max(0.4, 1 - 0.2 * Math.max(0, Math.min(3, workshopLevel)));
  return Math.max(0, Math.round(base * cfg.workshopTimeMult * levelFactor * 100) / 100);
}
export const recipeSilver = (recipe: RecipeDef, cfg: Round3Config) =>
  cfg.recipeSilver[recipe.id] ?? recipe.silver;
export const recipeEnabled = (recipe: RecipeDef, cfg: Round3Config) =>
  cfg.workshopEnabled && cfg.recipeEnabled[recipe.id] !== false;

// ---------- farm ----------
export const BERRY_IDS = ['oran-berry', 'sitrus-berry', 'pecha-berry', 'cheri-berry',
  'rawst-berry', 'aspear-berry', 'leppa-berry', 'lum-berry'];
export const cropSellPrice = (itemPrice: number, cfg: Round3Config) =>
  Math.max(1, Math.floor((Number(itemPrice) || 100) * cfg.cropSellMult));
export function harvestYield(base: number, opts: { doubleYield?: boolean;
  helperActive?: boolean; helperBonusPct?: number }): number {
  let qty = Math.max(1, Math.floor(base) || 1);
  if (opts.doubleYield) qty *= 2;
  if (opts.helperActive) qty += Math.ceil(qty * (Number(opts.helperBonusPct) || 0) / 100);
  return qty;
}
export const helperIsActive = (until: number, at = Date.now()) => Number(until) > at;

// ---------- admin round-3 config (inside game config) ----------
export interface Round3Config {
  workshopEnabled: boolean;
  workshopTimeMult: number;      // global production-time multiplier
  workshopQueueMax: number;      // parallel production jobs
  workshopUpgradeSilver: number; // base price per workshop level
  recipeMinutes: Record<string, number>;
  recipeSilver: Record<string, number>;
  recipeEnabled: Record<string, boolean>;
  masterTeachPrice: number;
  masterForgetPrice: number;
  masterRelearnPrice: number;
  masterReorderPrice: number;
  farmBasePlots: number;
  farmMaxPlots: number;
  farmPlotPrice: number;         // per extra plot (silver)
  farmFastGrowthPrice: number;   // silver, one-time
  farmFastGrowthMult: number;    // grow-time multiplier when owned
  farmDoubleYieldPrice: number;  // silver, one-time
  farmHelperSilver: number;      // hire price in silver (0 = gold only)
  farmHelperGold: number;        // hire price in gold (0 = silver only)
  farmHelperDays: number;
  farmHelperYieldBonusPct: number;
  cropSellMult: number;          // direct crop sale vs shop price
  apricornGrowMinutes: number;
  apricornYield: number;
  battleApricornChancePct: number;
  megaStoneDropPct: number;   // field-battle find chance
  primalDropPct: number;
  plateDropPct: number;       // Arceus plates / memories / drives
  formItemDropPct: number;    // other form-change items
  evoItemDropPct: number;     // evolution stones/items
}
export const DEFAULT_ROUND3: Round3Config = {
  workshopEnabled: true,
  workshopTimeMult: 1,
  workshopQueueMax: 3,
  workshopUpgradeSilver: 8000,
  recipeMinutes: {},
  recipeSilver: {},
  recipeEnabled: {},
  masterTeachPrice: 1000,
  masterForgetPrice: 200,
  masterRelearnPrice: 500,
  masterReorderPrice: 0,
  farmBasePlots: 6,
  farmMaxPlots: 12,
  farmPlotPrice: 4000,
  farmFastGrowthPrice: 6000,
  farmFastGrowthMult: 0.6,
  farmDoubleYieldPrice: 10000,
  farmHelperSilver: 3000,
  farmHelperGold: 20,
  farmHelperDays: 3,
  farmHelperYieldBonusPct: 50,
  cropSellMult: 0.6,
  apricornGrowMinutes: 15,
  apricornYield: 3,
  battleApricornChancePct: 15,
  megaStoneDropPct: 2, primalDropPct: 1, plateDropPct: 2,
  formItemDropPct: 3, evoItemDropPct: 5,
};
const clampNum = (v: any, lo: number, hi: number, fb: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fb;
};
export function sanitizeRound3(input: any): Round3Config {
  const d = DEFAULT_ROUND3;
  const out: Round3Config = { ...d, recipeMinutes: {}, recipeSilver: {}, recipeEnabled: {} };
  if (!input || typeof input !== 'object') return out;
  out.workshopEnabled = input.workshopEnabled !== false;
  out.workshopTimeMult = clampNum(input.workshopTimeMult, 0, 10, d.workshopTimeMult);
  out.workshopQueueMax = Math.round(clampNum(input.workshopQueueMax, 1, 20, d.workshopQueueMax));
  out.workshopUpgradeSilver = Math.round(clampNum(input.workshopUpgradeSilver, 0, 1000000, d.workshopUpgradeSilver));
  for (const r of RECIPES) {
    if (input.recipeMinutes?.[r.id] !== undefined)
      out.recipeMinutes[r.id] = clampNum(input.recipeMinutes[r.id], 0, 10080, r.minutes);
    if (input.recipeSilver?.[r.id] !== undefined)
      out.recipeSilver[r.id] = Math.round(clampNum(input.recipeSilver[r.id], 0, 1000000, r.silver));
    if (input.recipeEnabled?.[r.id] !== undefined)
      out.recipeEnabled[r.id] = input.recipeEnabled[r.id] !== false;
  }
  out.masterTeachPrice = Math.round(clampNum(input.masterTeachPrice, 0, 1000000, d.masterTeachPrice));
  out.masterForgetPrice = Math.round(clampNum(input.masterForgetPrice, 0, 1000000, d.masterForgetPrice));
  out.masterRelearnPrice = Math.round(clampNum(input.masterRelearnPrice, 0, 1000000, d.masterRelearnPrice));
  out.masterReorderPrice = Math.round(clampNum(input.masterReorderPrice, 0, 1000000, d.masterReorderPrice));
  out.farmBasePlots = Math.round(clampNum(input.farmBasePlots, 1, 24, d.farmBasePlots));
  out.farmMaxPlots = Math.max(out.farmBasePlots,
    Math.round(clampNum(input.farmMaxPlots, 1, 24, d.farmMaxPlots)));
  out.farmPlotPrice = Math.round(clampNum(input.farmPlotPrice, 0, 1000000, d.farmPlotPrice));
  out.farmFastGrowthPrice = Math.round(clampNum(input.farmFastGrowthPrice, 0, 1000000, d.farmFastGrowthPrice));
  out.farmFastGrowthMult = clampNum(input.farmFastGrowthMult, 0.1, 1, d.farmFastGrowthMult);
  out.farmDoubleYieldPrice = Math.round(clampNum(input.farmDoubleYieldPrice, 0, 1000000, d.farmDoubleYieldPrice));
  out.farmHelperSilver = Math.round(clampNum(input.farmHelperSilver, 0, 1000000, d.farmHelperSilver));
  out.farmHelperGold = Math.round(clampNum(input.farmHelperGold, 0, 100000, d.farmHelperGold));
  out.farmHelperDays = clampNum(input.farmHelperDays, 0.01, 365, d.farmHelperDays);
  out.farmHelperYieldBonusPct = clampNum(input.farmHelperYieldBonusPct, 0, 500, d.farmHelperYieldBonusPct);
  out.cropSellMult = clampNum(input.cropSellMult, 0, 5, d.cropSellMult);
  out.apricornGrowMinutes = clampNum(input.apricornGrowMinutes, 0.1, 10080, d.apricornGrowMinutes);
  out.apricornYield = Math.round(clampNum(input.apricornYield, 1, 99, d.apricornYield));
  out.battleApricornChancePct = clampNum(input.battleApricornChancePct, 0, 100, d.battleApricornChancePct);
  out.megaStoneDropPct = clampNum(input.megaStoneDropPct, 0, 100, d.megaStoneDropPct);
  out.primalDropPct = clampNum(input.primalDropPct, 0, 100, d.primalDropPct);
  out.plateDropPct = clampNum(input.plateDropPct, 0, 100, d.plateDropPct);
  out.formItemDropPct = clampNum(input.formItemDropPct, 0, 100, d.formItemDropPct);
  out.evoItemDropPct = clampNum(input.evoItemDropPct, 0, 100, d.evoItemDropPct);
  return out;
}
