import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ppAppliesToBattle } from './battle-pp.js';

test('PP does not apply in field battles', () => {
  assert.equal(ppAppliesToBattle('wild'), false);
});

test('PP applies vs trainers, gyms, league and PvP', () => {
  for (const kind of ['trainer', 'gym', 'league', 'pvp'])
    assert.equal(ppAppliesToBattle(kind), true, kind);
});
