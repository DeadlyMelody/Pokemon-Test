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

test('female magazine never falls back to male items, still counts pieces', () => {
  setCosmeticOverrides({
    sets: { 'set-male-only': { id: 'set-male-only', he: 'סט בדיקה', en: '', desc: '',
      collection: 'בדיקה', rarity: 'common', order: 10, source: 'משימות',
      bonusKind: 'money', bonusPct: 5,
      pieces: { hat: { male: 'hat-trainer-cap' }, top: { male: 'top-hoodie-blue' } } } },
  });
  // user() is female: male-only pieces are missing variants, no male
  // image/name leaks, but they still count in the denominator.
  const s = cosmeticSetsPayload(user(['hat-trainer-cap'], {})).find(x => x.id === 'set-male-only')!;
  assert.equal(s.totalPieces, 2);
  assert.equal(s.ownedCount, 0);
  assert.equal(s.complete, false);
  for (const slot of ['hat', 'top']) {
    const p = s.pieces.find(x => x.slot === slot)!;
    assert.equal(p.defined, true);
    assert.equal(p.variantMissing, true);
    assert.equal(p.itemId, '');
    assert.equal(p.item, null);
    assert.equal(p.available, false);
    assert.equal(p.owned, false);
  }
  // Vice versa: a male user sees no female-only item either.
  setCosmeticOverrides({
    sets: { 'set-female-only': { id: 'set-female-only', he: 'סט בדיקה', en: '', desc: '',
      collection: 'בדיקה', rarity: 'common', order: 10, source: 'משימות',
      bonusKind: 'money', bonusPct: 5,
      pieces: { hat: { female: 'hat-christmas' } } } },
  });
  const male = { ...user([], {}), cosmetic_base: 'male', gender: 'male' };
  const ms = cosmeticSetsPayload(male).find(x => x.id === 'set-female-only')!;
  assert.equal(ms.totalPieces, 1);
  assert.equal(ms.pieces.find(p => p.slot === 'hat')?.variantMissing, true);
  assert.equal(ms.pieces.find(p => p.slot === 'hat')?.item, null);
  setCosmeticOverrides({});
});

test('female edition maps female-gender counterpart from catalog', () => {
  const mk = (id: string, gender: string, he: string) => ({ id, slot: 'hat', he, en: he,
    desc: '', rarity: 'common', silver: 100, gold: 0, bonusKind: 'luck', bonusPct: 3,
    x: 30, y: 1, w: 42, z: 40, gender });
  setCosmeticOverrides({
    items: {
      'cap-street-male': mk('cap-street-male', 'male', 'כובע רחוב'),
      'cap-street-female': mk('cap-street-female', 'female', 'כובע רחוב'),
      'cap-other-female': mk('cap-other-female', 'female', 'כובע אחר'),
    },
    sets: { 'set-street': { id: 'set-street', he: 'סט רחוב', en: '', desc: '',
      collection: 'בדיקה', rarity: 'common', order: 11, source: 'משימות',
      bonusKind: 'money', bonusPct: 5,
      // piece points only at the male item (as saved from male edition)
      pieces: { hat: { male: 'cap-street-male', female: 'cap-street-male' } } } },
  });
  const s = cosmeticSetsPayload(user(['cap-street-male'], { hat: 'cap-street-male' }))
    .find(x => x.id === 'set-street')!;
  const hat = s.pieces.find(p => p.slot === 'hat')!;
  assert.equal(hat.itemId, 'cap-street-female');
  assert.equal(hat.variantMissing, false);
  assert.equal(hat.autoMapped, true);
  assert.equal(hat.owned, true);
  assert.equal(s.complete, true);
  assert.equal(cosmeticVariantForGender('cap-street-male', 'female'), 'cap-street-female');
  setCosmeticOverrides({});
});

import {
  cosmeticCollections, reorderCosmeticSets, setCosmeticSetPublished,
  duplicateCosmeticSet, upsertCosmeticCollection, deleteCosmeticCollection,
  reorderCosmeticCollections, setMagazineSettings, magazineSettings,
} from './cosmetics.js';

test('full magazine control: order, publish, duplicate, collections, slot order', () => {
  setCosmeticOverrides({});
  // issue order
  const ids = cosmeticSets().map(s => s.id).reverse();
  reorderCosmeticSets(ids);
  assert.deepEqual(cosmeticSets().map(s => s.id), ids);
  assert.deepEqual(cosmeticSets().map(s => s.order), ids.map((_, i) => i + 1));
  // hide / publish
  setCosmeticSetPublished(ids[0], false);
  assert.ok(!cosmeticSetsPayload(user([], {})).some(s => s.id === ids[0]));
  setCosmeticSetPublished(ids[0], true);
  assert.ok(cosmeticSetsPayload(user([], {})).some(s => s.id === ids[0]));
  // duplicate is a hidden draft with a fresh id
  const dup = duplicateCosmeticSet(ids[0]);
  assert.ok(dup.set && dup.set.id !== ids[0] && dup.set.disabled);
  assert.ok(!cosmeticSetsPayload(user([], {})).some(s => s.id === dup.set!.id));
  // collections: create, rename (sets follow), reorder, delete (sets move)
  assert.equal(upsertCosmeticCollection({ name: 'קולקציית בדיקה' }).error, undefined);
  assert.ok(cosmeticCollections().some(c => c.name === 'קולקציית בדיקה'));
  const before = cosmeticSets().filter(s => s.collection === 'קולקציית פתיחה').length;
  assert.ok(before > 0);
  upsertCosmeticCollection({ name: 'פתיחה חדשה', renameFrom: 'קולקציית פתיחה' });
  assert.equal(cosmeticSets().filter(s => s.collection === 'פתיחה חדשה').length, before);
  const names = cosmeticCollections().map(c => c.name).reverse();
  reorderCosmeticCollections(names);
  assert.deepEqual(cosmeticCollections().map(c => c.name), names);
  const del = deleteCosmeticCollection('פתיחה חדשה');
  assert.equal(del.moved, before);
  assert.equal(cosmeticSets().filter(s => s.collection === 'קולקציה כללית').length, before);
  // slot display order survives validation and drives payload order
  const { set } = validateCosmeticSet({ id: 'set-order', he: 'סט סדר', rarity: 'common',
    bonusKind: 'luck', bonusPct: 5, order: 50, collection: 'בדיקה',
    slotOrder: ['shoes', 'hat', 'shoes', 'bogus'],
    pieces: { hat: { male: 'hat-trainer-cap', female: 'hat-trainer-cap' } } });
  assert.deepEqual(set?.slotOrder, ['shoes', 'hat', 'top', 'bottom', 'accessory']);
  setCosmeticOverrides({ sets: { 'set-order': set } });
  const payload = cosmeticSetsPayload(user([], {})).find(s => s.id === 'set-order')!;
  assert.deepEqual(payload.pieces.map(p => p.slot), ['shoes', 'hat', 'top', 'bottom', 'accessory']);
  // magazine settings
  setMagazineSettings({ title: 'מגזין שלי', hint: '' });
  assert.equal(magazineSettings().title, 'מגזין שלי');
  assert.equal(magazineSettings().hint, '');
  setCosmeticOverrides({});
});

test('magazine item info: availability and obtain text, piece overrides item', () => {
  setCosmeticOverrides({});
  // seed defaults: event hat is event-exclusive with event-shop text
  const winter = cosmeticSetsPayload(user([], {})).find(s => s.id === 'set-winter-fest')!;
  const hat = winter.pieces.find(p => p.slot === 'hat')!;
  assert.equal(hat.availability, 'event');
  assert.match(hat.obtainText, /חנות אירוע החורף/);
  assert.ok(hat.desc.length > 0);
  // item-level fields survive validation; bad availability is dropped
  const { item } = validateCosmeticItem({ id: 'info-hat', slot: 'hat', he: 'כובע מידע',
    rarity: 'epic', silver: 0, gold: 0, bonusKind: 'luck', bonusPct: 3,
    x: 0, y: 0, w: 10, z: 40, availability: 'premium',
    obtainText: 'זמין לרכישה בחנות הפרימיום' });
  assert.equal(item?.availability, 'premium');
  assert.equal(item?.obtainText, 'זמין לרכישה בחנות הפרימיום');
  const bad = validateCosmeticItem({ id: 'info-hat2', slot: 'hat', he: 'x', rarity: 'common',
    silver: 0, gold: 0, bonusKind: 'luck', bonusPct: 1, x: 0, y: 0, w: 10, z: 40,
    availability: 'bogus' });
  assert.equal(bad.item?.availability, undefined);
  // piece-level override wins over the item in the payload
  const { set } = validateCosmeticSet({ id: 'set-info', he: 'סט מידע', rarity: 'rare',
    bonusKind: 'luck', bonusPct: 5, order: 60, collection: 'בדיקה',
    pieces: { hat: { male: 'info-hat', female: 'info-hat', availability: 'unavailable',
      obtainText: 'השלם 10,000 קרבות שדה', desc: 'תיאור מהמשבצת' } } });
  setCosmeticOverrides({ items: { 'info-hat': item! }, sets: { 'set-info': set } });
  const piece = cosmeticSetsPayload(user([], {})).find(s => s.id === 'set-info')!
    .pieces.find(p => p.slot === 'hat')!;
  assert.equal(piece.availability, 'unavailable');
  assert.equal(piece.availabilityHe, 'לא זמין יותר להשגה');
  assert.equal(piece.obtainText, 'השלם 10,000 קרבות שדה');
  assert.equal(piece.desc, 'תיאור מהמשבצת');
  setCosmeticOverrides({});
});

test('unlock criteria: mission progress, event/premium locked in wardrobe', async () => {
  const { cosmeticObtain } = await import('./cosmetics.js');
  const item: any = { id: 'x', silver: 100, gold: 5, obtainType: 'mission',
    criterionStat: 'field_battles', criterionTarget: 5000 };
  const before = cosmeticObtain(item, null, { field_battles: 800, field_wins: 0, catches: 0 });
  assert.equal(before.progress, 800); assert.equal(before.criterionMet, false);
  assert.equal(before.wardrobeBuyable, false); assert.match(before.lockedReason, /5,000/);
  const after = cosmeticObtain(item, null, { field_battles: 5000, field_wins: 0, catches: 0 });
  assert.equal(after.criterionMet, true); assert.equal(after.wardrobeBuyable, true);
  assert.equal(after.silver, 100); assert.equal(after.gold, 5);
  for (const t of ['event', 'premium', 'unavailable'] as const) {
    const o = cosmeticObtain({ ...item, obtainType: t }, null,
      { field_battles: 99999, field_wins: 0, catches: 0 });
    assert.equal(o.wardrobeBuyable, false, t);
  }
  // piece override wins; free claim when price 0
  const free = cosmeticObtain(item, { obtainType: 'mission', criterionTarget: 10, silver: 0, gold: 0 },
    { field_battles: 10, field_wins: 0, catches: 0 });
  assert.equal(free.wardrobeBuyable, true); assert.equal(free.silver + free.gold, 0);
  // legacy availability maps to obtain type
  assert.equal(cosmeticObtain({ ...item, obtainType: undefined, availability: 'event' }, null).obtainType, 'event');
  // validation keeps criterion fields
  const { item: v } = validateCosmeticItem({ id: 'mission-hat', slot: 'hat', he: 'כובע משימה',
    rarity: 'epic', silver: 0, gold: 0, bonusKind: 'luck', bonusPct: 3, x: 0, y: 0, w: 10, z: 40,
    obtainType: 'mission', criterionStat: 'field_battles', criterionTarget: 5000 });
  assert.equal(v?.obtainType, 'mission'); assert.equal(v?.criterionTarget, 5000);
});

test('event/premium link window: active links, ended unavailable no link', async () => {
  const { cosmeticObtain } = await import('./cosmetics.js');
  const item: any = { id: 'x', silver: 0, gold: 60, obtainType: 'event', obtainRoute: 'winter',
    obtainEventId: 'winter-2026', obtainEndsAt: '2027-01-10T00:00:00.000Z' };
  const active = cosmeticObtain(item, null, undefined, Date.parse('2026-12-28T00:00:00Z'));
  assert.equal(active.link?.route, 'winter'); assert.equal(active.link?.eventId, 'winter-2026');
  assert.equal(active.wardrobeBuyable, false);
  const ended = cosmeticObtain(item, null, undefined, Date.parse('2027-02-01T00:00:00Z'));
  assert.equal(ended.link, null); assert.equal(ended.obtainType, 'unavailable'); assert.equal(ended.ended, true);
  const prem = cosmeticObtain({ ...item, obtainType: 'premium', obtainRoute: undefined, obtainEndsAt: undefined }, null);
  assert.equal(prem.link?.route, 'premium');
});

test('criterion written only in obtainText is enforced (627/10,000 locked)', async () => {
  const { cosmeticObtain, parseCosmeticCriterionText } = await import('./cosmetics.js');
  // Screenshot case: type left on direct, criterion only in free text.
  const item: any = { id: 'gfg', silver: 3000, gold: 0, availability: 'available',
    obtainText: 'השלם 10,000 קרבות שדה' };
  const o = cosmeticObtain(item, null, { field_battles: 627, field_wins: 0, catches: 0 });
  assert.equal(o.obtainType, 'mission'); assert.equal(o.criterionFromText, true);
  assert.equal(o.criterionTarget, 10000); assert.equal(o.progress, 627);
  assert.equal(o.criterionMet, false); assert.equal(o.wardrobeBuyable, false);
  assert.match(o.lockedReason, /627\/10,000/);
  const met = cosmeticObtain(item, null, { field_battles: 10000, field_wins: 0, catches: 0 });
  assert.equal(met.criterionMet, true); assert.equal(met.wardrobeBuyable, true);
  // explicit direct does not bypass a text criterion; piece text wins too
  assert.equal(cosmeticObtain({ ...item, obtainType: 'direct' }, null,
    { field_battles: 627, field_wins: 0, catches: 0 }).wardrobeBuyable, false);
  const piece = cosmeticObtain({ ...item, obtainText: '' },
    { obtainText: 'השלם 5000 קרבות שדה' }, { field_battles: 627, field_wins: 0, catches: 0 });
  assert.equal(piece.criterionTarget, 5000); assert.equal(piece.wardrobeBuyable, false);
  // saving stamps the criterion onto the item (and overrides load path)
  const { item: v } = validateCosmeticItem({ id: 'text-hat', slot: 'hat', he: 'כובע',
    rarity: 'rare', silver: 3000, gold: 0, bonusKind: 'luck', bonusPct: 5, x: 0, y: 0, w: 10, z: 40,
    obtainText: 'השלם 10,000 קרבות שדה' });
  assert.equal(v?.obtainType, 'mission'); assert.equal(v?.criterionStat, 'field_battles');
  assert.equal(v?.criterionTarget, 10000);
  // direct item without a criterion in text stays buyable; seed text
  // mentioning field battles without a number is not a criterion.
  const direct = cosmeticObtain({ ...item, obtainText: 'משימות, קרבות שדה והשלמת זירות' }, null,
    { field_battles: 627, field_wins: 0, catches: 0 });
  assert.equal(direct.obtainType, 'direct'); assert.equal(direct.criterionTarget, 0);
  assert.equal(direct.wardrobeBuyable, true);
  assert.equal(parseCosmeticCriterionText('משימות, קרבות שדה והשלמת זירות'), null);
  assert.deepEqual(parseCosmeticCriterionText('נצח 250 קרבות שדה'),
    { stat: 'field_wins', target: 250 });
  assert.deepEqual(parseCosmeticCriterionText('השלם 10 אלף קרבות שדה'),
    { stat: 'field_battles', target: 10000 });
  // explicit mission target beats a stale number in the text
  const explicit = cosmeticObtain({ ...item, obtainType: 'mission', criterionTarget: 100 }, null,
    { field_battles: 627, field_wins: 0, catches: 0 });
  assert.equal(explicit.criterionTarget, 100); assert.equal(explicit.wardrobeBuyable, true);
});
