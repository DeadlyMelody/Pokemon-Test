// Admin "boosts" breakdown: every per-user percentage/multiplier in the
// game, decomposed into base + each source, using the SAME formulas the
// game rolls with (settings.ts encounter rates/luck, cosmetics bonus cap,
// drops config, field trainers, summon odds). Pure builder — index.ts
// gathers live config/user rows and hands them in, so tests can drive it
// with fixtures (no boost, expired boost, capped cosmetics).
import { effectiveRates, boostedRates, RATE_TIERS, type EncounterRates } from './settings.js';
import { COSMETIC_BONUS_HE, COSMETIC_BONUS_CAP_PCT, type CosmeticBonusKind } from './cosmetics.js';
import type { DropsConfig } from './drops-config.js';
import type { FieldTrainersConfig } from './field-trainers.js';
import { normalizedOdds, type SummonBanner } from './summon.js';
import { WEATHER_BONUS_MULTIPLIER } from './weather.js';
import { CAPTURE_BALANCE } from './capture.js';

export interface BoostSource { label: string; value: string }
export interface BoostRow {
  label: string; base: string; sources: BoostSource[]; total: string; note?: string;
}
export interface BoostCategory { id: string; he: string; rows: BoostRow[] }

const r2 = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
export const fmtPct = (n: number) => `${r3(n)}%`;
export const fmtMult = (n: number) => `×${r3(n)}`;
const deltaPct = (n: number) => `${n >= 0 ? '+' : ''}${r3(n)}%`;

export interface EquippedPiece { he: string; slotHe: string; bonusKind: CosmeticBonusKind; bonusPct: number }
export interface FullSet { he: string; bonusKind: CosmeticBonusKind; bonusPct: number }

export interface AdminBoostsInput {
  now: number;
  user: { username: string; trainerName: string; level: number; silver: number;
    premiumUntil: number; fieldTrainersEnabled: boolean;
    farmFastGrowth: boolean; farmDoubleYield: boolean; farmHelperUntil: number;
    workshopLevel: number };
  rates: EncounterRates;
  luck: { enabled: boolean; countToday: number; multiplier: number; resetsAt: number;
    tiers: { upTo: number; mult: number }[] };
  // Timed shop boosts (user_boosts rows, including expired ones so the
  // breakdown can say "expired — not counted").
  shopBoosts: { kind: string; he: string; expiresAt: number }[];
  boostMultiplier: number; // expansion.boostMultiplier (shop boost strength)
  equipped: EquippedPiece[];
  fullSets: FullSet[];
  drops: DropsConfig;
  customDropNames: Record<string, string>;
  fieldTrainers: FieldTrainersConfig;
  banners: { banner: SummonBanner; active: boolean; pityCount: number;
    guaranteedFeatured: boolean; tickets: number }[];
  premium: { dailySilver: number; dailyGold: number };
  farm: { fastGrowthMult: number; helperYieldBonusPct: number; cropSellMult: number;
    workshopTimeMult: number };
  economy: { marketFeePct: number; transferTaxPct: number };
  battle: { fleeCostPct: number; lossSilver: number; legendaryMinTrainer: number };
}

const COSMETIC_KINDS = Object.keys(COSMETIC_BONUS_HE) as CosmeticBonusKind[];

// Cosmetic bonus for one kind, itemized. Mirrors cosmeticBonusPct():
// equipped pieces + full sets, summed, capped at COSMETIC_BONUS_CAP_PCT.
export function cosmeticBreakdown(input: AdminBoostsInput, kind: CosmeticBonusKind) {
  const pieces = input.equipped.filter(p => p.bonusKind === kind && p.bonusPct > 0);
  const sets = input.fullSets.filter(s => s.bonusKind === kind && s.bonusPct > 0);
  const raw = pieces.reduce((s, p) => s + p.bonusPct, 0)
    + sets.reduce((s, x) => s + x.bonusPct, 0);
  const pct = Math.min(COSMETIC_BONUS_CAP_PCT, raw);
  const sources: BoostSource[] = [
    ...pieces.map(p => ({ label: `${p.he} (${p.slotHe})`, value: deltaPct(p.bonusPct) })),
    ...sets.map(s => ({ label: `סט שלם: ${s.he}`, value: deltaPct(s.bonusPct) })),
  ];
  if (raw > COSMETIC_BONUS_CAP_PCT)
    sources.push({ label: `תקרה לקוסמטיקס (${COSMETIC_BONUS_CAP_PCT}%)`, value: deltaPct(COSMETIC_BONUS_CAP_PCT - raw) });
  return { pct, raw, mult: 1 + pct / 100, sources };
}

// Timed shop boost for one kind: active multiplier + expiry source line.
export function shopBoost(input: AdminBoostsInput, kind: string) {
  const row = input.shopBoosts.find(b => b.kind === kind);
  const active = !!row && row.expiresAt > input.now;
  return { active, expiresAt: row?.expiresAt || 0,
    mult: active ? input.boostMultiplier : 1 };
}

const remaining = (input: AdminBoostsInput, expiresAt: number) => {
  const ms = expiresAt - input.now;
  if (ms <= 0) return 'פג תוקף — לא נספר';
  const h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000);
  return h > 0 ? `נשארו ${h} שע׳ ${m} דק׳` : `נשארו ${m} דק׳`;
};

export function buildAdminBoosts(input: AdminBoostsInput): BoostCategory[] {
  const cats: BoostCategory[] = [];
  const luckCos = cosmeticBreakdown(input, 'luck');
  const luckShop = shopBoost(input, 'luck');
  const dailyMult = input.luck.enabled ? input.luck.multiplier : 1;

  // ---------- encounters ----------
  {
    const rows: BoostRow[] = [];
    const base = effectiveRates(input.rates);
    const afterDaily = effectiveRates(boostedRates(input.rates, dailyMult));
    const afterShop = effectiveRates(boostedRates(input.rates, dailyMult * luckShop.mult));
    const afterAll = effectiveRates(boostedRates(input.rates,
      dailyMult * luckShop.mult * luckCos.mult));
    for (const t of RATE_TIERS) {
      if (t.id === 'shiny') {
        rows.push({ label: 'מפגש נוצץ (שייני)', base: fmtPct(base.shiny), sources: [],
          total: fmtPct(base.shiny),
          note: 'סיכוי ישיר לכל מפגש; בוסטי מזל לא משפיעים על שייני' });
        continue;
      }
      const sources: BoostSource[] = [];
      if (dailyMult > 1) sources.push({
        label: `Luck Boost יומי ${fmtMult(dailyMult)} (${input.luck.countToday} מפגשים היום)`,
        value: deltaPct(r3(afterDaily[t.id] - base[t.id])) });
      if (luckShop.active) sources.push({
        label: `בוסט מזל ונדירות מהחנות ${fmtMult(luckShop.mult)} (${remaining(input, luckShop.expiresAt)})`,
        value: deltaPct(r3(afterShop[t.id] - afterDaily[t.id])) });
      if (luckCos.pct > 0) sources.push({
        label: `קוסמטיקס מזל +${luckCos.pct}% (${fmtMult(luckCos.mult)})`,
        value: deltaPct(r3(afterAll[t.id] - afterShop[t.id])) });
      rows.push({ label: `מפגש ${t.he}`, base: fmtPct(base[t.id]), sources,
        total: fmtPct(afterAll[t.id]),
        note: t.id === 'legendary' && input.user.level < input.battle.legendaryMinTrainer
          ? `חסום עד רמת מאמן ${input.battle.legendaryMinTrainer} (המשתמש ברמה ${input.user.level})`
          : undefined });
    }
    rows.push({ label: 'משקל מפגש לפי שעה — עשב/מעופף ביום', base: fmtMult(1),
      sources: [{ label: 'יום במשחק', value: fmtMult(1.5) }], total: fmtMult(1.5),
      note: 'משקל יחסי בתוך דרגת הנדירות, לא סיכוי מוחלט' });
    rows.push({ label: 'משקל מפגש לפי שעה — רוח/אופל בלילה', base: fmtMult(1),
      sources: [{ label: 'לילה במשחק', value: fmtMult(1.8) }], total: fmtMult(1.8),
      note: 'משקל יחסי בתוך דרגת הנדירות, לא סיכוי מוחלט' });
    cats.push({ id: 'encounters', he: 'מפגשי שדה ונדירות', rows });
  }

  // ---------- active boosts & gains ----------
  {
    const rows: BoostRow[] = [];
    const gainRow = (label: string, shopKind: string | null,
      cosKind: CosmeticBonusKind, note?: string) => {
      const cos = cosmeticBreakdown(input, cosKind);
      const shop = shopKind ? shopBoost(input, shopKind) : null;
      const sources: BoostSource[] = [];
      if (shop?.active) sources.push({
        label: `בוסט מהחנות (${remaining(input, shop.expiresAt)})`, value: fmtMult(shop.mult) });
      else if (shop && shop.expiresAt > 0) sources.push({
        label: 'בוסט מהחנות', value: remaining(input, shop.expiresAt) });
      sources.push(...cos.sources);
      rows.push({ label, base: fmtMult(1), sources,
        total: fmtMult((shop?.mult || 1) * cos.mult), note });
    };
    gainRow('EXP לפוקימון מקרבות ותפיסות', 'xp', 'pokemon_xp');
    gainRow('EXP למאמן', null, 'trainer_xp', 'אין בוסט חנות ל-EXP מאמן; קוסמטיקס בלבד');
    gainRow('כסף מניצחונות', 'money', 'money');
    gainRow('חברות מטיפול וליטוף', 'friendship', 'friendship');
    gainRow('מזל למפגשים נדירים (מכפיל משקלים)', 'luck', 'luck',
      'מתווסף ל-Luck Boost היומי במפגשי שדה');
    const premiumActive = input.user.premiumUntil > input.now;
    rows.push({ label: 'פרימיום', base: 'לא פעיל',
      sources: premiumActive ? [{ label: remaining(input, input.user.premiumUntil),
        value: `+${input.premium.dailySilver} כסף ו-${input.premium.dailyGold} זהב ביום` }] : [],
      total: premiumActive ? 'פעיל' : 'לא פעיל',
      note: 'פרימיום נותן בונוס יומי וגישה לאזור פרימיום; אין קיט פרימיום שמעלה סיכויי דרופ' });
    cats.push({ id: 'gains', he: 'בוסטים פעילים ורווחים', rows });
  }

  // ---------- cosmetics itemized ----------
  {
    const rows: BoostRow[] = COSMETIC_KINDS.map(kind => {
      const cos = cosmeticBreakdown(input, kind);
      return { label: COSMETIC_BONUS_HE[kind], base: '+0%', sources: cos.sources,
        total: `+${cos.pct}% (${fmtMult(cos.mult)})`,
        note: cos.raw > COSMETIC_BONUS_CAP_PCT
          ? `סך גולמי +${cos.raw}% לפני תקרה` : undefined };
    });
    cats.push({ id: 'cosmetics', he: 'בונוסי קוסמטיקס לבושים', rows });
  }

  // ---------- field drops ----------
  {
    const d = input.drops;
    const moneyCos = cosmeticBreakdown(input, 'money');
    const moneyShop = shopBoost(input, 'money');
    const moneyMult = moneyShop.mult * moneyCos.mult;
    const rows: BoostRow[] = [
      { label: 'כסף בקרב שדה — סיכוי נפילה', base: fmtPct(d.wildSilverChancePct),
        sources: [], total: fmtPct(d.wildSilverChancePct),
        note: 'אין בוסט שמעלה את סיכוי הנפילה; הבוסטים מעלים את הכמות' },
      { label: 'כסף בקרב שדה — כמות (לרמת יריב)', base: `${d.wildSilverPerLevel} כסף`,
        sources: [
          ...(moneyShop.active ? [{ label: `בוסט כסף מהחנות (${remaining(input, moneyShop.expiresAt)})`, value: fmtMult(moneyShop.mult) }] : []),
          ...moneyCos.sources,
        ],
        total: `${r2(d.wildSilverPerLevel * moneyMult)} כסף לרמה (${fmtMult(moneyMult)})`,
        note: d.wildSilverVariancePct > 0 ? `פיזור ±${d.wildSilverVariancePct}%` : undefined },
      { label: 'זהב בקרב שדה', base: fmtPct(d.goldChancePct), sources: [],
        total: `${fmtPct(d.goldChancePct)} · ${d.goldMin}–${d.goldMax} זהב` },
      { label: 'ממתקים בקרב שדה', base: fmtPct(d.candiesChancePct), sources: [],
        total: `${fmtPct(d.candiesChancePct)} · ${d.candiesMin}–${d.candiesMax} ממתקים` },
      { label: 'פריט רגיל בקרב שדה', base: fmtPct(d.regularItemChancePct), sources: [],
        total: `${fmtPct(d.regularItemChancePct)} · ×${d.regularItemQty}` },
      { label: 'אפריקורן בקרב שדה', base: fmtPct(d.apricornChancePct), sources: [],
        total: `${fmtPct(d.apricornChancePct)} · ×${d.apricornQty}` },
    ];
    // Special-item pools roll in order and stop at the first hit, so the
    // effective chance is the roll chance discounted by earlier pools.
    const pools: [string, number, number][] = [
      ['אבן מגה', d.megaStoneDropPct, d.megaStoneQty],
      ['חפץ פרימל', d.primalDropPct, d.primalQty],
      ['לוח ארקאוס', d.plateDropPct, d.plateQty],
      ['חפץ צורה', d.formItemDropPct, d.formItemQty],
      ['חפץ התפתחות', d.evoItemDropPct, d.evoItemQty],
    ];
    let miss = 1;
    for (const [label, pct, qty] of pools) {
      const eff = pct * miss;
      rows.push({ label: `${label} בקרב שדה`, base: fmtPct(pct),
        sources: miss < 1 ? [{ label: 'אחרי מאגרים קודמים (עוצר בהצלחה ראשונה)',
          value: deltaPct(r3(eff - pct)) }] : [],
        total: `${fmtPct(r3(eff))} · ×${qty}` });
      miss *= 1 - pct / 100;
    }
    for (const c of d.customItems)
      rows.push({ label: `דרופ מותאם: ${input.customDropNames[c.itemId] || c.itemId}`,
        base: fmtPct(c.chancePct), sources: [],
        total: `${fmtPct(c.chancePct)} · ×${c.qty}` });
    for (const { banner, active } of input.banners) {
      if (!active || banner.ticketDropChancePct <= 0 || banner.ticketDropCategory === 'none') continue;
      rows.push({ label: `כרטיס זימון — ${banner.title} (ניצחון שדה)`,
        base: fmtPct(banner.ticketDropChancePct), sources: [],
        total: fmtPct(banner.ticketDropChancePct),
        note: `קטגוריית דרופ: ${banner.ticketDropCategory}` });
    }
    cats.push({ id: 'drops', he: 'דרופים בקרבות שדה', rows });
  }

  // ---------- field trainers ----------
  {
    const ft = input.fieldTrainers;
    const rows: BoostRow[] = [];
    const encounter = ft.enabled && input.user.fieldTrainersEnabled
      ? ft.encounterChancePct : 0;
    rows.push({ label: 'מפגש מאמן שדה', base: fmtPct(ft.encounterChancePct),
      sources: !ft.enabled ? [{ label: 'כבוי בהגדרות המשחק', value: fmtPct(0) }]
        : !input.user.fieldTrainersEnabled
          ? [{ label: 'המשתמש כיבה בפרופיל', value: fmtPct(0) }] : [],
      total: fmtPct(encounter) });
    rows.push({ label: 'ג׳וקר מתוך מפגשי מאמן', base: fmtPct(ft.jokerChancePct),
      sources: [], total: fmtPct(ft.jokerChancePct),
      note: `בקרב שדה בודד: ${fmtPct(r3(encounter * ft.jokerChancePct / 100))}` });
    rows.push({ label: 'איבוד כסף בהפסד למאמן שדה', base: fmtPct(ft.lossSilverPct),
      sources: [], total: fmtPct(ft.lossSilverPct) });
    const moneyMult = shopBoost(input, 'money').mult
      * cosmeticBreakdown(input, 'money').mult;
    for (const bot of ft.bots.filter(b => b.enabled)) {
      rows.push({ label: `שלל כסף — ${bot.name}`,
        base: `${fmtPct(bot.silverChancePct)} · ${bot.silverPerLevel}×רמה×${bot.teamSpeciesIds.length}`,
        sources: moneyMult > 1 ? [{ label: 'בוסט כסף (חנות+קוסמטיקס)', value: fmtMult(moneyMult) }] : [],
        total: `${fmtPct(bot.silverChancePct)} · ${r2(bot.silverPerLevel * bot.teamSpeciesIds.length * moneyMult)} כסף לרמה` });
      rows.push({ label: `שלל זהב — ${bot.name}`, base: fmtPct(bot.goldChancePct),
        sources: [], total: `${fmtPct(bot.goldChancePct)} · ${bot.goldMin * bot.teamSpeciesIds.length}–${bot.goldMax * bot.teamSpeciesIds.length} זהב` });
      if (bot.ticketQty > 0)
        rows.push({ label: `כרטיס זימון — ${bot.name}`, base: '100% בניצחון',
          sources: [], total: `×${bot.ticketQty} (${bot.ticketBannerId})` });
    }
    cats.push({ id: 'field-trainers', he: 'מאמני שדה', rows });
  }

  // ---------- summon ----------
  {
    const rows: BoostRow[] = [];
    for (const { banner, active, pityCount, guaranteedFeatured, tickets } of input.banners) {
      if (!active) continue;
      const odds = normalizedOdds(banner);
      rows.push({ label: `זימון — ${banner.title} (דרגות IV)`,
        base: (['S', 'A', 'B', 'C', 'D'] as const)
          .map(t => `${t} ${fmtPct(r3(odds[t]))}`).join(' · '),
        sources: [], total: `שייני ${fmtPct(banner.shinyChancePct)}`,
        note: `כרטיסים ברשות המשתמש: ${tickets}` });
      if (banner.featuredRatePct > 0)
        rows.push({ label: `זימון — ${banner.title} (Rate-Up)`,
          base: fmtPct(banner.featuredRatePct), sources: [],
          total: fmtPct(banner.featuredRatePct),
          note: guaranteedFeatured ? 'הזימון הבא מובטח מהמובילים' : undefined });
      if (banner.pityEvery > 0)
        rows.push({ label: `זימון — ${banner.title} (pity)`,
          base: `דרגה ${banner.pityTier}+ כל ${banner.pityEvery}`,
          sources: [{ label: 'התקדמות המשתמש', value: `${pityCount}/${banner.pityEvery}` }],
          total: pityCount + 1 >= banner.pityEvery
            ? 'הזימון הבא מובטח' : `עוד ${banner.pityEvery - pityCount} זימונים להבטחה` });
    }
    if (rows.length) cats.push({ id: 'summon', he: 'זימון', rows });
  }

  // ---------- battle & capture ----------
  {
    const rows: BoostRow[] = [
      { label: 'בונוס מזג אוויר למהלך מהטיפוס המתאים', base: fmtMult(1),
        sources: [{ label: 'מזג האזור בקרב', value: fmtMult(WEATHER_BONUS_MULTIPLIER) }],
        total: fmtMult(WEATHER_BONUS_MULTIPLIER),
        note: 'למשל טל לילה = מהלכי עשב +20% נזק' },
      { label: 'סיכוי קריטי בסיסי', base: fmtPct(r3(100 / 24)), sources: [],
        total: fmtPct(r3(100 / 24)),
        note: 'מהלך עם critRate גבוה, Focus Energy או Laser Focus מעלים; אין בוסט משתמש' },
      { label: 'לכידה — מכפיל איזון', base: fmtMult(CAPTURE_BALANCE), sources: [],
        total: fmtMult(CAPTURE_BALANCE),
        note: 'שינה/הקפאה ×2, סטטוס אחר ×1.5, כדור לפי תנאיו; אין בוסט משתמש ללכידה' },
      { label: 'עלות בריחה מקרב פראי', base: fmtPct(input.battle.fleeCostPct),
        sources: [], total: fmtPct(input.battle.fleeCostPct),
        note: 'מהכסף של המשתמש, רק בבריחה מוצלחת' },
      { label: 'קנס הפסד קרב', base: `${input.battle.lossSilver} כסף`, sources: [],
        total: `${input.battle.lossSilver} כסף` },
    ];
    cats.push({ id: 'battle', he: 'קרב ולכידה', rows });
  }

  // ---------- economy / farm ----------
  {
    const u = input.user;
    const helperActive = u.farmHelperUntil > input.now;
    const rows: BoostRow[] = [
      { label: 'עמלת שוק במכירה', base: fmtPct(input.economy.marketFeePct),
        sources: [], total: fmtPct(input.economy.marketFeePct) },
      { label: 'מס העברת כסף/זהב', base: fmtPct(input.economy.transferTaxPct),
        sources: [], total: fmtPct(input.economy.transferTaxPct) },
      { label: 'מהירות גדילה בחווה', base: fmtMult(1),
        sources: u.farmFastGrowth
          ? [{ label: 'שדרוג גדילה מהירה', value: fmtMult(input.farm.fastGrowthMult) }] : [],
        total: fmtMult(u.farmFastGrowth ? input.farm.fastGrowthMult : 1),
        note: 'מכפיל זמן גדילה (נמוך = מהיר יותר)' },
      { label: 'יבול חווה', base: fmtMult(1),
        sources: [
          ...(u.farmDoubleYield ? [{ label: 'שדרוג יבול כפול', value: fmtMult(2) }] : []),
          ...(helperActive ? [{ label: `עוזר חווה (${remaining(input, u.farmHelperUntil)})`,
            value: deltaPct(input.farm.helperYieldBonusPct) }] : []),
        ],
        total: fmtMult((u.farmDoubleYield ? 2 : 1)
          * (helperActive ? 1 + input.farm.helperYieldBonusPct / 100 : 1)) },
      { label: 'מחיר מכירת יבול ישירה', base: fmtMult(input.farm.cropSellMult),
        sources: [], total: fmtMult(input.farm.cropSellMult),
        note: 'ממחיר החנות של הפריט' },
      { label: 'זמן ייצור בסדנה', base: fmtMult(input.farm.workshopTimeMult),
        sources: u.workshopLevel > 0
          ? [{ label: `רמת סדנה ${u.workshopLevel}`, value: 'מקצר לפי רמה' }] : [],
        total: fmtMult(input.farm.workshopTimeMult) },
    ];
    cats.push({ id: 'economy', he: 'כלכלה, חווה וסדנה', rows });
  }

  return cats;
}
