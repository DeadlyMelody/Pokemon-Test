import test from 'node:test';
import assert from 'node:assert/strict';
import { pageFields, pageEditable, pageFieldValues, applyPageFields, pageHasItems,
  pageHasWheel, pageHasDrops, sanitizeItemEdit, sanitizeWheelEdit } from './page-edit.js';
import { canRole } from './roles.js';

const root = () => ({
  config: {
    dailyBase: 500, dailyStep: 100, gymReward: 1500,
    expansion: { flightPrice: 200, premium7Gold: 50, bagExpansionPrice: 3000 },
    round3: { masterTeachPrice: 1000 },
    round4: { marketFeePct: 5 },
    fieldLevels: { multiplier: 2, rangeWidth: 5, startLevel: 2, maxLevel: 100 },
    drops: { wildSilverPerLevel: 8, goldChancePct: 5, megaStoneDropPct: 2,
      megaStoneQty: 1, regularItemChancePct: 8, customItems: [] },
    evTrain: { silverPerSession: 160, gainPerSession: 4, resetGold: 15, resetStatGold: 5 },
  },
  turnTimer: { enabled: true, seconds: 20, timeoutsToForfeit: 2 },
  flee: { costPct: 5 },
  lossPenalty: { silver: 100 },
});

test('page edit is admin-only in the capability matrix', () => {
  // The endpoints use the 'critical' guard: manager/moderator rejected.
  assert.equal(canRole('admin', 'critical'), true);
  assert.equal(canRole('manager', 'critical'), false);
  assert.equal(canRole('moderator', 'critical'), false);
  assert.equal(canRole('player', 'critical'), false);
});

test('only relevant pages are editable; shop/town carry catalog/wheel', () => {
  for (const view of ['home', 'shop', 'town', 'battle', 'wardrobe',
    'profile', 'settings', 'winter'])
    assert.ok(pageEditable(view), view);
  // No unrelated general controls: content pages get no edit button.
  for (const view of ['news', 'wiki', 'pokedex', 'legal-rules', 'whatever',
    'center', 'achievements', 'collections', 'leaderboard', 'admin',
    'messages', 'notifications', 'credits', 'public-profile', 'powercalc'])
    assert.equal(pageEditable(view), false, view);
  // Wardrobe edit is wardrobe-only: no battle rules, no daily bonus.
  const wardrobePaths = pageFields('wardrobe').map(f => f.path);
  assert.deepEqual(wardrobePaths, ['config.profile.genderChangeGold']);
  // Home is daily only; flee cost is field-battle only.
  assert.ok(!pageFields('home').some(f => f.path.startsWith('turnTimer')));
  assert.ok(pageFields('battle').some(f => f.path === 'flee.costPct'));
  assert.ok(!pageFields('gyms').some(f => f.path === 'flee.costPct'));
  assert.ok(pageFields('gyms').some(f => f.path === 'turnTimer.seconds'));
  assert.equal(pageHasItems('shop'), true);
  assert.equal(pageHasItems('premium'), true);
  assert.equal(pageHasItems('battle'), false);
  assert.equal(pageHasWheel('town'), true);
  assert.equal(pageHasWheel('shop'), false);
});

test('battle page edits the turn timer (default 20s) and clamps it', () => {
  const r = root();
  const values = pageFieldValues('battle', r);
  assert.equal(values.find(f => f.path === 'turnTimer.seconds')?.value, 20);
  const changes = applyPageFields('battle', r, { 'turnTimer.seconds': 30 });
  assert.equal(r.turnTimer.seconds, 30);
  assert.deepEqual(changes.map(c => [c.path, c.from, c.to]),
    [['turnTimer.seconds', 20, 30]]);
  applyPageFields('battle', r, { 'turnTimer.seconds': 99999 });
  assert.equal(r.turnTimer.seconds, 600);
  applyPageFields('battle', r, { 'turnTimer.seconds': 1 });
  assert.equal(r.turnTimer.seconds, 5);
});

test('only the current page fields apply — foreign paths are ignored', () => {
  const r = root();
  // Gym reward is not a shop knob; a crafted request cannot reach it.
  const changes = applyPageFields('shop', r, {
    'config.gymReward': 999999,
    'config.expansion.bagExpansionPrice': 4500,
    'turnTimer.seconds': 5,
    'config.__proto__.polluted': 1,
  });
  assert.equal(r.config.gymReward, 1500);
  assert.equal(r.turnTimer.seconds, 20);
  assert.equal(r.config.expansion.bagExpansionPrice, 4500);
  assert.deepEqual(changes.map(c => c.path), ['config.expansion.bagExpansionPrice']);
  assert.equal(({} as any).polluted, undefined);
});

test('junk values keep current; unchanged values report no change', () => {
  const r = root();
  assert.deepEqual(applyPageFields('town', r, { 'config.dailyBase': 'x' }), []);
  assert.equal(r.config.dailyBase, 500);
  assert.deepEqual(applyPageFields('town', r, { 'config.dailyBase': 500 }), []);
  const changes = applyPageFields('town', r, { 'config.dailyBase': 750.4 });
  assert.equal(r.config.dailyBase, 750);
  assert.equal(changes.length, 1);
});

test('bool fields toggle availability-style settings', () => {
  const r = root();
  const changes = applyPageFields('battle', r, { 'turnTimer.enabled': false });
  assert.equal(r.turnTimer.enabled, false);
  assert.equal(changes.length, 1);
  assert.deepEqual(applyPageFields('battle', r, { 'turnTimer.enabled': false }), []);
});

test('item edits sanitize price/gold/availability/text', () => {
  assert.deepEqual(
    sanitizeItemEdit({ id: 'great-ball', price: 900, gold: -3, active: false,
      he: ' כדור מעולה ', description: 'תיאור' }),
    { id: 'great-ball', price: 900, gold: 0, active: 0,
      he: 'כדור מעולה', description: 'תיאור' });
  assert.equal(sanitizeItemEdit({ price: 5 }), null);
  assert.equal(sanitizeItemEdit(null), null);
  // Empty name is dropped, not saved over the existing one.
  assert.deepEqual(sanitizeItemEdit({ id: 'x', he: '   ' }), { id: 'x' });
});

test('wheel edits need 2-12 slices and sanitize kinds', () => {
  assert.equal(sanitizeWheelEdit([{ label: 'a' }]), null);
  const wheel = sanitizeWheelEdit([
    { label: '200 כסף', kind: 'silver', amount: 200 },
    { label: '???', kind: 'bogus', amount: -5, itemId: 'poke-ball' },
  ]);
  assert.deepEqual(wheel, [
    { label: '200 כסף', kind: 'silver', amount: 200, itemId: '' },
    { label: '???', kind: 'silver', amount: 0, itemId: 'poke-ball' },
  ]);
});

test('battle page edits full drops (chances + quantities), battle only', () => {
  assert.equal(pageHasDrops('battle'), true);
  assert.equal(pageHasDrops('shop'), false);
  const r = root();
  const paths = pageFields('battle').map(f => f.path);
  for (const p of ['config.drops.wildSilverPerLevel', 'config.drops.goldChancePct',
    'config.drops.goldMin', 'config.drops.candiesMax',
    'config.drops.megaStoneDropPct', 'config.drops.megaStoneQty',
    'config.drops.primalDropPct', 'config.drops.plateQty',
    'config.drops.formItemDropPct', 'config.drops.evoItemQty',
    'config.drops.regularItemChancePct', 'config.drops.apricornQty',
    'config.drops.pvpSilver'])
    assert.ok(paths.includes(p), p);
  const changes = applyPageFields('battle', r, {
    'config.drops.megaStoneDropPct': 250,
    'config.drops.megaStoneQty': 3,
    'config.drops.wildSilverPerLevel': 12.5,
  });
  assert.equal((r.config as any).drops.megaStoneDropPct, 100);
  assert.equal((r.config as any).drops.megaStoneQty, 3);
  assert.equal((r.config as any).drops.wildSilverPerLevel, 12.5);
  assert.equal(changes.length, 3);
  // Drops are not reachable from another page's editor.
  const r2 = root();
  assert.deepEqual(applyPageFields('shop', r2,
    { 'config.drops.megaStoneDropPct': 99 }), []);
  assert.equal((r2.config as any).drops.megaStoneDropPct, 2);
});

test('profile page edits gender change price', () => {
  const r: any = root();
  r.config.profile = { genderChangeGold: 100 };
  assert.equal(pageFieldValues('profile', r)
    .find(f => f.path === 'config.profile.genderChangeGold')?.value, 100);
  applyPageFields('profile', r, { 'config.profile.genderChangeGold': 250 });
  assert.equal(r.config.profile.genderChangeGold, 250);
});
