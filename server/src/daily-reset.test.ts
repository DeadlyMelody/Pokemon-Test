import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyPeriod, previousDailyDay, sanitizeDailyReset,
  effectiveRates, boostedRates, sanitizeRates, capLegendaryWeight,
  DEFAULT_RATES } from './settings';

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

test('luck boost: percentages sum to exactly 100 including common', () => {
  const sum = (r: any) => Math.round(
    (r.common + r.uncommon + r.rare + r.veryRare + r.legendary) * 100) / 100;
  for (const mult of [1, 1.25, 1.5, 2, 3, 10]) {
    const eff = effectiveRates(boostedRates(DEFAULT_RATES, mult));
    assert.equal(sum(eff), 100, `mult ${mult}`);
    assert.ok(eff.common > 0, 'common is part of the sum');
  }
  // Boosting shrinks common's share and grows every rare tier.
  const base = effectiveRates(DEFAULT_RATES);
  const boosted = effectiveRates(boostedRates(DEFAULT_RATES, 2));
  assert.equal(base.common, 60);
  assert.ok(boosted.common < base.common);
  assert.ok(boosted.legendary > base.legendary);
  // Awkward weights still land on exactly 100.00, never 99.99/100.01.
  for (const rates of [
    { common: 1, uncommon: 1, rare: 1, veryRare: 1, legendary: 1, shiny: 0 },
    { common: 33.333, uncommon: 17.777, rare: 9.111, veryRare: 3.333, legendary: 0.777, shiny: 0 },
    { common: 0, uncommon: 0, rare: 0, veryRare: 0, legendary: 0, shiny: 5 },
    { common: 100, uncommon: 0, rare: 0, veryRare: 0, legendary: 0, shiny: 0 },
  ]) assert.equal(sum(effectiveRates(rates as any)), 100);
  // Shiny stays a separate direct percentage, outside the 100.
  assert.equal(effectiveRates(DEFAULT_RATES).shiny, DEFAULT_RATES.shiny);
});

test('luck boost: legendary is never more common than a rare tier', () => {
  // Admin weights that would make legendary the most common rare tier
  // are capped in sanitize, in boosting, and in effective percentages.
  const wild = { common: 10, uncommon: 5, rare: 4, veryRare: 3, legendary: 90, shiny: 0 };
  assert.equal(sanitizeRates(wild).legendary, 3);
  assert.equal(capLegendaryWeight(wild as any).legendary, 3);
  for (const mult of [1, 2, 10]) {
    const boosted = boostedRates(wild as any, mult);
    assert.ok(boosted.legendary <= boosted.uncommon);
    assert.ok(boosted.legendary <= boosted.rare);
    assert.ok(boosted.legendary <= boosted.veryRare);
    const eff = effectiveRates(boosted);
    assert.ok(eff.legendary <= eff.uncommon);
    assert.ok(eff.legendary <= eff.rare);
    assert.ok(eff.legendary <= eff.veryRare);
  }
  // Default boosted legendary stays the rarest tier.
  const eff = effectiveRates(boostedRates(DEFAULT_RATES, 2));
  assert.ok(eff.legendary < eff.veryRare && eff.veryRare < eff.rare
    && eff.rare < eff.uncommon && eff.uncommon < eff.common);
  // A switched-off intermediate tier does not zero out legendary.
  const noVeryRare = sanitizeRates(
    { common: 60, uncommon: 25, rare: 10, veryRare: 0, legendary: 1, shiny: 0 });
  assert.equal(noVeryRare.legendary, 1);
});

import { dailyClaimAvailable } from './settings';
test('wheel/daily: new account can claim on registration day', () => {
  assert.equal(dailyClaimAvailable('', '2026-12-25'), true);
  assert.equal(dailyClaimAvailable(null, '2026-12-25'), true);
  assert.equal(dailyClaimAvailable(undefined, '2026-12-25'), true);
  assert.equal(dailyClaimAvailable('2026-12-24', '2026-12-25'), true);
  assert.equal(dailyClaimAvailable('2026-12-25', '2026-12-25'), false);
});
