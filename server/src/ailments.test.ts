// Automated audit of every status ailment + secondary-effect mapping.
// Run: npm test  (tsx --test)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Combatant, defaultVolatile, tryApplyAilment, applyNamedVolatile,
  applyStatChanges, preMoveCheck, endTurnResiduals, ailmentChance,
  flinchChance, statChance, statusImmune, effectiveSpeed, ailmentsDetail,
  tryProtect, isProtectedFrom, tryScreen, tryWorrySeed, activeAbility,
} from './ailments.js';

const mk = (over: Partial<Combatant> = {}): Combatant => ({
  name: 'Testmon', types: ['normal'], abilities: [], level: 50,
  stats: { hp: 160, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 },
  hp: 160, maxHp: 160, status: '', sleepTurns: 0, toxicCounter: 0,
  volatile: defaultVolatile(), stages: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0 },
  ...over,
});
const seq = (...vals: number[]) => { let i = 0; return () => vals[Math.min(i++, vals.length - 1)]; };
const statusMove = (name: string, ailment: string, type = 'normal') =>
  ({ name, type, power: null, accuracy: 100, pp: 10, cls: 'status', ailment });
const hitMove = (name: string, ailment: string, extra: any = {}) =>
  ({ name, type: 'normal', power: 60, accuracy: 100, pp: 10, cls: 'physical', ailment, ...extra });

// ---------- secondary-effect chance mapping (data-driven, not flat 35%) ----------
test('secondary chances are canonical per move', () => {
  assert.equal(ailmentChance(hitMove('ember', 'burn')), 0.10);
  assert.equal(ailmentChance(hitMove('thunderbolt', 'paralysis')), 0.10);
  assert.equal(ailmentChance(hitMove('thunder', 'paralysis')), 0.30);
  assert.equal(ailmentChance(hitMove('ice-beam', 'freeze')), 0.10);
  assert.equal(ailmentChance(hitMove('sludge-bomb', 'poison')), 0.30);
  assert.equal(ailmentChance(hitMove('body-slam', 'paralysis')), 0.30);
  assert.equal(ailmentChance(hitMove('scald', 'burn')), 0.30);
  assert.equal(ailmentChance(hitMove('confusion', 'confusion')), 0.10);
  assert.equal(ailmentChance(hitMove('nuzzle', 'paralysis')), 1);
  // PokeAPI meta.ailment_chance wins over the fallback table.
  assert.equal(ailmentChance(hitMove('ember', 'burn', { ailmentChance: 50 })), 0.5);
  // Unknown damaging ailment with no data does not invent a chance.
  assert.equal(ailmentChance(hitMove('made-up-move', 'burn')), 0);
  // Status moves always apply on hit.
  assert.equal(ailmentChance(statusMove('thunder-wave', 'paralysis')), 1);
  assert.equal(ailmentChance(statusMove('will-o-wisp', 'burn')), 1);
  assert.equal(flinchChance(hitMove('bite', '')), 0.30);
  assert.equal(flinchChance(hitMove('air-slash', '')), 0.30);
  assert.equal(flinchChance(hitMove('fake-out', '')), 1);
  assert.equal(flinchChance(hitMove('tackle', '')), 0);
  assert.equal(statChance({ name: 'growl', cls: 'status', power: null, statChanges: [{ stat: 'attack', change: -1 }] }), 1);
  assert.equal(statChance(hitMove('acid', '', { statChanges: [{ stat: 'special-defense', change: -1 }] })), 0.10);
});

// ---------- paralysis (the reported Fearow case) ----------
test('paralysis: 25% full paralysis both sides, speed halved', () => {
  const foe = mk({ name: 'Fearow', types: ['normal', 'flying'] });
  const r = tryApplyAilment(mk(), foe, statusMove('thunder-wave', 'paralysis', 'electric'), seq(0));
  assert.equal(r.applied, true); assert.equal(foe.status, 'paralysis');
  assert.equal(effectiveSpeed(foe), 50);
  // rng below .25 -> cannot move; above -> moves (75% is normal).
  assert.equal(preMoveCheck(foe, 'pursuit', hitMove('pursuit', ''), seq(0.1)).canMove, false);
  assert.equal(preMoveCheck(foe, 'pursuit', hitMove('pursuit', ''), seq(0.5)).canMove, true);
  // Statistical sanity over many turns.
  let blocked = 0; const N = 4000;
  for (let i = 0; i < N; i++) if (!preMoveCheck(foe, 'pursuit', hitMove('pursuit', '')).canMove) blocked++;
  assert.ok(blocked / N > 0.20 && blocked / N < 0.30, `blocked ratio ${blocked / N}`);
  // Immunities: electric type, ground vs thunder-wave, limber.
  assert.equal(statusImmune(mk({ types: ['electric'] }), 'paralysis', 'body-slam'), true);
  assert.equal(statusImmune(mk({ types: ['ground'] }), 'paralysis', 'thunder-wave'), true);
  assert.equal(statusImmune(mk({ types: ['ground'] }), 'paralysis', 'body-slam'), false);
  assert.equal(statusImmune(mk({ abilities: ['limber'] }), 'paralysis', 'thunder-wave'), true);
});

// ---------- sleep / freeze ----------
test('sleep: blocks moves 2-3 turns, sleep-talk/snore usable, wake up', () => {
  const c = mk();
  tryApplyAilment(mk(), c, statusMove('hypnosis', 'sleep', 'psychic'), seq(0, 0));
  assert.equal(c.status, 'sleep'); assert.ok(c.sleepTurns >= 2 && c.sleepTurns <= 3);
  let blocked = 0;
  while (c.status === 'sleep') { assert.equal(preMoveCheck(c, 'tackle', hitMove('tackle', '')).canMove, false); blocked++; }
  assert.ok(blocked >= 2 && blocked <= 3);
  const s = mk({ status: 'sleep', sleepTurns: 3 });
  assert.equal(preMoveCheck(s, 'sleep-talk', statusMove('sleep-talk', '')).canMove, true);
  assert.equal(preMoveCheck(s, 'snore', hitMove('snore', '')).canMove, true);
  assert.equal(preMoveCheck(mk(), 'snore', hitMove('snore', '')).canMove, false);
  assert.equal(statusImmune(mk({ abilities: ['insomnia'] }), 'sleep', 'hypnosis'), true);
  assert.equal(statusImmune(mk({ types: ['grass'] }), 'sleep', 'spore'), true);
});
test('freeze: 20% thaw, fire move thaws, ice immune', () => {
  const c = mk({ status: 'freeze' });
  assert.equal(preMoveCheck(c, 'tackle', hitMove('tackle', ''), seq(0.5)).canMove, false);
  assert.equal(preMoveCheck(c, 'tackle', hitMove('tackle', ''), seq(0.1)).canMove, true);
  assert.equal(c.status, '');
  const f = mk({ status: 'freeze' });
  assert.equal(preMoveCheck(f, 'flame-wheel', hitMove('flame-wheel', 'burn'), seq(0.99)).canMove, true);
  assert.equal(f.status, '');
  assert.equal(statusImmune(mk({ types: ['ice'] }), 'freeze', 'ice-beam'), true);
});

// ---------- burn / poison / badly poisoned ----------
test('burn 1/16 residual, poison 1/8, toxic escalates 1/16,2/16,3/16', () => {
  const b = mk({ status: 'burn' });
  assert.equal(endTurnResiduals(b, true)[0].damage, 10);
  const p = mk({ status: 'poison' });
  assert.equal(endTurnResiduals(p, true)[0].damage, 20);
  const t = mk();
  tryApplyAilment(mk(), t, statusMove('toxic', 'poison', 'poison'), seq(0));
  assert.equal(t.status, 'badly-poisoned');
  assert.deepEqual([1, 2, 3].map(() => endTurnResiduals(t, true)[0].damage), [10, 20, 30]);
  assert.equal(statusImmune(mk({ types: ['steel'] }), 'badly-poisoned', 'toxic'), true);
  assert.equal(statusImmune(mk({ types: ['fire'] }), 'burn', 'will-o-wisp'), true);
  assert.equal(statusImmune(mk({ abilities: ['water-veil'] }), 'burn', 'ember'), true);
});
test('one major status at a time', () => {
  const c = mk({ status: 'paralysis' });
  const r = tryApplyAilment(mk(), c, statusMove('toxic', 'poison', 'poison'), seq(0));
  assert.equal(r.applied, false); assert.equal(c.status, 'paralysis');
  // Volatile can stack on top of a major status.
  assert.equal(tryApplyAilment(mk(), c, statusMove('confuse-ray', 'confusion', 'ghost'), seq(0, 0)).applied, true);
});

// ---------- confusion / infatuation / flinch ----------
test('confusion: 1/3 self-hit, snaps out, own-tempo immune', () => {
  const c = mk();
  tryApplyAilment(mk(), c, statusMove('confuse-ray', 'confusion', 'ghost'), seq(0, 0.99));
  assert.ok(c.volatile.confusionTurns >= 2 && c.volatile.confusionTurns <= 5);
  const hit = preMoveCheck(c, 'tackle', hitMove('tackle', ''), seq(0.1, 0.5));
  assert.equal(hit.canMove, false); assert.ok((hit.selfDamage || 0) > 0);
  const c2 = mk(); c2.volatile.confusionTurns = 3;
  assert.equal(preMoveCheck(c2, 'tackle', hitMove('tackle', ''), seq(0.9)).canMove, true);
  assert.equal(statusImmune(mk({ abilities: ['own-tempo'] }), 'confusion', 'confuse-ray'), true);
});
test('infatuation 50% immobilize; flinch blocks, inner-focus immune', () => {
  const c = mk();
  tryApplyAilment(mk(), c, statusMove('attract', 'infatuation'), seq(0));
  assert.equal(c.volatile.infatuation, true);
  assert.equal(preMoveCheck(c, 'tackle', hitMove('tackle', ''), seq(0.1)).canMove, false);
  assert.equal(preMoveCheck(c, 'tackle', hitMove('tackle', ''), seq(0.9)).canMove, true);
  const f = mk(); f.volatile.flinch = true;
  assert.equal(preMoveCheck(f, 'tackle', hitMove('tackle', ''), seq(0.9)).canMove, false);
  const g = mk({ abilities: ['inner-focus'] }); g.volatile.flinch = true;
  assert.equal(preMoveCheck(g, 'tackle', hitMove('tackle', ''), seq(0.9)).canMove, true);
});

// ---------- leech seed / trap / curse / nightmare / perish / ingrain ----------
test('leech seed drains 1/8 to opponent, grass immune', () => {
  const c = mk();
  assert.equal(tryApplyAilment(mk(), c, statusMove('leech-seed', 'leech-seed', 'grass'), seq(0)).applied, true);
  const e = endTurnResiduals(c, true)[0];
  assert.equal(e.damage, 20); assert.equal(e.healOpponent, 20);
  assert.equal(statusImmune(mk({ types: ['grass'] }), 'leech-seed', 'leech-seed'), true);
});
test('trap: 1/8 per turn for 4-5 turns, ghost immune', () => {
  const c = mk();
  tryApplyAilment(mk(), c, hitMove('wrap', 'trap'), seq(0, 0));
  assert.ok(c.volatile.trapTurns >= 4 && c.volatile.trapTurns <= 5);
  assert.equal(endTurnResiduals(c, true)[0].damage, 20);
  assert.equal(statusImmune(mk({ types: ['ghost'] }), 'trap', 'wrap'), true);
});
test('curse 1/4, nightmare 1/4 while asleep, perish countdown faints', () => {
  const c = mk(); c.volatile.cursed = true;
  assert.equal(endTurnResiduals(c, true)[0].damage, 40);
  const n = mk({ status: 'sleep', sleepTurns: 3 });
  assert.equal(tryApplyAilment(mk(), n, statusMove('nightmare', 'nightmare', 'ghost'), seq(0)).applied, true);
  assert.equal(endTurnResiduals(n, true)[0].damage, 40);
  assert.equal(tryApplyAilment(mk(), mk(), statusMove('nightmare', 'nightmare', 'ghost'), seq(0)).applied, false);
  const p = mk();
  tryApplyAilment(mk(), p, statusMove('perish-song', 'perish-song'), seq(0));
  assert.equal(p.volatile.perishTurns, 3);
  endTurnResiduals(p, true); endTurnResiduals(p, true);
  const last = endTurnResiduals(p, true);
  assert.equal(last[last.length - 1].damage, p.hp);
  const g = mk({ hp: 100 });
  applyNamedVolatile(g, mk(), 'ingrain');
  assert.equal(endTurnResiduals(g, true)[0].heal, 10);
});

// ---------- taunt / encore / disable / torment / silence / yawn ----------
test('taunt blocks status, encore forces repeat, disable/torment/silence restrict', () => {
  const c = mk(); c.volatile.lastMove = 'tackle';
  applyNamedVolatile(mk(), c, 'taunt');
  assert.equal(preMoveCheck(c, 'growl', statusMove('growl', ''), seq(0.9)).canMove, false);
  assert.equal(preMoveCheck(c, 'tackle', hitMove('tackle', ''), seq(0.9)).canMove, true);
  const e = mk(); e.volatile.lastMove = 'ember';
  applyNamedVolatile(mk(), e, 'encore');
  assert.equal(e.volatile.encoreMove, 'ember'); assert.equal(e.volatile.encoreTurns, 3);
  const d = mk(); d.volatile.lastMove = 'surf';
  tryApplyAilment(mk(), d, statusMove('disable', 'disable'), seq(0));
  assert.equal(preMoveCheck(d, 'surf', hitMove('surf', ''), seq(0.9)).canMove, false);
  const t = mk(); t.volatile.lastMove = 'tackle';
  tryApplyAilment(mk(), t, statusMove('torment', 'torment'), seq(0));
  assert.equal(preMoveCheck(t, 'tackle', hitMove('tackle', ''), seq(0.9)).canMove, false);
  const s = mk();
  tryApplyAilment(mk(), s, hitMove('throat-chop', 'silence'), seq(0));
  assert.equal(preMoveCheck(s, 'hyper-voice', hitMove('hyper-voice', ''), seq(0.9)).canMove, false);
});
test('yawn puts to sleep at end of next turn; embargo/heal-block apply', () => {
  const c = mk();
  tryApplyAilment(mk(), c, statusMove('yawn', 'yawn'), seq(0));
  assert.equal(c.status, '');
  endTurnResiduals(c, true);
  assert.equal(c.status, 'sleep');
  const e = mk();
  tryApplyAilment(mk(), e, statusMove('embargo', 'embargo', 'dark'), seq(0));
  assert.equal(e.volatile.embargoTurns, 5);
  const h = mk();
  tryApplyAilment(mk(), h, statusMove('heal-block', 'heal-block', 'psychic'), seq(0));
  assert.equal(preMoveCheck(h, 'recover', { name: 'recover', cls: 'status', power: null, healing: 50 }, seq(0.9)).canMove, false);
});

// ---------- stat changes + detail payload ----------
test('stat changes apply with stages clamped', () => {
  const c = mk();
  const r = applyStatChanges(c, { name: 'growl', cls: 'status', power: null, statChanges: [{ stat: 'attack', change: -1 }] }, seq(0));
  assert.equal(r.applied, true); assert.equal(c.stages.atk, -1);
  const self = mk();
  applyStatChanges(self, hitMove('close-combat', '', { target: 'user', statChanges: [{ stat: 'defense', change: -1 }] }), seq(0.99));
  assert.equal(self.stages.def, -1);
});
test('ailmentsDetail exposes every active volatile for the UI', () => {
  const c = mk({ status: 'paralysis' });
  c.volatile.confusionTurns = 3; c.volatile.leechSeed = true; c.volatile.tauntTurns = 2;
  const types = ailmentsDetail(c).map(a => a.type);
  assert.deepEqual(types, ['paralysis', 'confusion', 'leech-seed', 'taunt']);
});

// ---------- protect / screens / worry seed (live-check fixes) ----------
test('protect shields one turn, consecutive use can fail, feint pierces', () => {
  const c = mk();
  assert.equal(tryProtect(c, 'protect', seq(0.99)).success, true); // first use always
  assert.equal(c.volatile.protectedTurn, true);
  assert.equal(isProtectedFrom(c, 'tackle'), true);
  assert.equal(isProtectedFrom(c, 'thunder-wave'), true);
  assert.equal(isProtectedFrom(c, 'feint'), false);
  endTurnResiduals(c, true);
  assert.equal(c.volatile.protectedTurn, false); // shield ends with the turn
  assert.equal(c.volatile.protectStreak, 1);
  // Second consecutive use: 1/3 chance — rng 0.5 fails and resets streak.
  assert.equal(tryProtect(c, 'detect', seq(0.5)).success, false);
  assert.equal(c.volatile.protectStreak, 0);
  assert.equal(tryProtect(c, 'detect', seq(0.1)).success, true);
  const types = ailmentsDetail(c).map(a => a.type);
  assert.ok(types.includes('protect'));
});
test('reflect/light-screen last 5 turns, re-use fails, detail exposes them', () => {
  const c = mk();
  assert.equal(tryScreen(c, 'reflect').success, true);
  assert.equal(c.volatile.reflectTurns, 5);
  assert.equal(tryScreen(c, 'reflect').success, false);
  assert.equal(tryScreen(c, 'light-screen').success, true);
  const types = ailmentsDetail(c).map(a => a.type);
  assert.ok(types.includes('reflect') && types.includes('light-screen'));
  for (let i = 0; i < 5; i++) endTurnResiduals(c, true);
  assert.equal(c.volatile.reflectTurns, 0);
  assert.equal(c.volatile.lightScreenTurns, 0);
  const veil = mk();
  assert.equal(tryScreen(veil, 'aurora-veil').success, true);
  assert.equal(veil.volatile.reflectTurns, 5);
  assert.equal(veil.volatile.lightScreenTurns, 5);
});
test('worry seed sets Insomnia, wakes sleeper, fails on immune abilities', () => {
  const foe = mk({ abilities: ['levitate'], status: 'sleep', sleepTurns: 2 });
  const r = tryWorrySeed(mk(), foe);
  assert.equal(r.success, true);
  assert.equal(activeAbility(foe), 'insomnia');
  assert.equal(foe.status, '');
  assert.ok(r.events.some(e => e.text.includes('Insomnia')));
  assert.equal(tryWorrySeed(mk(), foe).success, false); // already insomnia
  assert.equal(tryWorrySeed(mk(), mk({ abilities: ['truant'] })).success, false);
});
