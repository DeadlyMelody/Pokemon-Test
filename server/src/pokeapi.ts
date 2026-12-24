// PokeAPI integration: local seed fallback + full background sync of all
// 1,025 species into species_cache (stats, types, abilities, learnsets,
// evolution chains with requirements, sprites).
import { one, run, now } from './db.js';
import { SPECIES_SEED, learnsetFor, spriteUrl, artworkUrl, MOVES } from './data.js';

const API = 'https://pokeapi.co/api/v2';
export const parse = (v: any, fallback: any) => { try { return typeof v === 'string' ? JSON.parse(v) : (v ?? fallback); } catch { return fallback; } };

export async function seedLocalSpecies() {
  const existing = await one('SELECT COUNT(*) AS c FROM species_cache');
  if (Number(existing?.c || 0) > 0) return 0;
  let n = 0;
  for (const [id, name, he, types, stats, capture, gen, legendary, evolutions] of SPECIES_SEED) {
    const base = { hp: stats[0], atk: stats[1], def: stats[2], spa: stats[3], spd: stats[4], spe: stats[5] };
    await run(`INSERT INTO species_cache (id,name,hebrew_name,types,base_stats,abilities,learnset,evolutions,capture_rate,generation,is_legendary,sprite,sprite_shiny,artwork,synced_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id, name, he, JSON.stringify(types), JSON.stringify(base), '[]', JSON.stringify(learnsetFor(types)),
       JSON.stringify(evolutions), capture, gen, legendary, spriteUrl(id), spriteUrl(id, true), artworkUrl(id), 0]);
    n++;
  }
  for (const m of Object.values(MOVES)) {
    await run('INSERT INTO moves_cache (name,type,power,accuracy,pp,damage_class,ailment,ailment_chance,flinch_chance,stat_chance,stat_changes,target,priority,drain,healing,synced_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0) ON CONFLICT(name) DO NOTHING',
      [m.name, m.type, m.power, m.accuracy, m.pp, m.cls, m.ailment || '', m.ailmentChance ?? null,
       m.flinchChance ?? null, m.statChance ?? null, JSON.stringify(m.statChanges || []),
       m.target || '', m.priority || 0, m.drain || 0, m.healing || 0]);
  }
  return n;
}

async function fetchJson(url: string) {
  const r = await fetch(url, { headers: { 'User-Agent': 'pokenerds/1.0' } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}

// Full evolution requirements from a PokeAPI chain: EVERY alternative
// (deduped across version groups), with every condition field the audit
// found (docs/evolutions-audit.md). Special triggers are normalized to
// playable equivalents: spin/use-move/recoil/take-damage/crits/steps/
// coins/candies/towers become level-up with their item/move condition,
// so no species is stuck with an impossible evolution.
const SPECIAL_TRIGGER_LEVEL = new Set(['spin', 'use-move', 'recoil-damage',
  'take-damage', 'three-critical-hits', 'strong-style-move',
  'agile-style-move', 'in-battle-level-up', 'three-defeated-bisharp',
  'meltan-candies', 'gimmighoul-coins', 'tower-of-darkness',
  'tower-of-waters', 'shed']);
function evoRequirements(chainNode: any, out: any[] = []) {
  for (const next of chainNode.evolves_to || []) {
    const toId = Number(String(next.species.url).split('/').filter(Boolean).pop());
    const fromId = Number(String(chainNode.species.url).split('/').filter(Boolean).pop());
    const seen = new Set<string>();
    for (const details of next.evolution_details || [{}]) {
      const trigger = details.trigger?.name || 'level-up';
      const evo: any = {
        from: fromId, to: toId,
        method: SPECIAL_TRIGGER_LEVEL.has(trigger) ? 'level-up' : trigger,
        trigger,
        level: details.min_level ?? null,
        item: details.item?.name || null,
        heldItem: details.held_item?.name || null,
        happiness: details.min_happiness ?? null,
        time: details.time_of_day || null,
        moveType: details.known_move_type?.name || null,
        knownMove: details.known_move?.name || details.used_move?.name || null,
        location: details.location?.name || null,
        gender: details.gender === 1 ? 'female' : details.gender === 2 ? 'male' : null,
        relativeStats: details.relative_physical_stats ?? null,
        partySpecies: details.party_species
          ? Number(String(details.party_species.url).split('/').filter(Boolean).pop()) : null,
        partyType: details.party_type?.name || null,
        tradeSpecies: details.trade_species
          ? Number(String(details.trade_species.url).split('/').filter(Boolean).pop()) : null,
        rain: !!details.needs_overworld_rain,
        upsideDown: !!details.turn_upside_down,
        beauty: details.min_beauty ?? null,
        affection: details.min_affection ?? null,
        nearRock: !!details.near_special_rock,
        region: details.region?.name || null,
        formId: details.evolved_pokemon_form
          ? Number(String(details.evolved_pokemon_form.url).split('/').filter(Boolean).pop()) : null,
        requiredFormId: details.required_pokemon_form
          ? Number(String(details.required_pokemon_form.url).split('/').filter(Boolean).pop()) : null,
        condition: details.condition_expression
          ? { chance: details.condition_expression.percentage_chance ?? null } : null,
      };
      // Milcery spin: the held sweet decides the Alcremie form; make it a
      // plain use-item evolution with that sweet.
      if (trigger === 'spin' && evo.heldItem) {
        evo.method = 'use-item'; evo.item = evo.heldItem; evo.heldItem = null;
      }
      // Location-only evolutions (Magneton, Nosepass, Eevee moss/ice…)
      // also have stone alternatives in newer games; keep both, but a
      // location we cannot reproduce must not block the stone path.
      const key = JSON.stringify(evo);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(evo);
    }
    evoRequirements(next, out);
  }
  return out;
}

export async function syncSpeciesRange(from: number, to: number, log = console.log) {
  let done = 0;
  for (let id = from; id <= to; id++) {
    try {
      const [poke, species] = await Promise.all([
        fetchJson(`${API}/pokemon/${id}`),
        fetchJson(`${API}/pokemon-species/${id}`),
      ]);
      const statMap: any = { hp: 'hp', attack: 'atk', defense: 'def', 'special-attack': 'spa', 'special-defense': 'spd', speed: 'spe' };
      const base: any = {}; const evYield: any = {};
      for (const s of poke.stats) { base[statMap[s.stat.name]] = s.base_stat;
        if (s.effort) evYield[statMap[s.stat.name]] = s.effort; }
      const learnset = (poke.moves || []).flatMap((m: any) =>
        (m.version_group_details || [])
          .filter((d: any) => d.move_learn_method.name === 'level-up')
          .map((d: any) => ({ level: d.level_learned_at, move: m.move.name })))
        .sort((a: any, b: any) => a.level - b.level)
        .filter((v: any, i: number, arr: any[]) => arr.findIndex(x => x.move === v.move) === i)
        .slice(0, 40);
      let evolutions: any[] = [];
      try {
        if (species.evolution_chain?.url) {
          const chain = await fetchJson(species.evolution_chain.url);
          evolutions = evoRequirements(chain.chain).filter(e => e.from === id);
        }
      } catch { /* keep empty */ }
      const flavor = (species.flavor_text_entries || []).find((f: any) => f.language.name === 'en')?.flavor_text?.replace(/\s+/g, ' ') || '';
      const genus = (species.genera || []).find((g: any) => g.language.name === 'en')?.genus || '';
      const gen = Number(String(species.generation?.url || '').split('/').filter(Boolean).pop() || 1);
      const existing = await one('SELECT hebrew_name FROM species_cache WHERE id=?', [id]);
      await run(`INSERT INTO species_cache (id,name,hebrew_name,types,base_stats,abilities,learnset,evolutions,capture_rate,generation,is_legendary,is_mythical,height,weight,base_experience,flavor,genus,sprite,sprite_shiny,artwork,synced_at,ev_yield,gender_rate)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET name=excluded.name, types=excluded.types, base_stats=excluded.base_stats,
          abilities=excluded.abilities, learnset=excluded.learnset, evolutions=excluded.evolutions,
          capture_rate=excluded.capture_rate, generation=excluded.generation, is_legendary=excluded.is_legendary,
          is_mythical=excluded.is_mythical, height=excluded.height, weight=excluded.weight,
          base_experience=excluded.base_experience, flavor=excluded.flavor, genus=excluded.genus,
          sprite=excluded.sprite, sprite_shiny=excluded.sprite_shiny, artwork=excluded.artwork, synced_at=excluded.synced_at, ev_yield=excluded.ev_yield, gender_rate=excluded.gender_rate`,
        [id, poke.name, existing?.hebrew_name || '', JSON.stringify(poke.types.map((t: any) => t.type.name)),
         JSON.stringify(base), JSON.stringify(poke.abilities.map((a: any) => a.ability.name)),
         JSON.stringify(learnset.length ? learnset : learnsetFor(poke.types.map((t: any) => t.type.name))),
         JSON.stringify(evolutions), species.capture_rate ?? 45, gen,
         species.is_legendary ? 1 : 0, species.is_mythical ? 1 : 0, poke.height, poke.weight,
         poke.base_experience || 64, flavor, genus,
         poke.sprites?.front_default || spriteUrl(id), poke.sprites?.front_shiny || spriteUrl(id, true),
         poke.sprites?.other?.['official-artwork']?.front_default || artworkUrl(id), now(), JSON.stringify(evYield),
         species.gender_rate == null ? null : Number(species.gender_rate)]);
      done++;
      if (id % 50 === 0) log(`[pokeapi] synced ${id}/1025`);
    } catch (e: any) {
      log(`[pokeapi] species ${id} failed: ${e.message}`);
    }
  }
  return done;
}

export async function syncAllSpecies(log = console.log) {
  const row = await one('SELECT COUNT(*) AS c FROM species_cache WHERE synced_at > 0');
  const evMissing = await one("SELECT COUNT(*) AS c FROM species_cache WHERE synced_at > 0 AND (ev_yield IS NULL OR ev_yield = '{}')");
  const genderMissing = await one("SELECT COUNT(*) AS c FROM species_cache WHERE synced_at > 0 AND gender_rate IS NULL").catch(() => ({ c: 0 }));
  if (Number(row?.c || 0) >= 1025 && Number(evMissing?.c || 0) <= 100
    && Number(genderMissing?.c || 0) <= 100) { log('[pokeapi] already fully synced'); return; }
  log('[pokeapi] starting background sync of 1025 species…');
  // Small parallel chunks to be polite to the API.
  for (let start = 1; start <= 1025; start += 40) {
    await syncSpeciesRange(start, Math.min(1025, start + 39), log);
  }
  log('[pokeapi] sync complete');
}

const moveMemCache = new Map<string, any>();
export async function getMove(name: string) {
  if (moveMemCache.has(name)) return moveMemCache.get(name);
  const cached = await one('SELECT * FROM moves_cache WHERE name=?', [name]);
  // Rows synced before meta columns existed have ailment_chance NULL and
  // would lose their real secondary chance — refetch those once. Static
  // catalog rows merge their canonical chances over the cached row.
  if (cached && (cached.ailment_chance != null || MOVES[name])) {
    const m = { ...(MOVES[name] || {}), ...normalizeMove(cached) };
    if (cached.ailment_chance == null && MOVES[name]) {
      m.ailmentChance = MOVES[name].ailmentChance; m.flinchChance = MOVES[name].flinchChance;
      m.statChance = MOVES[name].statChance; m.statChanges = MOVES[name].statChanges;
      m.target = MOVES[name].target; m.priority = MOVES[name].priority;
    }
    moveMemCache.set(name, m); return m;
  }
  try {
    const m = await fetchJson(`${API}/move/${name}`);
    const row = {
      name: m.name, type: m.type.name, power: m.power, accuracy: m.accuracy, pp: m.pp,
      damage_class: m.damage_class.name, ailment: m.meta?.ailment?.name === 'none' ? '' : (m.meta?.ailment?.name || ''),
      ailment_chance: m.meta?.ailment_chance ?? 0, flinch_chance: m.meta?.flinch_chance ?? 0,
      stat_chance: m.meta?.stat_chance ?? 0,
      stat_changes: JSON.stringify((m.stat_changes || []).map((c: any) => ({ stat: c.stat.name, change: c.change }))),
      target: m.target?.name || '', priority: m.priority || 0,
      drain: m.meta?.drain || 0, healing: m.meta?.healing || 0,
    };
    await run(`INSERT INTO moves_cache (name,type,power,accuracy,pp,damage_class,ailment,ailment_chance,flinch_chance,stat_chance,stat_changes,target,priority,drain,healing,synced_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(name) DO UPDATE SET type=excluded.type,power=excluded.power,
      accuracy=excluded.accuracy,pp=excluded.pp,damage_class=excluded.damage_class,ailment=excluded.ailment,
      ailment_chance=excluded.ailment_chance,flinch_chance=excluded.flinch_chance,stat_chance=excluded.stat_chance,
      stat_changes=excluded.stat_changes,target=excluded.target,priority=excluded.priority,
      drain=excluded.drain,healing=excluded.healing,synced_at=excluded.synced_at`,
      [row.name, row.type, row.power, row.accuracy, row.pp, row.damage_class, row.ailment,
       row.ailment_chance, row.flinch_chance, row.stat_chance, row.stat_changes, row.target,
       row.priority, row.drain, row.healing, now()]);
    const m2 = normalizeMove(row); moveMemCache.set(name, m2); return m2;
  } catch {
    if (MOVES[name]) return MOVES[name];
    return { name, type: 'normal', power: 40, accuracy: 100, pp: 20, cls: 'physical' };
  }
}
function normalizeMove(r: any) {
  return { name: r.name, type: r.type, power: r.power, accuracy: r.accuracy, pp: r.pp, cls: r.damage_class,
    ailment: r.ailment || undefined, ailmentChance: r.ailment_chance ?? undefined,
    flinchChance: r.flinch_chance ?? undefined, statChance: r.stat_chance ?? undefined,
    statChanges: parse(r.stat_changes, []), target: r.target || undefined, priority: r.priority || 0,
    drain: r.drain || 0, healing: r.healing || 0 };
}
