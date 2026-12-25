import test from 'node:test';
import assert from 'node:assert/strict';
import { timerShouldFire, TIMER_REFIRE_MS } from './turn-timer-client.js';

const base = {
  hasBattle: true, busy: false, searching: false, hasStaleResult: false,
  decisionPending: false, enabled: true, deadline: 100_000, now: 100_000,
  firedKey: '', firedAt: 0, key: 'b1|100000',
};

test('expiry fires at the deadline, not before', () => {
  assert.equal(timerShouldFire({ ...base, now: 99_999 }), false);
  assert.equal(timerShouldFire(base), true);
});

test('stale fast-chain result never blocks the live battle timer (regression)', () => {
  // The reported freeze: מהיר chain swapped the next battle in while
  // the previous result stayed in state, and the old guard bailed on
  // it forever with the countdown stuck at 0.
  assert.equal(timerShouldFire({ ...base, hasStaleResult: true }), true);
  assert.equal(timerShouldFire({ ...base, hasStaleResult: true, now: 160_000 }), true);
});

test('busy, searching, decision modal, timer off and no battle all pause expiry', () => {
  assert.equal(timerShouldFire({ ...base, busy: true }), false);
  assert.equal(timerShouldFire({ ...base, searching: true }), false);
  assert.equal(timerShouldFire({ ...base, decisionPending: true }), false);
  assert.equal(timerShouldFire({ ...base, enabled: false }), false);
  assert.equal(timerShouldFire({ ...base, deadline: 0 }), false);
  assert.equal(timerShouldFire({ ...base, hasBattle: false }), false);
});

test('a fired expiry re-fires if the deadline never moved', () => {
  const fired = { ...base, firedKey: base.key, firedAt: 100_000 };
  assert.equal(timerShouldFire({ ...fired, now: 100_500 }), false);
  assert.equal(timerShouldFire({ ...fired, now: 100_000 + TIMER_REFIRE_MS }), true);
  // A new battle/deadline is a new key and fires immediately.
  assert.equal(timerShouldFire({ ...fired, key: 'b2|120000', deadline: 120_000, now: 120_000 }), true);
});
