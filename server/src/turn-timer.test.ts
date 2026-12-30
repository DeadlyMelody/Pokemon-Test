import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeTurnTimer, turnDeadline, DEFAULT_TURN_TIMER,
  nextTimeoutStreak, timeoutForfeits, fieldTimeoutOutcome, migrateTurnTimer20s,
  TURN_TIMER_20S_MARKER } from './settings.js';

test('turn timer defaults and clamps', () => {
  assert.deepEqual(sanitizeTurnTimer(null), DEFAULT_TURN_TIMER);
  assert.deepEqual(sanitizeTurnTimer({ enabled: false, seconds: 30 }),
    { enabled: false, seconds: 30, timeoutsToForfeit: 2 });
  assert.equal(sanitizeTurnTimer({ seconds: 1 }).seconds, 5);
  assert.equal(sanitizeTurnTimer({ seconds: 9999 }).seconds, 600);
  assert.equal(sanitizeTurnTimer({ seconds: 'x' }).seconds, 20);
  assert.equal(DEFAULT_TURN_TIMER.seconds, 20);
});
test('20s migration rewrites any saved seconds once, keeping other fields', () => {
  // Live regression: a saved 30s survived the v1 migration (60s-only).
  assert.equal(TURN_TIMER_20S_MARKER, 'turn_timer_20s_v2');
  assert.deepEqual(migrateTurnTimer20s({ enabled: true, seconds: 30, timeoutsToForfeit: 2 }),
    { enabled: true, seconds: 20, timeoutsToForfeit: 2 });
  assert.deepEqual(migrateTurnTimer20s({ enabled: false, seconds: 60, timeoutsToForfeit: 3 }),
    { enabled: false, seconds: 20, timeoutsToForfeit: 3 });
});
test('deadline respects enabled flag', () => {
  assert.equal(turnDeadline({ enabled: true, seconds: 45, timeoutsToForfeit: 2 }, 1000), 46000);
  assert.equal(turnDeadline({ enabled: false, seconds: 45, timeoutsToForfeit: 2 }, 1000), 0);
});
test('timeouts-to-forfeit sanitizes: default 2, 0 disables, clamps to 10', () => {
  assert.equal(sanitizeTurnTimer({}).timeoutsToForfeit, 2);
  assert.equal(sanitizeTurnTimer({ timeoutsToForfeit: 3 }).timeoutsToForfeit, 3);
  assert.equal(sanitizeTurnTimer({ timeoutsToForfeit: 0 }).timeoutsToForfeit, 0);
  assert.equal(sanitizeTurnTimer({ timeoutsToForfeit: -1 }).timeoutsToForfeit, 0);
  assert.equal(sanitizeTurnTimer({ timeoutsToForfeit: 99 }).timeoutsToForfeit, 10);
  assert.equal(sanitizeTurnTimer({ timeoutsToForfeit: 'x' }).timeoutsToForfeit, 2);
});
test('consecutive timeout streak: expiry extends, manual action resets', () => {
  let streak = 0;
  streak = nextTimeoutStreak(streak, true);   // first expiry: warn + turn passes
  assert.equal(streak, 1);
  assert.equal(timeoutForfeits(streak, DEFAULT_TURN_TIMER), false);
  streak = nextTimeoutStreak(streak, false);  // manual action resets
  assert.equal(streak, 0);
  streak = nextTimeoutStreak(streak, true);
  streak = nextTimeoutStreak(streak, true);   // second in a row: forfeit
  assert.equal(streak, 2);
  assert.equal(timeoutForfeits(streak, DEFAULT_TURN_TIMER), true);
});
test('forfeit limit honors admin config: 1, 3, 0=off, timer off', () => {
  const cfg = (timeoutsToForfeit: number, enabled = true) =>
    ({ enabled, seconds: 60, timeoutsToForfeit });
  assert.equal(timeoutForfeits(1, cfg(1)), true);
  assert.equal(timeoutForfeits(2, cfg(3)), false);
  assert.equal(timeoutForfeits(3, cfg(3)), true);
  assert.equal(timeoutForfeits(9, cfg(0)), false);
  assert.equal(timeoutForfeits(9, cfg(2, false)), false);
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

test('field battle timeout: 1st passes turn to opponent, 2nd faints active', () => {
  assert.equal(fieldTimeoutOutcome(1, DEFAULT_TURN_TIMER), 'pass');
  assert.equal(fieldTimeoutOutcome(2, DEFAULT_TURN_TIMER), 'faint');
  // Manual action between expiries resets, so it passes again.
  let streak = nextTimeoutStreak(1, false);
  streak = nextTimeoutStreak(streak, true);
  assert.equal(fieldTimeoutOutcome(streak, DEFAULT_TURN_TIMER), 'pass');
});
