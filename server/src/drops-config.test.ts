import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeDrops, sanitizeCustomDrops, rollCustomDrops,
  wildSilver, rollAmount, DEFAULT_DROPS } from './drops-config.ts';

test('defaults preserve current economy', () => {
  const cfg = sanitizeDrops(undefined);
  assert.equal(cfg.wildSilverPerLevel, 8);
  assert.equal(cfg.megaStoneDropPct, 2);
  assert.equal(cfg.apricornChancePct, 15);
  assert.equal(wildSilver(50, cfg), 400);
});

test('legacy round3 chances are inherited until drops saved', () => {
  const cfg = sanitizeDrops(undefined, { megaStoneDropPct: 7, battleApricornChancePct: 30 });
  assert.equal(cfg.megaStoneDropPct, 7);
  assert.equal(cfg.apricornChancePct, 30);
  const saved = sanitizeDrops({ megaStoneDropPct: 1 }, { megaStoneDropPct: 7 });
  assert.equal(saved.megaStoneDropPct, 1);
});

test('sanitize clamps chances, quantities and ranges', () => {
  const cfg = sanitizeDrops({ goldChancePct: 250, megaStoneQty: 0,
    goldMin: 5, goldMax: 2, wildSilverVariancePct: -3 });
  assert.equal(cfg.goldChancePct, 100);
  assert.equal(cfg.megaStoneQty, 1);
  assert.equal(cfg.goldMax, 5);
  assert.equal(cfg.wildSilverVariancePct, 0);
});

test('silver variance and amount rolls', () => {
  const cfg = { ...DEFAULT_DROPS, wildSilverVariancePct: 50 };
  assert.equal(wildSilver(10, cfg, () => 0), 40);
  assert.equal(wildSilver(10, cfg, () => 1), 120);
  assert.equal(rollAmount(0, 1, 3), 0);
  assert.equal(rollAmount(100, 2, 2), 2);
  assert.equal(rollAmount(50, 1, 1, () => 0.9), 0);
});

test('custom item drops sanitize, dedupe and roll independently', () => {
  const custom = sanitizeCustomDrops([
    { itemId: 'Great-Ball', chancePct: 150, qty: 0 },
    { itemId: 'great-ball', chancePct: 25, qty: 3 },
    { itemId: 'bad id!', chancePct: 50, qty: 1 },
    { itemId: 'rare-candy', chancePct: -5, qty: 500 },
    'junk', null,
  ]);
  assert.deepEqual(custom, [
    { itemId: 'great-ball', chancePct: 25, qty: 3 },
    { itemId: 'rare-candy', chancePct: 0, qty: 99 },
  ]);
  assert.deepEqual(sanitizeCustomDrops('nope'), []);
  const cfg = sanitizeDrops({ customItems: custom });
  assert.deepEqual(cfg.customItems, custom);
  // Each entry rolls on its own: first hits, second is 0% (never).
  const rolls = [0.1, 0.0];
  assert.deepEqual(rollCustomDrops(cfg, () => rolls.shift() ?? 1),
    [{ itemId: 'great-ball', chancePct: 25, qty: 3 }]);
  assert.deepEqual(rollCustomDrops(sanitizeDrops(undefined)), []);
});

test('wild silver chance defaults 100 and gates drop', () => {
  assert.equal(sanitizeDrops({}).wildSilverChancePct, 100);
  assert.equal(wildSilver(50, sanitizeDrops({}), () => 0.999), 400);
  assert.equal(wildSilver(50, sanitizeDrops({ wildSilverChancePct: 0 })), 0);
  assert.equal(wildSilver(50, sanitizeDrops({ wildSilverChancePct: 50 }), () => 0.9), 0);
  assert.equal(wildSilver(50, sanitizeDrops({ wildSilverChancePct: 50 }), () => 0.1), 400);
});
