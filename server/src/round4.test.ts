// Round-4 pure-helper tests: config sanitize, PvP rules, tax/fee math,
// device detection, message privacy, trade items, guild roles, forum
// categories, wealth.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ROUND4, sanitizeRound4, sanitizePvpRules, pvpLevelFor, pvpRulesHe,
  taxedAmount, deviceFromUa, canMessage, sanitizeMessageFrom,
  sanitizeTradeItems, canManageMember, sanitizeGuildTag, sanitizeJoinPolicy,
  sanitizeForumCategories, forumCategoryOf, wealthOf, LEADERBOARDS,
  sanitizeStallBanner,
} from './round4.js';

test('round4 config defaults: 5% tax, min 100 silver, guild 50 gold', () => {
  const cfg = sanitizeRound4(null);
  assert.equal(cfg.transferTaxPct, 5);
  assert.equal(cfg.transferMinSilver, 100);
  assert.equal(cfg.marketFeePct, 5);
  assert.equal(cfg.guildCreateGold, 50);
  assert.equal(cfg.forumCategories.length, 6);
  assert.ok(cfg.professorTips.length >= 5);
});

test('round4 config clamps nonsense', () => {
  const cfg = sanitizeRound4({ transferTaxPct: 999, pvpTurnTimeoutSec: 1,
    guildMaxMembers: 1, professorTipMinutes: 0, pvpEnabled: false });
  assert.equal(cfg.transferTaxPct, 50);
  assert.equal(cfg.pvpTurnTimeoutSec, 10);
  assert.equal(cfg.guildMaxMembers, 2);
  assert.equal(cfg.professorTipMinutes, 1);
  assert.equal(cfg.pvpEnabled, false);
});

test('pvp rules sanitize + admin master switches force restrictions', () => {
  const r = sanitizePvpRules({ levelMode: '100', teamSize: 6, noLegendary: false, noItems: true });
  assert.deepEqual(r, { levelMode: '100', teamSize: 6, noLegendary: false, noItems: true });
  const forced = sanitizePvpRules({ noLegendary: false, noItems: false },
    { ...DEFAULT_ROUND4, pvpAllowLegendary: false, pvpAllowItems: false });
  assert.equal(forced.noLegendary, true);
  assert.equal(forced.noItems, true);
  assert.equal(sanitizePvpRules({ levelMode: 'bogus', teamSize: 4 }).levelMode, '50');
  assert.equal(sanitizePvpRules({ teamSize: 4 }).teamSize, 3);
});

test('pvp normalized levels', () => {
  assert.equal(pvpLevelFor({ levelMode: '50', teamSize: 3, noLegendary: true, noItems: false }, 12), 50);
  assert.equal(pvpLevelFor({ levelMode: '100', teamSize: 6, noLegendary: true, noItems: false }, 12), 100);
  assert.equal(pvpLevelFor({ levelMode: 'free', teamSize: 3, noLegendary: true, noItems: false }, 12), 12);
  assert.match(pvpRulesHe({ levelMode: '50', teamSize: 3, noLegendary: true, noItems: true }),
    /רמה מנורמלת 50 · 3v3 · בלי אגדיים · בלי פריטים/);
});

test('transfer tax / market fee math (ceil, never above gross)', () => {
  assert.deepEqual(taxedAmount(1000, 5), { gross: 1000, tax: 50, net: 950 });
  assert.deepEqual(taxedAmount(101, 5), { gross: 101, tax: 6, net: 95 });
  assert.deepEqual(taxedAmount(100, 0), { gross: 100, tax: 0, net: 100 });
  assert.deepEqual(taxedAmount(10, 50), { gross: 10, tax: 5, net: 5 });
  assert.deepEqual(taxedAmount(-5, 5), { gross: 0, tax: 0, net: 0 });
});

test('device from user-agent', () => {
  assert.equal(deviceFromUa('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)'), 'mobile');
  assert.equal(deviceFromUa('Mozilla/5.0 (Linux; Android 14; Pixel) Mobile'), 'mobile');
  assert.equal(deviceFromUa('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'desktop');
  assert.equal(deviceFromUa(''), '');
});

test('message privacy enforcement', () => {
  assert.equal(sanitizeMessageFrom('bogus'), 'all');
  assert.equal(canMessage({ privacy: 'all' }), true);
  assert.equal(canMessage({ privacy: 'none' }), false);
  assert.equal(canMessage({ privacy: 'none', senderIsAdmin: true }), true);
  assert.equal(canMessage({ privacy: 'friends' }), false);
  assert.equal(canMessage({ privacy: 'friends', recipientFollowsSender: true }), true);
  assert.equal(canMessage({ privacy: 'friends', mutualFollow: true }), true);
});

test('trade items sanitize merges duplicates and drops junk', () => {
  assert.deepEqual(sanitizeTradeItems([
    { itemId: 'potion', qty: 2 }, { itemId: 'potion', qty: 3 },
    { itemId: '', qty: 5 }, { itemId: 'x', qty: 0 }, { itemId: 'y', qty: 5000 },
  ]), [{ itemId: 'potion', qty: 5 }, { itemId: 'y', qty: 999 }]);
  assert.deepEqual(sanitizeTradeItems(null), []);
});

test('guild roles: only strictly higher rank manages', () => {
  assert.equal(canManageMember('leader', 'officer'), true);
  assert.equal(canManageMember('officer', 'member'), true);
  assert.equal(canManageMember('officer', 'officer'), false);
  assert.equal(canManageMember('officer', 'leader'), false);
  assert.equal(canManageMember('member', 'member'), false);
  assert.equal(sanitizeGuildTag(' ab-c! '), 'ABC');
  assert.equal(sanitizeJoinPolicy('request'), 'request');
  assert.equal(sanitizeJoinPolicy('bogus'), 'open');
});

test('forum categories: built-ins survive rename/disable, customs kept', () => {
  const cats = sanitizeForumCategories([
    { id: 'general', he: 'דיונים', icon: '🗣️', enabled: true },
    { id: 'bugs', enabled: false },
    { id: 'shiny-hunt', he: 'צייד שייני', icon: '✨' },
  ]);
  assert.equal(cats.length, 7);
  assert.equal(forumCategoryOf(cats, 'general').he, 'דיונים');
  assert.equal(forumCategoryOf(cats, 'bugs').enabled, false);
  assert.equal(forumCategoryOf(cats, 'nope').id, 'general');
  assert.ok(cats.some(c => c.enabled));
});

test('wealth + leaderboards + stall banner', () => {
  assert.equal(wealthOf(1000, 10, 100), 2000);
  assert.equal(wealthOf(-5, 0, 100), 0);
  assert.equal(LEADERBOARDS.length, 7); // 6 boards + PvP
  assert.deepEqual(LEADERBOARDS.slice(0, 6).map(b => b.id),
    ['wins', 'catches', 'dex', 'wealth', 'badges', 'shiny']);
  assert.equal(sanitizeStallBanner('dragon'), 'dragon');
  assert.equal(sanitizeStallBanner('bogus'), 'gold');
});
