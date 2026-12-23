// In-memory species index: the Pokedex list used to re-read all 1,025
// species from the DB (full learnsets/flavor JSON), re-serialize them twice
// and recompute obtain-methods (which rescanned the whole pool per zone
// per species — ~1.4s locally, several seconds on the free tier) on EVERY
// request: every keystroke, filter and page change. Now the heavy work
// happens once per data change; requests filter a precomputed slim list.
import { q, one } from './db.js';
import { loadAllSpecies, STAT_KEYS } from './game.js';
import { REGIONS, speciesZones } from './data.js';
import { rarityKey, rarityLabel, obtainMethods } from './guide.js';
import { SPECIAL_FORMS } from './forms.js';

const formSprite = (id: number) =>
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
const formArtwork = (id: number) =>
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;

// Only the fields the Pokedex grid / filters actually use. The full record
// (learnset, evolutions, flavor…) is served by /api/species/:id.
function slim(s: any, extra: any = {}) {
  return {
    id: s.id, baseId: extra.baseId, name: s.name, hebrew: s.hebrew, types: s.types,
    bst: s.bst, base: { spe: s.base?.spe || 0 }, generation: s.generation,
    legendary: !!s.legendary, mythical: !!s.mythical,
    sprite: s.sprite, artwork: s.artwork,
    zones: extra.zones ?? speciesZones(s), region: REGIONS[s.generation] || '',
    rarity: rarityKey(s), rarityHe: rarityLabel(s),
    obtain: extra.obtain, form: extra.form || '', isCustom: !!s.isCustom,
  };
}

export interface SpeciesIndex {
  all: any[];            // full serialized species (detail/guide/collections)
  byId: Map<number, any>;
  baseList: any[];       // slim, without per-user `caught`
  formList: any[];
  global: any;           // global stats, without per-user caughtCount
}

let cache: SpeciesIndex | null = null;
let fingerprint = '';
let checkedAt = 0;
let building: Promise<SpeciesIndex> | null = null;

async function build(): Promise<SpeciesIndex> {
  // Cache + admin override layer + custom species (hidden excluded).
  const all = await loadAllSpecies();
  const byId = new Map(all.map((s: any) => [s.id, s]));
  // Obtain-methods precomputed once here (the expensive part).
  const baseList = all.map((s: any) => slim(s, { obtain: obtainMethods(s, all) }));
  const slimById = new Map(baseList.map((s: any) => [s.id, s]));
  const formList = SPECIAL_FORMS.filter(f => slimById.has(f.baseId)).map(f => {
    const b = slimById.get(f.baseId);
    return {
      ...b, id: f.formId, baseId: f.baseId, name: f.name, form: f.kind,
      types: f.types, base: { spe: f.base.spe },
      bst: Object.values(f.base).reduce((a: number, n: any) => a + n, 0),
      sprite: formSprite(f.formId), artwork: formArtwork(f.formId),
      zones: [] as string[], obtain: ['nowild'],
    };
  });
  const avg = (k: string) => Math.round(
    all.reduce((s: number, x: any) => s + (k === 'bst' ? x.bst : x.base[k] || 0), 0)
    / Math.max(1, all.length));
  const top = (score: (s: any) => number) => {
    let best: any = null;
    for (const s of all) if (!best || score(s) > score(best)) best = s;
    return best ? slim(best, { obtain: [] }) : null;
  };
  const global = {
    count: all.length, avgBst: avg('bst'),
    avg: Object.fromEntries(STAT_KEYS.map(k => [k, avg(k)])),
    strongest: top(s => s.bst),
    fastest: top(s => s.base.spe),
    tankiest: top(s => s.base.hp + s.base.def + s.base.spd),
    typeCounts: all.reduce((acc: any, s: any) => {
      for (const t of s.types) acc[t] = (acc[t] || 0) + 1; return acc;
    }, {}),
    genCounts: all.reduce((acc: any, s: any) => {
      acc[s.generation] = (acc[s.generation] || 0) + 1; return acc;
    }, {}),
    megaCount: SPECIAL_FORMS.filter(f => f.kind === 'mega').length,
    primalCount: SPECIAL_FORMS.filter(f => f.kind === 'primal').length,
  };
  return { all, byId, baseList, formList, global };
}

export async function getSpeciesIndex(): Promise<SpeciesIndex> {
  // Cheap fingerprint re-check at most every 15s: rebuilds only when the
  // background PokeAPI sync actually changed the data.
  if (cache && Date.now() - checkedAt < 15_000) return cache;
  const row = await one(
    'SELECT COUNT(*) AS c, COALESCE(MAX(synced_at),0) AS m FROM species_cache');
  const ov = await one(
    'SELECT COUNT(*) AS c, COALESCE(MAX(updated_at),0) AS m FROM species_overrides').catch(() => null);
  const fp = `${row?.c || 0}:${row?.m || 0}:${ov?.c || 0}:${ov?.m || 0}`;
  checkedAt = Date.now();
  if (cache && fp === fingerprint) return cache;
  if (!building) {
    building = build().then(idx => {
      cache = idx; fingerprint = fp; building = null; return idx;
    }).catch(e => { building = null; throw e; });
  }
  return building;
}

// Warm the cache at startup so the first Pokedex open is already fast.
export function warmSpeciesIndex() {
  getSpeciesIndex().catch(e => console.error('[species-index] warm failed', e));
}

// Admin species edits take effect immediately, not after the 15s check.
export function invalidateSpeciesIndex() { cache = null; fingerprint = ''; checkedAt = 0; }
