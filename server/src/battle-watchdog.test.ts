import test from 'node:test';
import assert from 'node:assert/strict';
import { watchdogDue, watchdogAction, WATCHDOG_GRACE_MS } from './battle-watchdog.js';

const base = { enabled: true, deadline: 100_000, decisionPending: false };

test('watchdog fires only after deadline + grace, so a healthy client acts first', () => {
  assert.equal(watchdogDue(base, 99_999), false);
  assert.equal(watchdogDue(base, 100_000), false);
  assert.equal(watchdogDue(base, 100_000 + WATCHDOG_GRACE_MS - 1), false);
  assert.equal(watchdogDue(base, 100_000 + WATCHDOG_GRACE_MS), true);
  assert.equal(watchdogDue(base, 999_999), true);
});

test('watchdog never fires when timer is off, unarmed, or a decision is pending', () => {
  assert.equal(watchdogDue({ ...base, enabled: false }, 999_999), false);
  assert.equal(watchdogDue({ ...base, deadline: 0 }, 999_999), false);
  // Pending move/evolution modal pauses the clock — deciding slowly
  // must never expire the turn or forfeit the battle.
  assert.equal(watchdogDue({ ...base, decisionPending: true }, 999_999), false);
  // Paused timer (flee confirm / move-info window / intro) never expires.
  assert.equal(watchdogDue({ ...base, paused: true }, 999_999), false);
  assert.equal(watchdogDue({ ...base, paused: false }, 999_999), true);
});

test('watchdog action: healthy replacement when a switch is owed', () => {
  const team = [{ id: 'a', hp: 0 }, { id: 'b', hp: 0 }, { id: 'c', hp: 12 }];
  assert.deepEqual(
    watchdogAction({ needSwitch: true, activeId: 'a', activeHp: 0, team, moves: ['tackle'] }),
    { action: 'switch', switchTo: 'c', timeout: true });
  // Fainted active even without the stored flag.
  assert.deepEqual(
    watchdogAction({ needSwitch: false, activeId: 'a', activeHp: 0, team, moves: ['tackle'] }),
    { action: 'switch', switchTo: 'c', timeout: true });
});

test('watchdog action: field battles pass the turn, never auto-move', () => {
  const team = [{ id: 'a', hp: 30 }, { id: 'b', hp: 12 }];
  for (const kind of ['wild', 'field-trainer'])
    assert.deepEqual(
      watchdogAction({ needSwitch: false, activeId: 'a', activeHp: 30, team, moves: ['tackle'], kind }),
      { action: 'timeout', timeout: true });
  // Replacement owed still auto-switches in a field battle.
  assert.deepEqual(
    watchdogAction({ needSwitch: true, activeId: 'a', activeHp: 0, team, moves: ['tackle'], kind: 'wild' }),
    { action: 'switch', switchTo: 'b', timeout: true });
});

test('watchdog action: move otherwise, Struggle when no moves are known', () => {
  const team = [{ id: 'a', hp: 30 }, { id: 'b', hp: 12 }];
  assert.deepEqual(
    watchdogAction({ needSwitch: false, activeId: 'a', activeHp: 30, team, moves: ['vine-whip', 'growl'] }),
    { action: 'move', move: 'vine-whip', timeout: true });
  assert.deepEqual(
    watchdogAction({ needSwitch: false, activeId: 'a', activeHp: 30, team, moves: [] }),
    { action: 'move', move: 'struggle', timeout: true });
  // Switch owed but nobody healthy: fall through to a move so the
  // handler resolves the loss instead of rejecting forever.
  assert.deepEqual(
    watchdogAction({ needSwitch: true, activeId: 'a', activeHp: 0,
      team: [{ id: 'a', hp: 0 }, { id: 'b', hp: 0 }], moves: ['tackle'] }),
    { action: 'move', move: 'tackle', timeout: true });
});
