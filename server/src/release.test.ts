import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planBulkRelease, MAX_BULK_RELEASE } from './release';

const row = (id: string, over: any = {}) => ({
  id, user_id: 'me', species_id: 382, nickname: '', level: 14, shiny: 0,
  location: 'pc', ...over,
});

test('bulk release: only own PC pokemon are released', () => {
  const rows = [
    row('a'), row('b'),
    row('lead', { location: 'team' }),
    row('teammate', { location: 'team' }),
    row('listed', { location: 'market' }),
    row('theirs', { user_id: 'someone-else' }),
    row('trading'),
  ];
  const plan = planBulkRelease(rows, 'me',
    ['a', 'b', 'lead', 'teammate', 'listed', 'theirs', 'trading', 'ghost', 'a'],
    new Set(['trading']));
  assert.deepEqual(plan.release.map(r => r.id), ['a', 'b']);
  assert.deepEqual(plan.skipped.map(s => s.id),
    ['lead', 'teammate', 'listed', 'theirs', 'trading', 'ghost']);
  assert.match(plan.skipped[0].reason, /שישייה/);
  assert.match(plan.skipped[3].reason, /בעלותך/);
});

test('bulk release: empty / malformed ids release nothing', () => {
  assert.deepEqual(planBulkRelease([row('a')], 'me', undefined).release, []);
  assert.deepEqual(planBulkRelease([row('a')], 'me', 'a').release, []);
  assert.deepEqual(planBulkRelease([row('a')], 'me', [null, '', '  ']).ids, []);
});

test('bulk release: selection is capped', () => {
  const ids = Array.from({ length: MAX_BULK_RELEASE + 50 }, (_, i) => 'p' + i);
  const plan = planBulkRelease(ids.map(id => row(id)), 'me', ids);
  assert.equal(plan.release.length, MAX_BULK_RELEASE);
});
