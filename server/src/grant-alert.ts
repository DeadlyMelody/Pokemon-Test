// Unusual-grant alerts: a manager (מנהל ראשי) may grant currency,
// items and pokemon, and every grant is in the admin log — but the
// admin also gets a push notification when a grant crosses an
// admin-tunable threshold, so abuse is spotted immediately instead of
// only when someone reads the log. Admin grants never alert (the admin
// is the owner); moderator cannot grant at all.
import { one, run, now } from './db.js';
import { parse } from './pokeapi.js';

export interface GrantAlertConfig {
  enabled: boolean;
  silver: number;      // single grant >= this Silver (0 = off)
  gold: number;        // single grant >= this Gold (0 = off)
  candies: number;     // single grant >= this Candies (0 = off)
  pokemonLevel: number; // granted pokemon at/above this level (0 = off)
  legendary: boolean;  // any legendary/mythical pokemon (or egg)
  shiny: boolean;      // any shiny pokemon
  itemValue: number;   // items worth >= this Silver in total (price*qty, 0 = off)
  itemQty: number;     // >= this many items in one grant (0 = off)
  grantsPerHour: number; // more than this many grants in an hour (0 = off)
  pokemonPerHour: number; // this many pokemon grants in an hour (0 = off)
}
export const DEFAULT_GRANT_ALERT: GrantAlertConfig = {
  enabled: true, silver: 50000, gold: 500, candies: 500,
  pokemonLevel: 80, legendary: true, shiny: true,
  itemValue: 20000, itemQty: 50, grantsPerHour: 10, pokemonPerHour: 3,
};
const clampNum = (v: any, max: number, dflt: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(max, Math.round(n))) : dflt;
};
export function sanitizeGrantAlert(input: any): GrantAlertConfig {
  const d = DEFAULT_GRANT_ALERT;
  return {
    enabled: input?.enabled !== false,
    silver: clampNum(input?.silver, 100000000, d.silver),
    gold: clampNum(input?.gold, 1000000, d.gold),
    candies: clampNum(input?.candies, 1000000, d.candies),
    pokemonLevel: clampNum(input?.pokemonLevel, 100, d.pokemonLevel),
    legendary: input?.legendary !== false,
    shiny: input?.shiny !== false,
    itemValue: clampNum(input?.itemValue, 100000000, d.itemValue),
    itemQty: clampNum(input?.itemQty, 100000, d.itemQty),
    grantsPerHour: clampNum(input?.grantsPerHour, 10000, d.grantsPerHour),
    pokemonPerHour: clampNum(input?.pokemonPerHour, 10000, d.pokemonPerHour),
  };
}
let cache: GrantAlertConfig | null = null;
export async function getGrantAlertConfig(): Promise<GrantAlertConfig> {
  if (cache) return cache;
  const row = await one("SELECT value FROM game_settings WHERE key='grant_alert'");
  cache = row ? sanitizeGrantAlert(parse(row.value, {})) : { ...DEFAULT_GRANT_ALERT };
  return cache;
}
export async function setGrantAlertConfig(cfg: any): Promise<GrantAlertConfig> {
  const clean = sanitizeGrantAlert(cfg);
  await run(`INSERT INTO game_settings (key,value,updated_at) VALUES ('grant_alert',?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    [JSON.stringify(clean), now()]);
  cache = clean;
  return clean;
}

export interface GrantEvent {
  silver?: number; gold?: number; candies?: number;
  pokemon?: { name: string; level: number; shiny?: boolean;
    legendary?: boolean; mythical?: boolean } | null;
  egg?: { name: string; legendary?: boolean; mythical?: boolean } | null;
  items?: { he: string; qty: number; price?: number; gold?: number }[];
  // Grants by this manager in the last hour, including this one.
  grantsLastHour?: number;
  pokemonGrantsLastHour?: number;
}
const fmt = (n: number) => n.toLocaleString('en-US');

// Hebrew reasons this grant is unusual; empty = ordinary grant.
export function grantAlertReasons(cfg: GrantAlertConfig, ev: GrantEvent): string[] {
  if (!cfg.enabled) return [];
  const reasons: string[] = [];
  if (cfg.silver && (ev.silver || 0) > cfg.silver)
    reasons.push(`כסף ${fmt(ev.silver!)} (סף ${fmt(cfg.silver)})`);
  if (cfg.gold && (ev.gold || 0) > cfg.gold)
    reasons.push(`זהב ${fmt(ev.gold!)} (סף ${fmt(cfg.gold)})`);
  if (cfg.candies && (ev.candies || 0) > cfg.candies)
    reasons.push(`ממתקים ${fmt(ev.candies!)} (סף ${fmt(cfg.candies)})`);
  const p = ev.pokemon;
  if (p) {
    if (cfg.legendary && (p.legendary || p.mythical))
      reasons.push(`פוקימון ${p.mythical ? 'מיתולוגי' : 'אגדי'}: ${p.name}`);
    if (cfg.shiny && p.shiny) reasons.push(`פוקימון שייני: ${p.name}`);
    if (cfg.pokemonLevel && p.level >= cfg.pokemonLevel)
      reasons.push(`${p.name} ברמה ${p.level} (סף ${cfg.pokemonLevel})`);
  }
  if (ev.egg && cfg.legendary && (ev.egg.legendary || ev.egg.mythical))
    reasons.push(`ביצת ${ev.egg.mythical ? 'מיתולוגי' : 'אגדי'}: ${ev.egg.name}`);
  const items = (ev.items || []).filter(i => i.qty > 0);
  const qty = items.reduce((s, i) => s + i.qty, 0);
  // Gold-priced items count at a rough 100 Silver per Gold so a stack
  // of premium items cannot slip under a Silver-only value threshold.
  const value = items.reduce((s, i) => s + i.qty * ((i.price || 0) + (i.gold || 0) * 100), 0);
  if (cfg.itemValue && value >= cfg.itemValue)
    reasons.push(`פריטים בשווי ${fmt(value)} כסף (סף ${fmt(cfg.itemValue)})`);
  if (cfg.itemQty && qty >= cfg.itemQty)
    reasons.push(`${fmt(qty)} פריטים בהענקה אחת (סף ${fmt(cfg.itemQty)})`);
  // Frequency: alert when the hourly count first crosses the limit and
  // again each further multiple, not on every grant after it.
  const perHour = cfg.grantsPerHour, count = ev.grantsLastHour || 0;
  if (perHour && count > perHour && (count - perHour - 1) % perHour === 0)
    reasons.push(`${count} הענקות בשעה האחרונה (סף ${perHour})`);
  // Pokemon streak: 3+ pokemon grants within an hour.
  const pPerHour = cfg.pokemonPerHour, pCount = ev.pokemonGrantsLastHour || 0;
  if (pPerHour && ev.pokemon && pCount >= pPerHour && (pCount - pPerHour) % pPerHour === 0)
    reasons.push(`${pCount} הענקות פוקימון בשעה האחרונה (סף ${pPerHour})`);
  return reasons;
}
export const grantAlertBody = (managerName: string, targetName: string,
  summary: string, reasons: string[]) =>
  `🚨 הענקה חריגה ממנהל ראשי ${managerName} ל־${targetName}: ${summary} — ${reasons.join(' · ')}`;
