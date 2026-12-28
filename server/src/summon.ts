// Summoning (gacha banners) — pure banner definitions, sanitizer and
// roll logic. No DB here: index.ts owns persistence (game_settings key
// 'summon_overrides', summon_tickets / summon_pity / summon_history)
// and the authoritative pull transaction. Unit-tested directly.
//
// Design notes (owner spec):
//  - A banner is a pool of pokemon (starter / pseudo-legendary /
//    legendary / mythical / custom species ids) or of items/balls.
//  - Every pokemon pull rolls an IV tier first (S/A/B/C/D by the
//    banner's tier odds), then an IV% inside that tier's range, then a
//    species equally from the pool (featured species get a rate-up
//    slice), then shiny. The animation colour follows the best tier.
//  - Tickets are per-banner. They drop from defeating ("killing", not
//    catching) a wild pokemon of the banner's drop category — the whole
//    evolution line counts, so an evolved starter still drops the
//    starter ticket — and some banners also sell tickets for gold/silver.
//  - Pity: every N pulls without a pity-tier-or-better result, the next
//    pull is guaranteed at least that tier. A x10 guarantees at least
//    one tenGuaranteeTier-or-better result.
export type SummonTier = 'S' | 'A' | 'B' | 'C' | 'D';
export const SUMMON_TIERS: SummonTier[] = ['S', 'A', 'B', 'C', 'D'];
export const TIER_RANK: Record<SummonTier, number> = { D: 0, C: 1, B: 2, A: 3, S: 4 };
export const tierAtLeast = (tier: SummonTier, min: SummonTier) =>
  TIER_RANK[tier] >= TIER_RANK[min];
export const maxTier = (a: SummonTier, b: SummonTier): SummonTier =>
  TIER_RANK[a] >= TIER_RANK[b] ? a : b;

export type PoolCategory = 'starter' | 'pseudo' | 'legendary' | 'mythical' | 'custom' | 'item';
export type DropCategory = 'starter' | 'pseudo' | 'legendary' | 'mythical' | 'any' | 'none';

export interface SummonItemReward { itemId: string; qty: number; weight: number; tier: SummonTier }
export interface SummonPullButton { id: string; label: string; count: number; enabled: boolean; style: 'light'|'gold'|'accent' }
export interface SummonBanner {
  id: string;
  title: string;
  subtitle: string;
  desc: string;
  kind: 'pokemon' | 'item' | 'ball';
  poolCategory: PoolCategory;
  // Explicit pool. Empty + category starter/pseudo/legendary/mythical
  // means "derive from the category" (legendary/mythical from species
  // flags, starter/pseudo from the line tables below).
  speciesIds: number[];
  itemRewards: SummonItemReward[];
  featuredSpeciesIds: number[];
  featuredRatePct: number; // chance a pull comes from the featured slice
  tierOdds: Record<SummonTier, number>; // %, normalized on roll
  ivRanges: Record<SummonTier, { min: number; max: number }>;
  level: number;
  shinyChancePct: number;
  ticketDropCategory: DropCategory;
  ticketDropChancePct: number;
  ticketGoldPrice: number;   // 0 = not buyable with gold
  ticketSilverPrice: number; // 0 = not buyable with silver
  startsAt: number; // epoch ms, 0 = already open
  endsAt: number;   // epoch ms, 0 = no end
  published: boolean;
  sort: number;
  accent: string; // hex colour for the banner art/UI
  pityEvery: number; // 0 = pity off
  pityTier: SummonTier;
  tenGuaranteeTier: SummonTier;
  // Rate-Up rotation: manual featured list, or weekly deterministic
  // pick of featuredCount species from the pool (seed editable).
  featuredMode: 'manual' | 'weekly';
  featuredCount: number;
  featuredSeed: number;
  // Page design / copy — everything on the summon page is admin-editable.
  kicker: string;
  accent2: string;
  bgImageUrl: string;
  heroScale: number; // %
  heroOffsetX: number; heroOffsetY: number;
  eventLabel: string;
  ticketIconUrl: string;
  infoTitle: string;
  infoText: string;
  guaranteeText: string; // {count} {tier}
  pityText: string; // {tier} {left} {count} {every}
  weeklyText: string;
  buyLabel: string;
  buyQuantities: number[];
  showBuyGold: boolean; showBuySilver: boolean;
  showWallet: boolean; showRateUp: boolean; showPityBar: boolean;
  showDesc: boolean; showChips: boolean; showNameplate: boolean;
  pullButtons: SummonPullButton[];
}
export const ticketItemId = (bannerId: string) => `summon-ticket-${bannerId}`;

// Starter first forms (all 9 generations, 27) + their full lines.
export const STARTER_BASE_IDS = [
  1, 4, 7, 152, 155, 158, 252, 255, 258, 387, 390, 393, 495, 498, 501,
  650, 653, 656, 722, 725, 728, 810, 813, 816, 906, 909, 912,
];
export const STARTER_LINES: number[][] = [
  [1, 2, 3], [4, 5, 6], [7, 8, 9],
  [152, 153, 154], [155, 156, 157], [158, 159, 160],
  [252, 253, 254], [255, 256, 257], [258, 259, 260],
  [387, 388, 389], [390, 391, 392], [393, 394, 395],
  [495, 496, 497], [498, 499, 500], [501, 502, 503],
  [650, 651, 652], [653, 654, 655], [656, 657, 658],
  [722, 723, 724], [725, 726, 727], [728, 729, 730],
  [810, 811, 812], [813, 814, 815], [816, 817, 818],
  [906, 907, 908], [909, 910, 911], [912, 913, 914],
];
// Pseudo-legendary lines (600 BST): Dratini, Larvitar, Bagon, Beldum,
// Gible, Deino, Goomy, Jangmo-o, Dreepy, Frigibax.
export const PSEUDO_LINES: number[][] = [
  [147, 148, 149], [246, 247, 248], [371, 372, 373], [374, 375, 376],
  [443, 444, 445], [633, 634, 635], [704, 705, 706], [782, 783, 784],
  [885, 886, 887], [996, 997, 998],
];
export const PSEUDO_BASE_IDS = PSEUDO_LINES.map(l => l[0]);
export const PSEUDO_FINAL_IDS = PSEUDO_LINES.map(l => l[l.length - 1]);

const STARTER_LINE_IDS = new Set(STARTER_LINES.flat());
const PSEUDO_LINE_IDS = new Set(PSEUDO_LINES.flat());

// Which drop categories a defeated species belongs to. Legendary and
// mythical come from the species flags; a mythical is NOT also counted
// as legendary (separate banners/tickets).
export function speciesDropCategories(
  speciesId: number, flags: { legendary?: boolean; mythical?: boolean } = {},
): DropCategory[] {
  const out: DropCategory[] = [];
  if (STARTER_LINE_IDS.has(speciesId)) out.push('starter');
  if (PSEUDO_LINE_IDS.has(speciesId)) out.push('pseudo');
  if (flags.mythical) out.push('mythical');
  else if (flags.legendary) out.push('legendary');
  return out;
}
export const ticketDropMatches = (
  banner: Pick<SummonBanner, 'ticketDropCategory'>,
  speciesId: number, flags: { legendary?: boolean; mythical?: boolean } = {},
) => banner.ticketDropCategory === 'any'
  || (banner.ticketDropCategory !== 'none'
    && speciesDropCategories(speciesId, flags).includes(banner.ticketDropCategory));

export const DEFAULT_IV_RANGES: Record<SummonTier, { min: number; max: number }> = {
  S: { min: 90, max: 100 }, A: { min: 75, max: 89 }, B: { min: 55, max: 74 },
  C: { min: 35, max: 54 }, D: { min: 0, max: 34 },
};
const odds = (S: number, A: number, B: number, C: number, D: number) => ({ S, A, B, C, D });

const base = (over: Partial<SummonBanner>): SummonBanner => ({
  id: 'banner', title: 'באנר זימון', subtitle: '', desc: '',
  kind: 'pokemon', poolCategory: 'custom', speciesIds: [], itemRewards: [],
  featuredSpeciesIds: [], featuredRatePct: 0,
  tierOdds: odds(1, 9, 30, 40, 20),
  ivRanges: structuredClone(DEFAULT_IV_RANGES),
  level: 5, shinyChancePct: 0.5,
  ticketDropCategory: 'none', ticketDropChancePct: 0,
  ticketGoldPrice: 0, ticketSilverPrice: 0,
  startsAt: 0, endsAt: 0, published: true, sort: 0, accent: '#ffb020',
  pityEvery: 50, pityTier: 'A', tenGuaranteeTier: 'B',
  featuredMode: 'manual', featuredCount: 3, featuredSeed: 1,
  kicker: '', accent2: '#f26430', bgImageUrl: '',
  heroScale: 100, heroOffsetX: 0, heroOffsetY: 0,
  eventLabel: 'EVENT', ticketIconUrl: '',
  infoTitle: '', infoText: '',
  guaranteeText: 'כל זימון ×{count} מבטיח לפחות תוצאה אחת בדרגה {tier} ומעלה.',
  pityText: 'דרגה {tier} ומעלה מובטחת תוך {left} זימונים ({count}/{every}).',
  weeklyText: 'Rate-Up שבועי — המובלטים מתחלפים בכל שבוע',
  buyLabel: 'קניית כרטיסים', buyQuantities: [1, 10],
  showBuyGold: true, showBuySilver: true,
  showWallet: true, showRateUp: true, showPityBar: true,
  showDesc: true, showChips: true, showNameplate: true,
  pullButtons: [
    { id: 'pull-1', label: 'זימון', count: 1, enabled: true, style: 'light' },
    { id: 'pull-10', label: 'זימון', count: 10, enabled: true, style: 'gold' },
  ],
  ...over,
});

// Seed banners. Conservative economy: the starter ticket ONLY drops
// from defeating a starter-line pokemon (never buyable); legendary
// tickets drop often from legendaries and can also be bought with gold.
export const DEFAULT_BANNERS: SummonBanner[] = [
  base({
    id: 'starters', title: 'זימון התחלתיים', subtitle: 'כל 27 ההתחלתיים מכל המחוזות',
    desc: 'כל ההתחלתיים מכל הדורות בצורתם הראשונה, בסיכוי שווה. כרטיס הזימון נופל רק מניצחון על פוקימון מקו התחלתי בקרב שדה.',
    poolCategory: 'starter', speciesIds: [...STARTER_BASE_IDS],
    tierOdds: odds(2, 10, 33, 35, 20), level: 5,
    ticketDropCategory: 'starter', ticketDropChancePct: 5,
    accent: '#3ddc84', sort: 10,
  }),
  base({
    id: 'pseudo', title: 'זימון פסאודו־אגדיים', subtitle: 'קווי ה־600 BST',
    desc: 'Dratini, Larvitar, Bagon, Beldum, Gible, Deino, Goomy, Jangmo-o, Dreepy ו־Frigibax בצורתם הראשונה. כרטיס נופל מניצחון על פסאודו־אגדי בקרב שדה.',
    poolCategory: 'pseudo', speciesIds: [...PSEUDO_BASE_IDS],
    tierOdds: odds(1, 8, 31, 40, 20), level: 10,
    ticketDropCategory: 'pseudo', ticketDropChancePct: 10,
    accent: '#7b5ea7', sort: 20,
  }),
  base({
    id: 'legendary', title: 'זימון אגדיים', subtitle: 'האגדיים של כל המחוזות',
    desc: 'פוקימונים אגדיים מכל הדורות, עם Rate-Up שבועי מתחלף. כרטיס נופל מניצחון על אגדי, או נקנה בזהב.',
    poolCategory: 'legendary', speciesIds: [],
    featuredSpeciesIds: [150, 249, 384], featuredRatePct: 15, featuredMode: 'weekly', featuredCount: 3,
    tierOdds: odds(0.8, 6, 28, 40, 25.2), level: 30,
    ticketDropCategory: 'legendary', ticketDropChancePct: 25,
    ticketGoldPrice: 50,
    accent: '#ffb020', sort: 30,
  }),
  base({
    id: 'winter-balls', title: 'זימון חורף — כדורים ופריטים', subtitle: 'אירוע חורף מוגבל',
    desc: 'כדורי לכידה ופריטים נדירים, כולל סיכוי קטן ל־Master Ball. כרטיס נקנה בזהב או בכסף, וגם נופל לפעמים מכל ניצחון בשדה.',
    kind: 'ball', poolCategory: 'item',
    itemRewards: [
      { itemId: 'poke-ball', qty: 10, weight: 30, tier: 'D' },
      { itemId: 'great-ball', qty: 5, weight: 25, tier: 'C' },
      { itemId: 'hyper-potion', qty: 5, weight: 12, tier: 'C' },
      { itemId: 'ultra-ball', qty: 3, weight: 15, tier: 'B' },
      { itemId: 'revive', qty: 3, weight: 8, tier: 'B' },
      { itemId: 'rare-candy', qty: 2, weight: 9, tier: 'A' },
      { itemId: 'master-ball', qty: 1, weight: 1, tier: 'S' },
    ],
    tierOdds: odds(1, 9, 23, 37, 30), level: 1, shinyChancePct: 0,
    ticketDropCategory: 'any', ticketDropChancePct: 2,
    ticketGoldPrice: 10, ticketSilverPrice: 5000,
    endsAt: Date.UTC(2027, 1, 15, 21, 59, 59),
    accent: '#57b6ff', sort: 40,
  }),
  base({
    id: 'mythical', title: 'זימון מיתולוגיים', subtitle: 'בקרוב — באנר עונתי',
    desc: 'פוקימונים מיתולוגיים מכל הדורות. כרטיס נופל מניצחון על מיתולוגי, או נקנה בזהב.',
    poolCategory: 'mythical', speciesIds: [],
    featuredSpeciesIds: [151, 251, 491], featuredRatePct: 15,
    tierOdds: odds(0.8, 6, 28, 40, 25.2), level: 30,
    ticketDropCategory: 'mythical', ticketDropChancePct: 25,
    ticketGoldPrice: 80,
    published: false,
    accent: '#ff6eb4', sort: 50,
  }),
];

const clampNum = (v: any, min: number, max: number, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
};
const clampInt = (v: any, min: number, max: number, fallback: number) =>
  Math.round(clampNum(v, min, max, fallback));
const cleanIds = (v: any): number[] => [...new Set(
  (Array.isArray(v) ? v : []).map((x: any) => Math.round(Number(x)))
    .filter((x: number) => Number.isFinite(x) && x > 0 && x < 100000))].slice(0, 400);
const cleanTier = (v: any, fallback: SummonTier): SummonTier =>
  SUMMON_TIERS.includes(v) ? v : fallback;

export function sanitizeBanner(input: any, fallback?: SummonBanner): SummonBanner {
  const f = fallback || base({});
  const b: any = input && typeof input === 'object' ? input : {};
  const id = String(b.id || f.id).trim().toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || f.id;
  const tierOdds = {} as Record<SummonTier, number>;
  const ivRanges = {} as Record<SummonTier, { min: number; max: number }>;
  for (const t of SUMMON_TIERS) {
    tierOdds[t] = clampNum(b.tierOdds?.[t], 0, 100, f.tierOdds[t]);
    const min = clampInt(b.ivRanges?.[t]?.min, 0, 100, f.ivRanges[t].min);
    const max = clampInt(b.ivRanges?.[t]?.max, 0, 100, f.ivRanges[t].max);
    ivRanges[t] = { min: Math.min(min, max), max: Math.max(min, max) };
  }
  if (SUMMON_TIERS.every(t => tierOdds[t] <= 0)) Object.assign(tierOdds, f.tierOdds);
  const itemRewards: SummonItemReward[] = (Array.isArray(b.itemRewards) ? b.itemRewards : f.itemRewards)
    .map((r: any) => ({
      itemId: String(r?.itemId || '').trim().toLowerCase().slice(0, 60),
      qty: clampInt(r?.qty, 1, 999, 1),
      weight: clampNum(r?.weight, 0, 100000, 1),
      tier: cleanTier(r?.tier, 'B'),
    }))
    .filter((r: SummonItemReward) => r.itemId && r.weight > 0)
    .slice(0, 60);
  return {
    id,
    title: String(b.title ?? f.title).slice(0, 80) || f.title,
    subtitle: String(b.subtitle ?? f.subtitle).slice(0, 120),
    desc: String(b.desc ?? f.desc).slice(0, 600),
    kind: ['pokemon', 'item', 'ball'].includes(b.kind) ? b.kind : f.kind,
    poolCategory: ['starter', 'pseudo', 'legendary', 'mythical', 'custom', 'item']
      .includes(b.poolCategory) ? b.poolCategory : f.poolCategory,
    speciesIds: b.speciesIds !== undefined ? cleanIds(b.speciesIds) : [...f.speciesIds],
    itemRewards,
    featuredSpeciesIds: b.featuredSpeciesIds !== undefined
      ? cleanIds(b.featuredSpeciesIds) : [...f.featuredSpeciesIds],
    featuredRatePct: clampNum(b.featuredRatePct, 0, 100, f.featuredRatePct),
    tierOdds, ivRanges,
    level: clampInt(b.level, 1, 100, f.level),
    shinyChancePct: clampNum(b.shinyChancePct, 0, 100, f.shinyChancePct),
    ticketDropCategory: ['starter', 'pseudo', 'legendary', 'mythical', 'any', 'none']
      .includes(b.ticketDropCategory) ? b.ticketDropCategory : f.ticketDropCategory,
    ticketDropChancePct: clampNum(b.ticketDropChancePct, 0, 100, f.ticketDropChancePct),
    ticketGoldPrice: clampInt(b.ticketGoldPrice, 0, 1000000, f.ticketGoldPrice),
    ticketSilverPrice: clampInt(b.ticketSilverPrice, 0, 100000000, f.ticketSilverPrice),
    startsAt: clampInt(b.startsAt, 0, 4102444800000, f.startsAt),
    endsAt: clampInt(b.endsAt, 0, 4102444800000, f.endsAt),
    published: b.published !== undefined ? b.published !== false && b.published !== 0 : f.published,
    sort: clampInt(b.sort, -10000, 10000, f.sort),
    accent: /^#[0-9a-fA-F]{6}$/.test(String(b.accent || '')) ? String(b.accent) : f.accent,
    pityEvery: clampInt(b.pityEvery, 0, 10000, f.pityEvery),
    pityTier: cleanTier(b.pityTier, f.pityTier),
    tenGuaranteeTier: cleanTier(b.tenGuaranteeTier, f.tenGuaranteeTier),
    featuredMode: b.featuredMode === 'weekly' ? 'weekly' : b.featuredMode === 'manual' ? 'manual' : f.featuredMode,
    featuredCount: clampInt(b.featuredCount, 1, 10, f.featuredCount),
    featuredSeed: clampInt(b.featuredSeed, -1000000000, 1000000000, f.featuredSeed),
    kicker: String(b.kicker ?? f.kicker).slice(0, 120),
    accent2: /^#[0-9a-fA-F]{6}$/.test(String(b.accent2 || '')) ? String(b.accent2) : f.accent2,
    bgImageUrl: /^https?:\/\/[^\s"'<>]+$/.test(String(b.bgImageUrl || '')) ? String(b.bgImageUrl).slice(0, 500) : '',
    heroScale: clampInt(b.heroScale, 40, 160, f.heroScale),
    heroOffsetX: clampInt(b.heroOffsetX, -300, 300, f.heroOffsetX),
    heroOffsetY: clampInt(b.heroOffsetY, -300, 300, f.heroOffsetY),
    eventLabel: String(b.eventLabel ?? f.eventLabel).slice(0, 24),
    ticketIconUrl: /^https?:\/\/[^\s"'<>]+$/.test(String(b.ticketIconUrl || '')) ? String(b.ticketIconUrl).slice(0, 500) : '',
    infoTitle: String(b.infoTitle ?? f.infoTitle).slice(0, 120),
    infoText: String(b.infoText ?? f.infoText).slice(0, 1200),
    guaranteeText: String(b.guaranteeText ?? f.guaranteeText).slice(0, 300),
    pityText: String(b.pityText ?? f.pityText).slice(0, 300),
    weeklyText: String(b.weeklyText ?? f.weeklyText).slice(0, 200),
    buyLabel: String(b.buyLabel ?? f.buyLabel).slice(0, 60),
    buyQuantities: ((): number[] => {
      const qs = [...new Set<number>((Array.isArray(b.buyQuantities) ? b.buyQuantities : f.buyQuantities)
        .map((x: any) => Math.round(Number(x))).filter((x: number) => x >= 1 && x <= 100))].slice(0, 4);
      return qs.length ? qs : [1, 10];
    })(),
    showBuyGold: b.showBuyGold !== undefined ? !!b.showBuyGold : f.showBuyGold,
    showBuySilver: b.showBuySilver !== undefined ? !!b.showBuySilver : f.showBuySilver,
    showWallet: b.showWallet !== undefined ? !!b.showWallet : f.showWallet,
    showRateUp: b.showRateUp !== undefined ? !!b.showRateUp : f.showRateUp,
    showPityBar: b.showPityBar !== undefined ? !!b.showPityBar : f.showPityBar,
    showDesc: b.showDesc !== undefined ? !!b.showDesc : f.showDesc,
    showChips: b.showChips !== undefined ? !!b.showChips : f.showChips,
    showNameplate: b.showNameplate !== undefined ? !!b.showNameplate : f.showNameplate,
    pullButtons: (Array.isArray(b.pullButtons) && b.pullButtons.length ? b.pullButtons : f.pullButtons)
      .slice(0, 6).map((x: any, i: number) => ({
        id: String(x?.id || `pull-${i + 1}`).trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 40) || `pull-${i + 1}`,
        label: String(x?.label ?? 'זימון').slice(0, 40) || 'זימון',
        count: clampInt(x?.count, 1, 100, i === 0 ? 1 : 10),
        enabled: x?.enabled !== false,
        style: ['light', 'gold', 'accent'].includes(x?.style) ? x.style : (i === 0 ? 'light' : 'gold'),
      })),
  };
}

// Whole banner list from the admin blob. Junk in -> seed defaults out;
// duplicate ids keep the first. Sorted by sort then title.
export function sanitizeBanners(input: any): SummonBanner[] {
  const list = Array.isArray(input) ? input
    : Array.isArray(input?.banners) ? input.banners : null;
  if (!list) return structuredClone(DEFAULT_BANNERS);
  const seen = new Set<string>();
  const out: SummonBanner[] = [];
  for (const raw of list.slice(0, 40)) {
    const seed = DEFAULT_BANNERS.find(d => d.id === raw?.id);
    const b = sanitizeBanner(raw, seed);
    if (seen.has(b.id)) continue;
    seen.add(b.id);
    out.push(b);
  }
  return out.sort((a, b2) => a.sort - b2.sort || a.title.localeCompare(b2.title));
}

export const bannerActive = (b: SummonBanner, at: number) =>
  b.published && (!b.startsAt || at >= b.startsAt) && (!b.endsAt || at <= b.endsAt);

// Tier odds as displayed percentages (normalized to sum 100).
export function normalizedOdds(b: SummonBanner): Record<SummonTier, number> {
  const total = SUMMON_TIERS.reduce((s, t) => s + Math.max(0, b.tierOdds[t] || 0), 0) || 1;
  return Object.fromEntries(SUMMON_TIERS.map(t =>
    [t, Math.round((Math.max(0, b.tierOdds[t] || 0) / total) * 10000) / 100])) as any;
}

// Roll a tier. With minTier (pity / x10 guarantee) the roll is weighted
// among tiers at or above the minimum; if those all have 0 odds the
// minimum itself is returned.
export function rollTier(b: SummonBanner, rng: () => number, minTier?: SummonTier): SummonTier {
  const pool = SUMMON_TIERS.filter(t => !minTier || tierAtLeast(t, minTier));
  const total = pool.reduce((s, t) => s + Math.max(0, b.tierOdds[t] || 0), 0);
  if (total <= 0) return minTier || 'D';
  let r = rng() * total;
  for (const t of pool) {
    r -= Math.max(0, b.tierOdds[t] || 0);
    if (r < 0) return t;
  }
  return pool[pool.length - 1];
}

export const STAT_KEYS_SUMMON = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const;
// IVs whose total matches the rolled percent as closely as possible:
// total = round(pct/100 * 186) spread over the 6 stats (cap 31 each),
// then a few total-preserving swaps so the spread is not flat.
export function ivsForPercent(pct: number, rng: () => number): Record<string, number> {
  const total = Math.max(0, Math.min(186, Math.round((clampNum(pct, 0, 100, 0) / 100) * 186)));
  const vals = STAT_KEYS_SUMMON.map(() => Math.floor(total / 6));
  let rest = total - vals.reduce((s, v) => s + v, 0);
  const order = [0, 1, 2, 3, 4, 5].sort(() => rng() - 0.5);
  for (const i of order) { if (rest <= 0) break; vals[i]++; rest--; }
  for (let k = 0; k < 14; k++) {
    const i = Math.floor(rng() * 6), j = Math.floor(rng() * 6);
    if (i === j) continue;
    const move = 1 + Math.floor(rng() * 4);
    const can = Math.min(move, vals[j], 31 - vals[i]);
    if (can > 0) { vals[i] += can; vals[j] -= can; }
  }
  return Object.fromEntries(STAT_KEYS_SUMMON.map((k, i) => [k, vals[i]]));
}
export const ivPercentOf = (ivs: Record<string, number>) =>
  Math.round((STAT_KEYS_SUMMON.reduce((s, k) => s + (ivs[k] || 0), 0) / 186) * 100);

export interface PokemonRoll {
  speciesId: number; tier: SummonTier; ivPct: number;
  ivs: Record<string, number>; shiny: boolean; featured: boolean;
}
// One pokemon pull: tier -> IV% in range -> species (featured rate-up
// slice first, otherwise equal from the whole pool) -> shiny.
export function rollPokemon(
  b: SummonBanner, poolIds: number[], rng: () => number, minTier?: SummonTier,
): PokemonRoll | null {
  const pool = [...new Set(poolIds)].filter(id => id > 0);
  if (!pool.length) return null;
  const tier = rollTier(b, rng, minTier);
  const range = b.ivRanges[tier];
  const ivPct = range.min + Math.floor(rng() * (range.max - range.min + 1));
  const featured = b.featuredSpeciesIds.filter(id => pool.includes(id));
  let speciesId: number;
  let isFeatured = false;
  if (featured.length && b.featuredRatePct > 0 && rng() * 100 < b.featuredRatePct) {
    speciesId = featured[Math.floor(rng() * featured.length)];
    isFeatured = true;
  } else {
    speciesId = pool[Math.floor(rng() * pool.length)];
    isFeatured = featured.includes(speciesId);
  }
  return {
    speciesId, tier, ivPct, ivs: ivsForPercent(ivPct, rng),
    shiny: rng() * 100 < b.shinyChancePct, featured: isFeatured,
  };
}

export function rollItemReward(b: SummonBanner, rng: () => number): SummonItemReward | null {
  const pool = b.itemRewards.filter(r => r.itemId && r.weight > 0);
  const total = pool.reduce((s, r) => s + r.weight, 0);
  if (!pool.length || total <= 0) return null;
  let r = rng() * total;
  for (const reward of pool) {
    r -= reward.weight;
    if (r < 0) return reward;
  }
  return pool[pool.length - 1];
}

// Pity bookkeeping for one pull. `count` = pulls since the last
// pity-tier-or-better result. Returns the forced minimum tier for the
// NEXT pull (if the guarantee is due) and the count after a result.
export const pityDue = (b: SummonBanner, count: number) =>
  b.pityEvery > 0 && count + 1 >= b.pityEvery;
export const pityAfter = (b: SummonBanner, count: number, tier: SummonTier) =>
  tierAtLeast(tier, b.pityTier) ? 0 : count + 1;

// Weekly Rate-Up rotation. Deterministic for everyone: same banner +
// seed + ISO-ish week (Monday-start UTC) always picks the same set,
// next week a different random-looking set. Admin can switch to manual,
// change count/seed, or edit the manual list.
export const summonWeekIndex = (atMs: number) =>
  Math.floor((Math.floor(atMs / 86400000) + 3) / 7);
export const summonWeekEndsAt = (atMs: number) =>
  ((summonWeekIndex(atMs) + 1) * 7 - 3) * 86400000;
function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function resolveFeaturedIds(
  b: SummonBanner, poolIds: number[], atMs: number,
): number[] {
  const pool = [...new Set(poolIds)].filter(id => id > 0);
  if (b.featuredMode !== 'weekly')
    return b.featuredSpeciesIds.filter(id => pool.includes(id));
  if (!pool.length) return [];
  let state = hashSeed(`${b.id}:${b.featuredSeed}:${summonWeekIndex(atMs)}`) || 1;
  const rng = () => { // mulberry32
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, Math.min(b.featuredCount || 3, pool.length));
}
export const effectiveBanner = (b: SummonBanner, poolIds: number[], atMs: number): SummonBanner =>
  ({ ...b, featuredSpeciesIds: resolveFeaturedIds(b, poolIds, atMs) });
