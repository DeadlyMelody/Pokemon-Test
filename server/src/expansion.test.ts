import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_GYMS, LEAGUES, REGION_DEFS, gymsOfRegion, badgesOfRegion,
  gameClock, nightActive, encounterTimeWeight, ballMultiplier, inGen,
  sanitizeExpansion, DEFAULT_EXPANSION } from './expansion.js';

test('72 gyms: 8 per region, unique ids, Kanto legacy ids kept', () => {
  assert.equal(ALL_GYMS.length, 72);
  assert.equal(new Set(ALL_GYMS.map(g => g.id)).size, 72);
  for (const r of REGION_DEFS) assert.equal(gymsOfRegion(r.id).length, 8, r.id);
  assert.deepEqual(gymsOfRegion('Kanto').map(g => g.id),
    ['brock', 'misty', 'surge', 'erika', 'koga', 'sabrina', 'blaine', 'giovanni']);
});

test('gym/league teams are 2-3 species from the region generation', () => {
  for (const g of ALL_GYMS) {
    assert.ok(g.team.length >= 2 && g.team.length <= 3, g.id);
    for (const [sid] of g.team) assert.ok(inGen(sid, g.gen), `${g.id} species ${sid} gen ${g.gen}`);
    assert.ok(g.en && g.he && g.badge && g.type, g.id);
  }
  for (const r of REGION_DEFS) {
    const league = LEAGUES[r.id];
    assert.ok(league.length >= 4, r.id);
    assert.equal(league.filter(l => l.champion).length, 1, r.id);
    for (const l of league) for (const [sid] of l.team)
      assert.ok(inGen(sid, r.gen), `${l.id} species ${sid}`);
  }
});

test('badges counted per region', () => {
  const badges = ['brock', 'misty', 'johto-falkner'];
  assert.equal(badgesOfRegion(badges, 'Kanto'), 2);
  assert.equal(badgesOfRegion(badges, 'Johto'), 1);
  assert.equal(badgesOfRegion(badges, 'Paldea'), 0);
});

test('game clock: 2 real hours = 1 game day, half day half night', () => {
  const cycle = 2 * 3600 * 1000;
  assert.equal(gameClock(0).label, '00:00');
  assert.equal(gameClock(cycle / 2).label, '12:00');
  assert.equal(gameClock(cycle / 2).isNight, false);
  assert.equal(gameClock(0).isNight, true);
  assert.equal(gameClock(cycle * 0.75).label, '18:00');
  assert.equal(gameClock(cycle * 0.75).isNight, true);
  assert.equal(gameClock(cycle).label, '00:00');
  // toggles
  assert.equal(nightActive(gameClock(0, false, true)), false);
  assert.equal(nightActive(gameClock(0, true, false)), false);
  assert.equal(nightActive(gameClock(0, true, true)), true);
});

test('encounter time weighting is gentle', () => {
  assert.equal(encounterTimeWeight(['ghost'], true), 1.8);
  assert.equal(encounterTimeWeight(['dark'], true), 1.8);
  assert.equal(encounterTimeWeight(['grass'], true), 1);
  assert.equal(encounterTimeWeight(['grass'], false), 1.5);
  assert.equal(encounterTimeWeight(['flying'], false), 1.5);
  assert.equal(encounterTimeWeight(['fire'], false), 1);
});

const ctx = (over: any = {}) => ({
  turn: 0, isNight: false, zone: 'meadow', targetTypes: ['normal'],
  targetLevel: 20, playerLevel: 20, targetSpeciesId: 19,
  alreadyCaught: false, targetStatus: '', targetWeightHg: 35,
  targetBaseSpeed: 72, sameSpeciesAsActive: false, ...over,
});

test('special ball multipliers honour their conditions', () => {
  assert.equal(ballMultiplier('dusk-ball', 1, ctx({ isNight: true })), 3);
  assert.equal(ballMultiplier('dusk-ball', 1, ctx()), 1);
  assert.equal(ballMultiplier('dusk-ball', 1, ctx({ zone: 'cave' })), 3);
  assert.equal(ballMultiplier('quick-ball', 1, ctx({ turn: 0 })), 5);
  assert.equal(ballMultiplier('quick-ball', 1, ctx({ turn: 1 })), 1);
  assert.equal(ballMultiplier('timer-ball', 1, ctx({ turn: 0 })), 1);
  assert.ok(ballMultiplier('timer-ball', 1, ctx({ turn: 5 })) > 2);
  assert.equal(ballMultiplier('timer-ball', 1, ctx({ turn: 99 })), 4);
  assert.equal(ballMultiplier('repeat-ball', 1, ctx({ alreadyCaught: true })), 3.5);
  assert.equal(ballMultiplier('repeat-ball', 1, ctx()), 1);
  assert.ok(ballMultiplier('nest-ball', 1, ctx({ targetLevel: 5 })) > 3);
  assert.equal(ballMultiplier('nest-ball', 1, ctx({ targetLevel: 60 })), 1);
  assert.equal(ballMultiplier('net-ball', 1, ctx({ targetTypes: ['water'] })), 3.5);
  assert.equal(ballMultiplier('net-ball', 1, ctx({ targetTypes: ['bug'] })), 3.5);
  assert.equal(ballMultiplier('dive-ball', 1, ctx({ targetTypes: ['water'] })), 3.5);
  assert.equal(ballMultiplier('lure-ball', 1, ctx({ zone: 'lake' })), 4);
  assert.equal(ballMultiplier('moon-ball', 1, ctx({ targetSpeciesId: 35 })), 4);
  assert.equal(ballMultiplier('fast-ball', 1, ctx({ targetBaseSpeed: 130 })), 4);
  assert.equal(ballMultiplier('heavy-ball', 1, ctx({ targetWeightHg: 4600 })), 4);
  assert.equal(ballMultiplier('level-ball', 1, ctx({ playerLevel: 80, targetLevel: 20 })), 8);
  assert.equal(ballMultiplier('level-ball', 1, ctx({ playerLevel: 10, targetLevel: 20 })), 1);
  assert.equal(ballMultiplier('love-ball', 1, ctx({ sameSpeciesAsActive: true, activeGender: 'male', targetGender: 'female' })), 8);
  assert.equal(ballMultiplier('love-ball', 1, ctx({ sameSpeciesAsActive: true, activeGender: 'male', targetGender: 'male' })), 1);
  assert.equal(ballMultiplier('love-ball', 1, ctx({ sameSpeciesAsActive: true, activeGender: 'genderless', targetGender: 'female' })), 1);
  assert.equal(ballMultiplier('dream-ball', 1, ctx({ targetStatus: 'sleep' })), 4);
  assert.equal(ballMultiplier('beast-ball', 1, ctx({ targetSpeciesId: 793 })), 5);
  assert.equal(ballMultiplier('beast-ball', 1, ctx()), 0.1);
  assert.equal(ballMultiplier('safari-ball', 1.5, ctx()), 1.5);
  assert.equal(ballMultiplier('ultra-ball', 2, ctx()), 2);
});

test('expansion config sanitizes admin input', () => {
  const cfg = sanitizeExpansion({ flightPrice: -5, exchangeSilverPerGold: 0, clockEnabled: false });
  assert.equal(cfg.flightPrice, 0);
  assert.equal(cfg.exchangeSilverPerGold, 1);
  assert.equal(cfg.clockEnabled, false);
  assert.equal(cfg.nightEffectsEnabled, true);
  assert.equal(sanitizeExpansion(null).flightPrice, DEFAULT_EXPANSION.flightPrice);
  assert.equal(DEFAULT_EXPANSION.flightPrice, 200);
});
