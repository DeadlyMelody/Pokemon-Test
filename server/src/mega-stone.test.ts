// Generic mega stone: the only mega drop, convertible into any
// specific mega stone (generic consumed, replaced by the specific one).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORM_CHANGES, GENERIC_MEGA_STONE_ID, MEGA_STONES, megaStoneConversion } from './form-changes.js';
import { ITEMS } from './data.js';

test('generic mega stone is a hidden form item in the catalog', () => {
  const item = ITEMS[GENERIC_MEGA_STONE_ID];
  assert.ok(item);
  assert.equal(item.kind, 'form');
  assert.equal(item.hidden, true);
  assert.match(item.he, /כללית/);
});

test('every mega form stone is a conversion target, unique by item', () => {
  const megaItemIds = [...new Set(FORM_CHANGES.filter(f => f.kind === 'mega').map(f => f.itemId))];
  assert.deepEqual(MEGA_STONES.map(s => s.itemId).sort(), megaItemIds.sort());
  assert.ok(MEGA_STONES.length >= 90);
  // Charizard X and Y are separate stones the player chooses between.
  assert.equal(megaStoneConversion('charizardite-y')?.formName, 'charizard-mega-y');
  assert.equal(megaStoneConversion('charizardite-x')?.formName, 'charizard-mega-x');
});

test('conversion rejects non-mega items and the generic stone itself', () => {
  assert.equal(megaStoneConversion(GENERIC_MEGA_STONE_ID), null);
  assert.equal(megaStoneConversion('red-orb'), null);       // primal
  assert.equal(megaStoneConversion('flame-plate'), null);   // plate
  assert.equal(megaStoneConversion('rusted-sword'), null);  // form item
  assert.equal(megaStoneConversion('poke-ball'), null);
  assert.equal(megaStoneConversion(''), null);
});

test('specific mega stones stay in the catalog (existing ones keep working)', () => {
  for (const s of MEGA_STONES) {
    assert.ok(ITEMS[s.itemId], s.itemId);
    assert.equal(ITEMS[s.itemId].kind, 'form');
  }
});
