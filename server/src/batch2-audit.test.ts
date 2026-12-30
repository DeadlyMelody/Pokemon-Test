import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abilityImmunity } from './battle-move.js';
import { CANONICAL_MOVES } from './move-data.js';
import { ITEMS } from './data.js';

const foe = (ability: string, volatile: any = {}) =>
  ({ abilities: [ability], volatile });

test('batch2: Levitate negates Earthquake display effectiveness', () => {
  assert.equal(abilityImmunity(
    { name: 'earthquake', type: 'ground', cls: 'physical', power: 100 },
    foe('levitate'), 2), 'levitate');
  // Grounded (Gravity/Ingrain) removes the immunity.
  assert.equal(abilityImmunity(
    { name: 'earthquake', type: 'ground', cls: 'physical', power: 100 },
    foe('levitate', { grounded: true }), 2), '');
});

test('batch2: Soundproof negates Hyper Voice, not other moves', () => {
  assert.equal(abilityImmunity(
    { name: 'hyper-voice', type: 'normal', cls: 'special', power: 90 },
    foe('soundproof'), 1), 'soundproof');
  assert.equal(abilityImmunity(
    { name: 'tackle', type: 'normal', cls: 'physical', power: 40 },
    foe('soundproof'), 1), '');
});

test('batch2: absorb abilities + Wonder Guard', () => {
  assert.equal(abilityImmunity(
    { name: 'flamethrower', type: 'fire', cls: 'special', power: 90 },
    foe('flash-fire'), 1), 'flash-fire');
  assert.equal(abilityImmunity(
    { name: 'surf', type: 'water', cls: 'special', power: 90 },
    foe('storm-drain'), 1), 'storm-drain');
  assert.equal(abilityImmunity(
    { name: 'tackle', type: 'normal', cls: 'physical', power: 40 },
    foe('wonder-guard'), 1), 'wonder-guard');
  assert.equal(abilityImmunity(
    { name: 'tackle', type: 'normal', cls: 'physical', power: 40 },
    foe('wonder-guard'), 2), '');
  // Status moves are not blocked by Wonder Guard.
  assert.equal(abilityImmunity(
    { name: 'growl', type: 'normal', cls: 'status', power: null },
    foe('wonder-guard'), 1), '');
});

test('batch2: legacy item ids are hidden duplicates of canonical items', () => {
  assert.equal((ITEMS as any)['juice'].hidden, true);
  assert.equal((ITEMS as any)['berry'].hidden, true);
  assert.ok((ITEMS as any)['lemonade']);
  assert.ok((ITEMS as any)['oran-berry']);
});

test('batch2: Wild Charge / Volt Tackle are physical in the catalog', () => {
  assert.equal(CANONICAL_MOVES['wild-charge'].cls, 'physical');
  assert.equal(CANONICAL_MOVES['wild-charge'].power, 90);
  assert.equal(CANONICAL_MOVES['volt-tackle'].cls, 'physical');
  assert.equal(CANONICAL_MOVES['volt-tackle'].power, 120);
});
