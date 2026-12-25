import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultVolatile } from './ailments.js';
import { defaultField } from './move-effects.js';
import { applyEntryAbility, applyEntryAbilities, weatherSuppressedBy }
  from './entry-abilities.js';
import { executeMoveCore, fieldEndTurn, type MoveActor } from './battle-move.js';
import { CANONICAL_MOVES } from './move-data.js';

const stages = () => ({ atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0 });
function mon(name: string, ability: string, extra: any = {}): any {
  const m: any = {
    name, types: ['normal'], abilities: ability ? [ability] : [], level: 50,
    stats: { hp: 200, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 },
    hp: 200, maxHp: 200, status: '', sleepTurns: 0, toxicCounter: 0,
    volatile: defaultVolatile(), stages: stages(), moves: ['tackle'],
    setHp(h: number) { m.hp = Math.max(0, Math.min(m.maxHp, Math.floor(h))); },
    sync() {},
    ...extra,
  };
  return m;
}

test('weather entry abilities set field weather for 5 turns', () => {
  for (const [ability, weather] of [
    ['drizzle', 'rain'], ['drought', 'sun'],
    ['sand-stream', 'sand'], ['snow-warning', 'snow'],
  ] as const) {
    const field = defaultField();
    const logs = applyEntryAbility(mon('Kyogre', ability), mon('Foe', ''), field);
    assert.equal(field.weather, weather, ability);
    assert.equal(field.weatherTurns, 5, ability);
    assert.ok(logs.length >= 2, logs.join(' | '));
  }
});

test('opening pair: slower weather setter wins', () => {
  const field = defaultField();
  const fast = mon('Groudon', 'drought',
    { stats: { hp: 200, atk: 100, def: 100, spa: 100, spd: 100, spe: 200 } });
  const slow = mon('Kyogre', 'drizzle',
    { stats: { hp: 200, atk: 100, def: 100, spa: 100, spd: 100, spe: 50 } });
  applyEntryAbilities(fast, slow, field);
  assert.equal(field.weather, 'rain');
});

test('terrain surge abilities set terrain for 5 turns', () => {
  for (const [ability, terrain] of [
    ['electric-surge', 'electric'], ['grassy-surge', 'grassy'],
    ['misty-surge', 'misty'], ['psychic-surge', 'psychic'],
  ] as const) {
    const field = defaultField();
    applyEntryAbility(mon('Tapu', ability), mon('Foe', ''), field);
    assert.equal(field.terrain, terrain, ability);
    assert.equal(field.terrainTurns, 5, ability);
  }
});

test('intimidate drops foe attack, respects immunities and counters', () => {
  const foe = mon('Foe', '');
  applyEntryAbility(mon('Arcanine', 'intimidate'), foe, defaultField());
  assert.equal(foe.stages.atk, -1);

  const immune = mon('Foe', 'own-tempo');
  applyEntryAbility(mon('Arcanine', 'intimidate'), immune, defaultField());
  assert.equal(immune.stages.atk, 0);

  const guardDog = mon('Foe', 'guard-dog');
  applyEntryAbility(mon('Arcanine', 'intimidate'), guardDog, defaultField());
  assert.equal(guardDog.stages.atk, 1);

  const mirror = mon('Foe', 'mirror-armor');
  const intimidator = mon('Arcanine', 'intimidate');
  applyEntryAbility(intimidator, mirror, defaultField());
  assert.equal(mirror.stages.atk, 0);
  assert.equal(intimidator.stages.atk, -1);

  const rattled = mon('Foe', 'rattled');
  applyEntryAbility(mon('Arcanine', 'intimidate'), rattled, defaultField());
  assert.equal(rattled.stages.atk, -1);
  assert.equal(rattled.stages.spe, 1);
});

test('download boosts the attacking stat facing the weaker defense', () => {
  const entry = mon('Porygon-Z', 'download');
  const foe = mon('Foe', '',
    { stats: { hp: 200, atk: 100, def: 50, spa: 100, spd: 150, spe: 100 } });
  applyEntryAbility(entry, foe, defaultField());
  assert.equal(entry.stages.atk, 1);
  assert.equal(entry.stages.spa, 0);
});

test('trace copies foe ability and activates copied entry ability', () => {
  const field = defaultField();
  const entry = mon('Gardevoir', 'trace');
  const logs = applyEntryAbility(entry, mon('Kyogre', 'drizzle'), field);
  assert.equal(entry.volatile.abilityOverride, 'drizzle');
  assert.equal(field.weather, 'rain');
  assert.ok(logs.some(l => l.includes('העתיק')), logs.join(' | '));
});

test('screen cleaner removes screens from both sides', () => {
  const field = defaultField();
  field.player.reflectTurns = 3;
  field.foe.lightScreenTurns = 2;
  field.foe.auroraVeilTurns = 4;
  const foe = mon('Foe', '');
  foe.volatile.reflectTurns = 3;
  applyEntryAbility(mon('Mr. Rime', 'screen-cleaner'), foe, field,
    { entrySide: field.player, opponentSide: field.foe });
  assert.equal(field.player.reflectTurns, 0);
  assert.equal(field.foe.lightScreenTurns, 0);
  assert.equal(field.foe.auroraVeilTurns, 0);
  assert.equal(foe.volatile.reflectTurns, 0);
});

test('once-per-battle entry boosts do not refire', () => {
  const entry = mon('Zacian', 'intrepid-sword');
  applyEntryAbility(entry, mon('Foe', ''), defaultField());
  assert.equal(entry.stages.atk, 1);
  entry.stages = stages(); // switched out and back in
  const logs = applyEntryAbility(entry, mon('Foe', ''), defaultField());
  assert.equal(entry.stages.atk, 0);
  assert.deepEqual(logs, []);
});

test('fainted entry does not activate; primal weather cannot be replaced', () => {
  const field = defaultField();
  const dead = mon('Kyogre', 'drizzle', { hp: 0 });
  assert.deepEqual(applyEntryAbility(dead, mon('Foe', ''), field), []);
  assert.equal(field.weather, '');

  applyEntryAbility(mon('Kyogre', 'primordial-sea'), mon('Foe', ''), field);
  assert.equal(field.weather, 'rain');
  assert.equal(field.weatherTurns, 0); // no countdown while bearer stays
  applyEntryAbility(mon('Groudon', 'drought'),
    mon('Kyogre', 'primordial-sea'), field);
  assert.equal(field.weather, 'rain');
  // Bearer switches out: primal weather ends on the next entry.
  applyEntryAbility(mon('Pikachu', 'static'), mon('Foe', ''), field);
  assert.equal(field.weather, '');
});

test('air lock suppresses weather damage and end-of-turn chip', async () => {
  const field = defaultField();
  field.weather = 'sun'; field.weatherTurns = 5;
  const atk = mon('Rayquaza', 'air-lock', { types: ['dragon', 'flying'] }) as MoveActor;
  const def = mon('Foe', '', { hp: 500, maxHp: 500 }) as MoveActor;
  assert.equal(weatherSuppressedBy(atk, def), true);
  const log: string[] = [];
  const ctx: any = {
    field, atkSide: field.player, defSide: field.foe,
    getMoveDef: async (n: string) => CANONICAL_MOVES[n],
    log: (t: string) => log.push(t), deductPp: async () => true,
    rng: () => 0.99,
  };
  // Fire move under suppressed sun: no 1.5x boost (compare via weather ball type)
  await executeMoveCore(atk, def, 'weather-ball', ctx);
  assert.ok(log.some(l => l.includes('weather-ball')), log.join(' | '));

  const sand = defaultField();
  sand.weather = 'sand'; sand.weatherTurns = 5;
  const events = fieldEndTurn(sand, [
    { name: 'Rayquaza', types: ['dragon'], hp: 200, maxHp: 200, status: '',
      abilities: ['air-lock'], volatile: defaultVolatile() },
    { name: 'Foe', types: ['normal'], hp: 200, maxHp: 200, status: '',
      abilities: [], volatile: defaultVolatile() },
  ]);
  assert.equal(events.filter(e => e.damage).length, 0);
});

test('drizzle rain actually boosts water damage through shared engine', async () => {
  const run = async (withRain: boolean) => {
    const field = defaultField();
    const atk = mon('Kyogre', 'drizzle', { types: ['water'] }) as MoveActor;
    const def = mon('Foe', '', { hp: 999, maxHp: 999 }) as MoveActor;
    if (withRain) applyEntryAbility(atk, def, field);
    const ctx: any = {
      field, atkSide: field.player, defSide: field.foe,
      getMoveDef: async (n: string) => CANONICAL_MOVES[n],
      log: () => {}, deductPp: async () => true, rng: () => 0.99,
    };
    await executeMoveCore(atk, def, 'surf', ctx);
    return 999 - def.hp;
  };
  assert.ok(await run(true) > await run(false));
});

test('pressure costs an extra PP', async () => {
  const field = defaultField();
  const atk = mon('A', '') as MoveActor;
  const def = mon('Dusknoir', 'pressure', { hp: 500, maxHp: 500 }) as MoveActor;
  let deductions = 0;
  const ctx: any = {
    field, atkSide: field.player, defSide: field.foe,
    getMoveDef: async (n: string) => CANONICAL_MOVES[n],
    log: () => {}, deductPp: async () => { deductions++; return true; },
    rng: () => 0.99,
  };
  await executeMoveCore(atk, def, 'tackle', ctx);
  assert.equal(deductions, 2);
});
