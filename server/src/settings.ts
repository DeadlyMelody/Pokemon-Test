// Game settings (admin-controlled): wild encounter rarity weights.
// Weights are relative and normalized to 100% across species tiers;
// shiny is a separate direct percentage chance per encounter.
import { one, run, now } from './db.js';
import { parse } from './pokeapi.js';

export interface EncounterRates {
  common: number; uncommon: number; rare: number; veryRare: number;
  legendary: number; shiny: number;
}
export const DEFAULT_RATES: EncounterRates = {
  common: 60, uncommon: 25, rare: 10, veryRare: 4, legendary: 1, shiny: 0.39,
};
export const RATE_TIERS: { id: keyof EncounterRates; he: string; hint: string }[] = [
  { id: 'common', he: 'נפוץ', hint: 'שיעור תפיסה גבוה (מעל 90)' },
  { id: 'uncommon', he: 'נדיר', hint: 'שיעור תפיסה 46–90' },
  { id: 'rare', he: 'נדיר מאוד', hint: 'שיעור תפיסה 16–45 (כולל התחלתיים)' },
  { id: 'veryRare', he: 'כמעט אגדי', hint: 'שיעור תפיסה 4–15' },
  { id: 'legendary', he: 'אגדי / מיתולוגי', hint: 'אגדיים ומיתולוגיים מכל האזורים' },
  { id: 'shiny', he: 'נוצץ (שייני)', hint: 'סיכוי ישיר באחוזים לכל מפגש, בנפרד מהנרמול' },
];

let cache: EncounterRates | null = null;

export function sanitizeRates(input: any): EncounterRates {
  const out: any = {};
  for (const t of RATE_TIERS) {
    const n = Number(input?.[t.id]);
    out[t.id] = Number.isFinite(n) ? Math.max(0, Math.min(1000, Math.round(n * 1000) / 1000)) : DEFAULT_RATES[t.id];
  }
  return out;
}
export async function getRates(): Promise<EncounterRates> {
  if (cache) return cache;
  const row = await one("SELECT value FROM game_settings WHERE key='encounter_rates'");
  cache = row ? sanitizeRates(parse(row.value, {})) : { ...DEFAULT_RATES };
  return cache;
}
export async function setRates(rates: EncounterRates) {
  const clean = sanitizeRates(rates);
  await run(`INSERT INTO game_settings (key,value,updated_at) VALUES ('encounter_rates',?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    [JSON.stringify(clean), now()]);
  cache = clean;
  return clean;
}
// Effective (normalized) percentage per species tier; shiny stays direct.
export function effectiveRates(rates: EncounterRates) {
  const tiers = ['common', 'uncommon', 'rare', 'veryRare', 'legendary'] as const;
  const total = tiers.reduce((s, t) => s + rates[t], 0) || 1;
  const out: any = {};
  for (const t of tiers) out[t] = Math.round((rates[t] / total) * 10000) / 100;
  out.shiny = Math.min(100, rates.shiny);
  return out as Record<keyof EncounterRates, number>;
}
export function rarityTier(sp: any): keyof EncounterRates {
  // Admin rarity override wins over the capture-rate derivation.
  if (['common', 'uncommon', 'rare', 'veryRare', 'legendary'].includes(sp.rarityOverride))
    return sp.rarityOverride;
  if (sp.legendary || sp.mythical || sp.captureRate <= 3) return 'legendary';
  if (sp.captureRate <= 15) return 'veryRare';
  if (sp.captureRate <= 45) return 'rare';
  if (sp.captureRate <= 90) return 'uncommon';
  return 'common';
}
// Weighted tier roll; falls back to the nearest non-empty tier so an
// encounter always happens even if a tier has no species in this zone.
export function rollTier(rates: EncounterRates, available: Set<string>): string {
  const order = ['common', 'uncommon', 'rare', 'veryRare', 'legendary'] as const;
  const weights = order.map(t => (available.has(t) ? rates[t] : 0));
  const total = weights.reduce((s, w) => s + w, 0);
  if (total <= 0) return order.find(t => available.has(t)) || 'common';
  let roll = Math.random() * total;
  for (let i = 0; i < order.length; i++) {
    roll -= weights[i];
    if (roll < 0) return order[i];
  }
  return order[order.length - 1];
}

// ---------- Luck Boost (daily rare-encounter multiplier, admin-tunable) ----------
export interface LuckTier { upTo: number; mult: number }
export interface LuckConfig { enabled: boolean; resetHour: number; tiers: LuckTier[] }
export const DEFAULT_LUCK: LuckConfig = {
  enabled: true, resetHour: 0,
  tiers: [{ upTo: 300, mult: 2 }, { upTo: 600, mult: 1.5 }, { upTo: 900, mult: 1.25 }],
};
export function sanitizeLuck(input: any): LuckConfig {
  const tiersIn = Array.isArray(input?.tiers) ? input.tiers : DEFAULT_LUCK.tiers;
  let prev = 0;
  const tiers = tiersIn.slice(0, 6).map((t: any) => {
    const upTo = Math.max(prev + 1, Math.min(100000, Math.round(Number(t?.upTo) || prev + 1)));
    prev = upTo;
    const mult = Math.max(1, Math.min(10, Math.round((Number(t?.mult) || 1) * 100) / 100));
    return { upTo, mult };
  }).filter((t: LuckTier) => t.mult > 1);
  return {
    enabled: input?.enabled !== false,
    resetHour: Math.max(0, Math.min(23, Math.round(Number(input?.resetHour) || 0))),
    tiers: tiers.length ? tiers : DEFAULT_LUCK.tiers.map(t => ({ ...t })),
  };
}
let luckCache: LuckConfig | null = null;
export async function getLuckConfig(): Promise<LuckConfig> {
  if (luckCache) return luckCache;
  const row = await one("SELECT value FROM game_settings WHERE key='luck_boost'");
  luckCache = row ? sanitizeLuck(parse(row.value, {})) : structuredClone(DEFAULT_LUCK);
  return luckCache;
}
export async function setLuckConfig(cfg: LuckConfig) {
  const clean = sanitizeLuck(cfg);
  await run(`INSERT INTO game_settings (key,value,updated_at) VALUES ('luck_boost',?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    [JSON.stringify(clean), now()]);
  luckCache = clean;
  return clean;
}
// Multiplier for the NEXT encounter given how many already happened today.
export function luckMultiplier(cfg: LuckConfig, countToday: number): number {
  if (!cfg.enabled) return 1;
  for (const t of cfg.tiers) if (countToday < t.upTo) return t.mult;
  return 1;
}
// Boost applies to rare-and-above tiers (נדיר ומעלה); common weight unchanged.
export function boostedRates(rates: EncounterRates, mult: number): EncounterRates {
  if (mult <= 1) return rates;
  return { ...rates, uncommon: rates.uncommon * mult, rare: rates.rare * mult,
    veryRare: rates.veryRare * mult, legendary: rates.legendary * mult };
}
// Daily period in Asia/Jerusalem with admin-chosen reset hour.
const TZ = 'Asia/Jerusalem';
function zonedParts(ms: number) {
  const p: any = {};
  for (const part of new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(ms))
    p[part.type] = Number(part.value);
  return p;
}
function zonedToUtc(y: number, mo: number, d: number, h: number): number {
  let guess = Date.UTC(y, mo - 1, d, h);
  for (let i = 0; i < 3; i++) {
    const p = zonedParts(guess);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    guess += Date.UTC(y, mo - 1, d, h) - asUtc;
  }
  return guess;
}
export function luckPeriod(resetHour: number, at = now()) {
  const p = zonedParts(at);
  const startDate = new Date(Date.UTC(p.year, p.month - 1, p.day));
  if (p.hour < resetHour) startDate.setUTCDate(startDate.getUTCDate() - 1);
  const start = zonedToUtc(startDate.getUTCFullYear(), startDate.getUTCMonth() + 1, startDate.getUTCDate(), resetHour);
  const endDate = new Date(startDate); endDate.setUTCDate(endDate.getUTCDate() + 1);
  const resetsAt = zonedToUtc(endDate.getUTCFullYear(), endDate.getUTCMonth() + 1, endDate.getUTCDate(), resetHour);
  const day = startDate.toISOString().slice(0, 10);
  return { day, periodStart: start, resetsAt };
}

// ---------- Legendary encounter alert (admin-tunable) ----------
// Dramatic in-arena banner + toast + sound + system chat announcement when
// a rare encounter appears in a field battle, and the fast chain stops so
// it is never rolled past. Tiers are individually switchable.
export type AlertTier = 'legendary' | 'mythical' | 'veryRare' | 'shiny';
export interface LegendaryAlertConfig {
  enabled: boolean; chat: boolean; sound: boolean; stopChain: boolean;
  tiers: Record<AlertTier, boolean>;
}
export const DEFAULT_LEGENDARY_ALERT: LegendaryAlertConfig = {
  enabled: true, chat: true, sound: true, stopChain: true,
  tiers: { legendary: true, mythical: true, veryRare: true, shiny: true },
};
export const ALERT_TIER_HE: Record<AlertTier, string> = {
  legendary: 'אגדי', mythical: 'מיתולוגי', veryRare: 'כמעט־אגדי', shiny: 'שייני',
};
export function sanitizeLegendaryAlert(input: any): LegendaryAlertConfig {
  const t = input?.tiers || {};
  return {
    enabled: input?.enabled !== false,
    chat: input?.chat !== false,
    sound: input?.sound !== false,
    stopChain: input?.stopChain !== false,
    tiers: {
      legendary: t.legendary !== false, mythical: t.mythical !== false,
      veryRare: t.veryRare !== false, shiny: t.shiny !== false,
    },
  };
}
let alertCache: LegendaryAlertConfig | null = null;
export async function getLegendaryAlertConfig(): Promise<LegendaryAlertConfig> {
  if (alertCache) return alertCache;
  const row = await one("SELECT value FROM game_settings WHERE key='legendary_alert'");
  alertCache = row ? sanitizeLegendaryAlert(parse(row.value, {})) : structuredClone(DEFAULT_LEGENDARY_ALERT);
  return alertCache;
}
export async function setLegendaryAlertConfig(cfg: LegendaryAlertConfig) {
  const clean = sanitizeLegendaryAlert(cfg);
  await run(`INSERT INTO game_settings (key,value,updated_at) VALUES ('legendary_alert',?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    [JSON.stringify(clean), now()]);
  alertCache = clean;
  return clean;
}
// Highest-priority alert tier for an encounter, or null. A shiny legendary
// reports as legendary with shiny=true so the banner can say both.
export function encounterAlert(sp: any, shiny: boolean, cfg: LegendaryAlertConfig,
  userPrefs?: { alertVeryRare?: boolean; alertShiny?: boolean }):
  { tier: AlertTier; tierHe: string; shiny: boolean; sound: boolean; stopChain: boolean } | null {
  if (!cfg.enabled || !sp) return null;
  // Personal opt-outs cover very-rare and shiny only. Legendary/mythical
  // alerts are mandatory — no user setting can silence them.
  let tier: AlertTier | null = null;
  if (sp.legendary && cfg.tiers.legendary) tier = 'legendary';
  else if (sp.mythical && cfg.tiers.mythical) tier = 'mythical';
  else if (shiny && cfg.tiers.shiny && userPrefs?.alertShiny !== false) tier = 'shiny';
  else if (rarityTier(sp) === 'veryRare' && cfg.tiers.veryRare && userPrefs?.alertVeryRare !== false) tier = 'veryRare';
  if (!tier) return null;
  return { tier, tierHe: ALERT_TIER_HE[tier], shiny: !!shiny,
    sound: cfg.sound, stopChain: cfg.stopChain };
}
