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
    bases: { male: 'data:image/webp;base64,UklGRg==', 'female-bald': 'data:image/webp;base64,UklGRg==' },
  });
  const catalog = cosmeticCatalog();
  assert.equal(catalog.find(c => c.id === 'hat-christmas')?.bonusPct, 12);
  assert.equal(catalog.find(c => c.id === 'hat-christmas')?.he, 'כובע חג');
  assert.ok(catalog.some(c => c.id === 'hat-new' && c.art?.startsWith('data:image/')));
  assert.ok(!catalog.some(c => c.id === 'bad item!'));
  const p = cosmeticsPayload(user([], {}));
  assert.equal(p.bases.find(b => b.id === 'male')?.art, 'data:image/webp;base64,UklGRg==');
  assert.equal(p.baldBase, 'data:image/webp;base64,UklGRg==');
  assert.ok(!p.bases.some((b: any) => b.id === 'female-bald'));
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

import {
  cosmeticSets, validateCosmeticSet, cosmeticSetsPayload, cosmeticVariantForGender,
} from './cosmetics.js';

test('magazine sets seed, payload progress and full-set bonus', () => {
  setCosmeticOverrides({});
  assert.ok(cosmeticSets().length >= 2);
  const u = user(
    ['hat-trainer-cap', 'top-hoodie-royal', 'bottom-jeans', 'shoes-sneakers-red'],
    { hat: 'hat-trainer-cap', top: 'top-hoodie-royal', bottom: 'bottom-jeans', shoes: 'shoes-sneakers-red' },
  );
  const sets = cosmeticSetsPayload(u);
  const classic = sets.find(s => s.id === 'set-trainer-classic')!;
  assert.equal(classic.complete, true);
  assert.equal(classic.wearingFull, true);
  assert.equal(classic.ownedCount, classic.totalPieces);
  // piece bonuses: cap 6 trainer_xp + set bonus 10
  assert.equal(cosmeticBonusPct(u, 'trainer_xp'), 16);
  const winter = sets.find(s => s.id === 'set-winter-fest')!;
  assert.equal(winter.complete, false);
  assert.ok(winter.pieces.some(p => !p.owned));
});

test('set piece ownership crosses gender variants', () => {
  setCosmeticOverrides({ sets: {
    'set-duo': { id: 'set-duo', he: 'סט זוגי', en: '', desc: '', collection: 'בדיקה',
      rarity: 'rare', order: 9, source: 'משימות', bonusKind: 'luck', bonusPct: 5,
      pieces: { hat: { male: 'hat-trainer-cap', female: 'hat-christmas' } } },
  } });
  // owns only the male variant, plays female: piece owned as female variant
  const u = user(['hat-trainer-cap'], { hat: 'hat-christmas' });
  assert.ok(ownedCosmeticIds(u).includes('hat-christmas'));
  assert.deepEqual(equippedCosmetics(u), { hat: 'hat-christmas' });
  assert.equal(cosmeticVariantForGender('hat-trainer-cap', 'female'), 'hat-christmas');
  const duo = cosmeticSetsPayload(u).find(s => s.id === 'set-duo')!;
  assert.equal(duo.pieces.find(p => p.slot === 'hat')?.itemId, 'hat-christmas');
  assert.equal(duo.complete, true);
  setCosmeticOverrides({});
});

test('set validation and admin override/delete', () => {
  assert.ok(validateCosmeticSet({ id: 'bad id!', he: 'x', rarity: 'rare', bonusKind: 'luck', bonusPct: 5, order: 1 }).error);
  assert.ok(validateCosmeticSet({ id: 'ok-set', he: 'סט', rarity: 'rare', bonusKind: 'luck', bonusPct: 99, order: 1 }).error);
  setCosmeticOverrides({ sets: { 'set-winter-fest': null } });
  assert.ok(!cosmeticSets().some(s => s.id === 'set-winter-fest'));
  setCosmeticOverrides({});
  assert.ok(cosmeticSets().some(s => s.id === 'set-winter-fest'));
});

test('female magazine counts defined pieces even if item deleted or male-only mapped', () => {
  const cap = COSMETICS.find(c => c.id === 'hat-trainer-cap')!;
  setCosmeticOverrides({
    items: { 'hat-trainer-cap': { ...cap, deleted: true } },
    sets: { 'set-male-only': { id: 'set-male-only', he: 'סט בדיקה', en: '', desc: '',
      collection: 'בדיקה', rarity: 'common', order: 10, source: 'משימות',
      bonusKind: 'money', bonusPct: 5,
      pieces: { hat: { male: 'hat-trainer-cap' }, top: { male: 'top-hoodie-blue' } } } },
  });
  const s = cosmeticSetsPayload(user([], {})).find(x => x.id === 'set-male-only')!;
  assert.equal(s.totalPieces, 2);
  assert.equal(s.ownedCount, 0);
  const hat = s.pieces.find(p => p.slot === 'hat')!;
  assert.equal(hat.itemId, 'hat-trainer-cap');
  assert.equal(hat.available, false);
  assert.ok(hat.item?.he);
  assert.equal(s.pieces.find(p => p.slot === 'top')?.itemId, 'top-hoodie-blue');
  setCosmeticOverrides({});
});
