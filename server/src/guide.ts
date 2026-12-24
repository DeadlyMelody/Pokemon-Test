// Pokedex guide data ("איפה משיגים" + full species page), computed from the
// real game mechanics: region-filtered zone pools, admin rarity weights,
// player-chosen level range unlocked by trainer level, catch formula.
import { ZONES, REGIONS, TYPE_CHART, NATURES, speciesInZone, legendaryInZone, speciesInRegion, typeEffectiveness } from './data.js';
import { rarityTier, type EncounterRates } from './settings.js';
import { computeStats, STAT_KEYS } from './game.js';
import { captureChance, captureBreakdown, statusBonusFor } from './capture.js';

// Rarity display tiers (guide wording). Internal weight keys are unchanged:
// uncommon = נדיר, rare = נדיר מאוד, veryRare = כמעט אגדי.
export const RARITY_HE: any = {
  common: 'נפוץ', uncommon: 'נדיר', rare: 'נדיר מאוד',
  veryRare: 'כמעט אגדי', legendary: 'אגדי', special: 'מיוחד',
};
export const rarityKey = (sp: any) => sp.rarityOverride === 'special' ? 'special'
  : sp.rarityOverride ? rarityTier(sp) : sp.mythical ? 'special' : rarityTier(sp);
export const rarityLabel = (sp: any) => RARITY_HE[rarityKey(sp)];

// Legendary/mythical field encounters unlock at this trainer level.
export const LEGENDARY_MIN_TRAINER = 6;

export const zoneNeedBadges = (zoneId: string) => {
  const zone = ZONES.find(z => z.id === zoneId);
  if ((zone as any)?.premium) return 0; // premium is VIP-gated, not badge-gated
  return Math.max(0, ZONES.findIndex(z => z.id === zoneId) - 2);
};

// Exactly the wild-encounter pool for a zone in a region (mirrors
// POST /api/battle/wild): regular species by the zone rule, legendary /
// mythical by type fit replacing the legendary tier.
export function zonePool(all: any[], zone: any, region: string) {
  const pool = all.filter((s: any) => speciesInRegion(s, region) && speciesInZone(s, zone));
  const legendaryPool = all.filter((s: any) => speciesInRegion(s, region)
    && legendaryInZone(s, zone));
  const byTier: Record<string, any[]> = {};
  const regular = pool.length ? pool
    : all.filter((s: any) => speciesInRegion(s, region) && !s.legendary && !s.mythical && s.wild !== false);
  for (const sp of regular) (byTier[rarityTier(sp)] ||= []).push(sp);
  if (legendaryPool.length) byTier.legendary = legendaryPool;
  return byTier;
}

// Exact encounter probability for one species in one zone: weighted tier
// roll (admin weights, absent tiers weigh 0) x uniform pick inside tier.
export function encounterChance(sp: any, zone: any, all: any[], region: string, rates: EncounterRates) {
  const byTier = zonePool(all, zone, region);
  const tier = rarityTier(sp);
  const inTier = (byTier[tier] || []).some((s: any) => s.id === sp.id);
  if (!inTier) return null;
  const tiers = Object.keys(byTier).filter(t => byTier[t].length);
  const totalWeight = tiers.reduce((s, t) => s + (rates as any)[t], 0);
  const tierProb = totalWeight > 0 ? (rates as any)[tier] / totalWeight
    : (tier === tiers[0] ? 1 : 0);
  const prob = tierProb / byTier[tier].length;
  return { prob, pct: prob * 100, oneIn: prob > 0 ? Math.round(1 / prob) : 0,
    tier, tierCount: byTier[tier].length,
    poolSize: tiers.reduce((s, t) => s + byTier[t].length, 0) };
}

export function obtainMethods(sp: any, all: any[], form = ''): string[] {
  if (form) return ['nowild'];
  const methods: string[] = [];
  const region = REGIONS[sp.generation] || 'Kanto';
  const wild = ZONES.some(z => encounterChance(sp, z, all, region,
    { common: 1, uncommon: 1, rare: 1, veryRare: 1, legendary: 1, shiny: 0 }));
  if (wild) methods.push('wild');
  if (!sp.legendary) methods.push('egg'); // egg hatch pool: is_legendary = 0
  if (all.some((s: any) => (s.evolutions || []).some((e: any) => e.to === sp.id)))
    methods.push('evolution');
  if (!wild) methods.push('nowild');
  return methods;
}

const fmtPct = (pct: number) => pct >= 1 ? Math.round(pct * 100) / 100
  : pct >= 0.01 ? Math.round(pct * 1000) / 1000 : Math.round(pct * 10000) / 10000;

export function buildObtain(sp: any, all: any[], rates: EncounterRates,
  player: { region: string; level: number; badges: number; vip?: boolean },
  fieldLevels: { startLevel: number; unlockedMax: number; maxLevel: number }, form = '') {
  const region = REGIONS[sp.generation] || 'Kanto';
  const methods = obtainMethods(sp, all, form);
  const zones = form ? [] : ZONES.map(zone => {
    const c = encounterChance(sp, zone, all, region, rates);
    if (!c) return null;
    const needBadges = zoneNeedBadges(zone.id);
    const vip = !!(zone as any).premium;
    return { id: zone.id, he: zone.he, region, vip,
      primary: !vip && zone.types.includes(sp.types[0]), chancePct: fmtPct(c.pct),
      oneIn: c.oneIn, tierCount: c.tierCount, poolSize: c.poolSize,
      needBadges, locked: vip ? !player.vip : player.badges < needBadges };
  }).filter(Boolean).sort((a: any, b: any) =>
    Number(a.vip) - Number(b.vip) || Number(b.primary) - Number(a.primary) || b.chancePct - a.chancePct);
  const best: any = zones[0] || null;
  const minTrainerLevel = (sp.legendary || sp.mythical) ? LEGENDARY_MIN_TRAINER : 1;
  const name = sp.name[0].toUpperCase() + sp.name.slice(1);
  let sentence: string;
  if (form) {
    sentence = `${name} היא צורה מיוחדת — לא יוצאת בטבע. משיגים את הפוקימון הבסיסי שלה ואז מפעילים את הצורה בקרב.`;
  } else if (best) {
    sentence = `${name} (${rarityLabel(sp)}) יוצא בטבע ב${best.he} שב${region}, `
      + `רמות ${fieldLevels.startLevel}–${fieldLevels.unlockedMax} בטווח הפתוח לך כרגע `
      + `(עד רמה ${fieldLevels.maxLevel} בדרגות מאמן גבוהות), `
      + `סיכוי ${best.chancePct}% לקרב שדה (1 ל־${best.oneIn.toLocaleString('en-US')})`
      + (minTrainerLevel > 1 ? `, ורק מדרגת מאמן ${minTrainerLevel}` : '')
      + (best.needBadges ? `; האזור נפתח עם ${best.needBadges} תגי מכון` : '')
      + (region !== player.region ? `. שים לב: אתה כרגע ב${player.region}, אז תפגוש אותו רק כשתהיה ב${region}` : '')
      + (zones.some((z: any) => z.vip) ? `. אפשר למצוא אותו גם באזור הפרימיום של ${region} — האזור שמרכז את כל מיני המחוז, פתוח ל־VIP בלבד` : '')
      + '.';
  } else {
    const ways = [methods.includes('egg') ? 'מביצה במדגרה' : '',
      methods.includes('evolution') ? 'מהתפתחות' : ''].filter(Boolean).join(' או ');
    sentence = `${name} (${rarityLabel(sp)}) לא יוצא בטבע${ways ? ` — משיגים אותו ${ways}` : ''}.`;
  }
  return {
    methods, inWild: !!best, sentence, zones, bestZone: best,
    region, playerRegion: player.region, inPlayerRegion: region === player.region,
    levelRange: { min: fieldLevels.startLevel, unlockedMax: fieldLevels.unlockedMax,
      max: fieldLevels.maxLevel },
    minTrainerLevel, meetsTrainerLevel: player.level >= minTrainerLevel,
  };
}

// EV yield: real PokeAPI effort values when synced, otherwise derived from
// the strongest base stat(s) and flagged as derived.
export function evYield(sp: any) {
  const real = sp.evYield && Object.values(sp.evYield).some((v: any) => Number(v) > 0)
    ? Object.fromEntries(Object.entries(sp.evYield).filter(([, v]: any) => Number(v) > 0)) : null;
  if (real) return { yield: real, derived: false };
  const max = Math.max(...STAT_KEYS.map(k => sp.base[k] || 0));
  let top = STAT_KEYS.filter(k => (sp.base[k] || 0) === max);
  if (top.length === STAT_KEYS.length) top = ['hp']; // perfectly balanced (Mew)
  const amount = sp.legendary || sp.mythical ? 3 : max >= 100 ? 2 : 1;
  return { yield: Object.fromEntries(top.map(k => [k, amount])), derived: true };
}

export function recommendedNature(sp: any) {
  const b = sp.base;
  let id = 'hardy', reason = 'סטטים מאוזנים — מצב ניטרלי לא פוגע באף סטט';
  if (b.atk >= b.spa + 10) {
    id = b.spe >= 90 ? 'jolly' : 'adamant';
    reason = b.spe >= 90 ? 'תוקף פיזי מהיר — מהירות נוספת עוזרת להכות ראשון'
      : 'ההתקפה הפיזית היא החזקה שלו';
  } else if (b.spa >= b.atk + 10) {
    id = b.spe >= 90 ? 'timid' : 'modest';
    reason = b.spe >= 90 ? 'תוקף מיוחד מהיר — מהירות נוספת עוזרת להכות ראשון'
      : 'ההתקפה המיוחדת היא החזקה שלו';
  } else if (b.def >= b.spd + 15 && b.def >= 90) {
    id = 'impish'; reason = 'חומת הגנה פיזית';
  } else if (b.spd >= b.def + 15 && b.spd >= 90) {
    id = 'careful'; reason = 'חומת הגנה מיוחדת';
  } else if (b.spe >= 90 && b.spe >= Math.max(b.atk, b.spa)) {
    id = b.atk >= b.spa ? 'jolly' : 'timid';
    reason = 'המהירות היא הסטט הבולט שלו — כדאי למקסם אותה';
  }
  const nat: any = NATURES[id] || {};
  const en = id.replace(/^./, (c: string) => c.toUpperCase());
  return { id, en, he: en, up: nat.up || null, down: nat.down || null, reason };
}

export function typeMatchups(types: string[]) {
  const weak: any[] = [], resist: any[] = [], immune: any[] = [];
  for (const atk of Object.keys(TYPE_CHART)) {
    const m = typeEffectiveness(atk, types);
    if (m > 1) weak.push({ type: atk, mult: m });
    else if (m === 0) immune.push({ type: atk, mult: 0 });
    else if (m < 1) resist.push({ type: atk, mult: m });
  }
  weak.sort((a, b) => b.mult - a.mult);
  resist.sort((a, b) => a.mult - b.mult);
  return { weak, resist, immune };
}

// Exact catch formula from the battle engine (capture.ts), per ball /
// HP / status. The legacy percentage fields stay; each row also carries
// the numeric breakdown (capture rate, HP factor, ball multiplier,
// status bonus) so the guide can show its math like the battle meter.
export const catchChance = captureChance;
export function catchTable(sp: any, balls: any[]) {
  return balls.map(ball => {
    const power = ball.id === 'master-ball' ? 255 : (ball.power || 1);
    const row = (hpFrac: number, status = '') => captureBreakdown({
      captureRate: sp.captureRate, hp: Math.round(hpFrac * 100), maxHp: 100,
      ballMultiplier: power, status,
    });
    return {
      id: ball.id, he: ball.he, en: ball.en, sprite: ball.sprite, power,
      captureRate: sp.captureRate, ballMultiplier: power,
      statusBonus: { none: statusBonusFor(''), sleep: statusBonusFor('sleep'),
        freeze: statusBonusFor('freeze'), other: statusBonusFor('paralysis') },
      fullHp: row(1).chancePercent,
      halfHp: row(0.5).chancePercent,
      lowHp: row(0.1).chancePercent,
      lowHpSleep: row(0.1, 'sleep').chancePercent,
      breakdown: {
        fullHp: row(1), halfHp: row(0.5),
        lowHp: row(0.1), lowHpSleep: row(0.1, 'sleep'),
      },
    };
  });
}

export function perfectStats(sp: any, natureId: string) {
  const iv31 = Object.fromEntries(STAT_KEYS.map(k => [k, 31]));
  return {
    neutral: computeStats(sp.base, iv31, 'hardy', 100),
    withNature: computeStats(sp.base, iv31, natureId, 100),
  };
}
