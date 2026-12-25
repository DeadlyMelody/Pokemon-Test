// Audit every move in the game against PokeAPI (the trusted source) and,
// with --write-data, regenerate the canonical snapshot server/src/move-data.ts.
//
//   node scripts/audit-moves.mjs              # compare snapshot + TM catalog
//   node scripts/audit-moves.mjs --write-data # regenerate move-data.ts
//
// The snapshot is the runtime source of truth (getMove returns it first);
// this script proves it still matches PokeAPI and that every TM/HM in the
// shop catalog points at a real canonical move.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://pokeapi.co/api/v2';

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.json();
}

function canonicalFromApi(m) {
  const meta = m.meta || {};
  const out = {
    name: m.name, type: m.type.name, power: m.power, accuracy: m.accuracy,
    pp: m.pp ?? 20, cls: m.damage_class.name, priority: m.priority || 0,
    target: m.target?.name || 'selected-pokemon',
  };
  if (meta.ailment?.name && meta.ailment.name !== 'none') out.ailment = meta.ailment.name;
  if (meta.ailment_chance) out.ailmentChance = meta.ailment_chance;
  if (meta.flinch_chance) out.flinchChance = meta.flinch_chance;
  if (meta.stat_chance) out.statChance = meta.stat_chance;
  if (m.stat_changes?.length)
    out.statChanges = m.stat_changes.map(s => ({ stat: s.stat.name, change: s.change }));
  if (meta.drain) out.drain = meta.drain;
  if (meta.healing) out.healing = meta.healing;
  if (meta.category?.name) out.category = meta.category.name;
  if (meta.min_hits) out.minHits = meta.min_hits;
  if (meta.max_hits) out.maxHits = meta.max_hits;
  if (meta.crit_rate) out.critRate = meta.crit_rate;
  if (m.effect_chance) out.effectChance = m.effect_chance;
  return out;
}

async function fetchAllMoves() {
  const list = await fetchJson(`${API}/move?limit=2000`);
  const names = list.results.map(r => r.name);
  const moves = {};
  for (let i = 0; i < names.length; i += 25) {
    await Promise.all(names.slice(i, i + 25).map(async (name) => {
      try { moves[name] = canonicalFromApi(await fetchJson(`${API}/move/${name}`)); }
      catch (e) { console.warn(`skip ${name}: ${e.message}`); }
    }));
    process.stderr.write(`\rfetched ${Math.min(i + 25, names.length)}/${names.length}`);
  }
  process.stderr.write('\n');
  return moves;
}

function readSnapshot() {
  const src = readFileSync(join(root, 'server/src/move-data.ts'), 'utf8');
  const moves = {};
  for (const line of src.split('\n')) {
    const m = line.match(/^\s*"([^"]+)": (\{.*\}),?$/);
    if (m) moves[m[1]] = JSON.parse(m[2]);
  }
  return moves;
}

const FIELDS = ['type', 'power', 'accuracy', 'pp', 'cls', 'priority', 'target',
  'ailment', 'ailmentChance', 'flinchChance', 'statChance', 'drain', 'healing',
  'category', 'minHits', 'maxHits', 'critRate', 'effectChance'];

const api = await fetchAllMoves();
console.log(`PokeAPI moves: ${Object.keys(api).length}`);

if (process.argv.includes('--write-data')) {
  const header = `// Canonical move data snapshot generated from PokeAPI (https://pokeapi.co/api/v2/move)
// on ${new Date().toISOString().slice(0, 10)}: all ${Object.keys(api).length} moves with type/power/accuracy/PP/class/priority/
// target/ailment+chances/stat changes/drain/healing/category/multi-hit/crit.
// This is the source of truth for move numbers; the DB moves_cache and the
// static fallback catalog in data.ts must never override it.
// Regenerate with scripts/audit-moves.mjs --write-data.
export interface CanonicalMove {
  name: string; type: string; power: number | null; accuracy: number | null;
  pp: number; cls: string; priority: number; target: string;
  ailment?: string; ailmentChance?: number; flinchChance?: number;
  statChance?: number; statChanges?: { stat: string; change: number }[];
  drain?: number; healing?: number; category?: string;
  minHits?: number; maxHits?: number; critRate?: number; effectChance?: number;
}
export const CANONICAL_MOVES: Record<string, CanonicalMove> = {
`;
  const body = Object.values(api)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(m => `  ${JSON.stringify(m.name)}: ${JSON.stringify(m)},`).join('\n');
  writeFileSync(join(root, 'server/src/move-data.ts'), `${header}${body}\n};\n`);
  console.log('wrote server/src/move-data.ts');
  process.exit(0);
}

const snap = readSnapshot();
let diffs = 0;
for (const [name, m] of Object.entries(api)) {
  const s = snap[name];
  if (!s) { console.log(`MISSING in snapshot: ${name}`); diffs++; continue; }
  for (const f of FIELDS) {
    if ((s[f] ?? null) !== (m[f] ?? null)) {
      console.log(`DIFF ${name}.${f}: snapshot=${s[f]} pokeapi=${m[f]}`); diffs++;
    }
  }
  const a = JSON.stringify(s.statChanges || []), b = JSON.stringify(m.statChanges || []);
  if (a !== b) { console.log(`DIFF ${name}.statChanges: snapshot=${a} pokeapi=${b}`); diffs++; }
}
for (const name of Object.keys(snap))
  if (!api[name]) { console.log(`EXTRA in snapshot (not in PokeAPI): ${name}`); diffs++; }
console.log(`snapshot moves: ${Object.keys(snap).length}, diffs: ${diffs}`);

// TM/HM shop catalog: every entry must teach a real canonical move.
const itemsSrc = readFileSync(join(root, 'server/src/tm-catalog.ts'), 'utf8');
const tmRows = [...itemsSrc.matchAll(/\{"n": \d+.*\}/g)].map(m => JSON.parse(m[0]));
const tmMoves = tmRows.map(r => r.move);
const badTm = [...new Set(tmMoves)].filter(m => !api[m]);
console.log(`TM/HM catalog moves: ${new Set(tmMoves).size}, not in PokeAPI: ${badTm.length}${badTm.length ? ' -> ' + badTm.join(', ') : ''}`);
let tmDiffs = 0;
for (const r of tmRows) {
  const m = api[r.move]; if (!m) continue;
  for (const [field, val] of [['type', r.type], ['cls', r.cls], ['power', r.power],
    ['accuracy', r.accuracy], ['pp', r.pp]])
    if ((m[field] || null) !== (val || null)) { // PokeAPI uses power 0 for some status moves
      console.log(`TM DIFF ${r.machine} ${r.move}.${field}: catalog=${val} pokeapi=${m[field]}`);
      tmDiffs++;
    }
}
console.log(`TM catalog field diffs: ${tmDiffs}`);

process.exit(diffs || badTm.length || tmDiffs ? 1 : 0);
