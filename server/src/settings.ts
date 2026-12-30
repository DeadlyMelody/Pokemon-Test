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

// Invariant: a legendary is never more common than a rare. The legendary
// weight is capped at the smallest positive weight among the rare tiers
// above it (uncommon/rare/veryRare); a tier the admin switched off (0)
// does not drag legendary to 0 with it.
export function capLegendaryWeight(rates: EncounterRates): EncounterRates {
  const above = [rates.uncommon, rates.rare, rates.veryRare].filter(w => w > 0);
  if (!above.length) return rates;
  const cap = Math.min(...above);
  return rates.legendary > cap ? { ...rates, legendary: cap } : rates;
}
export function sanitizeRates(input: any): EncounterRates {
  const out: any = {};
  for (const t of RATE_TIERS) {
    const n = Number(input?.[t.id]);
    out[t.id] = Number.isFinite(n) ? Math.max(0, Math.min(1000, Math.round(n * 1000) / 1000)) : DEFAULT_RATES[t.id];
  }
  return capLegendaryWeight(out);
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
// Effective (normalized) percentage per species tier, common included:
// the five species tiers always sum to exactly 100.00 (largest-remainder
// rounding at 2dp, never 99.99/100.01). Shiny is a separate direct
// percentage per encounter and is not part of that sum.
export function effectiveRates(ratesIn: EncounterRates) {
  const rates = capLegendaryWeight(ratesIn);
  const tiers = ['common', 'uncommon', 'rare', 'veryRare', 'legendary'] as const;
  const total = tiers.reduce((s, t) => s + Math.max(0, rates[t]), 0);
  const out: any = {};
  if (total <= 0) {
    for (const t of tiers) out[t] = t === 'common' ? 100 : 0;
  } else {
    // Work in hundredths of a percent so the parts sum to 10000 exactly.
    const exact = tiers.map(t => (Math.max(0, rates[t]) / total) * 10000);
    const floored = exact.map(v => Math.floor(v));
    let remainder = 10000 - floored.reduce((s, v) => s + v, 0);
    const byFraction = tiers.map((_, i) => i)
      .sort((a, b) => (exact[b] - floored[b]) - (exact[a] - floored[a]));
    for (const i of byFraction) {
      if (remainder <= 0) break;
      floored[i]++; remainder--;
    }
    tiers.forEach((t, i) => { out[t] = floored[i] / 100; });
  }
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
export function rollTier(ratesIn: EncounterRates, available: Set<string>): string {
  const rates = capLegendaryWeight(ratesIn);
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

// ---------- Global daily reset (one Israel-time clock for the whole game) ----------
// Every daily system reads this period: Luck Boost encounters, daily quest
// progress/claims, daily reward + streak, wheel, winter gift, premium daily
// bonus, daily weather and the reset countdown. Lifetime counters (field
// battles, wins, catches, achievements, collections) never reset.
export interface DailyResetConfig { resetHour: number; resetMinute: number }
export const DEFAULT_DAILY_RESET: DailyResetConfig = { resetHour: 0, resetMinute: 0 };
export const DAILY_RESET_TIMEZONE = 'Asia/Jerusalem';
export function sanitizeDailyReset(input: any): DailyResetConfig {
  let hour = Number(input?.resetHour);
  let minute = Number(input?.resetMinute);
  const time = String(input?.resetTime || '').match(/^(\d{1,2}):(\d{2})$/);
  if (time) { hour = Number(time[1]); minute = Number(time[2]); }
  return {
    resetHour: Number.isFinite(hour) ? Math.max(0, Math.min(23, Math.round(hour))) : 0,
    resetMinute: Number.isFinite(minute) ? Math.max(0, Math.min(59, Math.round(minute))) : 0,
  };
}
export const dailyResetTime = (cfg: DailyResetConfig) =>
  `${String(cfg.resetHour).padStart(2, '0')}:${String(cfg.resetMinute).padStart(2, '0')}`;
let dailyResetCache: DailyResetConfig | null = null;
export async function getDailyResetConfig(): Promise<DailyResetConfig> {
  if (dailyResetCache) return dailyResetCache;
  const row = await one("SELECT value FROM game_settings WHERE key='daily_reset'");
  if (row) {
    dailyResetCache = sanitizeDailyReset(parse(row.value, {}));
  } else {
    // Migration: before the global setting existed, Luck Boost had its own
    // reset hour. Adopt it as the initial global hour so deploying this
    // change does not silently move the reset the admin already chose.
    const legacy = await one("SELECT value FROM game_settings WHERE key='luck_boost'");
    dailyResetCache = legacy
      ? sanitizeDailyReset(parse(legacy.value, {}))
      : { ...DEFAULT_DAILY_RESET };
  }
  return dailyResetCache;
}
export async function setDailyResetConfig(cfg: any): Promise<DailyResetConfig> {
  const clean = sanitizeDailyReset(cfg);
  await run(`INSERT INTO game_settings (key,value,updated_at) VALUES ('daily_reset',?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    [JSON.stringify(clean), now()]);
  dailyResetCache = clean;
  return clean;
}

// ---------- Luck Boost (daily rare-encounter multiplier, admin-tunable) ----------
export interface LuckTier { upTo: number; mult: number }
export interface LuckConfig {
  enabled: boolean;
  // Mirrors of the global daily reset, kept in the payload for compatibility.
  // They are not independently editable anymore.
  resetHour: number; resetMinute: number; resetTime: string;
  tiers: LuckTier[];
}
export const DEFAULT_LUCK: LuckConfig = {
  enabled: true, resetHour: 0, resetMinute: 0, resetTime: '00:00',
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
  const reset = sanitizeDailyReset(input);
  return {
    enabled: input?.enabled !== false,
    resetHour: reset.resetHour,
    resetMinute: reset.resetMinute,
    resetTime: dailyResetTime(reset),
    tiers: tiers.length ? tiers : DEFAULT_LUCK.tiers.map(t => ({ ...t })),
  };
}
let luckCache: LuckConfig | null = null;
export async function getLuckConfig(): Promise<LuckConfig> {
  const daily = await getDailyResetConfig();
  if (!luckCache) {
    const row = await one("SELECT value FROM game_settings WHERE key='luck_boost'");
    luckCache = row ? sanitizeLuck(parse(row.value, {})) : structuredClone(DEFAULT_LUCK);
  }
  // The global daily reset always wins over any legacy per-Luck hour.
  return { ...luckCache, resetHour: daily.resetHour, resetMinute: daily.resetMinute, resetTime: dailyResetTime(daily) };
}
export async function setLuckConfig(cfg: LuckConfig) {
  const daily = await getDailyResetConfig();
  const clean = { ...sanitizeLuck(cfg), resetHour: daily.resetHour, resetMinute: daily.resetMinute, resetTime: dailyResetTime(daily) };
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
// Boost applies to rare-and-above tiers (נדיר ומעלה); common weight
// unchanged, so common's percentage shrinks as the rare tiers grow and
// the five tiers still sum to 100. The legendary cap is re-applied after
// boosting so a boosted legendary can never outrank a rare tier.
export function boostedRates(rates: EncounterRates, mult: number): EncounterRates {
  const base = capLegendaryWeight(rates);
  if (!(mult > 1)) return base;
  return capLegendaryWeight({ ...base, uncommon: base.uncommon * mult,
    rare: base.rare * mult, veryRare: base.veryRare * mult,
    legendary: base.legendary * mult });
}
// Daily period in Asia/Jerusalem with the admin-chosen global reset time.
// `day` is the Israel calendar date on which the current period started;
// it is the storage key for every daily claim/counter.
const TZ = DAILY_RESET_TIMEZONE;
function zonedParts(ms: number) {
  const p: any = {};
  for (const part of new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(ms))
    p[part.type] = Number(part.value);
  return p;
}
function zonedToUtc(y: number, mo: number, d: number, h: number, minute = 0): number {
  const wanted = Date.UTC(y, mo - 1, d, h, minute);
  let guess = wanted;
  for (let i = 0; i < 4; i++) {
    const p = zonedParts(guess);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    const next = guess + (wanted - asUtc);
    if (next === guess) break;
    guess = next;
  }
  return guess;
}
export function dailyPeriod(resetHour: number, resetMinute = 0, at = now()) {
  const cfg = sanitizeDailyReset({ resetHour, resetMinute });
  const p = zonedParts(at);
  const startDate = new Date(Date.UTC(p.year, p.month - 1, p.day));
  if (p.hour * 60 + p.minute < cfg.resetHour * 60 + cfg.resetMinute)
    startDate.setUTCDate(startDate.getUTCDate() - 1);
  const start = zonedToUtc(startDate.getUTCFullYear(), startDate.getUTCMonth() + 1,
    startDate.getUTCDate(), cfg.resetHour, cfg.resetMinute);
  const endDate = new Date(startDate); endDate.setUTCDate(endDate.getUTCDate() + 1);
  const resetsAt = zonedToUtc(endDate.getUTCFullYear(), endDate.getUTCMonth() + 1,
    endDate.getUTCDate(), cfg.resetHour, cfg.resetMinute);
  const day = startDate.toISOString().slice(0, 10);
  return { day, periodStart: start, resetsAt, ...cfg, resetTime: dailyResetTime(cfg), timezone: TZ };
}
// A daily claim is available unless it was already claimed in the
// current period. New accounts start with '' (never claimed), so they
// can claim/spin on registration day.
export const dailyClaimAvailable = (last: any, day: string) =>
  String(last || '') !== day;
export async function currentDailyPeriod(at = now()) {
  const cfg = await getDailyResetConfig();
  return dailyPeriod(cfg.resetHour, cfg.resetMinute, at);
}
// Calendar day before a period key — for the daily-reward streak, where
// "yesterday" means the previous reset period, not 24h ago in UTC.
export function previousDailyDay(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
// Backwards-compatible alias (Luck now follows the global period).
export function luckPeriod(resetHour: number, at = now(), resetMinute = 0) {
  return dailyPeriod(resetHour, resetMinute, at);
}

// ---------- Legendary encounter alert (admin-tunable) ----------
// Dramatic in-arena banner + toast + sound + system chat announcement when
// a rare encounter appears in a field battle, and the fast chain stops so
// it is never rolled past. Tiers are individually switchable.
export type AlertTier = 'legendary' | 'mythical' | 'veryRare' | 'rare' | 'shiny';
export interface LegendaryAlertConfig {
  enabled: boolean; chat: boolean; sound: boolean; stopChain: boolean;
  tiers: Record<AlertTier, boolean>;
}
export const DEFAULT_LEGENDARY_ALERT: LegendaryAlertConfig = {
  enabled: true, chat: true, sound: true, stopChain: false,
  tiers: { legendary: true, mythical: true, veryRare: true, rare: true, shiny: true },
};
export const ALERT_TIER_HE: Record<AlertTier, string> = {
  legendary: 'אגדי', mythical: 'מיתולוגי', veryRare: 'כמעט־אגדי', rare: 'נדיר מאוד', shiny: 'שייני',
};
export function sanitizeLegendaryAlert(input: any): LegendaryAlertConfig {
  const t = input?.tiers || {};
  return {
    enabled: input?.enabled !== false,
    chat: input?.chat !== false,
    sound: input?.sound !== false,
    stopChain: input?.stopChain === true, // legacy opt-in only; client no longer breaks fast chain
    tiers: {
      legendary: t.legendary !== false, mythical: t.mythical !== false,
      veryRare: t.veryRare !== false, rare: t.rare !== false, shiny: t.shiny !== false,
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
  userPrefs?: { alertLegendary?: boolean; alertVeryRare?: boolean; alertRare?: boolean; alertShiny?: boolean }):
  { tier: AlertTier; tierHe: string; shiny: boolean; sound: boolean; stopChain: boolean } | null {
  if (!cfg.enabled || !sp) return null;
  // Legendary/mythical popup has its own user toggle (default on),
  // independent of the field-battle popups opt-in.
  let tier: AlertTier | null = null;
  if (sp.legendary && cfg.tiers.legendary && userPrefs?.alertLegendary !== false) tier = 'legendary';
  else if (sp.mythical && cfg.tiers.mythical && userPrefs?.alertLegendary !== false) tier = 'mythical';
  else if (rarityTier(sp) === 'legendary' && cfg.tiers.legendary && userPrefs?.alertLegendary !== false) tier = 'legendary';
  else if (shiny && cfg.tiers.shiny && userPrefs?.alertShiny !== false) tier = 'shiny';
  else if (rarityTier(sp) === 'veryRare' && cfg.tiers.veryRare && userPrefs?.alertVeryRare !== false) tier = 'veryRare';
  else if (rarityTier(sp) === 'rare' && cfg.tiers.rare && userPrefs?.alertRare !== false) tier = 'rare';
  if (!tier) return null;
  return { tier, tierHe: ALERT_TIER_HE[tier], shiny: !!shiny,
    sound: cfg.sound, stopChain: cfg.stopChain };
}

// ---------- Battle turn timer (admin-tunable) ----------
// Visible countdown per turn in every battle. On expiry: regular battles
// skip the player's move and let the opponent attack (field battles;
// other battles auto-play a safe random move, auto-switch when a replacement is
// owed); live PvP loses the turn. Consecutive expiries by the same
// player forfeit the battle once they reach `timeoutsToForfeit`
// (default 2: first expiry warns + auto-plays, second in a row loses
// with the regular loss penalty; 0 disables the forfeit). Any manual
// action resets the streak. Admin sets seconds / the streak limit,
// or switches the timer off.
export interface TurnTimerConfig { enabled: boolean; seconds: number; timeoutsToForfeit: number }
export const DEFAULT_TURN_TIMER: TurnTimerConfig =
  { enabled: true, seconds: 20, timeoutsToForfeit: 2 };
export function sanitizeTurnTimer(input: any): TurnTimerConfig {
  const n = Number(input?.seconds);
  const t = Number(input?.timeoutsToForfeit);
  return {
    enabled: input?.enabled !== false,
    seconds: Number.isFinite(n) ? Math.max(5, Math.min(600, Math.round(n))) : DEFAULT_TURN_TIMER.seconds,
    timeoutsToForfeit: input?.timeoutsToForfeit === undefined || !Number.isFinite(t)
      ? DEFAULT_TURN_TIMER.timeoutsToForfeit
      : Math.max(0, Math.min(10, Math.round(t))),
  };
}
// Consecutive-timeout streak after one decision: an expired deadline
// extends it, a manual (in-time) action resets it to zero.
export const nextTimeoutStreak = (streak: number, timedOut: boolean) =>
  timedOut ? Math.max(0, Math.floor(streak) || 0) + 1 : 0;
// Does this streak forfeit the battle under the admin config?
export const timeoutForfeits = (streak: number, cfg: TurnTimerConfig) =>
  cfg.enabled && cfg.timeoutsToForfeit > 0 && streak >= cfg.timeoutsToForfeit;
// Field battles (owner rule 2026-12-30): an expired turn is NOT an
// auto-move — the player's move is skipped and the opponent attacks.
// A second consecutive expiry faints the ACTIVE pokemon (only it) and
// ends the battle as a loss. Any in-time manual action resets.
export const fieldTimeoutOutcome = (streak: number, cfg: TurnTimerConfig):
  'pass' | 'faint' => timeoutForfeits(streak, cfg) ? 'faint' : 'pass';
// One-time owner request (2026-12-26): the live turn timer is 20s.
// v1 only rewrote a saved 60s, so a live DB that already held another
// value (30s was observed in battle) kept showing it. v2 therefore
// rewrites any saved seconds once, preserving enabled/timeoutsToForfeit;
// its marker means an admin choice made after this migration is kept.
export const TURN_TIMER_20S_MARKER = 'turn_timer_20s_v2';
export const migrateTurnTimer20s = (cfg: TurnTimerConfig): TurnTimerConfig =>
  ({ ...cfg, seconds: 20 });
let turnTimerCache: TurnTimerConfig | null = null;
export async function getTurnTimerConfig(): Promise<TurnTimerConfig> {
  if (turnTimerCache) return turnTimerCache;
  const row = await one("SELECT value FROM game_settings WHERE key='turn_timer'");
  turnTimerCache = row ? sanitizeTurnTimer(parse(row.value, {})) : { ...DEFAULT_TURN_TIMER };
  const marker = await one(
    'SELECT value FROM game_settings WHERE key=?', [TURN_TIMER_20S_MARKER]);
  if (!marker) {
    await run(`INSERT INTO game_settings (key,value,updated_at) VALUES (?,'1',?)
      ON CONFLICT(key) DO UPDATE SET value='1', updated_at=excluded.updated_at`,
      [TURN_TIMER_20S_MARKER, now()]);
    if (turnTimerCache.seconds !== 20)
      turnTimerCache = await setTurnTimerConfig(migrateTurnTimer20s(turnTimerCache));
  }
  return turnTimerCache;
}
export async function setTurnTimerConfig(cfg: any): Promise<TurnTimerConfig> {
  const clean = sanitizeTurnTimer(cfg);
  await run(`INSERT INTO game_settings (key,value,updated_at) VALUES ('turn_timer',?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    [JSON.stringify(clean), now()]);
  turnTimerCache = clean;
  return clean;
}
// Deadline for a fresh turn, or 0 when the timer is off.
export const turnDeadline = (cfg: TurnTimerConfig, at = now()) =>
  cfg.enabled ? at + cfg.seconds * 1000 : 0;

// ---------- Fleeing a wild battle (admin-tunable cost) ----------
// Confirm dialog shows the escape chance (speed + level) and the cost:
// a percentage of the player's Silver, charged by the server only on a
// successful escape. A failed escape consumes the turn.
export interface FleeConfig { costPct: number }
export const DEFAULT_FLEE: FleeConfig = { costPct: 5 };
export function sanitizeFlee(input: any): FleeConfig {
  const n = Number(input?.costPct);
  return { costPct: Number.isFinite(n) ? Math.max(0, Math.min(50, Math.round(n * 10) / 10)) : DEFAULT_FLEE.costPct };
}
let fleeCache: FleeConfig | null = null;
export async function getFleeConfig(): Promise<FleeConfig> {
  if (fleeCache) return fleeCache;
  const row = await one("SELECT value FROM game_settings WHERE key='flee_cost'");
  fleeCache = row ? sanitizeFlee(parse(row.value, {})) : { ...DEFAULT_FLEE };
  return fleeCache;
}
export async function setFleeConfig(cfg: any): Promise<FleeConfig> {
  const clean = sanitizeFlee(cfg);
  await run(`INSERT INTO game_settings (key,value,updated_at) VALUES ('flee_cost',?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    [JSON.stringify(clean), now()]);
  fleeCache = clean;
  return clean;
}
// Escape chance %: equal speed/level = 65%, double speed caps at 95%,
// half speed drops to ~30%; level gap shifts it, each failed attempt
// adds +10% so nobody is trapped forever.
export function fleeChance(playerSpe: number, oppSpe: number,
  playerLevel: number, oppLevel: number, attempts = 0): number {
  const ratio = Math.max(1, playerSpe) / Math.max(1, oppSpe);
  const raw = 65 + 35 * Math.log2(ratio) + (playerLevel - oppLevel) * 1.5 + attempts * 10;
  return Math.round(Math.max(10, Math.min(95, raw)));
}
export const fleeCost = (silver: number, costPct: number) =>
  Math.max(0, Math.floor(Math.max(0, silver) * costPct / 100));

// ---------- Battle loss penalty (admin-tunable) ----------
// When the whole team faints and the battle is lost, a flat Silver
// amount is charged (default 100), never below a zero balance.
// Admin can retune or zero it as the economy evolves.
export interface LossPenaltyConfig { silver: number }
export const DEFAULT_LOSS_PENALTY: LossPenaltyConfig = { silver: 100 };
export function sanitizeLossPenalty(input: any): LossPenaltyConfig {
  const n = Number(input?.silver);
  return { silver: Number.isFinite(n) ? Math.max(0, Math.min(1000000, Math.round(n))) : DEFAULT_LOSS_PENALTY.silver };
}
let lossPenaltyCache: LossPenaltyConfig | null = null;
export async function getLossPenaltyConfig(): Promise<LossPenaltyConfig> {
  if (lossPenaltyCache) return lossPenaltyCache;
  const row = await one("SELECT value FROM game_settings WHERE key='loss_penalty'");
  lossPenaltyCache = row ? sanitizeLossPenalty(parse(row.value, {})) : { ...DEFAULT_LOSS_PENALTY };
  return lossPenaltyCache;
}
export async function setLossPenaltyConfig(cfg: any): Promise<LossPenaltyConfig> {
  const clean = sanitizeLossPenalty(cfg);
  await run(`INSERT INTO game_settings (key,value,updated_at) VALUES ('loss_penalty',?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    [JSON.stringify(clean), now()]);
  lossPenaltyCache = clean;
  return clean;
}
// Actual charge: the configured amount, capped at the balance so
// Silver never goes negative.
export const lossCharge = (silver: number, amount: number) =>
  Math.max(0, Math.min(Math.max(0, Math.floor(silver) || 0), Math.max(0, Math.round(amount) || 0)));
