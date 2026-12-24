// Forced replacement after a faint (regular battle): no auto-switch,
// needSwitch until the player chooses, only 'switch' allowed meanwhile,
// and the forced switch gives the opponent no free turn.
// Run: npm test  (tsx --test)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  faintOutcome, battleNeedSwitch, hasHealthyReplacement,
  actionAllowedWhileNeedSwitch, switchGivesOpponentTurn,
} from './battle-switch.js';

const team = (...hps: number[]) => hps.map((hp, i) => ({ id: 'p' + i, hp }));

test('fainted active + healthy teammate => need-switch, no auto replacement', () => {
  assert.equal(faintOutcome(0, team(0, 40, 0), 'p0'), 'need-switch');
  assert.equal(battleNeedSwitch(0, team(0, 40), 'p0'), true);
  assert.equal(hasHealthyReplacement(team(0, 1), 'p0'), true);
});

test('fainted active + nobody healthy => lost as usual', () => {
  assert.equal(faintOutcome(0, team(0, 0, 0), 'p0'), 'lost');
  assert.equal(faintOutcome(0, team(0), 'p0'), 'lost');
  assert.equal(battleNeedSwitch(0, team(0, 0), 'p0'), false);
});

test('healthy active => battle continues normally', () => {
  assert.equal(faintOutcome(12, team(12, 0), 'p0'), 'none');
  assert.equal(battleNeedSwitch(12, team(12, 40), 'p0'), false);
  // The active itself being the only healthy one is not a replacement.
  assert.equal(hasHealthyReplacement(team(12, 0), 'p0'), false);
});

test('while needSwitch only the switch action is allowed', () => {
  assert.equal(actionAllowedWhileNeedSwitch('switch'), true);
  for (const action of ['move', 'catch', 'item', 'run', '', undefined, null])
    assert.equal(actionAllowedWhileNeedSwitch(action), false, String(action));
});

test('forced replacement gives no free opponent turn; voluntary switch does', () => {
  assert.equal(switchGivesOpponentTurn(true), false);
  assert.equal(switchGivesOpponentTurn(false), true);
});
