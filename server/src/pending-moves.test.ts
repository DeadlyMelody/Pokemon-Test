import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crossedMoves, evolutionMoves, decidePendingMove, normalizePendingMoves } from './pending-moves.js';
import { relearnableMoves } from './round3.js';

const learnset = [
  { level: 1, move: 'tackle' }, { level: 7, move: 'ember' },
  { level: 10, move: 'smokescreen' }, { level: 10, move: 'dragon-breath' },
  { level: 16, move: 'flame-wheel' }, { level: 16, move: 'ember' },
];

test('crossed moves queue in level order, skipping known/queued', () => {
  assert.deepEqual(crossedMoves(learnset, 5, 16, ['tackle'], []), [
    { move: 'ember', level: 7 }, { move: 'smokescreen', level: 10 },
    { move: 'dragon-breath', level: 10 }, { move: 'flame-wheel', level: 16 }]);
  assert.deepEqual(crossedMoves(learnset, 5, 16, ['tackle', 'ember'],
    [{ move: 'smokescreen', level: 10 }]).map(m => m.move),
    ['dragon-breath', 'flame-wheel']);
  assert.deepEqual(crossedMoves(learnset, 16, 16, [], []), []);
});

test('approve into a free slot, queue advances', () => {
  const r = decidePendingMove(['tackle'], [{ move: 'ember', level: 7 }, { move: 'smokescreen', level: 10 }], true);
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.deepEqual(r.moves, ['tackle', 'ember']);
    assert.deepEqual(r.queue, [{ move: 'smokescreen', level: 10 }]);
    assert.equal(r.learned, 'ember');
  }
});

test('full moveset requires sacrificing a named move, replaced in slot', () => {
  const q = [{ move: 'flame-wheel', level: 16 }];
  const noPick = decidePendingMove(['a', 'b', 'c', 'd'], q, true);
  assert.equal(noPick.ok, false);
  const bad = decidePendingMove(['a', 'b', 'c', 'd'], q, true, 'zzz');
  assert.equal(bad.ok, false);
  const r = decidePendingMove(['a', 'b', 'c', 'd'], q, true, 'b');
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.deepEqual(r.moves, ['a', 'flame-wheel', 'c', 'd']);
    assert.equal(r.replaced, 'b');
    assert.deepEqual(r.queue, []);
  }
});

test('refusal pops the queue and the move stays relearnable', () => {
  const r = decidePendingMove(['tackle'], [{ move: 'ember', level: 7 }], false);
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.deepEqual(r.moves, ['tackle']);
    assert.equal(r.refused, 'ember');
    assert.deepEqual(relearnableMoves(learnset, 16, r.moves).map(m => m.move),
      ['ember', 'dragon-breath', 'smokescreen', 'flame-wheel']);
  }
});

test('already-known head is consumed without duplicating', () => {
  const r = decidePendingMove(['ember'], [{ move: 'ember', level: 7 }], true);
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual(r.moves, ['ember']);
});

test('evolution offers level-0 and current-level moves only', () => {
  const evoSet = [{ level: 0, move: 'razor-leaf' }, { level: 1, move: 'tackle' },
    { level: 16, move: 'take-down' }, { level: 20, move: 'sweet-scent' }];
  assert.deepEqual(evolutionMoves(evoSet, 16, ['tackle'], []),
    [{ move: 'razor-leaf', level: 0 }, { move: 'take-down', level: 16 }]);
});

test('normalize drops junk and duplicates', () => {
  assert.deepEqual(normalizePendingMoves([{ move: 'ember', level: 7 }, 'ember', null, { level: 3 }, 'tackle']),
    [{ move: 'ember', level: 7 }, { move: 'tackle', level: 0 }]);
  assert.deepEqual(normalizePendingMoves('nope'), []);
});
