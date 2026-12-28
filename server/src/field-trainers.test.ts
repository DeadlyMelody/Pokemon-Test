import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_FIELD_TRAINERS, sanitizeFieldTrainers, scaledTeamLevel,
  pickFieldTrainer, shouldEncounterTrainer, rollTrainerLoot, trainerLossDrain } from './field-trainers.ts';

test('defaults: joker full legendaries + legendary ticket, loss 10%', () => {
  const cfg = sanitizeFieldTrainers(null);
  const joker = cfg.bots.find(b => b.joker)!;
  assert.equal(joker.teamSpeciesIds.length, 6);
  assert.equal(joker.ticketBannerId, 'legendary');
  assert.equal(joker.ticketQty, 1);
  assert.equal(cfg.lossSilverPct, 10);
  assert.ok(cfg.bots.some(b => b.teamSpeciesIds.length === 1));
  assert.ok(cfg.bots.some(b => b.teamSpeciesIds.length === 6 && !b.joker));
  assert.equal(joker.avatar, 'joker');
  assert.ok(cfg.bots.filter(b => !b.joker).every(b => /^trainer-[1-4]$/.test(b.avatar)));
});
test('team level scales to highest pokemon even if rest low', () => {
  assert.equal(scaledTeamLevel([50, 5, 5, 5, 5, 5]), 50);
  assert.equal(scaledTeamLevel([]), 1);
  assert.equal(scaledTeamLevel([200]), 100);
});
test('encounter respects disable + chance', () => {
  const cfg = sanitizeFieldTrainers({ encounterChancePct: 100 });
  assert.equal(shouldEncounterTrainer(cfg, false, () => 0.99), true);
  assert.equal(shouldEncounterTrainer(cfg, true, () => 0), false);
  assert.equal(shouldEncounterTrainer(sanitizeFieldTrainers({ enabled: false, encounterChancePct: 100 }), false, () => 0), false);
});
test('joker roll and weighted pick', () => {
  const cfg = sanitizeFieldTrainers({ jokerChancePct: 100 });
  assert.equal(pickFieldTrainer(cfg, () => 0)?.joker, true);
  const cfg2 = sanitizeFieldTrainers({ jokerChancePct: 0 });
  assert.equal(pickFieldTrainer(cfg2, () => 0)?.id, 'rookie-ran');
});
test('loot scales with team size; chances gate silver/gold', () => {
  const weak = DEFAULT_FIELD_TRAINERS.bots[0];
  const ace = DEFAULT_FIELD_TRAINERS.bots.find(b => b.id === 'ace-yael')!;
  const seq = [0, 0];
  const lootWeak = rollTrainerLoot({ ...weak, silverChancePct: 100, goldChancePct: 100 }, 50, () => seq.shift() ?? 0);
  assert.equal(lootWeak.silver, weak.silverPerLevel * 50 * 1);
  const lootAce = rollTrainerLoot({ ...ace, silverChancePct: 100, goldChancePct: 100 }, 50, () => 0);
  assert.equal(lootAce.silver, ace.silverPerLevel * 50 * 6);
  assert.ok(lootAce.gold >= ace.goldMin * 6);
  assert.deepEqual(rollTrainerLoot({ ...ace, silverChancePct: 0, goldChancePct: 0 }, 50, () => 0).silver, 0);
  assert.equal(rollTrainerLoot({ ...ace, silverChancePct: 0, goldChancePct: 0 }, 50, () => 0).gold, 0);
});
test('loss drains 10% floor, never negative', () => {
  assert.equal(trainerLossDrain(1000, 10), 100);
  assert.equal(trainerLossDrain(999, 10), 99);
  assert.equal(trainerLossDrain(0, 10), 0);
});
test('sanitize custom bot, clamps team to 6, drops junk', () => {
  const cfg = sanitizeFieldTrainers({ encounterChancePct: 250, bots: [
    { id: 'My Bot!', name: 'שלי', teamSpeciesIds: [25, 26, 27, 28, 29, 30, 31], silverChancePct: 50 },
    { id: '', teamSpeciesIds: [1] }, { id: 'empty', teamSpeciesIds: [] }] });
  assert.equal(cfg.encounterChancePct, 100);
  assert.equal(cfg.bots.length, 1);
  assert.equal(cfg.bots[0].teamSpeciesIds.length, 6);
  assert.equal(cfg.bots[0].silverChancePct, 50);
});

test('avatar sanitizes to builtin characters', () => {
  const cfg = sanitizeFieldTrainers({ bots: [{ id:'x', teamSpeciesIds:[25], avatar:'evil' }, { id:'y', teamSpeciesIds:[25], avatar:'trainer-3' }] });
  assert.equal(cfg.bots[0].avatar, 'trainer-1');
  assert.equal(cfg.bots[1].avatar, 'trainer-3');
});
