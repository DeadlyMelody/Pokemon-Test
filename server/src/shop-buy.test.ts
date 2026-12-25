import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_SHOP_BUY_QTY, parseBuyQty, bagFullInfo, bagFullMessage } from './shop-buy';

test('buy quantity: 1..100 whole numbers only', () => {
  assert.equal(MAX_SHOP_BUY_QTY, 100);
  assert.equal(parseBuyQty(undefined), 1);
  assert.equal(parseBuyQty(1), 1);
  assert.equal(parseBuyQty(80), 80);
  assert.equal(parseBuyQty(100), 100);
  assert.equal(parseBuyQty('50'), 50);
  assert.equal(parseBuyQty(101), null);
  assert.equal(parseBuyQty(0), null);
  assert.equal(parseBuyQty(-5), null);
  assert.equal(parseBuyQty(2.5), null);
  assert.equal(parseBuyQty('abc'), null);
  assert.equal(parseBuyQty(NaN), null);
});

test('bag capacity: purchase that does not fit is rejected with occupancy', () => {
  // The example from the request: 88/100 in the bag, buying 80 balls.
  const info = bagFullInfo(88, 100, 80);
  assert.deepEqual(info, { used: 88, capacity: 100, requested: 80, free: 12 });
  assert.match(bagFullMessage(info!), /אין מקום בתיק/);
  assert.match(bagFullMessage(info!), /88\/100/);
});

test('bag capacity: exact fit and room to spare pass', () => {
  assert.equal(bagFullInfo(88, 100, 12), null);
  assert.equal(bagFullInfo(0, 100, 100), null);
  assert.equal(bagFullInfo(20, 999, 100), null);
  assert.deepEqual(bagFullInfo(100, 100, 1),
    { used: 100, capacity: 100, requested: 1, free: 0 });
});
