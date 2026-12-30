import test from 'node:test';
import assert from 'node:assert/strict';
import { sortByCatalog } from './inventory-order.js';

const catalog = ['poke-ball', 'great-ball', 'ultra-ball', 'master-ball', 'potion'];

test('balls keep catalog slots regardless of DB row order / qty changes', () => {
  const rows = [
    { itemId: 'ultra-ball', qty: 14 }, { itemId: 'poke-ball', qty: 74 },
    { itemId: 'master-ball', qty: 10 }, { itemId: 'great-ball', qty: 13 },
  ];
  assert.deepEqual(sortByCatalog(rows, catalog).map(r => r.itemId),
    ['poke-ball', 'great-ball', 'ultra-ball', 'master-ball']);
  // After a failed throw (qty drops, row relocates in the DB) the
  // order is identical.
  const after = [
    { itemId: 'great-ball', qty: 13 }, { itemId: 'ultra-ball', qty: 14 },
    { itemId: 'master-ball', qty: 10 }, { itemId: 'poke-ball', qty: 73 },
  ];
  assert.deepEqual(sortByCatalog(after, catalog).map(r => r.itemId),
    ['poke-ball', 'great-ball', 'ultra-ball', 'master-ball']);
});

test('depleted item disappears, rest advance; restock returns to its slot', () => {
  const depleted = [{ itemId: 'ultra-ball', qty: 2 }, { itemId: 'master-ball', qty: 1 }];
  assert.deepEqual(sortByCatalog(depleted, catalog).map(r => r.itemId),
    ['ultra-ball', 'master-ball']);
  const restocked = [...depleted, { itemId: 'poke-ball', qty: 5 }];
  assert.deepEqual(sortByCatalog(restocked, catalog).map(r => r.itemId),
    ['poke-ball', 'ultra-ball', 'master-ball']);
});

test('unknown items sort last, alphabetically', () => {
  const rows = [{ itemId: 'zzz', qty: 1 }, { itemId: 'potion', qty: 1 }, { itemId: 'aaa', qty: 1 }];
  assert.deepEqual(sortByCatalog(rows, catalog).map(r => r.itemId),
    ['potion', 'aaa', 'zzz']);
});
