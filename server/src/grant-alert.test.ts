import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_GRANT_ALERT, sanitizeGrantAlert, grantAlertReasons,
  grantAlertBody } from './grant-alert';

const cfg = { ...DEFAULT_GRANT_ALERT };

test('ordinary grant does not alert', () => {
  assert.deepEqual(grantAlertReasons(cfg, {
    silver: 1000, gold: 5, candies: 10,
    pokemon: { name: 'Pikachu', level: 20 },
    items: [{ he: 'פוקדור', qty: 5, price: 200 }],
    grantsLastHour: 3,
  }), []);
});

test('currency thresholds alert at and above the limit', () => {
  // Strictly above the owner's thresholds: 50,000 silver / 500 gold.
  assert.equal(grantAlertReasons(cfg, { silver: 50000 }).length, 0);
  assert.match(grantAlertReasons(cfg, { silver: 50001 })[0], /כסף 50,001/);
  assert.equal(grantAlertReasons(cfg, { gold: 500 }).length, 0);
  assert.match(grantAlertReasons(cfg, { gold: 501 })[0], /זהב/);
  assert.match(grantAlertReasons(cfg, { candies: 999 })[0], /ממתקים/);
  // Negative amounts (taking currency away) never alert.
  assert.deepEqual(grantAlertReasons(cfg, { silver: -100000 }), []);
});

test('legendary, mythical, shiny and high-level pokemon alert', () => {
  assert.match(grantAlertReasons(cfg,
    { pokemon: { name: 'Mewtwo', level: 5, legendary: true } })[0], /אגדי.*Mewtwo/);
  assert.match(grantAlertReasons(cfg,
    { pokemon: { name: 'Mew', level: 5, mythical: true } })[0], /מיתולוגי/);
  assert.match(grantAlertReasons(cfg,
    { pokemon: { name: 'Eevee', level: 5, shiny: true } })[0], /שייני/);
  assert.equal(grantAlertReasons(cfg,
    { pokemon: { name: 'Charizard', level: 79 } }).length, 0);
  assert.match(grantAlertReasons(cfg,
    { pokemon: { name: 'Charizard', level: 80 } })[0], /רמה 80/);
  assert.match(grantAlertReasons(cfg,
    { egg: { name: 'Lugia', legendary: true } })[0], /ביצת אגדי/);
  // Toggles off silence their own reason only.
  const off = { ...cfg, legendary: false, shiny: false };
  assert.deepEqual(grantAlertReasons(off,
    { pokemon: { name: 'Mewtwo', level: 5, legendary: true, shiny: true } }), []);
});

test('rare items alert by total value or quantity', () => {
  assert.equal(grantAlertReasons(cfg,
    { items: [{ he: 'Master Ball', qty: 1, price: 10000 }] }).length, 0);
  assert.match(grantAlertReasons(cfg,
    { items: [{ he: 'Master Ball', qty: 2, price: 10000 }] })[0], /שווי 20,000/);
  // Gold-priced items count toward the value.
  assert.match(grantAlertReasons(cfg,
    { items: [{ he: 'פרימיום', qty: 1, gold: 250 }] })[0], /שווי 25,000/);
  assert.match(grantAlertReasons(cfg,
    { items: [{ he: 'פוקדור', qty: 50, price: 200 }] })[0], /50 פריטים/);
});

test('many grants in an hour alert on crossing, not on every grant', () => {
  assert.deepEqual(grantAlertReasons(cfg, { grantsLastHour: 10 }), []);
  assert.match(grantAlertReasons(cfg, { grantsLastHour: 11 })[0], /11 הענקות/);
  assert.deepEqual(grantAlertReasons(cfg, { grantsLastHour: 12 }), []);
  assert.match(grantAlertReasons(cfg, { grantsLastHour: 21 })[0], /21 הענקות/);
});

test('pokemon grant streak: 3+ in an hour alerts', () => {
  const poke = { pokemon: { name: 'Pikachu', level: 5 } };
  assert.deepEqual(grantAlertReasons(cfg, { ...poke, pokemonGrantsLastHour: 2 }), []);
  assert.match(grantAlertReasons(cfg, { ...poke, pokemonGrantsLastHour: 3 })[0],
    /3 הענקות פוקימון/);
  assert.deepEqual(grantAlertReasons(cfg, { ...poke, pokemonGrantsLastHour: 4 }), []);
  assert.match(grantAlertReasons(cfg, { ...poke, pokemonGrantsLastHour: 6 })[0],
    /6 הענקות פוקימון/);
  // Non-pokemon grants do not trip the pokemon streak.
  assert.deepEqual(grantAlertReasons(cfg, { silver: 10, pokemonGrantsLastHour: 9 }), []);
});

test('disabled config and zero thresholds silence alerts', () => {
  assert.deepEqual(grantAlertReasons({ ...cfg, enabled: false },
    { silver: 1000000, pokemon: { name: 'Mewtwo', level: 100, legendary: true } }), []);
  assert.deepEqual(grantAlertReasons(
    { ...cfg, silver: 0, grantsPerHour: 0 },
    { silver: 1000000, grantsLastHour: 999 }), []);
});

test('sanitize clamps and defaults', () => {
  assert.deepEqual(sanitizeGrantAlert(null), DEFAULT_GRANT_ALERT);
  const clean = sanitizeGrantAlert({ silver: -5, gold: 99999999,
    pokemonLevel: 500, legendary: false, enabled: false });
  assert.equal(clean.silver, 0);
  assert.equal(clean.gold, 1000000);
  assert.equal(clean.pokemonLevel, 100);
  assert.equal(clean.legendary, false);
  assert.equal(clean.enabled, false);
  assert.equal(clean.shiny, true);
});

test('alert body names manager, target, summary and reasons', () => {
  const body = grantAlertBody('Manager1', 'Player2', 'Mewtwo Lv.100',
    ['פוקימון אגדי: Mewtwo']);
  assert.match(body, /Manager1/);
  assert.match(body, /Player2/);
  assert.match(body, /Mewtwo Lv\.100/);
  assert.match(body, /אגדי/);
});
