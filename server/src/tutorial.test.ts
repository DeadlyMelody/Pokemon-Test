import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tutorialShouldOpen, clampTutorialStep, canClaimFreeSummon,
  canClaimReward, TUTORIAL_STEPS } from './tutorial.js';

test('tutorial opens only for fresh accounts, existing are not blocked', () => {
  assert.equal(tutorialShouldOpen({ tutorial_done: 0 }), true);
  assert.equal(tutorialShouldOpen({ tutorial_done: 1 }), false);
  assert.equal(tutorialShouldOpen({}), false); // grandfathered default
  assert.equal(tutorialShouldOpen(null), false);
});

test('step is clamped to the storyline range', () => {
  assert.equal(clampTutorialStep(-3), 0);
  assert.equal(clampTutorialStep(999), TUTORIAL_STEPS - 1);
  assert.equal(clampTutorialStep('x'), 0);
});

test('free summon is claimable exactly once', () => {
  assert.equal(canClaimFreeSummon({ tutorial_free_summon: 0 }), true);
  assert.equal(canClaimFreeSummon({ tutorial_free_summon: 1 }), false);
});

test('finish reward only on completion, once, never on skip', () => {
  assert.equal(canClaimReward({ tutorial_reward: 0 }, false), true);
  assert.equal(canClaimReward({ tutorial_reward: 0 }, true), false);
  assert.equal(canClaimReward({ tutorial_reward: 1 }, false), false);
});
