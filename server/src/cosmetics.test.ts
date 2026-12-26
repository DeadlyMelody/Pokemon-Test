import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COSMETICS, cosmeticById, ownedCosmeticIds, equippedCosmetics,
  cosmeticBonusPct, cosmeticBonusMult, cosmeticsPayload,
} from './cosmetics.js';

const user = (owned: string[], equipped: any) => ({
  owned_cosmetics: JSON.stringify(owned),
  equipped_cosmetics: JSON.stringify(equipped),
  cosmetic_base: 'female',
});

test('catalog items have unique ids and valid slots/bonuses', () => {
  const ids = new Set(COSMETICS.map(c => c.id));
  assert.equal(ids.size, COSMETICS.length);
  for (const c of COSMETICS) {
    assert.ok(c.bonusPct > 0 && c.bonusPct <= 25, c.id);
    assert.ok(c.w > 0 && c.w <= 100, c.id);
  }
});

test('christmas hat gives +8% trainer xp when owned and equipped', () => {
  const u = user(['hat-christmas'], { hat: 'hat-christmas' });
  assert.equal(cosmeticBonusPct(u, 'trainer_xp'), 8);
  assert.equal(cosmeticBonusMult(u, 'trainer_xp'), 1.08);
  assert.equal(cosmeticBonusPct(u, 'money'), 0);
});

test('equipped items the user does not own are ignored', () => {
  const u = user([], { hat: 'hat-christmas' });
  assert.deepEqual(equippedCosmetics(u), {});
  assert.equal(cosmeticBonusPct(u, 'trainer_xp'), 0);
});

test('an item cannot be equipped in the wrong slot', () => {
  const u = user(['hat-christmas'], { shoes: 'hat-christmas' });
  assert.deepEqual(equippedCosmetics(u), {});
});

test('unknown ids and broken JSON are sanitized away', () => {
  assert.deepEqual(ownedCosmeticIds({ owned_cosmetics: 'not json' }), []);
  assert.deepEqual(ownedCosmeticIds(user(['nope', 'hat-christmas'], {})), ['hat-christmas']);
  assert.deepEqual(equippedCosmetics({ equipped_cosmetics: '[1,2]' }), {});
});

test('bonuses from several items stack per kind', () => {
  const u = user(
    ['hat-christmas', 'top-hoodie-blue', 'bottom-jeans', 'shoes-sneakers-red'],
    { hat: 'hat-christmas', top: 'top-hoodie-blue', bottom: 'bottom-jeans', shoes: 'shoes-sneakers-red' },
  );
  assert.equal(cosmeticBonusPct(u, 'trainer_xp'), 8);
  assert.equal(cosmeticBonusPct(u, 'friendship'), 6);
  assert.equal(cosmeticBonusPct(u, 'luck'), 4);
  assert.equal(cosmeticBonusPct(u, 'money'), 6);
});

test('payload exposes catalog, ownership and active bonuses', () => {
  const p = cosmeticsPayload(user(['hat-christmas'], { hat: 'hat-christmas' }));
  assert.equal(p.base, 'female');
  assert.deepEqual(p.owned, ['hat-christmas']);
  assert.deepEqual(p.equipped, { hat: 'hat-christmas' });
  assert.ok(p.catalog.some(c => c.id === 'hat-christmas' && c.bonusHe.includes('EXP')));
  assert.deepEqual(p.bonuses, [{ kind: 'trainer_xp', he: 'EXP למאמן', pct: 8 }]);
  assert.ok(cosmeticById('hat-christmas'));
});
