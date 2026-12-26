import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COSMETICS, cosmeticById, ownedCosmeticIds, equippedCosmetics,
  cosmeticBonusPct, cosmeticBonusMult, cosmeticsPayload, validateCosmeticItem, COSMETIC_ZONES,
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

import {
  setCosmeticOverrides, cosmeticCatalog, validateCosmeticItem,
} from './cosmetics.js';

test('admin override merges over static catalog and adds new items', () => {
  setCosmeticOverrides({
    items: {
      'hat-christmas': { id: 'hat-christmas', slot: 'hat', he: 'כובע חג', en: 'Holiday Hat',
        desc: '', rarity: 'epic', silver: 9000, gold: 0, bonusKind: 'trainer_xp', bonusPct: 12,
        x: 40, y: 1, w: 45, z: 40 },
      'hat-new': { id: 'hat-new', slot: 'hat', he: 'כובע חדש', en: 'New Hat',
        desc: '', rarity: 'common', silver: 100, gold: 0, bonusKind: 'luck', bonusPct: 3,
        x: 30, y: 2, w: 40, z: 40, art: 'data:image/png;base64,iVBORw0KGgo=' },
      'bad item!': { id: 'bad item!', slot: 'hat', he: 'x', rarity: 'common', silver: 1, gold: 0,
        bonusKind: 'luck', bonusPct: 1, x: 0, y: 0, w: 10, z: 1 },
    },
    bases: { male: 'data:image/webp;base64,UklGRg==' },
  });
  const catalog = cosmeticCatalog();
  assert.equal(catalog.find(c => c.id === 'hat-christmas')?.bonusPct, 12);
  assert.equal(catalog.find(c => c.id === 'hat-christmas')?.he, 'כובע חג');
  assert.ok(catalog.some(c => c.id === 'hat-new' && c.art?.startsWith('data:image/')));
  assert.ok(!catalog.some(c => c.id === 'bad item!'));
  const p = cosmeticsPayload(user([], {}));
  assert.equal(p.bases.find(b => b.id === 'male')?.art, 'data:image/webp;base64,UklGRg==');
  // bonus reflects the override
  const u = user(['hat-christmas'], { hat: 'hat-christmas' });
  assert.equal(cosmeticBonusPct(u, 'trainer_xp'), 12);
  setCosmeticOverrides({});
  assert.equal(cosmeticBonusPct(u, 'trainer_xp'), 8);
});

test('disabled item stays owned and equipped, validation rejects bad input', () => {
  setCosmeticOverrides({ items: {
    'bottom-jeans': { id: 'bottom-jeans', slot: 'bottom', he: 'ג׳ינס כהה', en: 'Dark Jeans',
      desc: '', rarity: 'common', silver: 3500, gold: 0, bonusKind: 'luck', bonusPct: 4,
      x: 25, y: 47, w: 63, z: 20, disabled: true },
  } });
  const u = user(['bottom-jeans'], { bottom: 'bottom-jeans' });
  assert.deepEqual(ownedCosmeticIds(u), ['bottom-jeans']);
  assert.deepEqual(equippedCosmetics(u), { bottom: 'bottom-jeans' });
  assert.equal(cosmeticById('bottom-jeans')?.disabled, true);
  setCosmeticOverrides({});
  assert.ok(validateCosmeticItem({ id: 'x', slot: 'hat', he: 'a', rarity: 'common',
    silver: 1, gold: 0, bonusKind: 'luck', bonusPct: 99, x: 0, y: 0, w: 10, z: 1 }).error);
  assert.ok(validateCosmeticItem({ id: 'ok-id', slot: 'hat', he: 'a', rarity: 'common',
    silver: 1, gold: 0, bonusKind: 'luck', bonusPct: 5, x: 0, y: 0, w: 10, z: 1,
    art: 'https://evil.example/x.png' }).error);
});

test('zone fit snaps item into slot zone', () => {
  const { item, error } = validateCosmeticItem({ id: 'zone-pants', slot: 'bottom', he: 'מכנס', rarity: 'common', silver: 100, gold: 0, bonusKind: 'luck', bonusPct: 1, x: 0, y: 0, w: 10, z: 20, fit: 'zone' });
  assert.equal(error, undefined);
  assert.equal(item?.fit, 'zone');
  assert.deepEqual([item?.x, item?.y, item?.w, item?.h], [COSMETIC_ZONES.bottom.x, COSMETIC_ZONES.bottom.y, COSMETIC_ZONES.bottom.w, COSMETIC_ZONES.bottom.h]);
});
