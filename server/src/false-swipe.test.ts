import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capNonKoDamage, isNonKoMove } from './false-swipe.js';

test('False Swipe never knocks out: lethal damage is capped to leave 1 HP', () => {
  assert.equal(capNonKoDamage('false-swipe', 30, 999), 29);
  assert.equal(capNonKoDamage('false-swipe', 2, 50), 1);
  // Exactly-lethal damage is also capped.
  assert.equal(capNonKoDamage('false-swipe', 40, 40), 39);
});

test('False Swipe on a target already at 1 HP deals no damage', () => {
  assert.equal(capNonKoDamage('false-swipe', 1, 999), 0);
  assert.equal(capNonKoDamage('false-swipe', 1, 1), 0);
});

test('False Swipe non-lethal damage is unchanged', () => {
  assert.equal(capNonKoDamage('false-swipe', 100, 25), 25);
  assert.equal(capNonKoDamage('false-swipe', 100, 0), 0);
});

test('Hold Back shares the non-KO rule', () => {
  assert.equal(isNonKoMove('hold-back'), true);
  assert.equal(capNonKoDamage('hold-back', 10, 999), 9);
});

test('ordinary moves still deal lethal damage', () => {
  assert.equal(isNonKoMove('tackle'), false);
  assert.equal(capNonKoDamage('tackle', 30, 999), 999);
  assert.equal(capNonKoDamage('flamethrower', 1, 50), 50);
});
