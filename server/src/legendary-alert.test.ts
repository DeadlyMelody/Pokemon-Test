import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encounterAlert, sanitizeLegendaryAlert, DEFAULT_LEGENDARY_ALERT } from './settings.js';

const cfg = structuredClone(DEFAULT_LEGENDARY_ALERT);
const sp = (over: any = {}) => ({ legendary: false, mythical: false, captureRate: 255, ...over });

test('legendary and mythical encounters alert', () => {
  assert.equal(encounterAlert(sp({ legendary: true }), false, cfg)?.tier, 'legendary');
  assert.equal(encounterAlert(sp({ mythical: true }), false, cfg)?.tier, 'mythical');
});
test('shiny and very-rare alert; common does not', () => {
  assert.equal(encounterAlert(sp(), true, cfg)?.tier, 'shiny');
  assert.equal(encounterAlert(sp({ captureRate: 10 }), false, cfg)?.tier, 'veryRare');
  assert.equal(encounterAlert(sp(), false, cfg), null);
  assert.equal(encounterAlert(sp({ captureRate: 45 }), false, cfg)?.tier, 'rare');
  assert.equal(encounterAlert(sp({ captureRate: 46 }), false, cfg), null);
});
test('shiny legendary reports legendary with shiny flag', () => {
  const a = encounterAlert(sp({ legendary: true }), true, cfg);
  assert.equal(a?.tier, 'legendary'); assert.equal(a?.shiny, true);
});
test('admin switches: master off, tier off, sound/stopChain propagate', () => {
  assert.equal(encounterAlert(sp({ legendary: true }), false, { ...cfg, enabled: false }), null);
  const noShiny = sanitizeLegendaryAlert({ tiers: { shiny: false } });
  assert.equal(encounterAlert(sp(), true, noShiny), null);
  assert.equal(encounterAlert(sp({ legendary: true }), true, noShiny)?.tier, 'legendary');
  const quiet = sanitizeLegendaryAlert({ sound: false, stopChain: false, chat: false });
  const a = encounterAlert(sp({ legendary: true }), false, quiet);
  assert.equal(a?.sound, false); assert.equal(a?.stopChain, false); assert.equal(quiet.chat, false);
});
test('sanitize defaults everything on', () => {
  assert.deepEqual(sanitizeLegendaryAlert(null), DEFAULT_LEGENDARY_ALERT);
  assert.deepEqual(sanitizeLegendaryAlert({}), DEFAULT_LEGENDARY_ALERT);
});

test('personal opt-outs: legendary has own toggle, default on', () => {
  const off = { alertVeryRare: false, alertShiny: false };
  assert.equal(encounterAlert(sp(), true, cfg, off), null);
  assert.equal(encounterAlert(sp({ captureRate: 10 }), false, cfg, off), null);
  // Legendary/mythical ignore very-rare/shiny opt-outs (default on),
  // but their own toggle silences them (falling back to shiny if kept).
  assert.equal(encounterAlert(sp({ legendary: true }), false, cfg, off)?.tier, 'legendary');
  assert.equal(encounterAlert(sp({ mythical: true }), true, cfg, off)?.tier, 'mythical');
  assert.equal(encounterAlert(sp({ legendary: true }), true, cfg, off)?.shiny, true);
  assert.equal(encounterAlert(sp({ legendary: true }), false, cfg, { alertLegendary: false }), null);
  assert.equal(encounterAlert(sp({ mythical: true }), false, cfg, { alertLegendary: false }), null);
  assert.equal(encounterAlert(sp({ legendary: true }), true, cfg, { alertLegendary: false })?.tier, 'shiny');
  // Shiny very-rare falls back to whichever tier the player kept on.
  assert.equal(encounterAlert(sp({ captureRate: 10 }), true, cfg, { alertShiny: false })?.tier, 'veryRare');
  assert.equal(encounterAlert(sp({ captureRate: 10 }), true, cfg, { alertVeryRare: false })?.tier, 'shiny');
});

import { visibleAlertBanner } from '../../client/src/alert-banner.ts';

test('alert banner is bound to its battle and cleared on battle change', () => {
  // Regice banner raised in battle b1 (species 378).
  const banner = { battleId: 'b1', speciesId: 378, tier: 'legendary', name: 'Regice' };
  const regiceBattle = { id: 'b1', kind: 'wild', alert: { tier: 'legendary' }, opponent: { speciesId: 378 } };
  assert.equal(visibleAlertBanner(banner, regiceBattle), banner);
  // Chain rolled on to a Huntail battle: the Regice banner must not show.
  const huntailBattle = { id: 'b2', kind: 'wild', alert: null, opponent: { speciesId: 367 } };
  assert.equal(visibleAlertBanner(banner, huntailBattle), null);
  // Even if the next battle has its own alert, the old banner stays hidden.
  assert.equal(visibleAlertBanner(banner,
    { ...huntailBattle, alert: { tier: 'shiny' } }), null);
  // Battle ended / no battle on screen.
  assert.equal(visibleAlertBanner(banner, null), null);
  // Same battle id but a different opponent (id reuse): still hidden.
  assert.equal(visibleAlertBanner(banner,
    { ...regiceBattle, opponent: { speciesId: 367 } }), null);
  // Legacy banner without a battleId never renders.
  assert.equal(visibleAlertBanner({ speciesId: 378 }, regiceBattle), null);
});

test('rare (נדיר מאוד) popup: own toggle, never stops fast chain by default', () => {
  assert.equal(encounterAlert(sp({ captureRate: 30 }), false, cfg)?.tier, 'rare');
  assert.equal(encounterAlert(sp({ captureRate: 30 }), false, cfg)?.tierHe, 'נדיר מאוד');
  assert.equal(encounterAlert(sp({ captureRate: 30 }), false, cfg, { alertRare: false }), null);
  assert.equal(encounterAlert(sp({ captureRate: 30 }), true, cfg, { alertRare: false })?.tier, 'shiny');
  const noRare = sanitizeLegendaryAlert({ tiers: { rare: false } });
  assert.equal(encounterAlert(sp({ captureRate: 30 }), false, noRare), null);
  assert.equal(DEFAULT_LEGENDARY_ALERT.stopChain, false);
  assert.equal(encounterAlert(sp({ legendary: true }), false, cfg)?.stopChain, false);
});

test('admin rarity override legendary alerts as legendary', () => {
  assert.equal(encounterAlert(sp({ rarityOverride: 'legendary' }), false, cfg)?.tier, 'legendary');
});
