// Round-3 pure-logic tests: gender ratios, PC capacity, happiness/trade
// evolution rules, move master helpers, Apricorn recipes/queue timing,
// farm yields/prices and the admin config sanitizer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  femaleRate, rollGender, deterministicGender, oppositeGenders,
  pcCapacity, pcHasRoom, pickEvolution, evolutionOptions, evoReady,
  HAPPINESS_EVO_THRESHOLD, relearnableMoves, forgetMove, reorderMoves,
  APRICORNS, RECIPES, recipeById, craftMinutes, recipeSilver, recipeEnabled,
  cropSellPrice, harvestYield, helperIsActive,
  DEFAULT_ROUND3, sanitizeRound3, knownMoveTypes,
} from './round3.js';

test('gender: single-gender and genderless species are fixed', () => {
  assert.equal(rollGender(113), 'female'); // Chansey
  assert.equal(rollGender(241), 'female'); // Miltank
  assert.equal(rollGender(128), 'male'); // Tauros
  assert.equal(rollGender(475), 'male'); // Gallade
  assert.equal(rollGender(81), 'genderless'); // Magnemite
  assert.equal(rollGender(132), 'genderless'); // Ditto
  assert.equal(rollGender(150), 'genderless'); // Mewtwo
  assert.equal(femaleRate(25), 0.5); // Pikachu 50/50
  assert.equal(femaleRate(133), 0.125); // Eevee 1/8
  assert.equal(femaleRate(35), 0.75); // Clefairy 3/4
  assert.equal(femaleRate(66), 0.25); // Machop 1/4
});

test('gender: PokeAPI gender_rate wins over the table', () => {
  assert.equal(femaleRate(25, -1), null);
  assert.equal(rollGender(25, -1), 'genderless');
  assert.equal(femaleRate(25, 1), 0.125);
  assert.equal(rollGender(25, 8), 'female');
  assert.equal(rollGender(25, 0), 'male');
  assert.equal(rollGender(25, 4, () => 0.4), 'female');
  assert.equal(rollGender(25, 4, () => 0.6), 'male');
});

test('gender: legacy instances are deterministic by id', () => {
  const a = deterministicGender('abc-123', 25);
  assert.equal(a, deterministicGender('abc-123', 25));
  assert.ok(['male', 'female'].includes(a));
  assert.equal(deterministicGender('abc-123', 81), 'genderless');
  const both = new Set(Array.from({ length: 40 }, (_, i) =>
    deterministicGender(`id-${i}`, 25)));
  assert.deepEqual([...both].sort(), ['female', 'male']);
});

test('opposite genders only for male/female pairs (Attract, Love Ball)', () => {
  assert.equal(oppositeGenders('male', 'female'), true);
  assert.equal(oppositeGenders('female', 'male'), true);
  assert.equal(oppositeGenders('male', 'male'), false);
  assert.equal(oppositeGenders('genderless', 'female'), false);
  assert.equal(oppositeGenders('', ''), false);
});

test('PC capacity: base + expansions, admin override, admin exempt', () => {
  assert.equal(pcCapacity(300, 0), 300);
  assert.equal(pcCapacity(300, 120), 420);
  assert.equal(pcCapacity(300, 120, 10), 10);
  assert.equal(pcCapacity(300, 120, -1), 420);
  assert.equal(pcCapacity(300, 120, null), 420);
  assert.equal(pcHasRoom(299, 300), true);
  assert.equal(pcHasRoom(300, 300), false);
  assert.equal(pcHasRoom(9999, 300, true), true);
});

const EEVEE_EVOS = [
  { to: 134, method: 'use-item', item: 'water-stone' },
  { to: 196, method: 'level-up', happiness: 220, time: 'day' },
  { to: 197, method: 'level-up', happiness: 220, time: 'night' },
  { to: 700, method: 'level-up', happiness: 220, moveType: 'fairy' },
];
const ctx = (over: any = {}) => ({
  level: 30, happiness: 230, isDay: true, knownMoveTypes: [], ...over,
});

test('happiness evolution needs 220+ and the right time of day', () => {
  assert.equal(HAPPINESS_EVO_THRESHOLD, 220);
  assert.equal(pickEvolution(EEVEE_EVOS, 'happiness', ctx())?.to, 196); // day -> Espeon
  assert.equal(pickEvolution(EEVEE_EVOS, 'happiness', ctx({ isDay: false }))?.to, 197);
  assert.equal(pickEvolution(EEVEE_EVOS, 'happiness', ctx({ happiness: 219 })), null);
  assert.equal(pickEvolution(EEVEE_EVOS, 'level', ctx({ happiness: 219 })), null);
  // Seed data without an explicit happiness value still needs 220.
  const seed = [{ to: 196, method: 'happiness', time: 'day' }];
  assert.equal(pickEvolution(seed, 'happiness', ctx({ happiness: 200 })), null);
  assert.equal(pickEvolution(seed, 'happiness', ctx())?.to, 196);
});

test('Sylveon needs a known fairy move and wins over day/night', () => {
  assert.equal(pickEvolution(EEVEE_EVOS, 'happiness',
    ctx({ knownMoveTypes: ['fairy'] }))?.to, 700);
  assert.equal(pickEvolution(EEVEE_EVOS, 'happiness',
    ctx({ isDay: false, knownMoveTypes: ['fairy'] }))?.to, 700);
  assert.deepEqual(knownMoveTypes(['moonblast', 'tackle'],
    m => (m === 'tackle' ? 'normal' : undefined)).sort(), ['fairy', 'normal']);
});

test('level and stone evolutions still work', () => {
  const evos = [{ to: 2, method: 'level-up', level: 16 }];
  assert.equal(pickEvolution(evos, 'level', ctx({ level: 15 })), null);
  assert.equal(pickEvolution(evos, 'level', ctx({ level: 16 }))?.to, 2);
  assert.equal(pickEvolution(EEVEE_EVOS, 'stone', ctx(), 'water-stone')?.to, 134);
  assert.equal(pickEvolution(EEVEE_EVOS, 'stone', ctx(), 'fire-stone'), null);
});

test('trade evolution, with held item required when specified', () => {
  const plain = [{ to: 94, method: 'trade' }]; // Haunter -> Gengar
  assert.equal(pickEvolution(plain, 'trade', ctx())?.to, 94);
  assert.equal(pickEvolution(plain, 'level', ctx()), null);
  const held = [{ to: 208, method: 'trade', item: 'metal-coat' }]; // Onix -> Steelix
  assert.equal(pickEvolution(held, 'trade', ctx()), null);
  assert.equal(pickEvolution(held, 'trade', ctx({ heldItem: 'dragon-scale' })), null);
  assert.equal(pickEvolution(held, 'trade', ctx({ heldItem: 'metal-coat' }))?.to, 208);
});

test('evolution options explain what is missing (Hebrew)', () => {
  const opts = evolutionOptions(EEVEE_EVOS, ctx({ happiness: 100 }));
  const espeon = opts.find(o => o.to === 196)!;
  assert.equal(espeon.ready, false);
  assert.match(espeon.reasonHe, /220/);
  const ready = evolutionOptions(EEVEE_EVOS, ctx()).find(o => o.to === 196)!;
  assert.equal(ready.ready, true);
  assert.equal(evoReady({ to: 94, method: 'trade' }, ctx()).ready, false);
});

test('move master: relearnable = learnset up to level, not known', () => {
  const learnset = [
    { level: 1, move: 'tackle' }, { level: 5, move: 'ember' },
    { level: 12, move: 'flame-wheel' }, { level: 30, move: 'flamethrower' },
    { level: 5, move: 'ember' },
  ];
  assert.deepEqual(relearnableMoves(learnset, 20, ['tackle']),
    [{ move: 'ember', level: 5 }, { move: 'flame-wheel', level: 12 }]);
  assert.deepEqual(relearnableMoves(learnset, 4, []), [{ move: 'tackle', level: 1 }]);
});

test('move master: forget keeps at least one, reorder must be a permutation', () => {
  assert.deepEqual(forgetMove(['a', 'b', 'c'], 'b'), ['a', 'c']);
  assert.equal(forgetMove(['a'], 'a'), null);
  assert.equal(forgetMove(['a', 'b'], 'zzz'), null);
  assert.deepEqual(reorderMoves(['a', 'b', 'c'], ['c', 'a', 'b']), ['c', 'a', 'b']);
  assert.equal(reorderMoves(['a', 'b'], ['a', 'c']), null);
  assert.equal(reorderMoves(['a', 'b'], ['a']), null);
});

test('workshop: 7 Apricorns map to the 7 Kurt balls', () => {
  assert.equal(APRICORNS.length, 7);
  const balls = APRICORNS.map(a => a.ball).sort();
  assert.deepEqual(balls, ['fast-ball', 'friend-ball', 'heavy-ball',
    'level-ball', 'love-ball', 'lure-ball', 'moon-ball']);
  for (const a of APRICORNS) {
    const recipe = recipeById(a.ball)!;
    assert.deepEqual(recipe.cost, { [a.id]: 1 });
    assert.ok(recipe.minutes > 0);
  }
  assert.ok(recipeById('great-ball'));
  assert.ok(recipeById('hyper-potion'));
  assert.equal(new Set(RECIPES.map(r => r.id)).size, RECIPES.length);
});

test('workshop: time shrinks with level and admin multiplier', () => {
  const recipe = recipeById('love-ball')!;
  const cfg = sanitizeRound3(null);
  assert.equal(craftMinutes(recipe, cfg, 0), 10);
  assert.equal(craftMinutes(recipe, cfg, 3), 4);
  const fast = sanitizeRound3({ workshopTimeMult: 0.5, recipeMinutes: { 'love-ball': 20 } });
  assert.equal(craftMinutes(recipe, fast, 0), 10);
  assert.equal(recipeSilver(recipe, sanitizeRound3({ recipeSilver: { 'love-ball': 0 } })), 0);
  assert.equal(recipeEnabled(recipe, sanitizeRound3({ recipeEnabled: { 'love-ball': false } })), false);
  assert.equal(recipeEnabled(recipe, sanitizeRound3({ workshopEnabled: false })), false);
});

test('farm: yields, sell price, helper window', () => {
  assert.equal(harvestYield(3, {}), 3);
  assert.equal(harvestYield(3, { doubleYield: true }), 6);
  assert.equal(harvestYield(3, { helperActive: true, helperBonusPct: 50 }), 5);
  assert.equal(harvestYield(3, { doubleYield: true, helperActive: true, helperBonusPct: 50 }), 9);
  assert.equal(cropSellPrice(150, DEFAULT_ROUND3), 90);
  assert.equal(helperIsActive(Date.now() + 1000), true);
  assert.equal(helperIsActive(Date.now() - 1000), false);
});

test('round3 config sanitizes admin input and keeps defaults', () => {
  const cfg = sanitizeRound3({ masterTeachPrice: -5, farmMaxPlots: 2,
    farmBasePlots: 8, workshopQueueMax: 999, recipeMinutes: { bogus: 5 },
    battleApricornChancePct: 250 });
  assert.equal(cfg.masterTeachPrice, 0);
  assert.equal(cfg.farmBasePlots, 8);
  assert.equal(cfg.farmMaxPlots, 8); // never below base
  assert.equal(cfg.workshopQueueMax, 20);
  assert.deepEqual(cfg.recipeMinutes, {}); // unknown recipes dropped
  assert.equal(cfg.battleApricornChancePct, 100);
  assert.equal(sanitizeRound3(null).masterRelearnPrice, DEFAULT_ROUND3.masterRelearnPrice);
});
