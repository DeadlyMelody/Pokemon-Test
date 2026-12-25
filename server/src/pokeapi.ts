// PokeAPI integration: local seed fallback + full background sync of all
// 1,025 species into species_cache (stats, types, abilities, learnsets,
// evolution chains with requirements, sprites).
import { one, run, now } from './db.js';
import { SPECIES_SEED, learnsetFor, spriteUrl, artworkUrl, MOVES } from './data.js';
import { CANONICAL_MOVES } from './move-data.js';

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


// Learnset from the LATEST version group the species appears in (not a
// merge of every generation at the earliest level, and no 40-move slice
// dropping the highest-level moves). TM compatibility = machine moves in
// Scarlet/Violet (the game's TM catalog generation), falling back to the
// latest group with machines.
const VERSION_GROUP_ORDER = ['scarlet-violet', 'legends-arceus',
  'brilliant-diamond-and-shining-pearl', 'sword-shield', 'lets-go-pikachu-lets-go-eevee',
  'ultra-sun-ultra-moon', 'sun-moon', 'omega-ruby-alpha-sapphire', 'x-y',
  'black-2-white-2', 'black-white', 'heartgold-soulsilver', 'platinum',
  'diamond-pearl', 'firered-leafgreen', 'emerald', 'ruby-sapphire',
  'crystal', 'gold-silver', 'yellow', 'red-blue'];
export function learnsetsFromMoves(moves: any[]): { learnset: any[]; tmMoves: string[] } {
  const byGroup = new Map<string, { level: any[]; machine: string[] }>();
  for (const m of moves || []) {
    for (const d of m.version_group_details || []) {
      const g = d.version_group.name;
      if (!byGroup.has(g)) byGroup.set(g, { level: [], machine: [] });
      const entry = byGroup.get(g)!;
      if (d.move_learn_method.name === 'level-up')
        entry.level.push({ level: d.level_learned_at, move: m.move.name });
      if (d.move_learn_method.name === 'machine')
        entry.machine.push(m.move.name);
    }
  }
  const pickGroup = (kind: 'level' | 'machine') => {
    for (const g of VERSION_GROUP_ORDER)
      if (byGroup.get(g)?.[kind]?.length) return byGroup.get(g)![kind];
    for (const entry of byGroup.values()) if (entry[kind].length) return entry[kind];
    return [];
  };
  const seen = new Set<string>();
  const learnset = (pickGroup('level') as any[])
    .sort((a, b) => a.level - b.level)
    .filter(l => !seen.has(l.move) && seen.add(l.move));
  const tmMoves = [...new Set(pickGroup('machine') as string[])];
  return { learnset, tmMoves };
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
      const { learnset, tmMoves } = learnsetsFromMoves(poke.moves || []);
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
      await run(`INSERT INTO species_cache (id,name,hebrew_name,types,base_stats,abilities,learnset,evolutions,capture_rate,generation,is_legendary,is_mythical,height,weight,base_experience,flavor,genus,sprite,sprite_shiny,artwork,synced_at,ev_yield,gender_rate,tm_moves)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET name=excluded.name, types=excluded.types, base_stats=excluded.base_stats,
          abilities=excluded.abilities, learnset=excluded.learnset, evolutions=excluded.evolutions,
          capture_rate=excluded.capture_rate, generation=excluded.generation, is_legendary=excluded.is_legendary,
          is_mythical=excluded.is_mythical, height=excluded.height, weight=excluded.weight,
          base_experience=excluded.base_experience, flavor=excluded.flavor, genus=excluded.genus,
          sprite=excluded.sprite, sprite_shiny=excluded.sprite_shiny, artwork=excluded.artwork, synced_at=excluded.synced_at, ev_yield=excluded.ev_yield, gender_rate=excluded.gender_rate, tm_moves=excluded.tm_moves`,
        [id, poke.name, existing?.hebrew_name || '', JSON.stringify(poke.types.map((t: any) => t.type.name)),
         JSON.stringify(base), JSON.stringify(poke.abilities.map((a: any) => a.ability.name)),
         JSON.stringify(learnset.length ? learnset : learnsetFor(poke.types.map((t: any) => t.type.name))),
         JSON.stringify(evolutions), species.capture_rate ?? 45, gen,
         species.is_legendary ? 1 : 0, species.is_mythical ? 1 : 0, poke.height, poke.weight,
         poke.base_experience || 64, flavor, genus,
         poke.sprites?.front_default || spriteUrl(id), poke.sprites?.front_shiny || spriteUrl(id, true),
         poke.sprites?.other?.['official-artwork']?.front_default || artworkUrl(id), now(), JSON.stringify(evYield),
         species.gender_rate == null ? null : Number(species.gender_rate), JSON.stringify(tmMoves)]);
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
  const tmMissing = await one("SELECT COUNT(*) AS c FROM species_cache WHERE synced_at > 0 AND (tm_moves IS NULL OR tm_moves = '[]')").catch(() => ({ c: 0 }));
  if (Number(row?.c || 0) >= 1025 && Number(evMissing?.c || 0) <= 100
    && Number(genderMissing?.c || 0) <= 100 && Number(tmMissing?.c || 0) <= 100) {
    log('[pokeapi] already fully synced');
    await syncFormLearnsets(log).catch(() => {});
    return;
  }
  log('[pokeapi] starting background sync of 1025 species…');
  // Small parallel chunks to be polite to the API.
  for (let start = 1; start <= 1025; start += 40) {
    await syncSpeciesRange(start, Math.min(1025, start + 39), log);
  }
  await syncFormLearnsets(log).catch(() => {});
  log('[pokeapi] sync complete');
}

const moveMemCache = new Map<string, any>();
export async function getMove(name: string) {
  // Canonical PokeAPI snapshot first: every move's type/power/accuracy/PP/
  // priority/target/ailment/chances/drain/healing/category/multi-hit/crit
  // is correct offline, and stale DB rows can never override it.
  const canonical = CANONICAL_MOVES[name];
  if (canonical) return { ...canonical };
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

// Form learnsets (mega/primal/Rotom/Deoxys/Zacian/regional…): each form's
// own level-up + TM lists from PokeAPI pokemon/{formName}, so a form
// learns its form moves — not only the base species list.
export async function syncFormLearnsets(log = console.log) {
  const { FORM_CHANGES } = await import('./form-changes.js');
  const { EVOLUTION_FORMS } = await import('./evolution-forms.js');
  const names = [...new Set([
    ...FORM_CHANGES.filter(f => !f.formIdKind).map(f => f.formName),
    ...EVOLUTION_FORMS.map(f => f.formName),
  ])];
  const existing = await one('SELECT COUNT(*) AS c FROM form_learnsets').catch(() => ({ c: 0 }));
  if (Number(existing?.c || 0) >= names.length * 0.9) return 0;
  let done = 0;
  for (let i = 0; i < names.length; i += 20) {
    await Promise.all(names.slice(i, i + 20).map(async (name) => {
      try {
        const poke = await fetchJson(`${API}/pokemon/${name}`);
        const { learnset, tmMoves } = learnsetsFromMoves(poke.moves || []);
        await run(`INSERT INTO form_learnsets (form_name,learnset,tm_moves,synced_at)
          VALUES (?,?,?,?) ON CONFLICT(form_name) DO UPDATE SET
          learnset=excluded.learnset, tm_moves=excluded.tm_moves, synced_at=excluded.synced_at`,
          [name, JSON.stringify(learnset), JSON.stringify(tmMoves), now()]);
        done++;
      } catch { /* form not in PokeAPI pokemon namespace */ }
    }));
  }
  log(`[pokeapi] form learnsets synced: ${done}/${names.length}`);
  return done;
}
export async function formLearnset(formName: string) {
  if (!formName) return null;
  const row = await one('SELECT * FROM form_learnsets WHERE form_name=?', [formName])
    .catch(() => null);
  return row ? { learnset: parse(row.learnset, []), tmMoves: parse(row.tm_moves, []) } : null;
}
