import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeTurnTimer, turnDeadline, DEFAULT_TURN_TIMER } from './settings.js';

test('turn timer defaults and clamps', () => {
  assert.deepEqual(sanitizeTurnTimer(null), DEFAULT_TURN_TIMER);
  assert.deepEqual(sanitizeTurnTimer({ enabled: false, seconds: 30 }), { enabled: false, seconds: 30 });
  assert.equal(sanitizeTurnTimer({ seconds: 1 }).seconds, 5);
  assert.equal(sanitizeTurnTimer({ seconds: 9999 }).seconds, 600);
  assert.equal(sanitizeTurnTimer({ seconds: 'x' }).seconds, 60);
});
test('deadline respects enabled flag', () => {
  assert.equal(turnDeadline({ enabled: true, seconds: 45 }, 1000), 46000);
  assert.equal(turnDeadline({ enabled: false, seconds: 45 }, 1000), 0);
});

import { sanitizeFlee, fleeChance, fleeCost } from './settings.js';
test('flee chance by speed/level/attempts', () => {
  assert.equal(fleeChance(100, 100, 50, 50), 65);
  assert.equal(fleeChance(200, 100, 50, 50), 95);
  assert.equal(fleeChance(50, 100, 50, 50), 30);
  assert.equal(fleeChance(100, 100, 60, 50), 80);
  assert.equal(fleeChance(100, 100, 50, 50, 2), 85);
  assert.equal(fleeChance(1, 999, 1, 100), 10);
});
test('flee cost percent of silver', () => {
  assert.equal(fleeCost(10000, 5), 500);
  assert.equal(fleeCost(999, 5), 49);
  assert.equal(fleeCost(0, 5), 0);
  assert.deepEqual(sanitizeFlee({ costPct: 99 }), { costPct: 50 });
  assert.deepEqual(sanitizeFlee(null), { costPct: 5 });
});

import { sanitizeLossPenalty, lossCharge, DEFAULT_LOSS_PENALTY } from './settings.js';
test('loss penalty defaults, clamps and never below zero balance', () => {
  assert.deepEqual(sanitizeLossPenalty(null), DEFAULT_LOSS_PENALTY);
  assert.deepEqual(sanitizeLossPenalty({ silver: 250 }), { silver: 250 });
  assert.deepEqual(sanitizeLossPenalty({ silver: -5 }), { silver: 0 });
  assert.deepEqual(sanitizeLossPenalty({ silver: 99999999 }), { silver: 1000000 });
  assert.deepEqual(sanitizeLossPenalty({ silver: 'x' }), { silver: 100 });
  assert.equal(lossCharge(10000, 100), 100);
  assert.equal(lossCharge(40, 100), 40);
  assert.equal(lossCharge(0, 100), 0);
  assert.equal(lossCharge(10000, 0), 0);
});
