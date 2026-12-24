import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyPeriod, previousDailyDay, sanitizeDailyReset } from './settings';

test('daily reset: midnight Israel boundary', () => {
  const before = dailyPeriod(0, 0, Date.UTC(2026, 11, 24, 21, 59)); // 23:59 IST
  assert.equal(before.day, '2026-12-24');
  assert.equal(before.resetsAt, Date.UTC(2026, 11, 24, 22, 0));
  const after = dailyPeriod(0, 0, Date.UTC(2026, 11, 24, 22, 0)); // 00:00 IST
  assert.equal(after.day, '2026-12-25');
  assert.equal(after.periodStart, Date.UTC(2026, 11, 24, 22, 0));
});

test('daily reset: custom hour and minute', () => {
  const before = dailyPeriod(4, 30, Date.UTC(2026, 11, 25, 2, 29)); // 04:29 IST
  assert.equal(before.day, '2026-12-24');
  assert.equal(before.resetTime, '04:30');
  const after = dailyPeriod(4, 30, Date.UTC(2026, 11, 25, 2, 30)); // 04:30 IST
  assert.equal(after.day, '2026-12-25');
  assert.equal(after.periodStart, Date.UTC(2026, 11, 25, 2, 30));
});

test('daily reset: late-evening reset hour', () => {
  assert.equal(dailyPeriod(23, 0, Date.UTC(2026, 11, 24, 20, 59)).day, '2026-12-23');
  assert.equal(dailyPeriod(23, 0, Date.UTC(2026, 11, 24, 21, 0)).day, '2026-12-24');
});

test('daily reset: Israel DST spring-forward period is 23 hours', () => {
  const p = dailyPeriod(0, 0, Date.UTC(2026, 2, 26, 22, 0)); // Mar 27 00:00 IST
  assert.equal(p.day, '2026-03-27');
  assert.equal(p.resetsAt - p.periodStart, 23 * 3600000);
});

test('daily reset: Israel DST fall-back period is 25 hours', () => {
  const p = dailyPeriod(0, 0, Date.UTC(2026, 9, 24, 21, 0)); // Oct 25 00:00 IDT
  assert.equal(p.day, '2026-10-25');
  assert.equal(p.resetsAt - p.periodStart, 25 * 3600000);
});

test('daily reset: sanitize clamps and parses resetTime', () => {
  assert.deepEqual(sanitizeDailyReset({ resetTime: '04:30' }), { resetHour: 4, resetMinute: 30 });
  assert.deepEqual(sanitizeDailyReset({ resetHour: 99, resetMinute: -5 }), { resetHour: 23, resetMinute: 0 });
  assert.deepEqual(sanitizeDailyReset(null), { resetHour: 0, resetMinute: 0 });
});

test('daily reset: previous period day crosses month and year', () => {
  assert.equal(previousDailyDay('2026-03-01'), '2026-02-28');
  assert.equal(previousDailyDay('2027-01-01'), '2026-12-31');
});
