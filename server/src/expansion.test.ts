import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_GYMS, LEAGUES, REGION_DEFS, gymsOfRegion, badgesOfRegion,
  gameClock, nightActive, encounterTimeWeight, ballMultiplier, inGen,
  sanitizeExpansion, DEFAULT_EXPANSION } from './expansion.js';
import { captureBreakdown, captureForBall, statusBonusFor } from './capture.js';
import { dailyWeather, weatherMultiplier, ZONE_WEATHER_POOLS, WEATHERS } from './weather.js';
import { computeStats, rarityOf, hpAfterLevelUp, hpPreservedAfterLevelUp } from './game.js';
import { catchTable } from './guide.js';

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

test('capture breakdown: real percent from captureRate, HP, ball, status', () => {
  // Common species (255), full HP, Poke Ball, no status: not a flat 33%.
  const full = captureBreakdown({ captureRate: 255, hp: 100, maxHp: 100,
    ballMultiplier: 1, status: '' });
  assert.equal(full.hpFactor, 0.3333);
  assert.equal(full.statusBonus, 1);
  assert.equal(full.chancePercent, 86.67);
  // Same species at 10% HP asleep with an Ultra Ball is guaranteed-ish.
  const low = captureBreakdown({ captureRate: 255, hp: 10, maxHp: 100,
    ballMultiplier: 2, status: 'sleep' });
  assert.equal(low.hpPercent, 10);
  assert.equal(low.statusBonus, 2);
  assert.equal(low.chancePercent, 100);
  assert.equal(low.guaranteed, true);
  // Legendary-rate species (3): full HP Poke Ball is ~1%, and weakening
  // + sleep + Ultra Ball multiplies it by exactly the exposed factors.
  const legFull = captureBreakdown({ captureRate: 3, hp: 200, maxHp: 200,
    ballMultiplier: 1, status: '' });
  assert.equal(legFull.chancePercent, 1.02);
  const legLow = captureBreakdown({ captureRate: 3, hp: 20, maxHp: 200,
    ballMultiplier: 2, status: 'sleep' });
  assert.equal(legLow.hpFactor, 0.9333);
  assert.equal(legLow.chancePercent, 11.42);
  // Numeric status bonuses: sleep/freeze x2, other major x1.5, none x1.
  assert.equal(statusBonusFor('sleep'), 2);
  assert.equal(statusBonusFor('freeze'), 2);
  assert.equal(statusBonusFor('paralysis'), 1.5);
  assert.equal(statusBonusFor('badly-poisoned'), 1.5);
  assert.equal(statusBonusFor('burn'), 1.5);
  assert.equal(statusBonusFor(''), 1);
  assert.equal(statusBonusFor('confusion'), 1);
  // Percent is monotonic in every factor and never a constant.
  const mid = captureBreakdown({ captureRate: 45, hp: 50, maxHp: 100,
    ballMultiplier: 1.5, status: 'paralysis' });
  assert.ok(mid.chancePercent > legFull.chancePercent);
  assert.ok(mid.chancePercent < full.chancePercent);
  assert.notEqual(mid.chancePercent, 33);
});

test('capture per ball: conditional multiplier and per-status preview', () => {
  const ctx = { turn: 0, isNight: false, zone: 'meadow',
    targetTypes: ['grass'], targetLevel: 10, playerLevel: 20,
    targetSpeciesId: 1, alreadyCaught: false, targetStatus: '' };
  const quick = captureForBall({ id: 'quick-ball', power: 1, qty: 3 },
    { captureRate: 10, hp: 100, maxHp: 100, status: '' }, ctx);
  assert.equal(quick.itemId, 'quick-ball');
  assert.equal(quick.qty, 3);
  assert.equal(quick.ballMultiplier, 5); // first turn
  assert.ok(quick.byStatus.sleep.chancePercent > quick.byStatus.none.chancePercent);
  assert.equal(quick.byStatus.sleep.statusBonus, 2);
  assert.equal(quick.byStatus.paralysis.statusBonus, 1.5);
  // Dream Ball multiplier itself depends on the previewed status.
  const dream = captureForBall({ id: 'dream-ball', power: 1 },
    { captureRate: 45, hp: 50, maxHp: 100, status: '' }, ctx);
  assert.equal(dream.ballMultiplier, 1);
  assert.equal(dream.byStatus.sleep.ballMultiplier, 4);
  // Master Ball always 100%.
  const master = captureForBall({ id: 'master-ball', power: 255 },
    { captureRate: 3, hp: 200, maxHp: 200, status: '' }, ctx);
  assert.equal(master.chancePercent, 100);
  assert.equal(master.guaranteed, true);
  // Guide table uses the same formula and exposes the breakdown.
  const row = catchTable({ captureRate: 45 },
    [{ id: 'poke-ball', he: 'x', en: 'Poke Ball', sprite: '', power: 1 }])[0];
  assert.equal(row.captureRate, 45);
  assert.equal(row.breakdown.fullHp.chancePercent, row.fullHp);
  assert.ok(row.lowHpSleep > row.lowHp && row.lowHp > row.fullHp);
});

test('weather: zone- and clock-consistent, displayed bonus is applied bonus', () => {
  const zones = Object.keys(ZONE_WEATHER_POOLS);
  for (const zone of zones) {
    for (const phase of ['day', 'night'] as const) {
      for (let d = 1; d <= 28; d++) {
        const day = `2026-12-${String(d).padStart(2, '0')}`;
        const w = dailyWeather(zone, day, { isNight: phase === 'night' });
        assert.equal(w.zoneId, zone);
        assert.equal(w.phase, phase);
        assert.ok(ZONE_WEATHER_POOLS[zone][phase].includes(w.id),
          `${zone}/${phase} got ${w.id}`);
        assert.equal(w.bonusType, w.type);
        assert.equal(w.bonusMultiplier, 1.2);
        assert.ok(w.desc.includes('20%'));
        // Deterministic for the same zone/day/phase.
        assert.equal(dailyWeather(zone, day, { isNight: phase === 'night' }).id, w.id);
        // No strong sun or bloom at night, anywhere.
        if (phase === 'night') assert.ok(!['sun', 'bloom'].includes(w.id));
      }
    }
  }
  // Zone contradictions from the old pools are gone.
  for (let d = 1; d <= 28; d++) {
    const day = `2026-11-${String(d).padStart(2, '0')}`;
    assert.ok(!['snow', 'rain', 'bloom'].includes(
      dailyWeather('volcano', day, { isNight: false }).id));
    assert.ok(!['sun', 'storm', 'rain', 'snow'].includes(
      dailyWeather('cave', day, { isNight: false }).id));
    assert.ok(!['sand', 'snow', 'fog'].includes(
      dailyWeather('lake', day, { isNight: true }).id));
  }
  // No zone context = home meadow, labelled as such.
  assert.equal(dailyWeather(undefined, '2026-12-24', { isNight: true }).zoneId, 'meadow');
  assert.equal(dailyWeather('nope', '2026-12-24', null).zoneId, 'meadow');
  // Bonus applies to damaging moves of the bonus type only.
  const w = WEATHERS.sun;
  assert.equal(weatherMultiplier(w, 'fire', 40), 1.2);
  assert.equal(weatherMultiplier(w, 'water', 40), 1);
  assert.equal(weatherMultiplier(w, 'fire', null), 1); // status move
  assert.equal(weatherMultiplier(null, 'fire', 40), 1);
});

test('shedinja HP is always 1', () => {
  const base = { hp: 1, atk: 90, def: 45, spa: 30, spd: 30, spe: 40 };
  const iv31 = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
  const ev252 = { hp: 252, atk: 252, def: 0, spa: 0, spd: 0, spe: 0 };
  for (const level of [1, 20, 50, 100])
    assert.equal(computeStats(base, iv31, 'adamant', level, ev252).hp, 1);
  assert.equal(computeStats(base, {}, 'hardy', 100).hp, 1);
  // Other stats still compute normally, and non-Shedinja HP is unchanged.
  assert.ok(computeStats(base, iv31, 'adamant', 100).atk > 200);
  assert.ok(computeStats({ ...base, hp: 45 }, iv31, 'hardy', 100).hp > 200);
});

test('rarityOf maps capture rate / flags / override to display tiers', () => {
  assert.deepEqual(rarityOf({ captureRate: 255 }), { rarity: 'common', rarityHe: 'נפוץ' });
  assert.deepEqual(rarityOf({ captureRate: 45 }), { rarity: 'rare', rarityHe: 'נדיר מאוד' }); // Marshtomp
  assert.deepEqual(rarityOf({ captureRate: 3, legendary: true }), { rarity: 'legendary', rarityHe: 'אגדי' });
  assert.deepEqual(rarityOf({ captureRate: 3, mythical: true }), { rarity: 'special', rarityHe: 'מיוחד' });
  assert.deepEqual(rarityOf({ captureRate: 255, rarityOverride: 'veryRare' }), { rarity: 'veryRare', rarityHe: 'כמעט אגדי' });
});

test('level-up restores full HP; field-trainer preserves HP', () => {
  assert.equal(hpPreservedAfterLevelUp(40, 130), 40);
  assert.equal(hpPreservedAfterLevelUp(0, 130), 0);
  assert.equal(hpPreservedAfterLevelUp(200, 130), 130);
  assert.equal(hpAfterLevelUp(123), 123);
  assert.equal(hpAfterLevelUp(1), 1); // Shedinja
  assert.equal(hpAfterLevelUp(0), 1);
});
