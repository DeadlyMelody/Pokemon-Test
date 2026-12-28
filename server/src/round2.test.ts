// Round-2 pure-logic tests: achievements/onboarding catalogs, settings and
// config sanitizers, notification kinds, news categories, guide/legal content.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACHIEVEMENTS, ONBOARDING, GUIDE_ARTICLES, LEGAL_PAGES, NOTIF_KINDS,
  sanitizeNotifKind, sanitizeNewsCategory, sanitizeRound2, DEFAULT_ROUND2,
  sanitizeSettings, notifEnabled, achievementById, BUG_CATEGORIES, BUG_STATUSES,
} from './round2.js';

test('at least 30 achievements, unique ids/titles, real goals and rewards', () => {
  assert.ok(ACHIEVEMENTS.length >= 30, `got ${ACHIEVEMENTS.length}`);
  assert.equal(new Set(ACHIEVEMENTS.map(a => a.id)).size, ACHIEVEMENTS.length);
  assert.equal(new Set(ACHIEVEMENTS.map(a => a.title)).size, ACHIEVEMENTS.length);
  for (const a of ACHIEVEMENTS) {
    assert.ok(a.goal > 0 && a.metric && a.title && a.he, a.id);
    assert.ok(a.silver > 0 || a.gold > 0, `reward ${a.id}`);
  }
  const cats = new Set(ACHIEVEMENTS.map(a => a.category));
  for (const c of ['קרבות', 'תפיסות', 'מכונים ומחוזות', 'עושר', 'פוקידקס', 'חברתי', 'חווה וטיפוח', 'שוק ומסחר'])
    assert.ok(cats.has(c), c);
  assert.equal(achievementById('shiny-1')?.metric, 'shiny');
  assert.equal(achievementById('nope'), null);
});

test('onboarding has 7-10 steps covering the required journey', () => {
  assert.ok(ONBOARDING.length >= 7 && ONBOARDING.length <= 10);
  const ids = ONBOARDING.map(s => s.id);
  for (const id of ['starter', 'battle', 'catch', 'buy', 'heal', 'gym', 'social', 'farm', 'fly'])
    assert.ok(ids.includes(id), id);
  for (const s of ONBOARDING) assert.ok(s.silver > 0 || s.gold > 0, s.id);
});

test('guide has at least 12 Hebrew articles; legal pages complete', () => {
  assert.ok(GUIDE_ARTICLES.length >= 12, `got ${GUIDE_ARTICLES.length}`);
  for (const a of GUIDE_ARTICLES) {
    assert.ok(a.body.length >= 2 && a.body.every(p => /[א-ת]/.test(p)), a.id);
  }
  assert.deepEqual(LEGAL_PAGES.map(p => p.id),
    ['rules', 'terms', 'privacy', 'accessibility', 'about']);
  for (const p of LEGAL_PAGES) assert.ok(p.body.length >= 3, p.id);
});

test('notification kinds and news categories sanitize to known values', () => {
  assert.deepEqual(NOTIF_KINDS.map(k => k.id),
    ['system', 'events', 'trade', 'pvp', 'forum', 'mentions', 'achievements', 'drops', 'admin']);
  assert.equal(sanitizeNotifKind('pvp'), 'pvp');
  assert.equal(sanitizeNotifKind('drops'), 'drops');
  assert.equal(sanitizeNotifKind('bogus'), 'system');
  assert.equal(sanitizeNotifKind(undefined), 'system');
  assert.equal(sanitizeNewsCategory('changelog'), 'changelog');
  assert.equal(sanitizeNewsCategory('daily'), 'daily');
  assert.equal(sanitizeNewsCategory('x'), 'news');
  assert.ok(BUG_CATEGORIES.length >= 5 && BUG_STATUSES.some(s => s.id === 'resolved'));
});

test('round2 admin config sanitizes price and toggles', () => {
  assert.deepEqual(sanitizeRound2(null), DEFAULT_ROUND2);
  assert.equal(sanitizeRound2({ usernameChangeGold: -5 }).usernameChangeGold, 0);
  assert.equal(sanitizeRound2({ usernameChangeGold: 999999 }).usernameChangeGold, 100000);
  assert.equal(sanitizeRound2({ snowEnabled: false }).snowEnabled, false);
  assert.equal(sanitizeRound2({ musicEnabled: false }).musicEnabled, false);
  assert.equal(sanitizeRound2({}).snowEnabled, true);
});

test('user settings sanitize and notification prefs enforce', () => {
  const s = sanitizeSettings({ music: false, notifPrefs: { pvp: false, bogus: false, trade: true } });
  assert.equal(s.music, false);
  assert.equal(s.snow, true);
  assert.equal(s.confirmIrreversible, true);
  assert.equal(notifEnabled(s, 'pvp'), false);
  assert.equal(notifEnabled(s, 'trade'), true);
  assert.equal(notifEnabled(s, 'system'), true); // default on
  assert.equal(notifEnabled(sanitizeSettings(null), 'mentions'), true);
  // Field-battle popups are opt-in: off by default, only explicit true.
  assert.equal(sanitizeSettings(null).fieldBattlePopups, false);
  assert.equal(sanitizeSettings({}).fieldBattlePopups, false);
  assert.equal(sanitizeSettings({ fieldBattlePopups: true }).fieldBattlePopups, true);
  // Legendary popup: separate toggle, default ON.
  assert.equal(sanitizeSettings(null).alertLegendary, true);
  assert.equal(sanitizeSettings({}).alertLegendary, true);
  assert.equal(sanitizeSettings({ alertLegendary: false }).alertLegendary, false);
});
