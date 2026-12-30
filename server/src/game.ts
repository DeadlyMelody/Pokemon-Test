// Core game math: stats (base + IV + nature), XP/levels, evolutions.
import { q, one, run, uid, now } from './db.js';
import { parse } from './pokeapi.js';
import { NATURES, MOVES } from './data.js';
import { rollGender, genderOf, pickEvolution, evolutionOptions,
  knownMoveTypes, sanitizeGender } from './round3.js';
import { currentDailyPeriod, rarityTier } from './settings.js';
import { EVOLUTION_DATA } from './evolution-data.js';
import { FORM_CHANGES, FORM_ABILITY_OVERRIDES, formChangesForSpecies, formSpriteKey } from './form-changes.js';
import { EVOLUTION_FORMS } from './evolution-forms.js';
import { dailyWeather } from './weather.js';
import { crossedMoves, evolutionMoves, normalizePendingMoves, decidePendingMove } from './pending-moves.js';

export const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
export const rand = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
export const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

export const EV_PER_STAT = 252;
export const EV_TOTAL = 510;
export function normalizeEvs(raw: any) {
  const out: any = {};
  let total = 0;
  for (const k of STAT_KEYS) {
    out[k] = Math.max(0, Math.min(EV_PER_STAT, Math.floor(Number(raw?.[k]) || 0)));
    total += out[k];
  }
  // Trim overflow from the last stats so the 510 cap always holds.
  for (let i = STAT_KEYS.length - 1; total > EV_TOTAL && i >= 0; i--) {
    const cut = Math.min(out[STAT_KEYS[i]], total - EV_TOTAL);
    out[STAT_KEYS[i]] -= cut; total -= cut;
  }
  return out;
}
export const evTotal = (evs: any) => STAT_KEYS.reduce((s, k) => s + (evs?.[k] || 0), 0);
// Add EV gains under the 252/stat + 510 total caps; returns what was gained.
export async function addEvs(instanceId: string, gains: any) {
  const row = await one('SELECT evs FROM pokemon_instances WHERE id=?', [instanceId]);
  if (!row) return {};
  const evs = normalizeEvs(parse(row.evs, {}));
  let total = evTotal(evs);
  const gained: any = {};
  for (const k of STAT_KEYS) {
    const want = Math.max(0, Math.floor(Number(gains?.[k]) || 0));
    const add = Math.min(want, EV_PER_STAT - evs[k], EV_TOTAL - total);
    if (add > 0) { evs[k] += add; total += add; gained[k] = add; }
  }
  if (Object.keys(gained).length)
    await run('UPDATE pokemon_instances SET evs=? WHERE id=?', [JSON.stringify(evs), instanceId]);
  return gained;
}
export function computeStats(base: any, ivs: any, nature: string, level: number, evs: any = {}) {
  const nat: any = NATURES[nature] || {};
  const out: any = {};
  for (const k of STAT_KEYS) {
    const b = base[k] ?? 50, iv = ivs[k] ?? 15;
    const ev = Math.floor(Math.min(EV_PER_STAT, Math.max(0, Number(evs?.[k]) || 0)) / 4);
    // Shedinja (the only species with base HP 1): HP is always exactly 1,
    // at every level and regardless of IVs/EVs/nature, as in the games.
    // Every HP path (instance, wild/gym fighter, PvP snapshot, guide
    // perfect stats) goes through here, so maxHp can never exceed 1.
    if (k === 'hp') out.hp = b === 1 ? 1
      : Math.floor(((2 * b + iv + ev) * level) / 100) + level + 10;
    else {
      let v = Math.floor(((2 * b + iv + ev) * level) / 100) + 5;
      if (nat.up === k) v = Math.floor(v * 1.1);
      if (nat.down === k) v = Math.floor(v * 0.9);
      out[k] = v;
    }
  }
  return out;
}
export const xpForLevel = (level: number) => level * level * 10;
// House rule (owner request): every level-up restores full HP.
export const hpAfterLevelUp = (newMaxHp: number) => Math.max(1, Math.floor(newMaxHp) || 1);
// Field-trainer battles: level-up must not refill HP between the
// trainer's pokemon — current HP carries over (fainted stays fainted).
export const hpPreservedAfterLevelUp = (currentHp: number, newMaxHp: number) =>
  Math.max(0, Math.min(Math.max(1, Math.floor(newMaxHp) || 1), Math.floor(Number(currentHp) || 0)));
// EXP cap for a level: the next level's threshold, but never past level 100.
export const xpCapForLevel = (level: number) => xpForLevel(Math.min(100, level + 1));
export const ivPercent = (ivs: any) => Math.round((STAT_KEYS.reduce((s, k) => s + (ivs[k] ?? 0), 0) / (31 * 6)) * 100);
export const ivGrade = (pct: number) => pct >= 90 ? 'S' : pct >= 75 ? 'A' : pct >= 55 ? 'B' : pct >= 35 ? 'C' : 'D';

// ---------- admin species overrides ----------
// PokeAPI sync owns species_cache; admin edits live in species_overrides as
// a layer merged on every read, so a re-sync never wipes the owner's edits
// (location, rarity, stats…). Custom species (id >= 10000) exist only in
// the override table with their full definition.
let overrideCache: Map<number, any> | null = null;
export function invalidateSpeciesOverrides() { overrideCache = null; }
export async function getSpeciesOverrides(): Promise<Map<number, any>> {
  if (overrideCache) return overrideCache;
  const rows = await q('SELECT * FROM species_overrides').catch(() => []);
  overrideCache = new Map(rows.map((r: any) => [Number(r.id),
    { data: parse(r.data, {}), isCustom: !!Number(r.is_custom), updatedAt: Number(r.updated_at || 0) }]));
  return overrideCache;
}
const OVERRIDE_FIELDS = ['name', 'hebrew', 'types', 'base', 'abilities', 'learnset',
  'evolutions', 'captureRate', 'generation', 'legendary', 'mythical', 'height',
  'weight', 'baseExperience', 'flavor', 'genus', 'sprite', 'spriteShiny', 'artwork',
  'evYield', 'rarityOverride', 'zoneIds', 'wild', 'active', 'genderRate'];
export function applySpeciesOverride(sp: any, ov: any) {
  if (!ov) return { ...sp, active: true, wild: true, zoneIds: null, rarityOverride: '', isCustom: false, hasOverride: false };
  const out = { ...sp, active: true, wild: true, zoneIds: null, rarityOverride: '' };
  for (const f of OVERRIDE_FIELDS) if (ov.data[f] !== undefined) out[f] = ov.data[f];
  out.bst = STAT_KEYS.reduce((s, k) => s + (out.base?.[k] || 0), 0);
  out.isCustom = !!ov.isCustom;
  out.hasOverride = true;
  return out;
}
function customSpecies(id: number, ov: any) {
  const d = ov.data || {};
  return applySpeciesOverride({
    id, name: d.name || `custom-${id}`, hebrew: d.hebrew || '', types: d.types || ['normal'],
    base: d.base || { hp: 50, atk: 50, def: 50, spa: 50, spd: 50, spe: 50 }, bst: 0,
    abilities: d.abilities || [], learnset: d.learnset || [], evolutions: d.evolutions || [],
    captureRate: d.captureRate ?? 45, evYield: d.evYield || {}, generation: d.generation || 1,
    legendary: !!d.legendary, mythical: !!d.mythical, height: d.height || 0,
    weight: d.weight || 0, baseExperience: d.baseExperience || 64,
    flavor: d.flavor || '', genus: d.genus || '',
    sprite: d.sprite || '', spriteShiny: d.spriteShiny || d.sprite || '', artwork: d.artwork || d.sprite || '',
  }, ov);
}
export async function getSpecies(id: number) {
  const overrides = await getSpeciesOverrides();
  const ov = overrides.get(Number(id));
  if (ov?.isCustom) return customSpecies(Number(id), ov);
  const row = await one('SELECT * FROM species_cache WHERE id=?', [id]);
  return row ? applySpeciesOverride(serializeSpecies(row), ov) : null;
}
// Every species as players see it: cache + override layer + custom species.
// Hidden (active=false) species are excluded unless asked for (admin list).
export async function loadAllSpecies(includeHidden = false): Promise<any[]> {
  const [rows, overrides] = await Promise.all([
    q('SELECT * FROM species_cache ORDER BY id'), getSpeciesOverrides()]);
  const out = rows.map((r: any) => applySpeciesOverride(serializeSpecies(r), overrides.get(Number(r.id))));
  for (const [id, ov] of overrides) if (ov.isCustom) out.push(customSpecies(id, ov));
  out.sort((a: any, b: any) => a.id - b.id);
  return includeHidden ? out : out.filter((s: any) => s.active !== false);
}
export async function saveSpeciesOverride(id: number, data: any, isCustom: boolean) {
  await run(`INSERT INTO species_overrides (id,data,is_custom,updated_at) VALUES (?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET data=excluded.data, is_custom=excluded.is_custom, updated_at=excluded.updated_at`,
    [id, JSON.stringify(data), isCustom ? 1 : 0, now()]);
  invalidateSpeciesOverrides();
}
export async function deleteSpeciesOverride(id: number) {
  await run('DELETE FROM species_overrides WHERE id=?', [id]);
  invalidateSpeciesOverrides();
}
export function serializeSpecies(r: any) {
  const base = parse(r.base_stats, {});
  const bst = STAT_KEYS.reduce((s, k) => s + (base[k] || 0), 0);
  return {
    id: r.id, name: r.name, hebrew: r.hebrew_name || '', types: parse(r.types, []), base, bst,
    abilities: parse(r.abilities, []), learnset: parse(r.learnset, []),
    tmMoves: parse(r.tm_moves, []),
    evolutions: EVOLUTION_DATA[Number(r.id)] || parse(r.evolutions, []),
    captureRate: r.capture_rate, evYield: parse(r.ev_yield, {}), generation: r.generation, legendary: !!r.is_legendary, mythical: !!r.is_mythical,
    genderRate: r.gender_rate == null ? null : Number(r.gender_rate),
    height: r.height, weight: r.weight, baseExperience: r.base_experience, flavor: r.flavor, genus: r.genus,
    sprite: r.sprite, spriteShiny: r.sprite_shiny, artwork: r.artwork,
  };
}
// Permanent form change (mega/primal/plate/mask…): the instance keeps
// its species_id, form_id overrides types/base stats/name/sprites.
export function formOf(row: any) {
  const formId = Number(row?.form_id || 0);
  if (!formId) return null;
  const fc = FORM_CHANGES.find(f => f.formId === formId
    && f.speciesId === Number(row.species_id));
  if (fc) return fc;
  const ef = EVOLUTION_FORMS.find(f => f.formId === formId
    && f.speciesId === Number(row.species_id));
  return ef ? { ...ef, kind: 'form', formIdKind: ef.spriteId ? undefined : 'pokemon-form' } : null;
}
export function applyForm(species: any, row: any) {
  const fc = formOf(row);
  if (!fc) return species;
  // String key: "493-fire" for Arceus plates etc. (type-coloured wheel),
  // numeric form id for mega/primal/Rotom/Giratina/… forms.
  const spriteKey = formSpriteKey(fc as any);
  return { ...species, name: fc.formName, types: fc.types, base: fc.base,
    abilities: FORM_ABILITY_OVERRIDES[fc.formName] || species.abilities,
    bst: STAT_KEYS.reduce((sum, k) => sum + (fc.base[k] || 0), 0),
    sprite: `/sprites/pokemon/${spriteKey}.png`,
    spriteShiny: `/sprites/pokemon/shiny/${spriteKey}.png`,
    artwork: `/sprites/pokemon/other/official-artwork/${spriteKey}.png`,
    formName: fc.formName, formKind: fc.kind,
    formSpriteId: fc.formIdKind ? 0 : ((fc as any).spriteId || fc.formId),
    formSpriteKey: spriteKey };
}
// Rarity display tier for a species (same wording as the guide: uncommon =
// נדיר, rare = נדיר מאוד, veryRare = כמעט אגדי; mythical = מיוחד).
// Mirrors guide.rarityKey without importing guide (it imports this file).
export const RARITY_HE: any = {
  common: 'נפוץ', uncommon: 'נדיר', rare: 'נדיר מאוד',
  veryRare: 'כמעט אגדי', legendary: 'אגדי', special: 'מיוחד',
};
export const rarityOf = (sp: any) => {
  const key = sp?.rarityOverride === 'special' ? 'special'
    : sp?.rarityOverride ? rarityTier(sp) : sp?.mythical ? 'special' : rarityTier(sp || {});
  return { rarity: key, rarityHe: RARITY_HE[key] || '' };
};
export function serializeInstance(r: any, speciesIn: any) {
  const species = applyForm(speciesIn, r);
  const ivs = parse(r.ivs, {});
  const evs = normalizeEvs(parse(r.evs, {}));
  // Clamp on every read: legacy/admin-edited rows can carry level/xp/hp past
  // their caps (e.g. EXP above the level maximum) and must never surface
  // that way. A fainted pokemon (hp 0) stays fainted — never rounded up.
  const level = Math.max(1, Math.min(100, Math.floor(Number(r.level) || 1)));
  const stats = computeStats(species.base, ivs, r.nature, level, evs);
  const pct = ivPercent(ivs);
  const xpNext = xpCapForLevel(level);
  return {
    id: r.id, speciesId: r.species_id, name: species.name, hebrew: species.hebrew, types: species.types,
    legendary: !!species.legendary, mythical: !!species.mythical,
    ...rarityOf(speciesIn),
    nickname: r.nickname, level, xp: Math.max(0, Math.min(Number(r.xp) || 0, xpNext)), xpNext,
    hp: Math.max(0, Math.min(Number(r.hp) || 0, stats.hp)), maxHp: stats.hp, stats, ivs, evs, evTotal: evTotal(evs), ivPercent: pct, ivGrade: ivGrade(pct),
    nature: r.nature, natureEn: (r.nature || 'hardy').replace(/^./, (c: string) => c.toUpperCase()),
    natureHe: (r.nature || 'hardy').replace(/^./, (c: string) => c.toUpperCase()), origin: r.origin || '',
    originEstimated: !!Number(r.origin_estimated || 0) || r.origin === 'wild',
    natureUp: NATURES[r.nature]?.up || null, natureDown: NATURES[r.nature]?.down || null, happiness: r.happiness,
    gender: genderOf(r, species),
    shiny: !!r.shiny, location: r.location, slot: r.slot, moves: parse(r.moves, []),
    // Remaining PP per move (battle engine persists it in move_pp; a move
    // absent from the map is at full PP). Exposed so clients can show it.
    movePp: parse(r.move_pp, {}),
    sprite: r.shiny ? species.spriteShiny : species.sprite, artwork: species.artwork,
    abilities: species.abilities || [], ability: (species.abilities || [])[0] || '',
    evolutions: species.evolutions, caughtAt: r.caught_at,
    formId: Number(r.form_id || 0), formName: species.formName || '', formSpriteId: species.formSpriteId || 0,
    formSpriteKey: species.formSpriteKey || '',
    formOptions: formChangesForSpecies(Number(r.species_id)).map(f => ({
      itemId: f.itemId, itemHe: f.itemHe, formId: f.formId,
      formName: f.formName, kind: f.kind, formSpriteKey: formSpriteKey(f) })),
    pendingEvo: parse(r.pending_evo, null),
    pendingMoves: normalizePendingMoves(parse(r.pending_moves, [])),
    evoRefused: parse(r.evo_refused, []),
  };
}
export async function loadInstance(id: string) {
  const r = await one('SELECT * FROM pokemon_instances WHERE id=?', [id]);
  if (!r) return null;
  const sp = await getSpecies(r.species_id);
  if (!sp) return null;
  const pub = serializeInstance(r, sp);
  // Persist unambiguous corrections on read so state and DB agree: HP out
  // of [0, maxHp], negative XP, and XP past the level-100 ceiling. XP past
  // a lower level's threshold is left for grantXp to level up properly
  // (capping it here would silently delete earned EXP); serializeInstance
  // already caps what clients see.
  const fixes: string[] = []; const params: any[] = [];
  if (Number(r.hp) !== pub.hp) { fixes.push('hp=?'); params.push(pub.hp); }
  if (Number(r.xp) < 0 || (pub.level >= 100 && Number(r.xp) > pub.xpNext)) { fixes.push('xp=?'); params.push(pub.xp); }
  if (fixes.length) {
    await run(`UPDATE pokemon_instances SET ${fixes.join(', ')} WHERE id=?`, [...params, id]).catch(() => {});
    if (fixes.some(f => f.startsWith('hp'))) r.hp = pub.hp;
    if (fixes.some(f => f.startsWith('xp'))) r.xp = pub.xp;
  }
  return { row: r, species: sp, pub };
}
export async function userPokemon(userId: string, location?: string) {
  const rows = location
    ? await q('SELECT * FROM pokemon_instances WHERE user_id=? AND location=? ORDER BY slot, caught_at', [userId, location])
    : await q('SELECT * FROM pokemon_instances WHERE user_id=? ORDER BY location, slot, caught_at', [userId]);
  const out = [];
  for (const r of rows) {
    const sp = await getSpecies(r.species_id);
    if (sp) out.push(serializeInstance(r, sp));
  }
  return out;
}

export function movesAtLevel(species: any, level: number): string[] {
  const learned = (species.learnset || []).filter((l: any) => l.level <= level).map((l: any) => l.move);
  const unique: string[] = [...new Set(learned)] as string[];
  return unique.slice(-4).length ? unique.slice(-4) : ['tackle'];
}

// Level-up move learning must NEVER reset a player's chosen moveset.
// Existing moves are kept exactly as-is (order included); a move whose
// learn level was just crossed is added only into a free slot. With a full
// moveset nothing changes — replacing a move is the player's choice
// (move master / TM), never a side effect of gaining XP. (Regression:
// Gastly lost Hypnosis/Hex on level-up and silently gained Curse /
// Will-O-Wisp because the moveset was rebuilt from the learnset.)
export function movesAfterLevelUp(current: string[], species: any, oldLevel: number, newLevel: number): string[] {
  const moves = [...new Set((current || []).filter(Boolean))].slice(0, 4);
  for (const l of species.learnset || []) {
    if (moves.length >= 4) break;
    if (l.level > oldLevel && l.level <= newLevel && l.move && !moves.includes(l.move))
      moves.push(l.move);
  }
  return moves.length ? moves : ['tackle'];
}

// Evolution likewise keeps the chosen moveset; free slots may fill with
// the evolved form's level-appropriate moves, known moves are never dropped.
export function movesAfterEvolution(current: string[], target: any, level: number): string[] {
  const moves = [...new Set((current || []).filter(Boolean))].slice(0, 4);
  for (const m of movesAtLevel(target, level)) {
    if (moves.length >= 4) break;
    if (!moves.includes(m)) moves.push(m);
  }
  return moves.length ? moves : ['tackle'];
}

export async function createInstance(userId: string, speciesId: number, level: number, opts: any = {}) {
  level = Math.max(1, Math.min(100, Math.floor(Number(level) || 1)));
  const sp = await getSpecies(speciesId);
  if (!sp) throw new Error('species not found');
  const ivs = opts.ivs || Object.fromEntries(STAT_KEYS.map(k => [k, rand(0, 31)]));
  const evs = normalizeEvs(opts.evs || {});
  const nature = opts.nature || pick(Object.keys(NATURES));
  const stats = computeStats(sp.base, ivs, nature, level, evs);
  const teamCount = await one("SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=? AND location='team'", [userId]);
  const location = opts.location || (Number(teamCount?.c || 0) < 6 ? 'team' : 'pc');
  const id = uid();
  const origin = /^[a-z0-9-]{1,40}$/.test(String(opts.origin || '')) ? String(opts.origin) : '';
  // Gender is rolled at creation from the species ratio (PokeAPI
  // gender_rate when synced, else the round3 table); opts.gender (admin /
  // wild fighter already rolled) wins when valid.
  const gender = sanitizeGender(opts.gender) || rollGender(speciesId, sp.genderRate ?? null);
  await run(`INSERT INTO pokemon_instances (id,user_id,species_id,nickname,level,xp,hp,ivs,evs,nature,happiness,shiny,location,slot,moves,caught_at,origin,gender)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [id, userId, speciesId, opts.nickname || '', level, xpForLevel(level), stats.hp, JSON.stringify(ivs), JSON.stringify(evs), nature,
     opts.happiness ?? 70, opts.shiny ? 1 : 0, location, Number(teamCount?.c || 0), JSON.stringify(movesAtLevel(sp, level)), now(), origin, gender]);
  return loadInstance(id);
}

// Grant XP, handle level-ups and level/happiness evolutions. Returns events.
export async function grantXp(instanceId: string, amount: number,
  opts: { preserveHpOnLevelUp?: boolean } = {}): Promise<string[]> {
  const events: string[] = [];
  let loaded = await loadInstance(instanceId);
  if (!loaded) return events;
  let { row } = loaded;
  // EXP stops at level 100 (audit N18): no silent accumulation past MAX.
  if (Math.floor(Number(row.level) || 1) >= 100) return events;
  let xp = Math.max(0, Number(row.xp) || 0) + Math.max(0, Math.floor(Number(amount) || 0));
  let level = Math.max(1, Math.min(100, Math.floor(Number(row.level) || 1)));
  while (level < 100 && xp >= xpForLevel(level + 1)) { level++; events.push(`level:${level}`); }
  // Hard EXP ceiling for the resulting level on every grant path.
  xp = Math.min(xp, xpCapForLevel(level));
  await run('UPDATE pokemon_instances SET xp=?, level=? WHERE id=?', [xp, level, instanceId]);
  if (level > row.level) {
    // Level-up fully restores HP (owner house rule), including a
    // fainted pokemon that somehow gains a level — except in
    // field-trainer battles, where HP must carry across the team.
    loaded = await loadInstance(instanceId);
    const sp = loaded!.species;
    // Keep the player's moves; only fill free slots with moves whose learn
    // level was crossed in this grant (old level -> new level).
    // Form learnset wins when synced (Deoxys/Rotom learn differently).
    const form = formOf(loaded!.row);
    let spForMoves = sp;
    if (form?.formName) {
      const { formLearnset } = await import('./pokeapi.js');
      const fl = await formLearnset(form.formName).catch(() => null);
      if (fl?.learnset?.length) spForMoves = { ...sp, learnset: fl.learnset };
    }
    // Newly unlocked moves are NOT auto-learned: each waits in the
    // pending-moves queue for the player's mid-battle decision (learn /
    // sacrifice a slot / refuse — refused stays in the Move Master).
    const queue = normalizePendingMoves(parse(row.pending_moves, []));
    const fresh = crossedMoves(spForMoves.learnset, Number(row.level) || 1, level,
      parse(row.moves, []), queue);
    const hp = opts.preserveHpOnLevelUp
      ? hpPreservedAfterLevelUp(loaded!.pub.hp, loaded!.pub.maxHp)
      : hpAfterLevelUp(loaded!.pub.maxHp);
    if (!opts.preserveHpOnLevelUp) events.push('healed-full');
    await run('UPDATE pokemon_instances SET pending_moves=?, hp=? WHERE id=?',
      [JSON.stringify([...queue, ...fresh]), hp, instanceId]);
    for (const f of fresh) events.push(`move-pending:${f.move}`);
    // Level/happiness evolution needs the player's explicit approval in
    // a mid-battle dialog; refusing blocks it forever. So XP only
    // creates a pending evolution, never evolves silently.
    const pending = await maybePendingEvolution(instanceId);
    if (pending) events.push(`evo-pending:${pending.to}`);
  }
  return events;
}

// Evolution context for an instance: level/happiness, game-clock
// day/night, known move types (Sylveon), held item (trade evolutions).
export async function evolutionContext(loaded: any, heldItem?: string | null) {
  const cfgRow = await one("SELECT value FROM game_settings WHERE key='config'").catch(() => null);
  const exp = parse(cfgRow?.value, {})?.expansion || {};
  const { gameClock, nightActive } = await import('./expansion.js');
  const clock = gameClock(now(), exp.clockEnabled !== false, exp.nightEffectsEnabled !== false);
  const team = await q(
    "SELECT species_id FROM pokemon_instances WHERE user_id=? AND location='team'",
    [loaded.row.user_id]).catch(() => []);
  const partySpecies = team.map((t: any) => Number(t.species_id));
  const partyTypes: string[] = [];
  for (const id of partySpecies) {
    const sp = await getSpecies(id).catch(() => null);
    for (const t of sp?.types || []) if (!partyTypes.includes(t)) partyTypes.push(t);
  }
  return {
    level: loaded.row.level, happiness: loaded.row.happiness,
    isDay: !nightActive(clock),
    knownMoveTypes: knownMoveTypes(parse(loaded.row.moves, []),
      (m: string) => MOVES[m]?.type),
    knownMoves: parse(loaded.row.moves, []),
    heldItem: heldItem ?? null,
    gender: genderOf(loaded.row, loaded.species),
    partySpecies, partyTypes,
    atk: loaded.pub.stats.atk, def: loaded.pub.stats.def,
    beauty: loaded.row.happiness, affection: loaded.row.happiness,
    refused: parse(loaded.row.evo_refused, []), nature: loaded.row.nature,
    isRaining: ['rain', 'storm'].includes(
      dailyWeather(undefined, (await currentDailyPeriod()).day, clock).id),
  };
}
// Per-evolution readiness for the detail UI ("פתח עכשיו" button).
export async function evolutionStatus(instanceId: string) {
  const loaded = await loadInstance(instanceId);
  if (!loaded) return [];
  const ctx = await evolutionContext(loaded);
  return evolutionOptions(loaded.species.evolutions || [], ctx)
    .map(o => ({ to: o.to, kind: o.kind, ready: o.ready, reasonHe: o.reasonHe,
      item: o.evo.item || null, level: o.evo.level || null,
      happiness: o.evo.happiness || null, time: o.evo.time || null,
      moveType: o.evo.moveType || null, method: o.evo.method || '' }));
}

// If a level/happiness evolution is ready (and not refused), record it
// as pending the player's decision. Returns the pending record.
export async function maybePendingEvolution(instanceId: string) {
  const loaded = await loadInstance(instanceId);
  if (!loaded) return null;
  const existing = parse(loaded.row.pending_evo, null);
  if (existing?.to) return existing;
  const ctx = await evolutionContext(loaded);
  const evo = pickEvolution(loaded.species.evolutions || [], 'level', ctx);
  if (!evo) return null;
  const target = await getSpecies(evo.to);
  const pending = { to: Number(evo.to), from: Number(loaded.row.species_id),
    toName: target?.name || '', fromName: loaded.species.name,
    formId: Number(evo.formId || 0), level: Number(loaded.row.level) };
  await run('UPDATE pokemon_instances SET pending_evo=? WHERE id=?',
    [JSON.stringify(pending), instanceId]);
  return pending;
}

// Queue the evolved form's evolution/current-level moves for the player's
// decision instead of silently filling free slots.
async function queueEvolutionMoves(instanceId: string, row: any, target: any) {
  const queue = normalizePendingMoves(parse(row.pending_moves, []));
  const fresh = evolutionMoves(target.learnset, Number(row.level) || 1,
    parse(row.moves, []), queue);
  if (fresh.length)
    await run('UPDATE pokemon_instances SET pending_moves=? WHERE id=?',
      [JSON.stringify([...queue, ...fresh]), instanceId]);
  return fresh;
}
// Player decision on the head pending move (learn / sacrifice / refuse).
export async function pendingMoveDecision(instanceId: string, approve: boolean, replaceMove?: string) {
  const loaded = await loadInstance(instanceId);
  if (!loaded) return null;
  const r = decidePendingMove(parse(loaded.row.moves, []),
    normalizePendingMoves(parse(loaded.row.pending_moves, [])), approve, replaceMove);
  if (!r.ok) return r;
  await run('UPDATE pokemon_instances SET moves=?, pending_moves=? WHERE id=?',
    [JSON.stringify(r.moves), JSON.stringify(r.queue), instanceId]);
  return r;
}
// Player decision on a pending evolution. Approve evolves now; refuse
// blocks that evolution forever (moves of the evolved form stay locked
// because the species never changes).
export async function evolutionDecision(instanceId: string, approve: boolean) {
  const loaded = await loadInstance(instanceId);
  if (!loaded) return null;
  const pending = parse(loaded.row.pending_evo, null);
  if (!pending?.to) return null;
  await run("UPDATE pokemon_instances SET pending_evo='' WHERE id=?", [instanceId]);
  if (!approve) {
    const refused = [...new Set([...parse(loaded.row.evo_refused, []), Number(pending.to)])];
    await run('UPDATE pokemon_instances SET evo_refused=? WHERE id=?',
      [JSON.stringify(refused), instanceId]);
    return { refused: Number(pending.to), evolvedTo: null };
  }
  const target = await getSpecies(pending.to);
  if (!target) return null;
  await run('UPDATE pokemon_instances SET species_id=?, form_id=? WHERE id=?',
    [pending.to, Number(pending.formId || 0), instanceId]);
  await queueEvolutionMoves(instanceId, loaded.row, target);
  // Shedinja appears alongside Ninjask when Nincada evolves.
  if (Number(loaded.row.species_id) === 290 && Number(pending.to) === 291)
    await createInstance(loaded.row.user_id, 292, loaded.row.level,
      { shiny: !!loaded.row.shiny, origin: 'evolution' }).catch(() => null);
  const after = await loadInstance(instanceId);
  const hp = loaded.pub.hp <= 0 ? 0
    : Math.min(after!.pub.maxHp, loaded.pub.hp + Math.max(0, after!.pub.maxHp - loaded.pub.maxHp));
  await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [hp, instanceId]);
  await bumpStat(loaded.row.user_id, 'evolutions', 1);
  return { refused: null, evolvedTo: Number(pending.to) };
}
export async function checkEvolutionDetailed(instanceId: string, trigger: string,
  itemId?: string, opts: { heldItem?: string | null; force?: boolean } = {}):
  Promise<{ to: number; heldItemConsumed: string | null } | null> {
  const loaded = await loadInstance(instanceId);
  if (!loaded) return null;
  const { row, species } = loaded;
  if ((trigger === 'level' || trigger === 'happiness') && !opts.force) {
    await maybePendingEvolution(instanceId);
    return null;
  }
  const ctx = await evolutionContext(loaded, opts.heldItem);
  const evo = pickEvolution(species.evolutions || [], trigger, ctx, itemId);
  if (!evo) return null;
  const target = await getSpecies(evo.to);
  if (!target) return null;
  await run('UPDATE pokemon_instances SET species_id=?, form_id=? WHERE id=?',
    [evo.to, Number(evo.formId || 0), instanceId]);
  await queueEvolutionMoves(instanceId, row, target);
  if (Number(row.species_id) === 290 && Number(evo.to) === 291)
    await createInstance(row.user_id, 292, row.level,
      { shiny: !!row.shiny, origin: 'evolution' }).catch(() => null);
  const after = await loadInstance(instanceId);
  // Keep the same HP (plus any max-HP gain); fainted stays fainted.
  const hp = loaded.pub.hp <= 0 ? 0
    : Math.min(after!.pub.maxHp, loaded.pub.hp + Math.max(0, after!.pub.maxHp - loaded.pub.maxHp));
  await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [hp, instanceId]);
  await bumpStat(row.user_id, 'evolutions', 1);
  return { to: evo.to,
    heldItemConsumed: trigger === 'trade' && evo.item ? evo.item : null };
}
export async function checkEvolution(instanceId: string, trigger: string, itemId?: string,
  opts: { heldItem?: string | null; force?: boolean } = {}): Promise<number | null> {
  return (await checkEvolutionDetailed(instanceId, trigger, itemId, opts))?.to ?? null;
}

export async function bumpStat(userId: string, key: string, by = 1) {
  const u = await one('SELECT stats FROM users WHERE id=?', [userId]);
  const stats = parse(u?.stats, {});
  stats[key] = (stats[key] || 0) + by;
  await run('UPDATE users SET stats=? WHERE id=?', [JSON.stringify(stats), userId]);
  // Mirror into the current global-reset period. Lifetime stats above keep
  // accumulating for achievements/profile; daily quests read only this
  // per-period counter, so their progress resets with the game day.
  const period = await currentDailyPeriod();
  await run(`INSERT INTO daily_stats (user_id,day,counter,count) VALUES (?,?,?,?)
    ON CONFLICT(user_id,day,counter) DO UPDATE SET count=daily_stats.count+excluded.count`,
    [userId, period.day, String(key).slice(0, 64), by]);
  return stats;
}
const currencyCol = (currency: string) =>
  currency === 'gold' ? 'gold' : currency === 'candies' ? 'candies' : 'silver';
// Atomic conditional debit: succeeds only when the balance covers the
// full amount, in ONE statement (no check-then-act race). Returns the
// new balance, or null when funds are insufficient (nothing charged).
// Every purchase/fee/transfer path must use this instead of reading a
// balance and then subtracting.
export async function tryDebitCurrency(userId: string, currency: string,
  amount: number): Promise<number | null> {
  const col = currencyCol(currency);
  const amt = Math.max(0, Math.floor(Number(amount) || 0));
  if (!amt) {
    const u = await one(`SELECT ${col} AS bal FROM users WHERE id=?`, [userId]);
    return u ? Number(u.bal || 0) : null;
  }
  const rows = await run(
    `UPDATE users SET ${col} = ${col} - ? WHERE id=? AND ${col} >= ? RETURNING ${col} AS bal`,
    [amt, userId, amt]);
  return rows?.length ? Number(rows[0].bal) : null;
}
// Credit (or penalty charge). A negative amount is clamped at zero in
// the same statement, so a balance can never go below zero even when a
// penalty races another charge. Purchases must NOT rely on the clamp —
// they use tryDebitCurrency and abort when it returns null.
export async function addCurrency(userId: string, currency: string, amount: number) {
  const col = currencyCol(currency);
  const amt = Math.floor(Number(amount) || 0);
  const rows = await run(
    `UPDATE users SET ${col} = CASE WHEN ${col} + ? < 0 THEN 0 ELSE ${col} + ? END
     WHERE id=? RETURNING ${col} AS bal`, [amt, amt, userId]);
  return rows?.length ? Number(rows[0].bal) : null;
}
// Central notification creation: kind is stored for UI filtering and the
// recipient's per-kind preference (users.settings.notifPrefs) is enforced
// here, so every call site inherits it.
export async function notify(userId: string, body: string, kind = 'system', image = '') {
  const { sanitizeNotifKind, sanitizeSettings, notifEnabled } = await import('./round2.js');
  const k = sanitizeNotifKind(kind);
  const u = await one('SELECT settings FROM users WHERE id=?', [userId]).catch(() => null);
  if (u && !notifEnabled(sanitizeSettings(parse(u.settings, {})), k)) return;
  const img = String(image || '').slice(0, 500);
  try {
    await run('INSERT INTO notifications (id,user_id,body,kind,image,created_at) VALUES (?,?,?,?,?,?)',
      [uid(), userId, body, k, img, now()]);
  } catch { // pre-migration DB without kind/image columns
    try {
      await run('INSERT INTO notifications (id,user_id,body,kind,created_at) VALUES (?,?,?,?,?)',
        [uid(), userId, body, k, now()]);
    } catch {
      await run('INSERT INTO notifications (id,user_id,body,created_at) VALUES (?,?,?,?)', [uid(), userId, body, now()]);
    }
  }
}
export async function systemChat(body: string) {
  await run('INSERT INTO chat_messages (id,user_id,username,body,kind,created_at) VALUES (?,?,?,?,?,?)',
    [uid(), null, 'מערכת', body, 'system', now()]);
}
