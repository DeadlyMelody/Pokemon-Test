import { test } from 'node:test';
import assert from 'node:assert/strict';
import { battleRewardBody, battleRewardKind } from './battle-drops.js';

test('money-only field drop is notified', () => {
  assert.equal(battleRewardBody('wild', { silver: 320 }), '💎 דרופים מקרב שדה: +320 כסף');
});
test('all currencies, items, badge and catch in one line', () => {
  const body = battleRewardBody('wild', { silver: 100, gold: 2, candies: 5,
    items: [{ he: 'אבן מגה כללית' }, { he: 'אפריקורן אדום', qty: 1 }],
    badge: 'אבן', caughtName: 'Pikachu' });
  assert.match(body!, /תפסת את Pikachu/); assert.match(body!, /\+100 כסף/);
  assert.match(body!, /\+2 זהב/); assert.match(body!, /\+5 ממתקים/);
  assert.match(body!, /אבן מגה כללית ×1/); assert.match(body!, /תג אבן/);
});
test('no rewards, no notification; kinds map', () => {
  assert.equal(battleRewardBody('wild', {}), null);
  assert.equal(battleRewardBody('wild', { silver: 0, items: [] }), null);
  assert.equal(battleRewardKind('wild'), 'drops');
  assert.equal(battleRewardKind('gym'), 'achievements');
  assert.equal(battleRewardKind('pvp'), 'pvp');
});
