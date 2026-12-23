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
