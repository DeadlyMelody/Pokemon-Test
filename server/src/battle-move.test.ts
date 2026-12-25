import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CANONICAL_MOVES } from './move-data.js';
import { defaultVolatile } from './ailments.js';
const defaultStages = () => ({ atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0 });
import { defaultField, movesAfterFormChange, hazardOnSwitch, ohkoAccuracy, rollHits, critChance } from './move-effects.js';
import { executeMoveCore, type MoveActor, type MoveContext } from './battle-move.js';
import { learnsetsFromMoves } from './pokeapi.js';

function actor(name: string, types: string[], hp = 200, extra: any = {}): MoveActor {
  const a: any = {
    name, types, abilities: [], level: 50,
    stats: { hp, atk: 120, def: 100, spa: 120, spd: 100, spe: 100 },
    hp, maxHp: hp, status: '', sleepTurns: 0, toxicCounter: 0,
    volatile: defaultVolatile(), stages: defaultStages(),
    moves: ['tackle'], happiness: 255, weightHg: 500,
    setHp(h: number) { a.hp = Math.max(0, Math.min(a.maxHp, Math.floor(h))); },
    sync() {},
    ...extra,
  };
  return a;
}
function ctx(log: string[] = [], rng: () => number = () => 0.5): MoveContext {
  const field = defaultField();
  return {
    field, atkSide: field.player, defSide: field.foe,
    getMoveDef: async (n: string) => CANONICAL_MOVES[n],
    log: (t: string) => log.push(t),
    deductPp: async () => true,
    rng,
  };
}

test('canonical snapshot covers all PokeAPI moves with real PP/priority', () => {
  assert.equal(Object.keys(CANONICAL_MOVES).length, 938);
  assert.equal(CANONICAL_MOVES['protect'].priority, 4);
  assert.equal(CANONICAL_MOVES['snore'].cls, 'special'); // Snore is special canonically
  assert.equal(CANONICAL_MOVES['night-shade'].power, null);
  assert.equal(CANONICAL_MOVES['false-swipe'].power, 40);
  assert.equal(CANONICAL_MOVES['tackle'].pp, 35);
});

test('False Swipe leaves 1 HP through the shared engine', async () => {
  const atk = actor('A', ['normal'], 200, { stats: { hp: 200, atk: 999, def: 100, spa: 100, spd: 100, spe: 100 } });
  const def = actor('B', ['normal'], 30);
  await executeMoveCore(atk, def, 'false-swipe', ctx([], () => 0.99));
  assert.equal(def.hp, 1);
});

test('recoil moves hurt the user (drain < 0 was ignored before)', async () => {
  const atk = actor('A', ['normal'], 300);
  const def = actor('B', ['normal'], 300);
  await executeMoveCore(atk, def, 'double-edge', ctx([], () => 0.99));
  assert.ok(def.hp < 300, 'defender took damage');
  assert.ok(atk.hp < 300, 'attacker took recoil');
});

test('drain moves heal the user', async () => {
  const atk = actor('A', ['grass'], 200); atk.hp = 100;
  const def = actor('B', ['water'], 300);
  await executeMoveCore(atk, def, 'giga-drain', ctx([], () => 0.99));
  assert.ok(def.hp < 300);
  assert.ok(atk.hp > 100, 'attacker healed from drain');
});

test('multi-hit rolls 2-5 and deals damage', async () => {
  const move = CANONICAL_MOVES['double-slap'];
  assert.equal(rollHits(move, () => 0.1), 2);
  assert.equal(rollHits(move, () => 0.5), 3);
  assert.equal(rollHits(move, () => 0.99), 5);
  const atk = actor('A', ['normal'], 200);
  const def = actor('B', ['normal'], 500);
  const log: string[] = [];
  await executeMoveCore(atk, def, 'double-slap', ctx(log, () => 0.01));
  assert.ok(def.hp < 500);
  assert.ok(log.some(l => l.includes('מכות')), log.join(' | '));
});

test('fixed damage: night-shade deals level damage', async () => {
  const atk = actor('A', ['ghost'], 200);
  const def = actor('B', ['psychic'], 500);
  await executeMoveCore(atk, def, 'night-shade', ctx([], () => 0.99));
  assert.equal(def.hp, 450);
});

test('OHKO accuracy: level difference, fails vs higher level', () => {
  assert.equal(ohkoAccuracy('guillotine', { level: 50, types: ['normal'] }, { level: 50 }), 30);
  assert.equal(ohkoAccuracy('guillotine', { level: 60, types: ['normal'] }, { level: 50 }), 40);
  assert.equal(ohkoAccuracy('guillotine', { level: 40, types: ['normal'] }, { level: 50 }), 0);
  assert.equal(ohkoAccuracy('sheer-cold', { level: 50, types: ['normal'] }, { level: 50 }), 20);
  assert.equal(ohkoAccuracy('sheer-cold', { level: 50, types: ['ice'] }, { level: 50 }), 30);
});

test('crit stages: base 1/24, high-crit 1/8, always-crit 1', () => {
  assert.ok(Math.abs(critChance(CANONICAL_MOVES['tackle'], {}) - 1 / 24) < 1e-9);
  assert.ok(Math.abs(critChance(CANONICAL_MOVES['karate-chop'], {}) - 1 / 8) < 1e-9);
  assert.equal(critChance(CANONICAL_MOVES['frost-breath'], {}), 1);
});

test('weather + terrain set field state; sunny day boosts fire', async () => {
  const atk = actor('A', ['fire'], 200);
  const def = actor('B', ['grass'], 500);
  const c = ctx([], () => 0.99);
  await executeMoveCore(atk, def, 'sunny-day', c);
  assert.equal(c.field.weather, 'sun');
  const hpBefore = def.hp;
  await executeMoveCore(atk, def, 'flamethrower', c);
  assert.ok(def.hp < hpBefore);
  await executeMoveCore(atk, def, 'electric-terrain', c);
  assert.equal(c.field.terrain, 'electric');
});

test('hazards: stealth rock hurts switch-in by rock effectiveness', async () => {
  const atk = actor('A', ['rock'], 200);
  const def = actor('B', ['normal'], 200);
  const c = ctx([], () => 0.99);
  await executeMoveCore(atk, def, 'stealth-rock', c);
  assert.equal(c.defSide.stealthRock, true);
  const hz = hazardOnSwitch(c.defSide, ['fire', 'flying'], 160,
    () => 4);
  assert.equal(hz.damage, 80); // 4x weak: half max HP
  const hzFly = hazardOnSwitch({ ...c.defSide, spikes: 2 }, ['flying'], 160, () => 1);
  assert.equal(hzFly.damage, 20); // spikes ignored by flying, rock 1/8
});

test('phazing and switch moves report outcomes', async () => {
  const atk = actor('A', ['normal'], 200);
  const def = actor('B', ['normal'], 200);
  const out1 = await executeMoveCore(atk, def, 'roar', ctx([], () => 0.99));
  assert.equal(out1.phaze, true);
  const out2 = await executeMoveCore(atk, def, 'u-turn', ctx([], () => 0.99));
  assert.equal(out2.switchOut, true);
  assert.ok(def.hp < 200);
});

test('healing moves restore HP; rest cures status', async () => {
  const atk = actor('A', ['normal'], 200); atk.hp = 50; atk.status = 'burn';
  const def = actor('B', ['normal'], 200);
  await executeMoveCore(atk, def, 'recover', ctx([], () => 0.99));
  assert.equal(atk.hp, 150);
  atk.hp = 50;
  await executeMoveCore(atk, def, 'rest', ctx([], () => 0.99));
  assert.equal(atk.hp, 200);
  assert.equal(atk.status, 'sleep');
});

test('form signature moves swap in (Rotom, Zacian)', () => {
  assert.deepEqual(
    movesAfterFormChange(['thunderbolt', 'shadow-ball'], 'rotom-wash').includes('hydro-pump'), true);
  const zacian = movesAfterFormChange(['iron-head', 'crunch'], 'zacian-crowned');
  assert.ok(zacian.includes('behemoth-blade') && !zacian.includes('iron-head'));
  const full = movesAfterFormChange(['a', 'b', 'c', 'd'], 'rotom-heat');
  assert.deepEqual(full, ['a', 'b', 'c', 'd']); // full moveset waits for Move Master
});

test('learnset sync: latest version group, TM machines, no 40 slice', () => {
  const moves = Array.from({ length: 45 }, (_, i) => ({
    move: { name: `move-${i}` },
    version_group_details: [
      { level_learned_at: i + 1, move_learn_method: { name: 'level-up' },
        version_group: { name: 'scarlet-violet' } },
      { level_learned_at: 1, move_learn_method: { name: 'level-up' },
        version_group: { name: 'red-blue' } },
    ],
  }));
  moves.push({
    move: { name: 'flamethrower' },
    version_group_details: [
      { level_learned_at: 0, move_learn_method: { name: 'machine' },
        version_group: { name: 'scarlet-violet' } },
    ],
  } as any);
  const { learnset, tmMoves } = learnsetsFromMoves(moves);
  assert.equal(learnset.length, 45);
  assert.equal(learnset[44].level, 45);
  assert.deepEqual(tmMoves, ['flamethrower']);
});
