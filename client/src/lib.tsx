// Shared helpers + UI atoms for the game client.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ASSETS } from './assets';
import { COSMETIC_ART } from './cosmetics-assets';
import { preloadSprite, preloadSpriteCandidates, isSpriteDecoded, markSpriteDecoded, rememberSpriteDims, resolveSpriteDims } from './sprite-size';

// Silent client-error reporter for the admin debugger (no popup, deduped).
const reportedErrs = new Map<string, number>();
export function reportClientError(message: string, extra: any = {}) {
  try {
    const key = message + '|' + (extra.endpoint || '');
    if (Date.now() - (reportedErrs.get(key) || 0) < 60000) return;
    reportedErrs.set(key, Date.now());
    fetch('/api/debug/client-error', { method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' }, keepalive: true,
      body: JSON.stringify({ message: String(message).slice(0, 500),
        stack: String(extra.stack || '').slice(0, 6000),
        endpoint: extra.endpoint || '', method: extra.method || '',
        status: extra.status || 0, page: location.pathname + location.hash,
        context: extra.context || {} }) }).catch(() => {});
  } catch {}
}
if (typeof window !== 'undefined' && !(window as any).__dbgHooked) {
  (window as any).__dbgHooked = true;
  window.addEventListener('error', (e: any) =>
    reportClientError(e.message || 'שגיאת לקוח', { stack: e.error?.stack || `${e.filename}:${e.lineno}` }));
  window.addEventListener('unhandledrejection', (e: any) =>
    reportClientError(e.reason?.message || String(e.reason || 'unhandled rejection'),
      { stack: e.reason?.stack || '' }));
}

// One idempotency key per purchase intent: a double-click / retry of
// the same intent replays the server's first response instead of
// charging twice (audit items 7+8).
export const idempotencyKey = () =>
  (globalThis.crypto?.randomUUID?.()
    || `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`);

export async function api(path: string, opts: any = {}) {
  let r: Response;
  try {
    r = await fetch(path, {
      method: opts.method || (opts.body ? 'POST' : 'GET'),
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch (e: any) {
    if (!path.includes('/api/debug/'))
      reportClientError('כשל רשת: ' + (e.message || path),
        { endpoint: path, method: opts.method || 'GET', stack: e.stack });
    // Hebrew, actionable message — never a bare "שגיאה"/"Failed to fetch".
    const err: any = new Error('אין חיבור לשרת כרגע — נסה שוב בעוד רגע');
    err.code = 'NETWORK'; err.status = 0;
    throw err;
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err: any = new Error(data.error
      || `השרת החזיר שגיאה (${r.status}) — נסה שוב בעוד רגע`);
    err.code = data.code || ''; err.status = r.status; err.data = data;
    // 5xx already logged server-side with stack; client row adds page context.
    if (r.status >= 500 && !path.includes('/api/debug/'))
      reportClientError(err.message, { endpoint: path, status: r.status,
        method: opts.method || (opts.body ? 'POST' : 'GET') });
    throw err;
  }
  return data;
}

export const TYPE_HE: any = { normal:'רגיל',fire:'אש',water:'מים',electric:'חשמל',grass:'עשב',ice:'קרח',fighting:'לחימה',poison:'רעל',ground:'אדמה',flying:'מעופף',psychic:'על־חושי',bug:'חרק',rock:'סלע',ghost:'רוח',dragon:'דרקון',dark:'אופל',steel:'פלדה',fairy:'פיה' };
export const TYPE_COLOR: any = { normal:'#a8a77a',fire:'#ee8130',water:'#6390f0',electric:'#f7d02c',grass:'#7ac74c',ice:'#96d9d6',fighting:'#c22e28',poison:'#a33ea1',ground:'#e2bf65',flying:'#a98ff3',psychic:'#f95587',bug:'#a6b91a',rock:'#b6a136',ghost:'#735797',dragon:'#6f35fc',dark:'#705746',steel:'#b7b7ce',fairy:'#d685ad' };
export const STAT_HE: any = { hp:'HP', atk:'התקפה', def:'הגנה', spa:'התקפה מיוחדת', spd:'הגנה מיוחדת', spe:'מהירות' };
// Staff roles: admin (אדמין) / manager (מנהל ראשי) / moderator (מפקח).
export const ROLE_HE: any = { admin: 'אדמין', manager: 'מנהל ראשי', moderator: 'מפקח' };
export const roleOfUser = (u: any) => u?.role || (u?.isAdmin ? 'admin' : 'player');
export const isStaffUser = (u: any) => roleOfUser(u) !== 'player';
export const hasPanelUser = (u: any) => ['admin', 'manager'].includes(roleOfUser(u));
export const isAdminUser = (u: any) => roleOfUser(u) === 'admin';
export function RoleTag({ role, isAdmin }: any) {
  const r = role || (isAdmin ? 'admin' : 'player');
  if (!ROLE_HE[r]) return null;
  return <span className={`role-tag ${r}`}>{ROLE_HE[r]}</span>;
}
export const STAT_SHORT: any = { hp:'HP', atk:'ATK', def:'DEF', spa:'SP.ATK', spd:'SP.DEF', spe:'SPD' };
export const STATUS_HE: any = {
  poison:'מורעל', 'badly-poisoned':'מורעל קשות', burn:'נשרף', paralysis:'משותק', sleep:'ישן', freeze:'קפוא',
  confusion:'מבולבל', curse:'מקולל', 'leech-seed':'זרעי יניקה', trap:'לכוד', trapped:'לכוד',
  flinch:'נרתע', infatuation:'מאוהב', nightmare:'סיוט', perish:'שיר כיליון', 'perish-song':'שיר כיליון',
  taunt:'מושמץ', encore:'הדרן', disable:'מנוטרל', yawn:'מפהק', ingrain:'מושרש',
  embargo:'אמברגו', 'heal-block':'חסום ריפוי', torment:'מיוסר', silence:'מושתק',
};
// Server battle state may expose status under several names/shapes while it
// is being fixed in parallel: status / volatileStatus / confused / cursed…,
// as a string, an array, a boolean flag, or {type|name}. Normalize all of
// them into one deduped list of canonical keys for display.
const STATUS_ALIAS: any = {
  paralyzed:'paralysis', paralyze:'paralysis', burned:'burn', asleep:'sleep',
  sleeping:'sleep', poisoned:'poison', frozen:'freeze', confused:'confusion',
  cursed:'curse', leechseed:'leech-seed', 'leech_seed':'leech-seed',
};
const normStatus = (s: any) => {
  const k = String(s || '').trim().toLowerCase().replace(/\s+/g, '-');
  return STATUS_ALIAS[k] || k;
};
export function statusTagsOf(...sources: any[]): string[] {
  const out: string[] = [];
  const push = (s: any) => { const k = normStatus(s); if (k && !out.includes(k)) out.push(k); };
  const walk = (v: any) => {
    if (!v) return;
    if (typeof v === 'string') { v.split(/[,|/]/).forEach(push); return; }
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (typeof v === 'object') {
      for (const k of ['status', 'volatileStatus', 'volatile', 'ailment', 'condition']) walk(v[k]);
      for (const k of ['confused', 'confusion', 'cursed', 'curse', 'paralyzed', 'burned',
        'asleep', 'poisoned', 'frozen', 'trapped', 'flinch'])
        if (v[k] === true || Number(v[k]) > 0) push(k);
      if (!v.status && !v.volatileStatus && Object.keys(v).length <= 3) walk(v.type || v.name);
    }
  };
  sources.forEach(walk);
  return out;
}
export function StatusTags({ sources }: any) {
  const tags = statusTagsOf(...(Array.isArray(sources) ? sources : [sources]));
  if (!tags.length) return null;
  return <>{tags.map(t => (
    <span key={t} className={`status-tag st-${t}`}>{STATUS_HE[t] || t}</span>))}</>;
}
// A badge may be stored as the gym id or as its badge slug (boulder-badge);
// either form counts as owned, in every badge case in the game.
export const badgeOwned = (badges: any, ...ids: any[]) => {
  const norm = (s: any) => String(s || '').toLowerCase().replace(/-badge$/, '');
  const owned = new Set((badges || []).map(norm));
  return ids.some(id => id && owned.has(norm(id)));
};
// All sprite/artwork/icon images go through our own server proxy+cache
// (/sprites/*, /sprites-sd/*) — direct raw.githubusercontent / Showdown
// loads can hang for minutes in the browser.
export const proxifySpriteUrl = (u: string) => String(u || '')
  .replace('https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/', '/sprites/')
  .replace('https://cdn.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/', '/sprites/')
  .replace('https://play.pokemonshowdown.com/sprites/', '/sprites-sd/');
export const itemSprite = (slug: string) => `/sprites/items/${slug}.png`;
export const ITEM_SPRITE: any = Object.fromEntries(
  ['poke-ball','great-ball','ultra-ball','master-ball','potion','super-potion','hyper-potion','max-potion','revive','max-revive',
   'antidote','awakening','burn-heal','ice-heal','paralyze-heal','full-heal','rare-candy','fire-stone','water-stone','thunder-stone',
   'leaf-stone','moon-stone','sun-stone','shiny-stone','dusk-stone','dawn-stone','ice-stone','oran-berry','sitrus-berry','pecha-berry',
   'cheri-berry','rawst-berry','aspear-berry','leppa-berry','lum-berry','fresh-water','lemonade','moomoo-milk','honey','miracle-seed']
  .map(s => [s, itemSprite(s)]).concat([['berry', itemSprite('oran-berry')], ['berry-seed', itemSprite('oran-berry')],
   ['juice', itemSprite('lemonade')], ['egg', itemSprite('lucky-egg')], ['winter-cookie', itemSprite('casteliacone')]]));
export const itemIcon = (id: string) => ITEM_SPRITE[id] || '🎒';
// How a pokemon was obtained (origin column): ball item id, egg, starter,
// admin grant, or '' for legacy rows whose origin was never recorded.
export const ORIGIN_INFO: any = {
  'poke-ball': ['poke-ball', 'נלכד בפוקדור רגיל (Poké Ball)'],
  'great-ball': ['great-ball', 'נלכד ב־Great Ball'],
  'ultra-ball': ['ultra-ball', 'נלכד ב־Ultra Ball'],
  'master-ball': ['master-ball', 'נלכד ב־Master Ball'],
  egg: ['lucky-egg', 'בקע מביצה'],
  starter: ['premier-ball', 'פוקימון התחלתי'],
  admin: ['cherish-ball', 'הוענק על ידי המנהל'],
  // Restored from battle history: caught in a field battle, but which
  // ball was thrown was never recorded back then.
  wild: ['poke-ball', 'נתפס בקרב שדה — מקור משוחזר (משוער, סוג הכדור לא נשמר)'],
  evolution: ['lucky-egg', 'התקבל באבולוציה'],
  summon: ['premier-ball', 'זומן בבאנר זימון'],
};
// Admin-editable origin values (ball item ids + special sources).
export const ORIGIN_OPTIONS = [
  { value: 'poke-ball', label: '🔴 Poké Ball' },
  { value: 'great-ball', label: '🔵 Great Ball' },
  { value: 'ultra-ball', label: '🟡 Ultra Ball' },
  { value: 'master-ball', label: '🟣 Master Ball' },
  { value: 'egg', label: '🥚 ביצה' },
  { value: 'starter', label: '⭐ התחלתי' },
  { value: 'admin', label: '🎁 הענקת מנהל' },
  { value: 'wild', label: '🌿 קרב שדה (כדור לא ידוע)' },
  { value: 'summon', label: '🎟️ זימון (באנר)' },
  { value: 'evolution', label: '🧬 אבולוציה' },
  { value: '', label: '❔ לא נשמר' },
];
export function OriginBadge({ p, className = '' }: any) {
  const origin = String(p?.origin || '');
  const info = ORIGIN_INFO[origin]
    || (origin.endsWith('-ball') ? [origin, `נלכד ב־${capName(origin)}`] : null);
  // Legacy rows with no surviving evidence: almost all were caught in
  // field battles, so show a colorful Poke Ball — tooltip stays honest.
  const baseLabel = info ? info[1] : 'נתפס בטבע (המקור המדויק לא נשמר)';
  const estimated = !!p?.originEstimated || origin === 'wild' || !origin;
  const label = estimated && !/משוער/.test(baseLabel) ? `${baseLabel} (משוער)` : baseLabel;
  return (
    <span className={`origin-badge ${className}`} title={label} aria-label={label}>
      <img src={itemSprite(info ? info[0] : 'poke-ball')} alt="" loading="lazy"
        onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
    </span>
  );
}
export const capName = (s: string) => (s || '').split('-').map(w => w ? w[0].toUpperCase() + w.slice(1) : w).join(' ');
// A status move deals no direct damage: STAB / type-effectiveness tags
// must never be shown for it (tooltip, move card, PvP, move master…).
export const isStatusMove = (m: any) =>
  !m || m.cls === 'status' || m.damage_class === 'status' || !Number(m.power);
// Weather bonus display: one source of truth everywhere (home, field
// zones, battle chip). Prefer a per-zone server field when it exists,
// otherwise the global daily weather — never the zone's static affinity
// type, which is not the weather actually applied in battle.
export const weatherBonusPct = (w: any): number => {
  const pct = Number(w?.bonusPct ?? w?.bonusPercent ?? w?.pct);
  if (Number.isFinite(pct) && pct > 0) return Math.round(pct);
  const mult = Number(w?.bonusMultiplier ?? w?.multiplier ?? (Number(w?.bonus) > 1 ? w.bonus : NaN));
  if (Number.isFinite(mult) && mult > 1) return Math.round((mult - 1) * 100);
  return 20;
};
export const zoneWeather = (boot: any, zone: any) =>
  zone?.weatherInfo || zone?.weatherToday || zone?.todayWeather || zone?.dailyWeather
  || (zone?.weather && typeof zone.weather === 'object' ? zone.weather : null)
  || boot?.weather || null;
// Battle-log text cleanup (client-side, server strings stay untouched):
// real spaces around names/punctuation, Capitalized pretty names instead
// of raw slugs (thunder-shock -> Thunder Shock, pikachu -> Pikachu),
// stat/status keys in Hebrew, and משותק spelled correctly.
const LOG_STAT_HE: any = { hp: 'HP', atk: 'התקפה', def: 'הגנה', spa: 'התקפה מיוחדת', spd: 'הגנה מיוחדת', spe: 'מהירות' };
const LOG_KEEP_UPPER = new Set(['hp', 'pp', 'ev', 'xp', 'exp', 'iv', 'tm', 'pc', 'vip']);
export function cleanBattleLog(text: any, names: string[] = []): string {
  let s = String(text || '');
  // Known fighter names first: raw slug -> pretty display name.
  for (const n of [...new Set(names.filter(Boolean))]) {
    const pretty = /^[a-z][a-z0-9-]*$/i.test(n) ? capName(n.toLowerCase()) : n;
    s = s.replace(new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), pretty);
  }
  s = s
    .replace(/\bEV\s+(hp|atk|def|spa|spd|spe)\b/gi, (_m, k) => `EV ${LOG_STAT_HE[k.toLowerCase()]}`)
    .replace(/\bSilver\b/g, 'כסף')
    .replace(/\bparalysis\b/gi, 'שיתוק').replace(/\bparalyzed\b/gi, 'משותק')
    .replace(/(?<![א-ת])שותק(?![א-ת])/g, 'משותק').replace(/משתק(?![א-ת])/g, 'משותק')
    // Hyphenated slugs and lone lowercase Latin words -> Pretty Name.
    .replace(/[a-z][a-z0-9]*(?:-[a-z0-9]+)+/g, m => capName(m))
    .replace(/\b[a-z][a-z0-9']*\b/g, m => LOG_KEEP_UPPER.has(m) ? m.toUpperCase() : capName(m))
    // Hebrew prefix glued to a Latin name (לPikachu / בThunder) gets a maqaf;
    // a Latin name glued to Hebrew text gets a real space.
    .replace(/([א-ת])([A-Z])/g, '$1־$2')
    .replace(/([A-Za-z0-9])([א-ת])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.!?,;:…])/g, '$1')
    .replace(/([.!?])(?=[א-תA-Za-z])/g, '$1 ')
    .replace(/\s*—\s*/g, ' — ')
    .trim();
  return s;
}
export const parseTs = (ts: any) => { const n = Number(ts); return Number.isFinite(n) && n > 0 ? n : 0; };
export const fmtDate = (ts: any) => { const n = parseTs(ts); return n ? new Date(n).toLocaleDateString('he-IL') : '—'; };
export const fmtTime = (ts: any) => { const n = parseTs(ts); return n ? new Date(n).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }) : ''; };
export const fmtDateTime = (ts: any) => { const n = parseTs(ts); return n ? new Date(n).toLocaleString('he-IL') : '—'; };

// Species names stay in English everywhere (user preference); nicknames kept.
export const pname = (p: any) => p?.nickname || capName(p?.name || '');
export const speciesName = (s: any) => capName(s?.name || '');
export const sprite = (id: number, shiny = false) =>
  `/sprites/pokemon/${shiny ? 'shiny/' : ''}${id}.png`;
export const artwork = (id: number) =>
  `/sprites/pokemon/other/official-artwork/${id}.png`;
// Animated Showdown sprites everywhere a Pokemon is represented (chosen by
// the owner from the reference site's showdown/93.gif style): PokeAPI's
// other/showdown GIF set (front/back/shiny/female by numeric id, incl.
// Mega/Primal form ids) — front for the foe/cards/pokedex, back for the
// player's fighter. Fallback chain per Pokemon: PokeAPI showdown ->
// Showdown ani -> Gen V animated -> Gen V static -> official artwork ->
// PokeAPI sprite, so species missing from the set (some Gen IX DLC) still
// render. Only canonical species (1-1025) and Mega/Primal forms use it:
// admin custom species (10001+) keep their own artwork/sprite, never a
// stranger's sprite.
export const backSprite = (id: number, shiny = false) =>
  id >= 1 && id <= 1025
    ? `/sprites/pokemon/back/${shiny ? 'shiny/' : ''}${id}.png`
    : '';
// Showdown slugs drop every hyphen (mr-mime->mrmime, tapu-koko->tapukoko,
// walking-wake->walkingwake, chi-yu->chiyu, nidoran-f->nidoranf).
export const showdownSlug = (name: string) => String(name || '').trim().toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/['\u2019.\s-]/g, '');
export const showdownBackSlug = showdownSlug;
const SD = '/sprites-sd';
export const showdownAni = (name: string, opts: { back?: boolean; shiny?: boolean; female?: boolean } = {}) => {
  const slug = showdownSlug(name);
  if (!slug) return '';
  return `${SD}/ani${opts.back ? '-back' : ''}${opts.shiny ? '-shiny' : ''}/${slug}${opts.female ? '-f' : ''}.gif`;
};
export const showdownBackSprite = (name: string, shiny = false, female = false) =>
  showdownAni(name, { back: true, shiny, female });
// PokeAPI other/showdown GIFs by id: front {id}.gif, back back/{id}.gif,
// shiny shiny/ + back/shiny/, female female/ + back/female/ (+shiny/female).
const POKEAPI_SHOWDOWN = '/sprites/pokemon/other/showdown';
export const pokeapiShowdown = (id: number | string, opts: { back?: boolean; shiny?: boolean; female?: boolean } = {}) =>
  `${POKEAPI_SHOWDOWN}/${opts.back ? 'back/' : ''}${opts.shiny ? 'shiny/' : ''}${opts.female ? 'female/' : ''}${id}.gif`;
const isMegaPrimal = (p: any) => /-(mega|primal)(-|$)/.test(String(p?.name || ''));
export function pokemonSpriteCandidates(p: any, back = false): string[] {
  const id = Number(p?.formSpriteId) > 0 ? Number(p.formSpriteId)
    : Number(p?.speciesId ?? p?.species_id ?? p?.id) || 0;
  // Type-coloured form key from the server ("493-fire" Arceus plate wheel,
  // "773-fire" Silvally, "649-burn" Genesect, mega/primal numeric id):
  // it must win over the base species sprite everywhere.
  const key = String(p?.formSpriteKey || '');
  const canonical = id >= 1 && id <= 1025;
  const form = id > 1025 && (isMegaPrimal(p) || Number(p?.formSpriteId) > 0);
  const out: string[] = [];
  const push = (src: any) => { const u = src ? proxifySpriteUrl(String(src)) : ''; if (u && !out.includes(u)) out.push(u); };
  if (key) {
    const shiny = !!p.shiny;
    push(pokeapiShowdown(key, { back, shiny }));
    if (back) push(pokeapiShowdown(key, { shiny }));
  } else if (canonical || form) {
    const shiny = !!p.shiny;
    if (p.gender === 'female') push(pokeapiShowdown(id, { back, shiny, female: true }));
    push(pokeapiShowdown(id, { back, shiny }));
  }
  if ((canonical || form) && p?.name) {
    const slug = showdownSlug(p.name);
    const shiny = !!p.shiny;
    if (p.gender === 'female') push(showdownAni(p.name, { back, shiny, female: true }));
    push(showdownAni(p.name, { back, shiny }));
    push(`${SD}/gen5ani${back ? '-back' : ''}${shiny ? '-shiny' : ''}/${slug}.gif`);
    push(`${SD}/gen5${back ? '-back' : ''}${shiny ? '-shiny' : ''}/${slug}.png`);
    if (back && canonical) push(backSprite(id, shiny));
  }
  push(p?.artwork);
  if (key) push(`/sprites/pokemon/other/official-artwork/${key}.png`);
  if (canonical || form) push(artwork(id));
  push(p?.sprite);
  if (key) push(`/sprites/pokemon/${p?.shiny ? 'shiny/' : ''}${key}.png`);
  if (canonical || form) push(sprite(id, !!p?.shiny));
  return out;
}
export const playerBattleSpriteCandidates = (p: any) => pokemonSpriteCandidates(p, true);
export const playerBattleSprite = (p: any) => playerBattleSpriteCandidates(p)[0] || '';
export const battleSpriteFallback = (e: any, p: any) => {
  const img = e.currentTarget;
  const candidates = playerBattleSpriteCandidates(p);
  const next = candidates[candidates.indexOf(img.src) + 1];
  if (next) img.src = next;
};
// Warm the dimension cache for a Pokemon's sprite before it renders
// (e.g. the next chained battle), so it paints at final size at once.
export const preloadPokemonSprite = (p: any, back = false) =>
  preloadSpriteCandidates(pokemonSpriteCandidates(p, back));
// Warm a whole encounter pool in idle time, a few at a time, so chained
// field battles almost always swap to an already-decoded sprite.
const warmedPools = new Set<string>();
export function preloadEncounterPool(list: any[], poolKey = '') {
  if (!list?.length || typeof window === 'undefined') return;
  const key = poolKey || list.map((x: any) => x?.speciesId ?? x?.id).join(',');
  if (warmedPools.has(key)) return;
  warmedPools.add(key);
  const queue = [...list];
  const ric = (window as any).requestIdleCallback as any;
  const step = () => {
    // 4 per idle slice: fast enough to cover a zone pool during one
    // battle, gentle enough not to compete with the live sprites.
    queue.splice(0, 4).forEach((sp: any) => {
      preloadPokemonSprite({ speciesId: sp.speciesId ?? sp.id, name: sp.name, shiny: false });
    });
    if (queue.length) ric ? ric(step, { timeout: 1500 }) : setTimeout(step, 250);
  };
  ric ? ric(step, { timeout: 1500 }) : setTimeout(step, 250);
}

// Pokemon image with the animated-Showdown fallback chain. `back` renders
// the player's fighter from behind. Natural size is exposed as CSS vars so
// battle CSS can scale cropped sprites by one foreground factor.
//
// No size flash on battle transitions: dimensions come from a per-src
// cache (known before first paint for anything seen before), and a
// sprite whose real size is not known yet stays hidden until it loads
// — it never paints at a guessed 96px and then jumps to its real size.
export function PokeImg({ p, back = false, className = '', alt = '', loading, style, title, onClick }: any) {
  const candidates = React.useMemo(() => pokemonSpriteCandidates(p, back),
    [p?.speciesId, p?.species_id, p?.id, p?.name, p?.shiny, p?.gender, p?.artwork, p?.sprite, p?.formSpriteKey, p?.formSpriteId, back]);
  const chainKey = candidates.join('|');
  const [chain, setChain] = React.useState({ key: chainKey, index: 0 });
  const index = chain.key === chainKey ? chain.index : 0;
  const src = candidates[Math.min(index, Math.max(0, candidates.length - 1))] || '';
  const isBattle = String(className).includes('battle-sprite');
  // Battle crossfade: keep showing the previous fighter until the new
  // sprite is fully decoded, then swap. Chained battles move faster
  // than a cold sprite loads; swapping src immediately painted an
  // empty platform (the flash). No waiting animation needed.
  const [shown, setShown] = React.useState('');
  const [prev, setPrev] = React.useState('');
  React.useEffect(() => {
    if (!isBattle) { setShown(src); return; }
    if (!src || src === shown) return;
    if (isSpriteDecoded(src)) {
      setPrev(shown); setShown(src);
      const t = setTimeout(() => setPrev(''), 260);
      return () => clearTimeout(t);
    }
    let live = true;
    preloadSprite(src).then(dims => {
      if (!live) return;
      if (dims) { setPrev(shown); setShown(src); setTimeout(() => live && setPrev(''), 260); }
      else if (index < candidates.length - 1) setChain({ key: chainKey, index: index + 1 });
      else { setPrev(shown); setShown(src); }
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, isBattle]);
  const displaySrc = isBattle ? (shown || src) : src;
  const [loaded, setLoaded] = React.useState<{ src: string; w: number; h: number; failed?: boolean } | null>(null);
  const dims = resolveSpriteDims(displaySrc, loaded);
  const ready = !!dims || (loaded?.src === displaySrc && !!loaded.failed) || (isBattle && !!shown);
  const natural = dims || { w: 96, h: 96 };
  const measure = (img: any) => {
    if (!img?.naturalWidth) return;
    rememberSpriteDims(displaySrc, img.naturalWidth, img.naturalHeight);
    markSpriteDecoded(displaySrc);
    setLoaded(prevL => (prevL?.src === displaySrc && prevL.w === img.naturalWidth && prevL.h === img.naturalHeight
      ? prevL : { src: displaySrc, w: img.naturalWidth, h: img.naturalHeight }));
  };
  const imgEl = (
    <img key={displaySrc} className={`${className}${isBattle && prev ? ' sprite-crossfade-in' : ''}`} src={displaySrc} alt={alt} title={title} loading={loading} decoding="async" fetchPriority={isBattle ? 'high' : undefined} draggable={false} onClick={onClick}
      ref={(img: any) => { if (img?.complete) measure(img); }}
      style={{ ['--nat-w' as any]: natural.w, ['--nat-h' as any]: natural.h,
        ['--back-natural-w' as any]: natural.w, ['--back-natural-h' as any]: natural.h, ...style,
        ...(ready ? {} : { visibility: 'hidden' as const }) }}
      onLoad={(e: any) => measure(e.currentTarget)}
      onError={() => {
        if (displaySrc === src && index < candidates.length - 1) setChain({ key: chainKey, index: index + 1 });
        else setLoaded({ src: displaySrc, w: 96, h: 96, failed: true });
      }} />
  );
  if (!isBattle || !prev || prev === displaySrc) return imgEl;
  const prevDims = resolveSpriteDims(prev, null) || natural;
  return (<>
    <img className={`${className} sprite-crossfade-out`} src={prev} alt="" aria-hidden draggable={false}
      style={{ ['--nat-w' as any]: prevDims.w, ['--nat-h' as any]: prevDims.h,
        ['--back-natural-w' as any]: prevDims.w, ['--back-natural-h' as any]: prevDims.h, ...style }} />
    {imgEl}
  </>);
}
export function PlayerBattleSprite({ p, className = '', alt = '', loading }: any) {
  return <PokeImg p={p} back className={className} alt={alt} loading={loading} />;
}
export const moveHe = (m: string) => capName(m || '');
export const fmt = (n: number) => (n ?? 0).toLocaleString('he-IL');
// Decimal display without float artifacts (0.010000000000000009 -> "0.01"):
// round to at most `digits` fraction digits and trim trailing zeros, so
// integers stay clean ("60", not "60.000"). No grouping — safe for inputs.
export const fmtDecimal = (n: number, digits = 3) => {
  const v = Number(n);
  return Number.isFinite(v) ? String(Number(v.toFixed(digits))) : '0';
};
export const fmtPercent = (n: number, digits = 3) => `${fmtDecimal(n, digits)}%`;
// RTL-safe numeric display: signed values (+4, not 4+) and ranges (1–18, not
// 18–1) must render left-to-right inside Hebrew text. Wrap them in <Ltr>,
// or use <Signed>/<Range>; the .ltr-num class isolates bidi ordering.
export function Ltr({ children, className = '' }: any) {
  return <span dir="ltr" className={`ltr-num ${className}`}>{children}</span>;
}
export const fmtSigned = (n: number) => `${n > 0 ? '+' : ''}${fmt(n)}`;
export function Signed({ value, suffix = '' }: any) {
  return <Ltr>{fmtSigned(value)}{suffix}</Ltr>;
}
export const fmtRange = (from: number, to: number) => `${fmt(from)}–${fmt(to)}`;
export function Range({ from, to }: any) {
  return <Ltr>{fmtRange(from, to)}</Ltr>;
}
export const timeAgo = (ts: number) => {
  const n = parseTs(ts); if (!n) return '';
  const s = Math.max(0, Math.floor((Date.now() - n) / 1000));
  if (s < 60) return 'עכשיו';
  if (s < 3600) return `לפני ${Math.floor(s / 60)} דק׳`;
  if (s < 86400) return `לפני ${Math.floor(s / 3600)} שע׳`;
  return `לפני ${Math.floor(s / 86400)} ימים`;
};
export const moodOf = (p: any) => {
  if (p.hp <= 0) return { icon: '😵', label: 'מעולף' };
  if (p.hp / p.maxHp < 0.3) return { icon: '😣', label: 'פצוע' };
  if (p.happiness >= 200) return { icon: '😍', label: 'מאוהב בך' };
  if (p.happiness >= 140) return { icon: '😊', label: 'שמח' };
  if (p.happiness >= 80) return { icon: '🙂', label: 'רגוע' };
  return { icon: '😐', label: 'צריך תשומת לב' };
};
export const ivJudge = (v: number) =>
  v === 31 ? 'מושלם!' : v >= 26 ? 'מצוין' : v >= 20 ? 'טוב מאוד' : v >= 15 ? 'טוב' : v >= 8 ? 'סביר' : 'חלש';
export const GENDER_HE: any = { male: 'זכר', female: 'נקבה', genderless: 'חסר־מין' };
export const GENDER_SYMBOL: any = { male: '♂', female: '♀', genderless: '⚲' };
export function GenderBadge({ gender, withLabel = false }: any) {
  if (!gender || !GENDER_HE[gender]) return null;
  return <span className={`gender-badge g-${gender}`} title={`מין: ${GENDER_HE[gender]}`}
    aria-label={`מין: ${GENDER_HE[gender]}`}>
    <b aria-hidden>{GENDER_SYMBOL[gender]}</b>{withLabel ? ` ${GENDER_HE[gender]}` : ''}</span>;
}
export const evoText = (e: any, items?: any) => {
  const parts: string[] = [];
  if (e.level) parts.push(`רמה ${e.level}`);
  if (e.item) parts.push(items?.[e.item]?.he || e.item.replace(/-/g, ' '));
  if (e.happiness || e.method === 'happiness')
    parts.push(`חברות \u2066${Math.max(220, e.happiness || 0)}+\u2069`);
  if (e.time) parts.push(e.time === 'day' ? 'ביום' : 'בלילה');
  if (e.method === 'trade') parts.push('החלפה עם שחקן');
  if (e.moveType) parts.push(`יודע מהלך ${TYPE_HE[e.moveType] || e.moveType}`);
  if (e.location) parts.push(`במיקום ${String(e.location).replace(/-/g, ' ')}`);
  if (e.heldItem) parts.push(`מחזיק ${items?.[e.heldItem]?.he || e.heldItem.replace(/-/g, ' ')}`);
  if (e.knownMove) parts.push(`יודע ${capName(e.knownMove)}`);
  if (e.gender) parts.push(e.gender === 'female' ? 'נקבה בלבד' : 'זכר בלבד');
  if (e.rain) parts.push('בגשם');
  if (e.upsideDown) parts.push('בהיפוך');
  if (e.partyType) parts.push(`עם ${TYPE_HE[e.partyType] || e.partyType} בצוות`);
  if (e.beauty) parts.push(`יופי ${e.beauty}+`);
  if (!parts.length) parts.push(e.method === 'use-item' ? 'עם חפץ' : 'עליית רמה');
  return parts.join(' · ');
};

// Hand-drawn stroke icons (no emoji-as-UI). One consistent visual language.
const ICON_PATHS: any = {
  home: <><path d="M4 11 12 4l8 7" /><path d="M6 10v9h12v-9" /><path d="M10 19v-5h4v5" /></>,
  news: <><path d="M5 5h12v14H5z" /><path d="M17 9h2v8a2 2 0 0 1-2 2" /><path d="M8 9h6M8 13h6M8 17h4" /></>,
  book: <><path d="M5 4h13a1 1 0 0 1 1 1v15H6a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1Z" /><path d="M4 18a2 2 0 0 1 2-2h13" /><path d="M9 8h6" /></>,
  town: <><path d="M4 20h16M6 20V10M10 20V10M14 20V10M18 20V10" /><path d="M3 10 12 4l9 6Z" /></>,
  snow: <><path d="M12 3v18M5 7l14 10M19 7 5 17" /><path d="M12 3l-2 2m2-2 2 2M12 21l-2-2m2 2 2-2" /></>,
  gift: <><rect x="4" y="10" width="16" height="4" /><path d="M6 14v6h12v-6M12 10v10" /><path d="M12 10a3 3 0 1 1 3-3c0 2-3 3-3 3Zm0 0a3 3 0 1 0-3-3c0 2 3 3 3 3Z" /></>,
  cookie: <><circle cx="12" cy="12" r="8.5" /><circle cx="9" cy="10" r="1" fill="currentColor" stroke="none" /><circle cx="14.5" cy="9" r="1" fill="currentColor" stroke="none" /><circle cx="13" cy="15" r="1" fill="currentColor" stroke="none" /><circle cx="8.5" cy="14.5" r=".8" fill="currentColor" stroke="none" /></>,
  sword: <><path d="M5 19 16.5 7.5M14 4l6 6-3.5 1L15 7.5 14 4Z" /><path d="m13 11 3 3M4 16l4 4M6.5 14.5 9.5 17.5" /></>,
  badge: <><circle cx="12" cy="10" r="6" /><path d="m8.5 15-2 6 5.5-3 5.5 3-2-6" /><path d="m12 6.5 1.2 2.4 2.6.4-1.9 1.8.5 2.6L12 12.4l-2.4 1.3.5-2.6-1.9-1.8 2.6-.4Z" fill="currentColor" stroke="none" /></>,
  trainer: <><circle cx="12" cy="6" r="3.2" /><path d="M5 20c1.2-3.6 3.8-5.4 7-5.4s5.8 1.8 7 5.4" /><path d="M9.5 11.5 12 14l2.5-2.5" /></>,
  team: <><circle cx="9" cy="8.5" r="3.2" /><path d="M3.5 19.5c.8-3.2 2.8-4.8 5.5-4.8s4.7 1.6 5.5 4.8" /><circle cx="17" cy="9.5" r="2.6" /><path d="M16.5 14.8c2.2.2 3.6 1.7 4.2 4.2" /></>,
  bag: <><path d="M6 8a6 6 0 0 1 12 0l1 11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2Z" /><path d="M9 10a3 3 0 0 1 6 0" /><rect x="9" y="14" width="6" height="4" rx="1" /></>,
  cart: <><path d="M3 4h2.5l2.2 11h10.5l2-8H7" /><circle cx="9.5" cy="19.5" r="1.4" /><circle cx="17" cy="19.5" r="1.4" /></>,
  star: <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9Z" />,
  center: <><path d="M5 20V9l7-5 7 5v11" /><path d="M12 10v6M9 13h6" /><path d="M4 20h16" /></>,
  cap: <><path d="m12 5 10 4.5L12 14 2 9.5Z" /><path d="M6.5 11.5V16c0 1.7 2.5 3 5.5 3s5.5-1.3 5.5-3v-4.5" /><path d="M22 9.5V15" /></>,
  calc: <><rect x="6" y="3.5" width="12" height="17" rx="2" /><path d="M9 7.5h6" /><path d="M9 12h.01M12 12h.01M15 12h.01M9 15.5h.01M12 15.5h.01M15 15.5h.01" strokeWidth={2.6} /></>,
  hammer: <><path d="m13.5 5.5 5 5L21 8l-5-5Z" /><path d="m11 8 5 5-7.5 7.5a2.1 2.1 0 0 1-3-3Z" /></>,
  sprout: <><path d="M12 21v-8" /><path d="M12 13c0-3.5-2.5-5.5-7-5.5 0 4.5 2 7 7 5.5Z" /><path d="M12 11c0-3.5 2.5-5.5 7-5.5 0 4.5-2 7-7 5.5Z" /></>,
  trophy: <><path d="M7 4h10v5a5 5 0 0 1-10 0Z" /><path d="M7 5H4a3.5 3.5 0 0 0 3.6 3.5M17 5h3a3.5 3.5 0 0 1-3.6 3.5" /><path d="M12 14v3M8.5 20h7M10 17h4l.7 3H9.3Z" /></>,
  vs: <><path d="m4 5 5 14 4-9" /><path d="M13.5 14.5c1-3 3-5.5 6.5-6-1 3.5-3 6-6.5 6Z" /><path d="M13 19c2.5.8 5.5-.5 7-3" /></>,
  swap: <><path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5" /></>,
  store: <><path d="M4.5 9 6 4h12l1.5 5a3.2 3.2 0 0 1-6.4 0 3.2 3.2 0 0 1-6.4 0 3.2 3.2 0 0 1-2.2-1Z" /><path d="M5.5 12.5V20h13v-7.5" /><path d="M9.5 20v-4.5h5V20" /></>,
  mail: <><rect x="3.5" y="6" width="17" height="12" rx="2" /><path d="m4 7 8 6 8-6" /></>,
  chat: <><path d="M4 5h16v11H9l-5 4Z" /><path d="M8 9.5h8M8 12.5h5" /></>,
  shield: <><path d="M12 3.5 5 6v6c0 4.5 3 7.3 7 8.5 4-1.2 7-4 7-8.5V6Z" /><path d="m9 11.5 2.2 2.2L15.5 9.5" /></>,
  profile: <><circle cx="12" cy="8" r="3.6" /><path d="M4.5 20c1.4-3.8 4.1-5.7 7.5-5.7s6.1 1.9 7.5 5.7" /></>,
  bell: <><path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15Z" /><path d="M10 21a2.2 2.2 0 0 0 4 0" /></>,
  gear: <><circle cx="12" cy="12" r="3.2" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2" /></>,
  grass: <><path d="M5 20c0-6 1-11 5-15-.5 5-.5 10 1 15" /><path d="M12 20c0-7 2-12 7-16-.8 6-2 11-4 16" /><path d="M3 20h18" /></>,
  heart: <path d="M12 20.5S4 15.5 4 9.8A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.8c0 5.7-8 10.7-8 10.7Z" />,
  sparkle: <path d="M12 3l1.8 5.7L19.5 10l-5.7 1.8L12 17.5l-1.8-5.7L4.5 10l5.7-1.3Z" fill="currentColor" stroke="none" />,
  lock: <><rect x="5.5" y="11" width="13" height="9" rx="2" /><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" /><circle cx="12" cy="15.5" r="1.3" fill="currentColor" stroke="none" /></>,
  check: <path d="m4.5 12.5 5 5L19.5 7" />,
  alert: <><path d="M12 4 2.8 20h18.4Z" /><path d="M12 10v4.5M12 17.4h.01" strokeWidth={2.4} /></>,
  info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 7.6h.01" strokeWidth={2.4} /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>,
  target: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" /></>,
  flame: <path d="M12 3.5c1 3.5 5 5.3 5 9.5a5 5 0 0 1-10 0c0-2 1-3.4 2-4.8.3 1.2 1 2 2 2.4C10.6 8 11 5.5 12 3.5Z" />,
  bolt: <path d="M13 2.5 5 13.5h5L9.5 21.5 19 10h-5.5Z" />,
  paw: <><circle cx="6" cy="9" r="1.9" /><circle cx="10" cy="5.8" r="2" /><circle cx="14.5" cy="5.8" r="2" /><circle cx="18.2" cy="9.2" r="1.9" /><path d="M12.2 11.5c3 0 5.3 2.2 5.3 4.7 0 1.9-1.5 3-3.4 2.6-1.2-.3-2.6-.3-3.8 0C8.4 19.2 6.9 18.1 6.9 16.2c0-2.5 2.3-4.7 5.3-4.7Z" /></>,
  moon: <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8" /></>,
  compass: <><circle cx="12" cy="12" r="8.5" /><path d="m15.5 8.5-2 5-5 2 2-5Z" /></>,
  list: <><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" strokeWidth={2.8} /></>,
  crown: <><path d="m4 17-1.2-8.5L8 12l4-6.5L16 12l5.2-3.5L20 17Z" /><path d="M5 20.5h14" /></>,
  egg: <path d="M12 3.5c3.2 0 6.5 6 6.5 10.5a6.5 6.5 0 0 1-13 0C5.5 9.5 8.8 3.5 12 3.5Z" />,
  drop: <path d="M12 3.5c2.8 3.6 6 7.2 6 10.6a6 6 0 1 1-12 0C6 10.7 9.2 7.1 12 3.5Z" />,
  wave: <><path d="M2.5 9c2.5-2.5 5-2.5 7.5 0s5 2.5 7.5 0 3-2 4-1" /><path d="M2.5 15c2.5-2.5 5-2.5 7.5 0s5 2.5 7.5 0 3-2 4-1" /></>,
  music: <><path d="M9 18V5.5L20 3v12.5" /><circle cx="6.5" cy="18" r="2.8" /><circle cx="17.5" cy="15.5" r="2.8" /></>,
  mute: <><path d="M9 18V5.5L20 3v12.5" /><circle cx="6.5" cy="18" r="2.8" /><circle cx="17.5" cy="15.5" r="2.8" /><path d="m3.5 3.5 17 17" /></>,
  edit: <><path d="M4 20h4.5L20 8.5a2.4 2.4 0 0 0-3.4-3.4L5 16.5Z" /><path d="m14.5 7 2.5 2.5" /></>,
  grid: <><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></>,
};
export function Icon({ name, size = 20, className = '' }: any) {
  return (
    <svg className={`svg-icon ${className}`} width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ICON_PATHS[name] || ICON_PATHS.sparkle}
    </svg>
  );
}
// Real item sprites for currencies instead of emoji coins.
export function CurrencyIcon({ kind, size = 20 }: any) {
  const slug = kind === 'gold' ? 'star-piece' : kind === 'candy' ? 'rare-candy' : 'nugget';
  return <img className="currency-sprite" src={itemSprite(slug)} alt="" width={size} height={size} loading="lazy"
    onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />;
}


// Real theme artwork per section: item sprites, Pokemon artwork, trainers.
export const THEME_ICON: any = {
  home: [artwork(133), '#ffb020'], profile: ['/sprites-sd/trainers/red.png', '#f26430'],
  news: [itemSprite('town-map'), '#2f7fe0'], wiki: [artwork(151), '#ff6eb4'],
  pokedex: [artwork(151), '#d63a2a'], collections: [artwork(493), '#e6a700'], town: [itemSprite('lucky-egg'), '#e2bf65'],
  winter: [artwork(225), '#57b6ff'], battle: [itemSprite('poke-ball'), '#3ddc84'],
  gyms: [artwork(95), '#b08968'], trainers: ['/sprites-sd/trainers/blue.png', '#7b5ea7'],
  team: [artwork(25), '#f7d02c'], bag: [itemSprite('great-ball'), '#2f7fe0'],
  shop: [itemSprite('ultra-ball'), '#f26430'], premium: [itemSprite('star-piece'), '#ffb020'],
  center: [artwork(113), '#ff6eb4'], movemaster: [itemSprite('tm-normal'), '#96d9d6'],
  powercalc: [itemSprite('exp-share'), '#57b6ff'], evtraining: [itemSprite('macho-brace'), '#e64980'], workshop: [itemSprite('hard-stone'), '#e2bf65'],
  farm: [itemSprite('oran-berry'), '#7ac74c'], leaderboard: [itemSprite('gold-bottle-cap'), '#ffb020'],
  pvp: [artwork(448), '#e64980'], trade: [itemSprite('kings-rock'), '#b06ee8'],
  market: [itemSprite('nugget'), '#f7d02c'], messages: [artwork(279), '#4da3ff'],
  forum: [artwork(39), '#ff9ec7'], guilds: [artwork(681), '#e6a700'], admin: [itemSprite('master-ball'), '#7b2ff7'],
  notifications: [artwork(358), '#ffb020'], credits: [artwork(235), '#7ac74c'],
  chat: [artwork(39), '#ff9ec7'], settings: [itemSprite('metal-coat'), '#54709e'],
  regions: [artwork(279), '#4da3ff'], services: [itemSprite('exp-share'), '#e6a700'],
  summoning: [itemSprite('master-ball'), '#ffb020'],
  store: [itemSprite('star-piece'), '#ffb020'],
};
export function ThemeIcon({ name, size = 34, className = '' }: any) {
  const [src, color] = THEME_ICON[name] || THEME_ICON.home;
  return (
    <span className={`theme-icon ${className}`} style={{ width: size, height: size, ['--theme' as any]: color }}>
      <img src={src} alt="" loading="lazy" onError={(e: any) => { e.currentTarget.style.display='none'; }} />
    </span>
  );
}
// Designed page header banner: theme artwork + title + subtitle on a panel,
// so headings never dissolve into the sky background.
export function PageHead({ theme = 'home', title, sub, action, children }: any) {
  const [, color] = THEME_ICON[theme] || THEME_ICON.home;
  return (
    <div className="page-head" style={{ ['--theme' as any]: color }}>
      <ThemeIcon name={theme} size={58} className="page-head-icon" />
      <div className="page-head-text">
        <h2>{title}</h2>
        {sub && <p>{sub}</p>}
        {children}
      </div>
      {action && <div className="page-head-action">{action}</div>}
      <span className="page-head-deco" aria-hidden><ThemeIcon name={theme} size={168} /></span>
    </div>
  );
}

// Redesign round 3 hero banner: navy/glass stage, gold kicker, real artwork
// disc + ghost art, glass chips — the guide/town language for every page.
export function PageHero({ theme = 'home', color, kicker, title, sub, art, side, children, action }: any) {
  const [themeArt, themeColor] = THEME_ICON[theme] || THEME_ICON.home;
  const c = color || themeColor;
  const img = art || themeArt;
  return (
    <section className="guide-hero r3-hero" style={{ ['--tab' as any]: c }}>
      <span className="guide-hero-ghost" aria-hidden>
        <img src={img} alt="" loading="lazy" onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
      </span>
      <span className="guide-hero-sparkles" aria-hidden><i /><i /><i /><i /><i /></span>
      <span className="guide-hero-art r3-hero-art">
        <img src={img} alt="" loading="lazy" onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
      </span>
      <div className="guide-hero-text r3-hero-text">
        {kicker && <span className="r3-kicker">{kicker}</span>}
        <h3>{title}</h3>
        {sub && <p className="guide-hero-note">{sub}</p>}
        {children && <div className="r3-hero-chips">{children}</div>}
      </div>
      {side && <div className="r3-hero-side">{side}</div>}
      {action && <div className="r3-hero-action">{action}</div>}
    </section>
  );
}
// Glass chip for hero banners (real sprite/icon + label).
export function HeroChip({ icon, img, hot, children }: any) {
  return (
    <span className={`r3-chip ${hot ? 'hot' : ''}`}>
      {img ? <img src={img} alt="" loading="lazy" onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
        : icon ? <Icon name={icon} size={15} /> : null}
      {children}
    </span>
  );
}

export function TypeBadges({ types }: any) {
  return <span className="types">{(types || []).map((t: string) =>
    <span key={t} className="type" style={{ background: TYPE_COLOR[t] || '#888' }}>{TYPE_HE[t] || t}</span>)}</span>;
}
export function HpBar({ hp, max, big }: any) {
  const safeMax = Math.max(1, Math.round(max || 1));
  const safeHp = Math.max(0, Math.min(safeMax, Math.round(hp || 0)));
  const pct = Math.max(0, Math.min(100, (safeHp / safeMax) * 100));
  return (
    <div className={`hpbar ${big ? 'big' : ''}`}>
      <div className="hpbar-fill" style={{ width: pct + '%', background: pct > 50 ? 'linear-gradient(90deg,#2fbf71,#3ddc84)' : pct > 20 ? 'linear-gradient(90deg,#e6a700,#ffb020)' : 'linear-gradient(90deg,#d63a2a,#ff4757)' }} />
      <span dir="ltr" className="ltr-num">{safeHp} / {safeMax} HP</span>
    </div>
  );
}
export function ExpBar({ p, hideMaxTag }: any) {
  // Displayed EXP is capped at the level maximum — never above it. At the
  // cap (or level 100) the bar is full and labelled MAX (unless hidden).
  const next = Math.max(1, Number(p?.xpNext) || 1);
  const raw = Math.max(0, Number(p?.xp) || 0);
  const cur = Math.min(raw, next);
  const isMax = (p?.level ?? 0) >= 100 || raw >= next;
  const prev = Math.pow(p?.level || 1, 2) * 10;
  const pct = isMax ? 100
    : Math.max(0, Math.min(100, ((cur - prev) / Math.max(1, next - prev)) * 100));
  return (<>
    <div className={`expbar ${isMax ? 'max' : ''}`}
      title={isMax ? `EXP ${fmt(cur)} · MAX` : `EXP ${fmt(cur)}/${fmt(next)}`}
      aria-label={isMax ? 'EXP מקסימלי' : `EXP ${cur} מתוך ${next}`}>
      <i style={{ width: pct + '%' }} /></div>
    {isMax && !hideMaxTag && <span className="exp-max-tag">MAX</span>}
  </>);
}
// Themed search box + dropdown (no generic white browser controls).
export function SearchBox({ value, onChange, placeholder, className = '' }: any) {
  return (
    <label className={`search-box ${className}`}>
      <Icon name="search" size={18} />
      <input value={value} placeholder={placeholder} dir="auto" lang="he"
        onChange={e => onChange(e.target.value)} />
      {value && <button type="button" className="search-box-clear" aria-label="נקה חיפוש"
        onClick={() => onChange('')}>✕</button>}
    </label>
  );
}
export function FancySelect({ value, onChange, options, label, icon = 'sparkle', className = '' }: any) {
  const [open, setOpen] = React.useState(false);
  const [pos, setPos] = React.useState<any>(null);
  const ref = React.useRef<any>(null);
  const btnRef = React.useRef<any>(null);
  const menuRef = React.useRef<any>(null);
  // The menu is portalled to <body> with fixed positioning: ancestors like
  // the pokedex filter panel (.card backdrop-filter + fadeUp animation)
  // create a stacking context that trapped the absolutely-positioned menu
  // behind the species cards below it, whatever its z-index was.
  const place = React.useCallback(() => {
    const btn = btnRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) { setOpen(false); return; }
    const width = Math.min(Math.max(r.width, 210), window.innerWidth - 16);
    const rtl = getComputedStyle(btn).direction === 'rtl';
    const left = Math.max(8, Math.min(rtl ? r.right - width : r.left,
      window.innerWidth - width - 8));
    const below = window.innerHeight - r.bottom - 16;
    const above = r.top - 16;
    const up = below < 240 && above > below;
    setPos({
      left, width,
      maxHeight: Math.max(120, Math.min(320, up ? above : below)),
      ...(up ? { bottom: window.innerHeight - r.top + 8 } : { top: r.bottom + 8 }),
    });
  }, []);
  React.useEffect(() => {
    if (!open) return;
    place();
    const close = (e: any) => {
      if (ref.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const esc = (e: any) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);
  const current = options.find((o: any) => String(o.value) === String(value)) || options[0];
  return (
    <span className={`fancy-select ${open ? 'open' : ''} ${className}`} ref={ref}>
      <button type="button" ref={btnRef} className="fancy-select-btn" aria-haspopup="listbox" aria-expanded={open}
        aria-label={label || current?.label} onClick={() => setOpen(!open)}>
        <span className="fancy-select-ico"><Icon name={icon} size={15} /></span>
        {label && <small>{label}</small>}
        <b>{current?.label}</b>
        <span className="fancy-select-chev" aria-hidden>▾</span>
      </button>
      {open && pos && createPortal(
        <span className="fancy-select-menu" role="listbox" ref={menuRef}
          style={{ left: pos.left, width: pos.width, maxHeight: pos.maxHeight,
            ...(pos.top != null ? { top: pos.top } : { bottom: pos.bottom }) }}>
          {options.map((o: any) => (
            <button key={String(o.value)} type="button" role="option"
              aria-selected={String(o.value) === String(value)}
              className={String(o.value) === String(value) ? 'active' : ''}
              style={o.color ? { ['--opt' as any]: o.color } : undefined}
              onClick={() => { onChange(o.value); setOpen(false); }}>
              {o.color && <i className="fancy-select-dot" aria-hidden />}
              {o.label}
              {String(o.value) === String(value) && <Icon name="check" size={14} />}
            </button>
          ))}
        </span>, document.body)}
    </span>
  );
}
// Dark full-width dropdown for admin editors (portal menu, searchable
// when long) — replaces native selects whose white option list clashed
// with the navy editor and broke RTL layout.
export function EditorSelect({ value, onChange, options, placeholder = 'בחר…', disabled }: any) {
  const [open, setOpen] = React.useState(false);
  const [pos, setPos] = React.useState<any>(null);
  const [q, setQ] = React.useState('');
  const ref = React.useRef<any>(null);
  const btnRef = React.useRef<any>(null);
  const menuRef = React.useRef<any>(null);
  const place = React.useCallback(() => {
    const btn = btnRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) { setOpen(false); return; }
    const width = Math.min(Math.max(r.width, 220), window.innerWidth - 16);
    const rtl = getComputedStyle(btn).direction === 'rtl';
    const left = Math.max(8, Math.min(rtl ? r.right - width : r.left, window.innerWidth - width - 8));
    const below = window.innerHeight - r.bottom - 16;
    const above = r.top - 16;
    const up = below < 260 && above > below;
    setPos({ left, width, maxHeight: Math.max(140, Math.min(340, up ? above : below)),
      ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }) });
  }, []);
  React.useEffect(() => {
    if (!open) return;
    place();
    const close = (e: any) => {
      if (ref.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const esc = (e: any) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);
  const current = options.find((o: any) => String(o.value) === String(value ?? ''));
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? options.filter((o: any) => String(o.label).toLowerCase().includes(needle))
    : options;
  return (
    <span className={`editor-select ${open ? 'open' : ''}`} ref={ref}>
      <button type="button" ref={btnRef} className="editor-select-btn" disabled={disabled}
        aria-haspopup="listbox" aria-expanded={open}
        onClick={() => { setQ(''); setOpen(!open); }}>
        {current?.img && <img className="editor-select-thumb" src={current.img} alt="" />}
        <span className={current ? '' : 'editor-select-placeholder'}>
          {current?.label || placeholder}</span>
        <span className="editor-select-chev" aria-hidden>▾</span>
      </button>
      {open && pos && createPortal(
        <span className="editor-select-menu" role="listbox" ref={menuRef}
          style={{ left: pos.left, width: pos.width, maxHeight: pos.maxHeight,
            ...(pos.top != null ? { top: pos.top } : { bottom: pos.bottom }) }}>
          {options.length > 8 && (
            <input className="editor-select-search" autoFocus value={q}
              placeholder="חיפוש…" onChange={e => setQ(e.target.value)} />
          )}
          <span className="editor-select-options">
            {shown.map((o: any) => (
              <button key={String(o.value)} type="button" role="option"
                aria-selected={String(o.value) === String(value ?? '')}
                className={String(o.value) === String(value ?? '') ? 'active' : ''}
                onClick={() => { onChange(o.value); setOpen(false); }}>
                {o.img && <img className="editor-select-thumb" src={o.img} alt="" loading="lazy" />}
                <span>{o.label}</span>
                {String(o.value) === String(value ?? '') && <Icon name="check" size={14} />}
              </button>
            ))}
            {!shown.length && <span className="editor-select-empty">אין תוצאות</span>}
          </span>
        </span>, document.body)}
    </span>
  );
}
export function GradeBadge({ grade, pct }: any) {
  return <span className={`grade g-${grade}`}>{grade}{pct != null ? <> · <Ltr>{pct}%</Ltr></> : ''}</span>;
}
// Legendary/mythical frame tier for cards: gold crown for legendary,
// purple for mythical. Based on the real species flags from the server.
export const legendTier = (p: any): 'legendary' | 'mythical' | '' =>
  p?.mythical ? 'mythical' : p?.legendary ? 'legendary' : '';
export function LegendCrown({ p, className = '' }: any) {
  const tier = legendTier(p);
  if (!tier) return null;
  return (
    <span className={`legend-crown tier-${tier} ${className}`}
      title={tier === 'mythical' ? 'מיתולוגי' : 'אגדי'}
      aria-label={tier === 'mythical' ? 'מיתולוגי' : 'אגדי'}>
      <Icon name={tier === 'mythical' ? 'sparkle' : 'crown'} size={15} />
    </span>
  );
}
export function LegendTag({ p }: any) {
  const tier = legendTier(p);
  if (!tier) return null;
  return (
    <span className={`legend-tag tier-${tier}`}>
      <Icon name={tier === 'mythical' ? 'sparkle' : 'crown'} size={12} />
      {tier === 'mythical' ? 'מיתולוגי' : 'אגדי'}
    </span>
  );
}
// Rarity chip (נפוץ / נדיר / נדיר מאוד / כמעט אגדי / אגדי / מיוחד),
// coloured per tier via the existing .rarity-tag classes.
export const RARITY_HE: any = {
  common: 'נפוץ', uncommon: 'נדיר', rare: 'נדיר מאוד',
  veryRare: 'כמעט אגדי', legendary: 'אגדי', special: 'מיוחד',
};
export function RarityTag({ p, hideLegend = false }: any) {
  const key = p?.rarity || (p?.mythical ? 'special' : p?.legendary ? 'legendary' : '');
  if (!key) return null;
  // Cards/detail already carry a legend tag — don't duplicate it there.
  if (hideLegend && (key === 'legendary' || key === 'special')) return null;
  return <span className={`rarity-tag rarity-${key}`} title={`נדירות: ${p.rarityHe || RARITY_HE[key]}`}>{p.rarityHe || RARITY_HE[key]}</span>;
}

// Rich hover preview for owned Pokemon cards. Desktop: hover/focus after a
// short delay. Touch: long-press opens it (normal tap/click is unchanged).
export function usePokemonHover(p: any, disabled = false) {
  const [pos, setPos] = useState<any>(null);
  const timer = useRef<any>(null);
  const suppressClick = useRef(false);
  const hide = () => { clearTimeout(timer.current); setPos(null); };
  useEffect(() => {
    if (!pos) return;
    const close = () => hide();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); window.removeEventListener('keydown', key); };
  }, [!!pos]);
  if (disabled || !p?.stats || !p?.ivs) return { hoverProps: {}, hoverCard: null };
  const show = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const W = 296, H = Math.min(560, window.innerHeight - 16);
    if (window.innerWidth < 640) {
      setPos({ left: Math.max(8, (window.innerWidth - W) / 2), top: Math.max(8, window.innerHeight - H - 84), width: W, maxHeight: H, sheet: true });
      return;
    }
    const left = r.left >= W + 18 ? r.left - W - 12 : Math.min(window.innerWidth - W - 8, r.right + 12);
    const top = Math.max(8, Math.min(r.top - 36, window.innerHeight - H - 8));
    setPos({ left, top, width: W, maxHeight: H });
  };
  const hoverProps = {
    onMouseEnter: (e: any) => { if (window.matchMedia('(hover:hover)').matches) { clearTimeout(timer.current); const el = e.currentTarget; timer.current = setTimeout(() => show(el), 260); } },
    onMouseLeave: hide,
    onFocus: (e: any) => show(e.currentTarget),
    onBlur: hide,
    onTouchStart: (e: any) => { const el = e.currentTarget; clearTimeout(timer.current); timer.current = setTimeout(() => { suppressClick.current = true; show(el); }, 480); },
    onTouchEnd: () => clearTimeout(timer.current),
    onTouchMove: () => clearTimeout(timer.current),
    onClickCapture: (e: any) => { if (suppressClick.current) { suppressClick.current = false; e.preventDefault(); e.stopPropagation(); } else hide(); },
  };
  const keys = Object.keys(STAT_HE);
  const power = keys.reduce((a, k) => a + Number(p.stats?.[k] || 0), 0);
  const ivTotal = keys.reduce((a, k) => a + Number(p.ivs?.[k] || 0), 0);
  const evTotal = p.evTotal ?? keys.reduce((a, k) => a + Number(p.evs?.[k] || 0), 0);
  const bar = (v: number, max: number, color: string) => (
    <span className="phc-bar"><i style={{ width: Math.min(100, max ? v / max * 100 : 0) + '%', background: color }} /></span>);
  const hoverCard = pos ? createPortal(
    <div className={`poke-hover-card ${pos.sheet ? 'sheet' : ''}`} role="tooltip" dir="rtl"
      style={{ left: pos.left, top: pos.top, width: pos.width, maxHeight: pos.maxHeight, ['--type' as any]: TYPE_COLOR[(p.types || [])[0]] || '#2f7fe0' }}>
      <div className="phc-head">
        <PokeImg p={p} alt="" />
        <div className="phc-title">
          <b>{pname(p)}{p.shiny ? ' ✦' : ''}</b>
          <small className="phc-nature"><span>רמה {p.level} · <bdi dir="ltr">{p.natureEn || p.natureHe || ''}</bdi></span>
            {p.natureUp ? <span className="phc-nature-chips"><span className="stat-up">▲ +{STAT_HE[p.natureUp]}</span><span className="stat-down">▼ −{STAT_HE[p.natureDown]}</span></span> : <span>ניטרלי</span>}</small>
          <span className="row wrap tight"><TypeBadges types={p.types} /><GradeBadge grade={p.ivGrade} pct={p.ivPercent} /></span>
        </div>
        <div className="phc-power"><b dir="ltr">{fmt(power)}</b><small>עוצמה</small></div>
      </div>
      <div className="phc-hp"><span>HP</span><HpBar hp={p.hp} max={p.maxHp} /><b dir="ltr">{p.hp}/{p.maxHp}</b></div>
      <div className="phc-stats">
        {keys.map(k => <span key={k} className={k === p.natureUp ? 'up' : k === p.natureDown ? 'down' : ''}>
          <small>{STAT_HE[k]}{k === p.natureUp ? ' ▲' : k === p.natureDown ? ' ▼' : ''}</small><b dir="ltr">{p.stats[k] ?? '—'}</b></span>)}
      </div>
      <div className="phc-sec"><div className="phc-sec-head"><b>IV</b><span dir="ltr">{ivTotal}/186 · {p.ivPercent}%</span></div>
        {keys.map(k => <div key={k} className="phc-row"><span>{STAT_HE[k]}</span>{bar(p.ivs[k] || 0, 31, (p.ivs[k] || 0) >= 26 ? '#3ddc84' : (p.ivs[k] || 0) >= 15 ? '#ffb020' : '#f26430')}<b dir="ltr">{p.ivs[k] || 0}</b></div>)}
      </div>
      <div className="phc-sec"><div className="phc-sec-head"><b>EV</b><span dir="ltr">{evTotal}/510</span></div>
        {keys.map(k => <div key={k} className="phc-row"><span>{STAT_HE[k]}</span>{bar(p.evs?.[k] || 0, 252, '#57b6ff')}<b dir="ltr">{p.evs?.[k] || 0}</b></div>)}
      </div>
    </div>, document.body) : null;
  return { hoverProps, hoverCard };
}

export function PokeCard({ p, onClick, children, selected, dim, noHover }: any) {
  const mainType = (p.types || [])[0];
  const secondType = (p.types || [])[1];
  const c = TYPE_COLOR[mainType] || '#4da3ff';
  const c2 = TYPE_COLOR[secondType] || c;
  const tier = legendTier(p);
  const { hoverProps, hoverCard } = usePokemonHover(p, !!noHover);
  return (<>
    <div {...hoverProps} tabIndex={onClick ? 0 : undefined} className={`poke-card ${p.shiny ? 'shiny' : ''} ${tier ? `legend-frame tier-${tier}` : ''} ${selected ? 'selected' : ''} ${dim ? 'dim' : ''} ${p.hp <= 0 ? 'fainted' : ''}`}
      style={{ ['--type' as any]: c, ['--type2' as any]: c2 }}
      onClick={onClick} role={onClick ? 'button' : undefined}>
      <div className="poke-art" style={{ background: `radial-gradient(90% 90% at 50% 18%, #ffffffd9, transparent 58%), linear-gradient(160deg, ${c}, ${c2}99 58%, #10204a)` }}>
        <span className="poke-art-ring" aria-hidden />
        {p.shiny && <span className="poke-sparkles" aria-hidden><i /><i /><i /><i /></span>}
        <LegendCrown p={p} />
        <OriginBadge p={p} className="poke-card-origin" />
        <div className="poke-card-top">
          <span className="poke-lvl">Lv.{p.level}</span>
          <GradeBadge grade={p.ivGrade} pct={p.ivPercent} />
        </div>
        <PokeImg p={p} alt="" loading="lazy" />
        {p.hp <= 0 && <span className="poke-fainted-tag">מעולף</span>}
      </div>
      <div className="poke-name-strip">
        <span className="poke-name" dir="ltr" title={pname(p)}>{pname(p)}</span>
        <GenderBadge gender={p.gender} />
        <LegendTag p={p} />
        {p.shiny && <span className="shiny-tag" title="שייני"><Icon name="sparkle" size={13} /> שייני</span>}
      </div>
      <div className="poke-card-body">
        <span className="row wrap tight" style={{ margin: 0 }}>
          <TypeBadges types={p.types} />
          <RarityTag p={p} hideLegend />
          <StatusTags sources={[p]} />
        </span>
        <HpBar hp={p.hp} max={p.maxHp} />
        <span className="poke-exp-row"><ExpBar p={p} /></span>
        {children}
      </div>
    </div>{hoverCard}</>
  );
}
// Inviting empty team slot: dashed frame + ghost pokeball silhouette.
export function EmptySlot({ onClick, label = 'מקום פנוי', sub = 'תפוס פוקימון כדי למלא את השישייה' }: any) {
  const Tag: any = onClick ? 'button' : 'div';
  return (
    <Tag className="poke-card empty-slot" onClick={onClick}>
      <span className="empty-slot-ball" aria-hidden><Pokeball size={74} /></span>
      <span className="empty-slot-plus" aria-hidden><Icon name="sparkle" size={15} /></span>
      <b>{label}</b>
      <small>{sub}</small>
    </Tag>
  );
}

export const TRAINERS = [
  { id: 1, label: 'מאמן 1', src: ASSETS.trainer1 },
  { id: 2, label: 'מאמנת 1', src: ASSETS.trainer2 },
  { id: 3, label: 'מאמנת 2', src: ASSETS.trainer3 },
  { id: 4, label: 'מאמן 2', src: ASSETS.trainer4 },
];
export const characterSrc = (c: any) => {
  if (!c) return TRAINERS[0].src;
  const url = c.imageUrl || c.src || '';
  if (url.startsWith('builtin:')) {
    const n = Number(url.split(':')[1] || 1);
    return (TRAINERS.find(t => t.id === n) || TRAINERS[0]).src;
  }
  return url || TRAINERS[0].src;
};
export const bootCharacters = (boot: any) =>
  (boot?.characters?.length ? boot.characters : TRAINERS.map(t => ({ id: `trainer-${t.id}`, label: t.label, imageUrl: `builtin:${t.id}` })));
export const trainerSrc = (boot?: any) => {
  const chars = bootCharacters(boot);
  const chosen = chars.find((c: any) => c.id === boot?.user?.avatar)
    || chars.find((c: any) => c.id === `trainer-${localStorage.getItem('trainerIdx') || 1}`);
  return characterSrc(chosen || chars[0]);
};
export function ItemIcon({ item, id, size }: any) {
  const itemId = id || item?.id || item?.itemId || '';
  const src = item?.sprite || (/^(https?:|data:)/.test(item?.icon || '') ? item.icon : ITEM_SPRITE[itemId]);
  if (src) return <img className="item-sprite" src={src} alt={item?.en || itemId} loading="lazy"
    style={size ? { width: size, height: size } : undefined}
    onError={(e: any) => {
      // Newer form items (Z-A mega stones, masks) have no PokeAPI sprite
      // yet — show a key stone instead of a blank hole in the bag.
      const fb = itemSprite('key-stone');
      if (e.currentTarget.src !== fb) e.currentTarget.src = fb;
      else e.currentTarget.style.display = 'none';
    }} />;
  return <>{item?.icon || '🎒'}</>;
}
// Toast picture resolvers: pass the result as toast opts.image so every
// popup shows the actual object (item / Pokemon / ball / egg), not emoji.
export const itemImage = (item: any, id?: string): string => {
  const itemId = id || item?.id || item?.itemId || '';
  return item?.sprite
    || (/^(https?:|data:)/.test(item?.icon || '') ? item.icon : '')
    || ITEM_SPRITE[itemId]
    || (itemId ? itemSprite(itemId) : '');
};
export const pokemonImage = (p: any): string => {
  if (p?.formSpriteKey) return pokeapiShowdown(String(p.formSpriteKey), { shiny: !!p.shiny });
  const id = Number(p?.formSpriteId) > 0 ? Number(p.formSpriteId)
    : Number(p?.speciesId ?? p?.species_id ?? p?.id);
  if ((id >= 1 && id <= 1025) || id > 1025)
    return pokeapiShowdown(id, { shiny: !!p.shiny, female: p?.gender === 'female' });
  return p?.artwork || (id > 0 ? artwork(id) : '');
};
// Showdown sprite slugs that differ from our leader ids (404 otherwise:
// lt-surge, lorelei, agatha, champion have no plain sprite).
const TRAINER_SPRITE_SLUG: any = {
  'lt-surge': 'ltsurge', lorelei: 'lorelei-gen1', agatha: 'agatha-gen1',
  sabrina: 'sabrina-gen1', koga: 'koga-gen1',
  champion: 'blue', 'larry-elite': 'larry',
};
export const trainerSprite = (slug: string) =>
  `/sprites-sd/trainers/${TRAINER_SPRITE_SLUG[slug] || slug}.png`;
// Game clock: one game day = two real hours, anchored to epoch like the
// server (expansion.ts gameClock), so client and server always agree.
// One game minute = 5 real seconds, so displays must tick every second
// (a 20-30s tick lags the toolbar clock by several game minutes).
export function gameClockNow(clockCfg?: any, at = Date.now()) {
  const cycle = Number(clockCfg?.cycleMs) > 0 ? Number(clockCfg.cycleMs) : 2 * 3600 * 1000;
  const mins = Math.floor((((at % cycle) + cycle) % cycle) / cycle * 24 * 60);
  const hour = Math.floor(mins / 60), minute = mins % 60;
  const enabled = clockCfg?.enabled !== false;
  const isNight = enabled && (hour < 6 || hour >= 18);
  return { enabled, hour, minute, isNight,
    nightEffects: clockCfg?.nightEffects !== false,
    label: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}` };
}
// Live game clock for React: re-renders every second and anchors to the
// server snapshot (serverTime / hour+minute) when one is provided, so
// day/night and the label always match the server's game clock even if
// the device clock is skewed.
export function useGameClock(clockCfg?: any) {
  const [now, setNow] = React.useState(() => Date.now());
  const anchor = React.useRef<any>(null);
  const serverTime = Number(clockCfg?.serverTime) || 0;
  const cfgHour = Number(clockCfg?.hour), cfgMinute = Number(clockCfg?.minute);
  const key = serverTime ? `t${serverTime}`
    : Number.isFinite(cfgHour) && Number.isFinite(cfgMinute) ? `h${cfgHour}:${cfgMinute}` : '';
  if (key && anchor.current?.key !== key) {
    const cycle = Number(clockCfg?.cycleMs) > 0 ? Number(clockCfg.cycleMs) : 2 * 3600 * 1000;
    anchor.current = { key, receivedAt: Date.now(), cycle,
      serverTime: serverTime || ((cfgHour * 60 + cfgMinute) / (24 * 60)) * cycle };
  }
  React.useEffect(() => {
    setNow(Date.now());
    // Poll twice a second but only re-render when the (server-anchored)
    // game minute flips — label is never more than ~0.5s late.
    const gameMinute = () => {
      const a = anchor.current;
      const at = a ? a.serverTime + Math.max(0, Date.now() - a.receivedAt) : Date.now();
      return Math.floor(at / 5000);
    };
    let bucket = gameMinute();
    const t = setInterval(() => {
      const b = gameMinute();
      if (b !== bucket) { bucket = b; setNow(Date.now()); }
    }, 500);
    return () => clearInterval(t);
  }, []);
  const a = anchor.current;
  const at = a && key ? a.serverTime + Math.max(0, now - a.receivedAt) : now;
  return gameClockNow(clockCfg, at);
}
// Every badge gets its own silhouette (shape class hashed from the gym
// seed, so same-slug badges in different regions still differ) plus a
// two-tone gradient — never 72 identical circles.
const BADGE_SHAPES = 8;
export function BadgeIcon({ slug, owned, size = 40, color, seed }: any) {
  const colors: any = { 'boulder-badge':'#b08968','cascade-badge':'#4da3ff','thunder-badge':'#f7d02c','rainbow-badge':'#7ac74c',
    'soul-badge':'#a33ea1','marsh-badge':'#f95587','volcano-badge':'#ee8130','earth-badge':'#a8a77a' };
  const key = String(seed || slug || '');
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  const shape = hash % BADGE_SHAPES;
  const base = color || colors[slug] || '#888';
  return <span className={`css-badge badge-shape-${shape} ${owned ? 'owned' : 'not-owned'}`} title={slug}
    aria-label={owned ? 'תג שנרכש' : 'תג טרם נרכש'}
    style={{ width: size, height: size,
      background: owned
        ? `radial-gradient(circle at 35% 30%, #fff9, transparent 48%), linear-gradient(145deg, ${base}, color-mix(in srgb, ${base} 55%, #10204a))`
        : 'linear-gradient(145deg, #dbe4f2, #aebbd2)' }}>
    <i aria-hidden />
  </span>;
}
export function SectionTitle({ icon, children, action }: any) {
  // `icon` may be an Icon name; legacy emoji strings are intentionally not
  // rendered — a designed accent bar replaces them.
  const named = typeof icon === 'string' && ICON_PATHS[icon];
  return (
    <div className="section-title">
      <h3><span className="section-accent">{named ? <Icon name={icon} size={17} /> : null}</span>{children}</h3>
      {action}
    </div>
  );
}
export function Empty({ icon, text, children }: any) {
  const named = typeof icon === 'string' && ICON_PATHS[icon];
  return (
    <div className="empty">
      <span className="empty-art">{named ? <Icon name={icon} size={34} /> : <Pokeball size={44} />}</span>
      <p>{text}</p>{children}
    </div>
  );
}
export const avatarSrc = (boot: any, avatarId?: string) => {
  const chars = bootCharacters(boot);
  return characterSrc(chars.find((c: any) => c.id === avatarId) || chars[0]);
};
export function Modal({ title, onClose, children, wide, className = '' }: any) {
  // Portal to <body>: ancestors with backdrop-filter/transform would otherwise
  // become the containing block for position:fixed and clip the modal.
  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div className={`modal ${wide ? 'wide' : ''} ${className}`} onClick={e => e.stopPropagation()}>
        <div className="modal-head"><h3>{title}</h3><button className="icon-btn" onClick={onClose}>✕</button></div>
        <div className="modal-body">{children}</div>
      </div>
    </div>, document.body);
}
// Generic mega stone conversion: field battles drop ONE generic stone;
// the player picks which specific mega stone it becomes (generic is
// consumed, replaced by the specific stone). Shared by bag + pokemon
// details so both flows look and behave the same.
export const GENERIC_MEGA_STONE_ID = 'mega-stone';
export async function convertMegaStone(say: any, refresh: any, stone: any) {
  const ok = await confirmDialog(
    `להמיר אבן מגה כללית אחת ל${stone.itemHe || stone.he}? האבן הכללית תיצרך ותוחלף באבן הזו.`,
    { title: 'המרת אבן מגה', confirmText: 'המר עכשיו' });
  if (!ok) return false;
  try {
    const r = await api('/api/items/convert-mega-stone', { body: { itemId: stone.itemId } });
    await refresh?.();
    say(`האבן הכללית הומרה ל${r.he}! נשארו ${r.genericQty} אבנים כלליות בתיק.`,
      'success', { image: r.sprite || itemImage(null, r.itemId), imageAlt: r.en || r.he });
    return true;
  } catch (e: any) { say(e.message, 'error'); return false; }
}
export function MegaStoneConvertModal({ say, refresh, onClose }: any) {
  const [stones, setStones] = React.useState<any[] | null>(null);
  const [genericQty, setGenericQty] = React.useState(0);
  const [search, setSearch] = React.useState('');
  const [busy, setBusy] = React.useState('');
  React.useEffect(() => {
    api('/api/items/mega-stones')
      .then((d: any) => { setStones(d.stones || []); setGenericQty(d.genericQty || 0); })
      .catch((e: any) => { say(e.message, 'error'); onClose(); });
  }, []);
  const visible = (stones || []).filter((s: any) => !search
    || s.itemHe.includes(search) || s.itemEn.toLowerCase().includes(search.toLowerCase())
    || s.formName.includes(search.toLowerCase()));
  return (
    <Modal title="המרת אבן מגה כללית" onClose={onClose} wide>
      <p className="muted mega-convert-note">
        יש לך <b>{genericQty}</b> אבני מגה כלליות. בחר את אבן המגה של הפוקימון
        שתרצה לפתח — אבן כללית אחת תיצרך ותוחלף באבן שבחרת.
      </p>
      <SearchBox value={search} onChange={setSearch} placeholder="חיפוש אבן מגה (למשל Charizard)…" />
      {!stones ? <p className="muted">טוען אבנים…</p> : (
        <div className="mega-convert-grid">
          {visible.map((s: any) => (
            <button key={s.itemId} className="mega-convert-card" disabled={!!busy || genericQty < 1}
              onClick={async () => {
                setBusy(s.itemId);
                if (await convertMegaStone(say, refresh, s)) onClose();
                setBusy('');
              }}>
              <span className="mega-convert-art">
                <img className="mega-convert-poke" src={sprite(s.speciesId)} alt="" loading="lazy" />
                <ItemIcon item={{ itemId: s.itemId, sprite: s.sprite, en: s.itemEn }} size={44} />
              </span>
              <b>{s.itemHe}</b>
              <small dir="ltr">{s.itemEn}</small>
            </button>
          ))}
          {visible.length === 0 && <p className="muted">לא נמצאה אבן מגה כזו.</p>}
        </div>
      )}
    </Modal>
  );
}
// ---------------- Unified prompts: toast / confirm / prompt ----------------
// ONE style for every popup in the game (shop, trade, notifications, errors,
// successes, delete/reset confirmations): navy glass, gold frame, theme icon,
// spring entrance. Never use window.alert/confirm/prompt — use these.
//   toast(msg, kind?)            kind: 'success' | 'error' | 'warn' | 'info'
//   await confirmDialog(msg, { title, confirmText, danger })
//   await promptDialog(msg, { title, defaultValue, placeholder })
export type ToastKind = 'success' | 'error' | 'warn' | 'info';
const TOAST_ICON: any = { success: 'check', error: 'alert', warn: 'alert', info: 'info' };
function inferToastKind(msg: string): ToastKind {
  const m = String(msg || '');
  if (/✅|🎉|🎁|🏆|✨|ברוך|בהצלחה|נשמר|נשמרה|עודכן|עודכנה|פורסם|נשלח|הוענק|הוענקה|נוצר|נוצרה|סומנו|הועבר|הצטרף|הכינוי נשמר|ליטפת|שיחקתם|טעים|נמחק|נמחקה|אופס|אופסו|נוקה|הושלם|הושלמה|נקנה|נמכר|התקבל|בוצע|נרכשה|פורסמה|נבחרה|חזר ל|רופא|שודרג|נאסף|נתפס/.test(m)) return 'success';
  if (/אין |לא ניתן|אי אפשר|שגיאה|חסר|חייב|אסור|נדחה|בוטלה|לא תאם|מעולף|מלא|גדול מדי|לא תקין|לא מוכר|לא ידוע|נכשל|חסום|מושתק/.test(m)) return 'error';
  return 'info';
}
export type ToastOpts = { key?: string; actionLabel?: string;
  onAction?: () => void; duration?: number;
  // Real picture of the object the toast is about (item sprite, Pokemon
  // artwork, ball, egg, badge…), shown in a festive disc like the coin
  // on reward toasts. Never an emoji when a sprite exists.
  image?: string; imageAlt?: string };
type PromptItem = { id: number; msg: string; kind: ToastKind } & ToastOpts;
type DialogItem = { id: number; type: 'confirm' | 'prompt'; msg: string; title: string;
  confirmText: string; danger: boolean; defaultValue: string; placeholder: string;
  image?: string;
  // Optional roster shown in the dialog (e.g. bulk release): artwork + name.
  images?: { src: string; label: string; sub?: string }[];
  resolve: (v: any) => void };
let promptSeq = 0;
const toastListeners = new Set<(t: PromptItem) => void>();
const dialogListeners = new Set<(d: DialogItem) => void>();
const recentToasts = new Map<string, number>();
export function toast(msg: string, kind?: ToastKind, opts: ToastOpts = {}) {
  const text = String(msg || '').trim();
  if (!text) return;
  const now = Date.now();
  // De-dupe double fires of the same event (same text, emoji aside) for a
  // few seconds. Keyed toasts replace their predecessor instead of stacking.
  const dedupeKey = text.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase();
  if (!opts.key && now - (recentToasts.get(dedupeKey) || 0) < 4000) return;
  recentToasts.set(dedupeKey, now);
  if (recentToasts.size > 80)
    for (const [k, t] of recentToasts) if (now - t > 10000) recentToasts.delete(k);
  const item: PromptItem = { id: ++promptSeq, msg: text,
    kind: kind || inferToastKind(text), ...opts };
  toastListeners.forEach(fn => fn(item));
}
function openDialog(type: 'confirm' | 'prompt', msg: string, opts: any = {}) {
  return new Promise<any>(resolve => {
    const item: DialogItem = { id: ++promptSeq, type, msg: String(msg || ''),
      title: opts.title || (type === 'confirm' ? 'רגע, בטוח?' : 'הזנה'),
      confirmText: opts.confirmText || (type === 'confirm' ? 'כן, המשך' : 'אישור'),
      danger: !!opts.danger, defaultValue: opts.defaultValue ?? '',
      placeholder: opts.placeholder || '', image: opts.image || '',
      images: Array.isArray(opts.images) ? opts.images : undefined, resolve };
    dialogListeners.forEach(fn => fn(item));
  });
}
export const confirmDialog = (msg: string, opts: any = {}): Promise<boolean> =>
  openDialog('confirm', msg, { danger: /למחוק|לשחרר|לנקות|לחסום|לאפס/.test(msg), ...opts });
export const promptDialog = (msg: string, opts: any = {}): Promise<string | null> =>
  openDialog('prompt', msg, opts);

// Mounted once in App (auth / starter / main). Renders the toast stack and
// the queued confirm/prompt dialogs, all in the unified prompt style.
export function PromptHost() {
  const [toasts, setToasts] = React.useState<PromptItem[]>([]);
  const [dialogs, setDialogs] = React.useState<DialogItem[]>([]);
  const [value, setValue] = React.useState('');
  const timers = React.useRef(new Map<string, any>());
  const dismiss = (t: PromptItem) => {
    const key = t.key || String(t.id);
    if (timers.current.has(key)) { clearTimeout(timers.current.get(key)); timers.current.delete(key); }
    setToasts(list => list.filter(x => x.id !== t.id));
  };
  React.useEffect(() => {
    const onToast = (t: PromptItem) => {
      const key = t.key || String(t.id);
      if (timers.current.has(key)) clearTimeout(timers.current.get(key));
      // One stack, one place, at most 3 — a keyed toast replaces its twin.
      setToasts(list => [...list.filter(x => !t.key || x.key !== t.key).slice(-2), t]);
      timers.current.set(key,
        setTimeout(() => dismiss(t), t.duration || 4200));
    };
    const onDialog = (d: DialogItem) => setDialogs(list => [...list, d]);
    toastListeners.add(onToast); dialogListeners.add(onDialog);
    return () => { toastListeners.delete(onToast); dialogListeners.delete(onDialog); };
  }, []);
  const current = dialogs[0];
  React.useEffect(() => { if (current?.type === 'prompt') setValue(current.defaultValue); }, [current?.id]);
  const close = (result: any) => {
    if (!current) return;
    current.resolve(result);
    setDialogs(list => list.slice(1));
  };
  return createPortal(
    <>
      <div className="toast-stack" aria-live="polite">
        {toasts.map(t => {
          // Reward toasts ("🎁 +700 כסף!") get a festive card: real coin
          // sprite in a gold disc, the amount huge, the rest as subtitle.
          const reward = t.msg.match(/\+\s*([\d,]+)\s*(כסף|זהב)/);
          const clean = t.msg.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}️]/gu, '').trim();
          const rest = reward
            ? clean.replace(/\+\s*[\d,]+\s*(כסף|זהב)!?/, '').replace(/^[\s!·—-]+|[\s·—-]+$/g, '')
            : clean;
          return (
          <div key={t.id} className={`toast prompt-card kind-${t.kind} ${reward || t.image ? 'toast-reward' : ''}`} role="status">
            {t.image ? (
              <span className="prompt-icon reward-disc toast-image-disc">
                <img src={t.image} alt={t.imageAlt || ''} loading="lazy"
                  onError={(e: any) => {
                    const fb = itemSprite('key-stone');
                    if (e.currentTarget.src !== fb) e.currentTarget.src = fb;
                    else e.currentTarget.style.display = 'none';
                  }} />
                <i className="reward-spark s1" /><i className="reward-spark s2" /><i className="reward-spark s3" />
              </span>
            ) : reward ? (
              <span className="prompt-icon reward-disc">
                <CurrencyIcon kind={reward[2] === 'זהב' ? 'gold' : 'silver'} size={34} />
                <i className="reward-spark s1" /><i className="reward-spark s2" /><i className="reward-spark s3" />
              </span>
            ) : (
              <span className="prompt-icon"><Icon name={TOAST_ICON[t.kind]} size={20} /></span>
            )}
            <span className="prompt-text">
              {reward && <b className="reward-amount" dir="ltr">+{reward[1]}</b>}
              {reward && <b className="reward-currency">{reward[2]}</b>}
              <span className="prompt-msg">{reward ? (rest || 'פרס התקבל!') : rest}</span>
            </span>
            {t.actionLabel && (
              <button type="button" className="prompt-action"
                onClick={() => { t.onAction?.(); dismiss(t); }}>{t.actionLabel}</button>)}
            <button type="button" className="prompt-close" aria-label="סגור"
              onClick={() => dismiss(t)}>✕</button>
            <i className="toast-timer" style={{ animationDuration: `${t.duration || 4200}ms` }} />
          </div>
          );
        })}
      </div>
      {current && (
        <div className="modal-backdrop prompt-backdrop" onClick={() => close(current.type === 'confirm' ? false : null)}>
          <div className={`prompt-dialog prompt-card kind-${current.danger ? 'error' : 'info'}`}
            role="alertdialog" aria-modal="true" aria-label={current.title}
            onClick={e => e.stopPropagation()}>
            <div className="prompt-dialog-head">
              {current.image
                ? <span className="prompt-icon big reward-disc toast-image-disc">
                    <img src={current.image} alt="" loading="lazy"
                      onError={(e: any) => { e.currentTarget.style.display = 'none'; }} /></span>
                : <span className="prompt-icon big"><Icon name={current.danger ? 'alert' : 'info'} size={24} /></span>}
              <h3>{current.title}</h3>
            </div>
            <p className="prompt-dialog-msg">{current.msg}</p>
            {!!current.images?.length && (
              <div className="prompt-dialog-images" role="list" aria-label="הפוקימונים שנבחרו">
                {current.images.map((im, i) => (
                  <span key={i} className="prompt-dialog-image" role="listitem" title={im.label}>
                    <img src={im.src} alt={im.label} loading="lazy"
                      onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
                    <b>{im.label}</b>
                    {im.sub && <small>{im.sub}</small>}
                  </span>
                ))}
              </div>
            )}
            {current.type === 'prompt' && (
              <input className="prompt-dialog-input" autoFocus value={value}
                placeholder={current.placeholder}
                onChange={e => setValue(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') close(value); if (e.key === 'Escape') close(null); }} />
            )}
            <div className="prompt-dialog-actions">
              <button type="button" className="btn ghost prompt-cancel"
                onClick={() => close(current.type === 'confirm' ? false : null)}>ביטול</button>
              <button type="button" autoFocus={current.type === 'confirm'}
                className={`btn prompt-confirm ${current.danger ? 'danger' : ''}`}
                onClick={() => close(current.type === 'confirm' ? true : value)}>{current.confirmText}</button>
            </div>
          </div>
        </div>
      )}
    </>, document.body);
}

export function Pokeball({ size = 56, spinning }: any) {
  return <span className={`pokeball ${spinning ? 'spin' : ''}`} style={{ width: size, height: size }} />;
}

// PokeNerds logo (chosen direction: clean wordmark, golden nerd glasses
// perched above the letters, navy/gold theme). One component everywhere:
// topbar, auth, trainer card. `mark` renders the glasses alone in a disc.
export function PokeNerdsGlasses({ className = '' }: any) {
  return (
    <svg className={`pn-glasses ${className}`} viewBox="0 0 132 52" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="pn-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe9a8" />
          <stop offset=".45" stopColor="#ffd75e" />
          <stop offset="1" stopColor="#ff8a3c" />
        </linearGradient>
      </defs>
      <g fill="rgba(255,215,94,.14)" stroke="url(#pn-gold)" strokeWidth="6" strokeLinecap="round">
        <rect x="10" y="12" width="46" height="34" rx="13" />
        <rect x="76" y="12" width="46" height="34" rx="13" />
        <path d="M56 22q10-8 20 0" fill="none" />
        <path d="M10 20 2 13M122 20l8-7" fill="none" />
      </g>
      <path d="M20 40 38 18M86 40l18-22" stroke="rgba(255,255,255,.75)" strokeWidth="5" strokeLinecap="round" />
      <path d="M118 2l1.8 4.6L124.5 8l-4.7 1.6L118 14l-1.8-4.4L111.5 8l4.7-1.4z" fill="#ffe9a8" />
    </svg>
  );
}

export function PokeNerdsLogo({ mark = false, className = '' }: any) {
  if (mark) return (
    <span className={`pn-logo-mark ${className}`} role="img" aria-label="PokeNerds">
      <PokeNerdsGlasses />
    </span>
  );
  return (
    <span className={`pn-logo ${className}`} dir="ltr" role="img" aria-label="PokeNerds">
      <PokeNerdsGlasses />
      <span className="pn-wordmark">Poke<b>Nerds</b></span>
    </span>
  );
}

// ---------------- Rich text (forum / news) ----------------
// Stored HTML is sanitized on the server (allowlist); RichBody renders it.
export const richTextOf = (html: string) => {
  const d = document.createElement('div');
  d.innerHTML = html || '';
  return (d.textContent || '').trim();
};
export function RichBody({ html, className = '' }: any) {
  const body = String(html || '');
  if (!/<[a-z][^>]*>/i.test(body))
    return <div className={`rich-body ${className}`}>{body.split(/\n+/).filter(Boolean)
      .map((line, i) => <p key={i}>{line}</p>)}</div>;
  return <div className={`rich-body ${className}`} dangerouslySetInnerHTML={{ __html: body }} />;
}

const EDITOR_FONTS = [
  ['', 'גופן רגיל'], ['Segoe UI', 'Segoe UI'], ['Arial', 'Arial'],
  ['Tahoma', 'Tahoma'], ['Georgia', 'Georgia'], ['Times New Roman', 'Times'],
  ['Courier New', 'Courier'], ['Comic Sans MS', 'Comic Sans'],
  ['Trebuchet MS', 'Trebuchet'], ['Impact', 'Impact'],
];
const EDITOR_COLORS = ['#10204a', '#d63a2a', '#f26430', '#e6a700', '#2fbf71',
  '#2f7fe0', '#7b2ff7', '#f95587', '#8b5a2b', '#54709e'];
const EDITOR_EMOJI = ['😀', '😂', '😍', '🔥', '⚡', '🎉', '❤️', '👍', '🏆',
  '✨', '🐣', '🎮', '💪', '😎', '🤔', '👀', '🙏', '💯'];

export function RichEditor({ value, onChange, placeholder = 'כתוב כאן…', minHeight = 140 }: any) {
  const ref = React.useRef<HTMLDivElement>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [preview, setPreview] = React.useState(false);
  const [emojiOpen, setEmojiOpen] = React.useState(false);
  const [, setTick] = React.useState(0);
  // Sync external value (edit existing / reset) without clobbering typing.
  React.useEffect(() => {
    const el = ref.current;
    if (el && document.activeElement !== el && el.innerHTML !== (value || ''))
      el.innerHTML = value || '';
  }, [value]);
  const emit = () => { onChange(ref.current?.innerHTML || ''); setTick(t => t + 1); };
  const exec = (cmd: string, val?: string) => {
    ref.current?.focus();
    try { document.execCommand('styleWithCSS', false, 'true'); } catch { /* older browsers */ }
    document.execCommand(cmd, false, val);
    emit();
  };
  const insertHtml = (html: string) => {
    ref.current?.focus();
    document.execCommand('insertHTML', false, html);
    emit();
  };
  const addLink = async () => {
    const url = await promptDialog('כתובת הקישור (https://…)', { title: 'הוספת קישור', placeholder: 'https://…' });
    if (!url) return;
    if (!/^https?:\/\//i.test(url.trim())) { toast('קישור חייב להתחיל ב־https://', 'error'); return; }
    exec('createLink', url.trim());
  };
  const addImageUrl = async () => {
    const url = await promptDialog('כתובת תמונה (https://…)', { title: 'הוספת תמונה', placeholder: 'https://…' });
    if (!url) return;
    if (!/^https:\/\//i.test(url.trim())) { toast('תמונה חייבת כתובת https://', 'error'); return; }
    insertHtml(`<p><img src="${url.trim().replace(/"/g, '%22')}" alt="תמונה"></p><p><br></p>`);
  };
  const uploadImage = (file: File) => {
    if (!file.type.startsWith('image/')) { toast('אפשר להעלות רק תמונות', 'error'); return; }
    if (file.size > 8 * 1024 * 1024) { toast('התמונה גדולה מדי (מקסימום 8MB)', 'error'); return; }
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
      let data = canvas.toDataURL('image/jpeg', 0.82);
      if (data.length > 650_000) data = canvas.toDataURL('image/jpeg', 0.6);
      URL.revokeObjectURL(img.src);
      insertHtml(`<p><img src="${data}" alt="תמונה"></p><p><br></p>`);
    };
    img.src = URL.createObjectURL(file);
  };
  const btn = (label: any, title: string, fn: () => void, style?: any) => (
    <button type="button" className="rte-btn" title={title} style={style}
      onMouseDown={e => e.preventDefault()} onClick={fn}>{label}</button>
  );
  const empty = !richTextOf(value || '') && !/<img/i.test(value || '');
  return (
    <div className="rte">
      <div className="rte-toolbar">
        <select className="rte-select" title="גופן" defaultValue=""
          onChange={e => { if (e.target.value) exec('fontName', e.target.value); e.target.value = ''; }}>
          {EDITOR_FONTS.map(([v, label]) => <option key={label} value={v}
            style={v ? { fontFamily: v } : undefined}>{label}</option>)}
        </select>
        <select className="rte-select" title="גודל טקסט" defaultValue=""
          onChange={e => { if (e.target.value) exec('fontSize', e.target.value); e.target.value = ''; }}>
          <option value="">גודל</option>
          <option value="2">קטן</option><option value="3">רגיל</option>
          <option value="4">גדול</option><option value="5">ענק</option>
          <option value="6">כותרת</option>
        </select>
        {btn(<b>B</b>, 'הדגשה', () => exec('bold'))}
        {btn(<i>I</i>, 'נטוי', () => exec('italic'))}
        {btn(<u>U</u>, 'קו תחתון', () => exec('underline'))}
        {btn(<s>S</s>, 'קו חוצה', () => exec('strikeThrough'))}
        <span className="rte-sep" />
        <span className="rte-colors" title="צבע טקסט">
          {EDITOR_COLORS.map(c => (
            <button key={c} type="button" className="rte-swatch" style={{ background: c }}
              title={`צבע ${c}`} onMouseDown={e => e.preventDefault()}
              onClick={() => exec('foreColor', c)} />
          ))}
          <label className="rte-swatch rte-custom" title="צבע מותאם">🎨
            <input type="color" onChange={e => exec('foreColor', e.target.value)} />
          </label>
        </span>
        <span className="rte-sep" />
        {btn('• רשימה', 'רשימת תבליטים', () => exec('insertUnorderedList'))}
        {btn('1. רשימה', 'רשימה ממוספרת', () => exec('insertOrderedList'))}
        {btn('❝ ציטוט', 'ציטוט', () => exec('formatBlock', 'blockquote'))}
        {btn('H', 'כותרת', () => exec('formatBlock', 'h3'))}
        {btn('⇤', 'יישור לימין', () => exec('justifyRight'))}
        {btn('⇔', 'מרכוז', () => exec('justifyCenter'))}
        {btn('⇥', 'יישור לשמאל', () => exec('justifyLeft'))}
        <span className="rte-sep" />
        {btn('🔗', 'הוספת קישור', addLink)}
        {btn('🖼️', 'תמונה מכתובת', addImageUrl)}
        {btn('⬆️ תמונה', 'העלאת תמונה מהמכשיר', () => fileRef.current?.click())}
        {btn('😀', 'אימוג׳י', () => setEmojiOpen(!emojiOpen))}
        {btn('🧹', 'ניקוי עיצוב', () => exec('removeFormat'))}
        <span className="spacer" />
        {btn(preview ? '✏️ עריכה' : '👁️ תצוגה', 'תצוגה מקדימה', () => setPreview(!preview))}
        <input ref={fileRef} type="file" accept="image/*" hidden
          onChange={e => { const f = e.target.files?.[0]; if (f) uploadImage(f); e.target.value = ''; }} />
      </div>
      {emojiOpen && (
        <div className="rte-emoji">
          {EDITOR_EMOJI.map(e => (
            <button key={e} type="button" onMouseDown={ev => ev.preventDefault()}
              onClick={() => insertHtml(e)}>{e}</button>
          ))}
        </div>
      )}
      {preview
        ? <div className="rte-preview"><RichBody html={value} />
            {empty && <p className="muted">אין עדיין תוכן לתצוגה…</p>}</div>
        : <div ref={ref} className={`rte-area ${empty ? 'is-empty' : ''}`} contentEditable
            dir="auto" lang="he" suppressContentEditableWarning
            data-placeholder={placeholder} style={{ minHeight }}
            onInput={emit} onBlur={emit} />}
    </div>
  );
}

// ---------- profile customization (backgrounds / frames / picture) ----------
export const PROFILE_BGS: any = {
  sky: ['שמיים', ASSETS.sky], night: ['לילה', ASSETS.bgNight], field: ['שדה', ASSETS.bgField],
  beach: ['חוף', ASSETS.bgBeach], mountain: ['הרים', ASSETS.bgMountain], desert: ['מדבר', ASSETS.bgDesert],
  city: ['עיר', ASSETS.bgCity], snow: ['שלג', ASSETS.bgSnow], center: ['פוקי־סנטר', ASSETS.bgCenter],
  farm: ['חווה', ASSETS.bgFarm],
  sunset: ['שקיעה', 'linear-gradient(150deg,#ff9a56,#f26430 45%,#7b2ff7)'],
  ocean: ['אוקיינוס', 'linear-gradient(150deg,#57b6ff,#2f7fe0 55%,#10204a)'],
  forest: ['יער', 'linear-gradient(150deg,#7ac74c,#2fbf71 55%,#14532d)'],
  volcano: ['הר געש', 'linear-gradient(150deg,#ffb020,#ee8130 50%,#7f1d1d)'],
  purple: ['סגול', 'linear-gradient(150deg,#b06ee8,#7b2ff7 55%,#2a0a4a)'],
  pink: ['ורוד', 'linear-gradient(150deg,#ff9ec7,#f95587 55%,#831843)'],
};
export const profileBgStyle = (id: string) => {
  const bg = PROFILE_BGS[id] || PROFILE_BGS.sky;
  return bg[1].startsWith('data:')
    ? { backgroundImage: `url(${bg[1]})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : { background: bg[1] };
};
// Picture resolution: uploaded data URL > chosen team Pokemon > trainer character.
export const profilePicSrc = (boot: any, user: any) => {
  const pic = user?.profilePic || user?.profile_pic || '';
  if (pic.startsWith('data:') || pic.startsWith('/api/') || /^https?:/.test(pic)) return pic;
  if (pic.startsWith('pokemon:')) return artwork(Number(pic.split(':')[1]) || 25);
  return avatarSrc(boot, user?.avatar || user?.trainer_avatar);
};
// ---------- trainer cosmetics (layered dress-up) ----------
// Base body + transparent clothing layers anchored in percent of the
// canvas, exactly as the server catalog describes them.
export const cosmeticLayerSrc = (id: string, item?: any) => item?.art || COSMETIC_ART[id] || '';
export const cosmeticThumbSrc = (id: string, item?: any) => item?.thumb || cosmeticLayerSrc(id, item);
export const cosmeticBaseSrc = (base: string, bases?: any) =>
  (Array.isArray(bases) ? bases.find((b: any) => b.id === base)?.art : bases?.[base]) || COSMETIC_ART[`base-${base}`] || '';
// Female + hat equipped (and no head-replacing item): swap in the bald
// body so long hair does not poke through / get cut by the hat.
export const useBaldBase = (base: string, layers: any[]) =>
  base === 'female' && layers.some((c: any) => c.slot === 'hat') && !layers.some((c: any) => c.replaceHead);
export const baldBaseSrc = (cos: any) => cos?.baldBase || COSMETIC_ART['base-female-bald'] || '';
const loadImg = (src: string) => new Promise<HTMLImageElement>((res, rej) => {
  const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src;
});

// Composite the dressed character (base + equipped layers, exactly as the
// wardrobe stage positions them) into ONE image. Profile places render
// this single snapshot instead of live layers, so manual item positioning
// stays stable everywhere.
export async function makeCosmeticSnapshot(cos: any): Promise<string> {
  const W = 360, H = 900;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d'); if (!ctx) return '';
  const base = cos?.base === 'female' ? 'female' : 'male';
  const eq = cos?.equipped || {};
  const layers = (cos?.catalog || [])
    .filter((c: any) => eq[c.slot] === c.id && (!c.gender || c.gender === 'both' || c.gender === base))
    .sort((a: any, c: any) => a.z - c.z);
  const baseImg = await loadImg(useBaldBase(base, layers) ? baldBaseSrc(cos) : cosmeticBaseSrc(base, cos?.bases));
  const off = (Array.isArray(cos?.bases) ? cos.bases.find((x: any) => x.id === base)?.offset : null) || { x: 0, y: 0 };
  ctx.save();
  if (layers.some((c: any) => c.replaceHead)) { ctx.beginPath(); ctx.rect(0, H * 0.185, W, H * 0.815); ctx.clip(); }
  const scale = Math.min(W / baseImg.naturalWidth, H / baseImg.naturalHeight);
  const bw = baseImg.naturalWidth * scale, bh = baseImg.naturalHeight * scale;
  ctx.drawImage(baseImg, (W - bw) / 2 + (off.x / 100) * W, (H - bh) / 2 + (off.y / 100) * H, bw, bh);
  ctx.restore();
  for (const c of layers) {
    const src = cosmeticLayerSrc(c.id, c); if (!src) continue;
    const img = await loadImg(src);
    const w = (c.w / 100) * W;
    const h = c.fit === 'zone' && c.h ? (c.h / 100) * H : w * (img.naturalHeight / img.naturalWidth);
    ctx.drawImage(img, (c.x / 100) * W, (c.y / 100) * H, w, h);
  }
  return canvas.toDataURL('image/webp', 0.82);
}
export async function saveCosmeticSnapshot(cos: any) {
  try {
    const image = await makeCosmeticSnapshot(cos);
    if (image) await api('/api/cosmetics/snapshot', { body: { image } });
    return image;
  } catch { return ''; }
}
export function DressedTrainer({ boot, user, base, equipped, className = '', live = false }: any) {
  const isSelf = !user || !boot?.user || user.id === boot.user.id;
  const snapshot = !live && !base && !equipped
    ? (user?.cosmeticSnapshot || user?.cosmetic_snapshot || (isSelf ? (boot?.user?.cosmeticSnapshot || boot?.cosmetics?.snapshot || '') : ''))
    : '';
  if (snapshot) return (
    <span className={`dressed-trainer ${className}`} aria-hidden>
      <img className="dressed-snapshot" src={snapshot} alt="" />
    </span>
  );
  const b = base || user?.cosmeticBase || user?.cosmetic_base || boot?.cosmetics?.base || 'male';
  const eq = equipped || user?.equippedCosmetics || (typeof user?.equipped_cosmetics==='string'?JSON.parse(user.equipped_cosmetics||'{}'):user?.equipped_cosmetics) || boot?.cosmetics?.equipped || {};
  const catalog: any[] = boot?.cosmetics?.catalog || [];
  if (b !== 'male' && b !== 'female') return null;
  const layers = catalog
    .filter((c: any) => eq[c.slot] === c.id && (!c.gender || c.gender === 'both' || c.gender === b))
    .sort((a: any, c: any) => a.z - c.z);
  return (
    <span className={`dressed-trainer ${className}`} aria-hidden>
      <img className="dressed-base" src={useBaldBase(b, layers) ? baldBaseSrc(boot?.cosmetics) : cosmeticBaseSrc(b, boot?.cosmetics?.bases)} alt=""
        style={{ ...(layers.some((c: any) => c.replaceHead) ? { clipPath: 'inset(18.5% 0 0 0)' } : {}),
          transform: `translate(${(Array.isArray(boot?.cosmetics?.bases) ? boot.cosmetics.bases.find((x: any) => x.id === b)?.offset?.x : 0) || 0}%, ${(Array.isArray(boot?.cosmetics?.bases) ? boot.cosmetics.bases.find((x: any) => x.id === b)?.offset?.y : 0) || 0}%)` }} />
      {layers.map((c: any) => (
        <img key={c.id} className="dressed-layer" src={cosmeticLayerSrc(c.id, c)} alt=""
          style={{ left: `${c.x}%`, top: `${c.y}%`, width: `${c.w}%`, ...(c.fit === 'zone' && c.h ? { height: `${c.h}%`, objectFit: 'fill' as const } : {}), zIndex: c.z }} />
      ))}
    </span>
  );
}
export function ProfileAvatar({ boot, user, size = 84, frame }: any) {
  const pic = user?.profilePic || user?.profile_pic || '';
  const custom = pic.startsWith('data:') || pic.startsWith('/api/') || /^https?:/.test(pic) || pic.startsWith('pokemon:');
  return (
    <span className={`profile-avatar frame-${frame || user?.profileFrame || user?.profile_frame || 'classic'}`}
      style={{ width: size, height: size, overflow: 'hidden' }}>
      {custom ? <img src={profilePicSrc(boot, user)} alt="" />
        : <DressedTrainer boot={boot} user={user} className="profile-dressed" />}
    </span>
  );
}

// Dramatic fanfare for a legendary/mythical/shiny encounter — original
// WebAudio arpeggio, no audio files. Browsers require a prior gesture;
// field battles start from a click, so the context can resume.
export function playEncounterAlert(tier: string) {
  try {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const ac = new AC();
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const gain = ac.createGain(); gain.gain.value = 0.12; gain.connect(ac.destination);
    const notes = tier === 'shiny' ? [88, 93, 95, 100]
      : tier === 'veryRare' ? [76, 81, 84, 88]
      : [69, 76, 81, 84, 88, 93];
    notes.forEach((midi, i) => {
      const at = ac.currentTime + i * 0.13;
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'triangle';
      o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
      g.gain.setValueAtTime(0.9, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.55);
      o.connect(g); g.connect(gain); o.start(at); o.stop(at + 0.6);
    });
    setTimeout(() => ac.close().catch(() => {}), 1600);
  } catch { /* audio unavailable — banner still shows */ }
}
