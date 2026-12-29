import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAdminBoosts, cosmeticBreakdown, shopBoost,
  type AdminBoostsInput } from './admin-boosts.js';
import { DEFAULT_RATES } from './settings.js';
import { DEFAULT_DROPS } from './drops-config.js';
import { DEFAULT_FIELD_TRAINERS } from './field-trainers.js';
import { can } from './roles.js';

const NOW = 1_800_000_000_000;
const baseInput = (over: Partial<AdminBoostsInput> = {}): AdminBoostsInput => ({
  now: NOW,
  user: { username: 'Melody', trainerName: 'Melody', level: 55, silver: 1000,
    premiumUntil: 0, fieldTrainersEnabled: true, farmFastGrowth: false,
    farmDoubleYield: false, farmHelperUntil: 0, workshopLevel: 0 },
  rates: { ...DEFAULT_RATES },
  luck: { enabled: true, countToday: 1000, multiplier: 1, resetsAt: NOW + 3600000,
    tiers: [{ upTo: 300, mult: 2 }] },
  shopBoosts: [], boostMultiplier: 2,
  equipped: [], fullSets: [],
  drops: { ...DEFAULT_DROPS, customItems: [] }, customDropNames: {},
  fieldTrainers: structuredClone(DEFAULT_FIELD_TRAINERS),
  banners: [],
  premium: { dailySilver: 1000, dailyGold: 2 },
  farm: { fastGrowthMult: 0.6, helperYieldBonusPct: 50, cropSellMult: 0.6,
    workshopTimeMult: 1 },
  economy: { marketFeePct: 5, transferTaxPct: 5 },
  battle: { fleeCostPct: 5, lossSilver: 100, legendaryMinTrainer: 6 },
  ...over,
});
const row = (input: AdminBoostsInput, catId: string, labelPart: string) =>
  buildAdminBoosts(input).find(c => c.id === catId)!.rows
    .find(r => r.label.includes(labelPart))!;

test('no boosts: legendary shows base only', () => {
  const r = row(baseInput(), 'encounters', 'אגדי / מיתולוגי');
  assert.equal(r.base, '1%');
  assert.equal(r.total, '1%');
  assert.equal(r.sources.length, 0);
});

test('daily luck + shop luck + cosmetics luck stack with sources', () => {
  const input = baseInput({
    luck: { enabled: true, countToday: 10, multiplier: 2, resetsAt: NOW + 3600000,
      tiers: [{ upTo: 300, mult: 2 }] },
    shopBoosts: [{ kind: 'luck', he: 'בוסט מזל ונדירות', expiresAt: NOW + 3600000 }],
    equipped: [{ he: 'ג׳ינס כהה', slotHe: 'תחתון', bonusKind: 'luck', bonusPct: 4 }],
  });
  const r = row(input, 'encounters', 'אגדי / מיתולוגי');
  assert.equal(r.sources.length, 3);
  assert.ok(parseFloat(r.total) > 1, r.total);
  // tiers still sum to 100 after all boosts
  const cats = buildAdminBoosts(input).find(c => c.id === 'encounters')!.rows;
  const sum = cats.slice(0, 5).reduce((s, x) => s + parseFloat(x.total), 0);
  assert.ok(Math.abs(sum - 100) < 0.01, String(sum));
});

test('expired shop boost is not counted', () => {
  const input = baseInput({
    shopBoosts: [{ kind: 'luck', he: 'בוסט מזל ונדירות', expiresAt: NOW - 1000 }],
  });
  assert.equal(shopBoost(input, 'luck').active, false);
  assert.equal(shopBoost(input, 'luck').mult, 1);
  const r = row(input, 'encounters', 'אגדי / מיתולוגי');
  assert.equal(r.total, '1%');
  const gain = row(input, 'gains', 'מזל למפגשים');
  assert.ok(gain.sources.some(s => s.value.includes('פג תוקף')));
});

test('cosmetics bonus is capped at 25% with the cap shown', () => {
  const input = baseInput({
    equipped: [
      { he: 'כובע', slotHe: 'כובע', bonusKind: 'money', bonusPct: 20 },
      { he: 'נעליים', slotHe: 'נעליים', bonusKind: 'money', bonusPct: 20 },
    ],
    fullSets: [{ he: 'סט', bonusKind: 'money', bonusPct: 10 }],
  });
  const cos = cosmeticBreakdown(input, 'money');
  assert.equal(cos.raw, 50);
  assert.equal(cos.pct, 25);
  assert.equal(cos.mult, 1.25);
  assert.ok(cos.sources.some(s => s.label.includes('תקרה')));
});

test('special drop pools show effective chance after earlier pools', () => {
  const input = baseInput();
  const mega = row(input, 'drops', 'אבן מגה');
  assert.ok(mega.total.startsWith('2%'), mega.total);
  const evo = row(input, 'drops', 'חפץ התפתחות');
  // 5% discounted by mega 2%, primal 1%, plate 2%, form 3%
  const eff = 5 * 0.98 * 0.99 * 0.98 * 0.97;
  assert.ok(Math.abs(parseFloat(evo.total) - eff) < 0.01, evo.total);
});

test('boosts endpoint capability is admin-only', () => {
  assert.equal(can({ role: 'admin' }, 'critical'), true);
  assert.equal(can({ is_admin: 1 }, 'critical'), true);
  assert.equal(can({ role: 'manager' }, 'critical'), false);
  assert.equal(can({ role: 'moderator' }, 'critical'), false);
  assert.equal(can({ role: '' }, 'critical'), false);
  assert.equal(can(null, 'critical'), false);
});
