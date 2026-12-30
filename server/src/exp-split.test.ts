import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordDamage, splitExp, type DamageBy } from './exp-split.js';

test('80/20 damage splits EXP 80/20', () => {
  const shares = splitExp(100, { a: 80, b: 20 }, 'b');
  assert.deepEqual(shares.map(s => [s.instanceId, s.exp, s.pct]),
    [['a', 80, 80], ['b', 20, 20]]);
});

test('shares always sum to the pool (largest remainder)', () => {
  for (const [total, dmg] of [[101, { a: 1, b: 1, c: 1 }],
    [7, { a: 33, b: 33, c: 34 }], [1000, { a: 999, b: 1 }]] as const) {
    const shares = splitExp(total, dmg, 'a');
    assert.equal(shares.reduce((s, x) => s + x.exp, 0), total);
  }
});

test('no damage recorded: active fallback keeps the whole pool', () => {
  assert.deepEqual(splitExp(50, {}, 'active'),
    [{ instanceId: 'active', damage: 0, pct: 100, exp: 50 }]);
  assert.deepEqual(splitExp(50, undefined, null), []);
  assert.deepEqual(splitExp(0, { a: 10 }, 'a').map(s => s.exp), [0]);
});

test('zero-damage members get nothing', () => {
  const shares = splitExp(60, { a: 30, b: 0 }, 'b');
  assert.deepEqual(shares.map(s => s.instanceId), ['a']);
  assert.equal(shares[0].exp, 60);
});

test('recordDamage caps overkill at remaining HP and ignores healing', () => {
  const map: DamageBy = {};
  assert.equal(recordDamage(map, 'foe1', 'a', 25, -400), 25);
  assert.equal(recordDamage(map, 'foe1', 'a', 0, 50), 0); // heal
  assert.equal(recordDamage(map, 'foe1', null, 50, 10), 0); // unattributed
  assert.equal(recordDamage(map, 'foe1', 'b', 50, 50), 0);
  assert.deepEqual(map, { foe1: { a: 25 } });
});

test('damage is tracked per foe', () => {
  const map: DamageBy = {};
  recordDamage(map, 'foe1', 'a', 100, 20);
  recordDamage(map, 'foe2', 'b', 100, 90);
  assert.equal(splitExp(90, map.foe1, 'b')[0].instanceId, 'a');
  assert.equal(splitExp(90, map.foe2, 'a')[0].instanceId, 'b');
});
