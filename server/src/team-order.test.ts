import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateTeamOrder } from './team-order';

test('team order: exact permutation accepted, lead first', () => {
  assert.deepEqual(validateTeamOrder(['a', 'b', 'c'], ['c', 'a', 'b']),
    { ok: true, ids: ['c', 'a', 'b'] });
  assert.deepEqual(validateTeamOrder(['a'], ['a']), { ok: true, ids: ['a'] });
});

test('team order: stale, partial, duplicate or foreign ids rejected', () => {
  for (const bad of [['a', 'b'], ['a', 'b', 'c', 'd'], ['a', 'a', 'b'],
    ['a', 'b', 'x'], 'abc', null, [1, 2, 3]])
    assert.equal(validateTeamOrder(['a', 'b', 'c'], bad).ok, false, JSON.stringify(bad));
});
