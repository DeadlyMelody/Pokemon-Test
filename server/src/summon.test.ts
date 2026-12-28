import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BANNERS, STARTER_BASE_IDS, PSEUDO_BASE_IDS, sanitizeBanners,
  sanitizeBanner, bannerActive, normalizedOdds, rollTier, ivsForPercent,
  ivPercentOf, rollPokemon, rollItemReward, speciesDropCategories,
  ticketDropMatches, pityDue, pityAfter, ticketItemId, resolveFeaturedIds,
  summonWeekIndex, summonWeekEndsAt,
} from './summon.js';

// Deterministic rng cycling through fixed values.
const seq = (vals: number[]) => { let i = 0; return () => vals[i++ % vals.length]; };

test('seed banners: starters equal 27, ticket only from starter kills', () => {
  const starters = DEFAULT_BANNERS.find(b => b.id === 'starters')!;
  assert.equal(starters.speciesIds.length, 27);
  assert.deepEqual([...starters.speciesIds].sort((a, b) => a - b),
    [...STARTER_BASE_IDS].sort((a, b) => a - b));
  assert.equal(new Set(starters.speciesIds).size, 27);
  assert.equal(starters.featuredSpeciesIds.length, 0); // equal chance
  assert.equal(starters.ticketGoldPrice, 0);
  assert.equal(starters.ticketSilverPrice, 0);
  assert.equal(starters.ticketDropCategory, 'starter');
  assert.ok(starters.ticketDropChancePct > 0);
  const pseudo = DEFAULT_BANNERS.find(b => b.id === 'pseudo')!;
  assert.deepEqual(pseudo.speciesIds, PSEUDO_BASE_IDS);
  assert.equal(pseudo.speciesIds.length, 10);
  const legendary = DEFAULT_BANNERS.find(b => b.id === 'legendary')!;
  assert.equal(legendary.ticketDropCategory, 'legendary');
  assert.ok(legendary.ticketGoldPrice > 0);
  const winter = DEFAULT_BANNERS.find(b => b.id === 'winter-balls')!;
  assert.equal(winter.kind, 'ball');
  assert.ok(winter.itemRewards.some(r => r.itemId === 'master-ball'));
  assert.equal(ticketItemId('starters'), 'summon-ticket-starters');
});

test('drop categories include whole evolution lines', () => {
  assert.deepEqual(speciesDropCategories(6), ['starter']); // Charizard
  assert.deepEqual(speciesDropCategories(914), ['starter']); // Quaquaval
  assert.deepEqual(speciesDropCategories(149), ['pseudo']); // Dragonite
  assert.deepEqual(speciesDropCategories(998), ['pseudo']); // Baxcalibur
  assert.deepEqual(speciesDropCategories(150, { legendary: true }), ['legendary']);
  assert.deepEqual(speciesDropCategories(151, { mythical: true, legendary: true }), ['mythical']);
  assert.deepEqual(speciesDropCategories(25), []);
  const starters = DEFAULT_BANNERS[0];
  assert.equal(ticketDropMatches(starters, 3), true);
  assert.equal(ticketDropMatches(starters, 25), false);
  assert.equal(ticketDropMatches({ ticketDropCategory: 'any' }, 25), true);
  assert.equal(ticketDropMatches({ ticketDropCategory: 'none' }, 1), false);
});

test('sanitize clamps junk and dedupes ids', () => {
  const banners = sanitizeBanners([
    { id: 'My Banner!', title: 'x'.repeat(200), tierOdds: { S: 999, A: -5 },
      ivRanges: { S: { min: 95, max: 80 } }, level: 500, shinyChancePct: 250,
      accent: 'red', ticketGoldPrice: -3, speciesIds: [1, 1, -2, '4', 999999] },
    { id: 'my-banner', title: 'dupe' },
    null,
  ]);
  assert.equal(banners.length, 2);
  const b = banners.find(x => x.id === 'my-banner')!;
  assert.equal(b.title.length, 80);
  assert.equal(b.tierOdds.S, 100);
  assert.equal(b.tierOdds.A, 0);
  assert.deepEqual(b.ivRanges.S, { min: 80, max: 95 });
  assert.equal(b.level, 100);
  assert.equal(b.shinyChancePct, 100);
  assert.match(b.accent, /^#[0-9a-fA-F]{6}$/);
  assert.equal(b.ticketGoldPrice, 0);
  assert.deepEqual(b.speciesIds, [1, 4]);
  assert.deepEqual(sanitizeBanners('junk').map(x => x.id),
    DEFAULT_BANNERS.map(x => x.id).sort((a, c) =>
      (DEFAULT_BANNERS.find(d => d.id === a)!.sort
        - DEFAULT_BANNERS.find(d => d.id === c)!.sort)));
  assert.equal(sanitizeBanner(null).id, 'banner');
});

test('bannerActive respects publish window', () => {
  const b = sanitizeBanner({ id: 'x', published: true, startsAt: 100, endsAt: 200 });
  assert.equal(bannerActive(b, 99), false);
  assert.equal(bannerActive(b, 150), true);
  assert.equal(bannerActive(b, 201), false);
  assert.equal(bannerActive({ ...b, published: false }, 150), false);
  assert.equal(bannerActive({ ...b, startsAt: 0, endsAt: 0 }, 999999), true);
});

test('normalized odds sum to ~100', () => {
  for (const b of DEFAULT_BANNERS) {
    const sum = Object.values(normalizedOdds(b)).reduce((s, v) => s + v, 0);
    assert.ok(Math.abs(sum - 100) < 0.1, `${b.id} ${sum}`);
  }
});

test('rollTier follows odds and honours the pity minimum', () => {
  const b = sanitizeBanner({ id: 'x', tierOdds: { S: 10, A: 20, B: 30, C: 25, D: 15 } });
  assert.equal(rollTier(b, seq([0.05])), 'S');
  assert.equal(rollTier(b, seq([0.15])), 'A');
  assert.equal(rollTier(b, seq([0.95])), 'D');
  // Forced A+: weighted among S/A only, never below A.
  for (const r of [0, 0.2, 0.5, 0.9, 0.999])
    assert.ok(['S', 'A'].includes(rollTier(b, seq([r]), 'A')));
  const noTop = sanitizeBanner({ id: 'y', tierOdds: { S: 0, A: 0, B: 0, C: 50, D: 50 } });
  assert.equal(rollTier(noTop, seq([0.5]), 'A'), 'A');
});

test('ivsForPercent totals match the rolled percent, capped at 31', () => {
  for (const pct of [0, 10, 34, 35, 55, 74, 75, 89, 90, 99, 100]) {
    for (const seed of [0.1, 0.5, 0.9]) {
      const ivs = ivsForPercent(pct, seq([seed, seed / 2, 0.3, 0.7, 0.2, 0.8]));
      const vals = Object.values(ivs);
      assert.equal(vals.length, 6);
      assert.ok(vals.every(v => v >= 0 && v <= 31), `${pct} ${vals}`);
      assert.equal(vals.reduce((s, v) => s + v, 0),
        Math.round((pct / 100) * 186), `${pct} total`);
      assert.ok(Math.abs(ivPercentOf(ivs) - pct) <= 1, `${pct} -> ${ivPercentOf(ivs)}`);
    }
  }
});

test('rollPokemon: tier range, featured rate-up, shiny, equal pool', () => {
  const b = sanitizeBanner({
    id: 'x', tierOdds: { S: 100, A: 0, B: 0, C: 0, D: 0 },
    featuredSpeciesIds: [150], featuredRatePct: 100, shinyChancePct: 100,
  });
  const roll = rollPokemon(b, [150, 249, 384], seq([0.5]))!;
  assert.equal(roll.tier, 'S');
  assert.ok(roll.ivPct >= 90 && roll.ivPct <= 100);
  assert.equal(roll.speciesId, 150);
  assert.equal(roll.featured, true);
  assert.equal(roll.shiny, true);
  assert.equal(rollPokemon(b, [], seq([0.5])), null);
  // No featured slice: species index follows rng over the whole pool.
  const plain = sanitizeBanner({ id: 'y', featuredRatePct: 0, shinyChancePct: 0 });
  const seen = new Set<number>();
  for (const r of [0.01, 0.4, 0.7, 0.99]) {
    // rng order: tier, ivPct, species, shiny, then iv spread
    const got = rollPokemon(plain, [1, 4, 7, 152], seq([0.5, 0.5, r, 0.5, 0.3, 0.6]))!;
    seen.add(got.speciesId);
    assert.equal(got.shiny, false);
  }
  assert.equal(seen.size, 4);
});

test('rollItemReward follows weights', () => {
  const winter = DEFAULT_BANNERS.find(b => b.id === 'winter-balls')!;
  assert.equal(rollItemReward(winter, seq([0.01]))!.itemId, 'poke-ball');
  assert.equal(rollItemReward(winter, seq([0.999]))!.itemId, 'master-ball');
  assert.equal(rollItemReward(sanitizeBanner({ id: 'x', itemRewards: [] }), seq([0.5])), null);
});

test('pity due/after bookkeeping', () => {
  const b = sanitizeBanner({ id: 'x', pityEvery: 50, pityTier: 'A' });
  assert.equal(pityDue(b, 48), false);
  assert.equal(pityDue(b, 49), true);
  assert.equal(pityAfter(b, 49, 'B'), 50);
  assert.equal(pityAfter(b, 49, 'A'), 0);
  assert.equal(pityAfter(b, 3, 'S'), 0);
  assert.equal(pityDue({ ...b, pityEvery: 0 }, 999), false);
});

test('weekly rate-up: deterministic 3, rotates next week, manual untouched', () => {
  const legendary = DEFAULT_BANNERS.find(b => b.id === 'legendary')!;
  assert.equal(legendary.featuredMode, 'weekly');
  const pool = Array.from({ length: 71 }, (_, i) => i + 1);
  const t = Date.UTC(2026, 11, 28, 12); // Monday
  const a = resolveFeaturedIds(legendary, pool, t);
  assert.equal(a.length, 3);
  assert.equal(new Set(a).size, 3);
  assert.deepEqual(resolveFeaturedIds(legendary, pool, t + 3600000), a); // same week
  const next = resolveFeaturedIds(legendary, pool, summonWeekEndsAt(t) + 1000);
  assert.equal(next.length, 3);
  assert.notDeepEqual(next, a); // rotated
  assert.ok(summonWeekEndsAt(t) > t);
  assert.equal(summonWeekIndex(summonWeekEndsAt(t) + 1000), summonWeekIndex(t) + 1);
  const manual = sanitizeBanner({ id: 'm', featuredMode: 'manual',
    featuredSpeciesIds: [150, 249, 999] });
  assert.deepEqual(resolveFeaturedIds(manual, [150, 249, 384], t), [150, 249]);
  const seeded = sanitizeBanner({ ...legendary, featuredSeed: 99 });
  assert.notDeepEqual(resolveFeaturedIds(seeded, pool, t), a);
});

test('design fields sanitize: buttons, toggles, urls, hero scale', () => {
  const b = sanitizeBanner({ id: 'd', heroScale: 999, bgImageUrl: 'javascript:alert(1)',
    ticketIconUrl: 'https://example.com/t.png', showWallet: false,
    buyQuantities: [5, 5, 0, 20],
    pullButtons: [{ label: 'זמן!', count: 5, style: 'accent' },
      { label: '', count: 0, enabled: false, style: 'nope' }] });
  assert.equal(b.heroScale, 160);
  assert.equal(b.bgImageUrl, '');
  assert.equal(b.ticketIconUrl, 'https://example.com/t.png');
  assert.equal(b.showWallet, false);
  assert.deepEqual(b.buyQuantities, [5, 20]);
  assert.equal(b.pullButtons.length, 2);
  assert.equal(b.pullButtons[0].count, 5);
  assert.equal(b.pullButtons[1].enabled, false);
  assert.equal(b.pullButtons[1].label, 'זימון');
});
