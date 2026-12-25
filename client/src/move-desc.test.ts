import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moveDescription } from './move-desc.js';

test('unique status moves say what they actually do', () => {
  assert.match(moveDescription({ name: 'leech-seed', type: 'grass', cls: 'status',
    ailment: 'leech-seed', category: 'ailment' }), /שואבים ממנו HP בכל תור/);
  assert.match(moveDescription({ name: 'growl', type: 'normal', cls: 'status',
    target: 'all-opponents', statChanges: [{ stat: 'attack', change: -1 }] }),
    /מוריד את ההתקפה/);
  assert.match(moveDescription({ name: 'growth', type: 'normal', cls: 'status',
    target: 'user', statChanges: [{ stat: 'attack', change: 1 },
      { stat: 'special-attack', change: 1 }] }), /התקפה והתקפה מיוחדת/);
  assert.match(moveDescription({ name: 'protect', cls: 'status', ailment: 'protect' }),
    /מגן עליך/);
});

test('descriptions derive from canonical data', () => {
  const flamethrower = moveDescription({ name: 'flamethrower', type: 'fire',
    cls: 'special', power: 90, ailment: 'burn', ailmentChance: 10 });
  assert.match(flamethrower, /מיוחדת מסוג אש בעוצמה 90/);
  assert.match(flamethrower, /סיכוי 10%: שורף את היריב/);
  const swords = moveDescription({ name: 'swords-dance', cls: 'status', target: 'user',
    statChanges: [{ stat: 'attack', change: 2 }] });
  assert.match(swords, /התקפה עולה בחדות/);
  const drain = moveDescription({ name: 'giga-drain', type: 'grass', cls: 'special',
    power: 75, drain: 50 });
  assert.match(drain, /שואב 50% מהנזק/);
  const recoil = moveDescription({ name: 'take-down', type: 'normal', cls: 'physical',
    power: 90, drain: -25 });
  assert.match(recoil, /נזק חוזר של 25%/);
  const multi = moveDescription({ name: 'double-slap', type: 'normal', cls: 'physical',
    power: 15, minHits: 2, maxHits: 5 });
  assert.match(multi, /2–5 פגיעות/);
  const ohko = moveDescription({ name: 'fissure', type: 'ground', cls: 'physical',
    category: 'ohko' });
  assert.match(ohko, /נוקאאוט/);
});

test('no generic filler description survives', () => {
  for (const d of [
    { name: 'tackle', type: 'normal', cls: 'physical', power: 40 },
    { name: 'mystery-status', type: 'psychic', cls: 'status' },
    { name: 'vine-whip', type: 'grass', cls: 'physical', power: 45 },
  ]) {
    const text = moveDescription(d);
    assert.ok(text.length > 8, text);
    assert.doesNotMatch(text, /מהלך תמיכה שמשנה|בלי נזק ישיר/);
  }
});
