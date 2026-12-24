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
  assert.equal(encounterAlert(sp({ captureRate: 45 }), false, cfg), null);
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

test('personal opt-outs: very-rare/shiny only, legendary mandatory', () => {
  const off = { alertVeryRare: false, alertShiny: false };
  assert.equal(encounterAlert(sp(), true, cfg, off), null);
  assert.equal(encounterAlert(sp({ captureRate: 10 }), false, cfg, off), null);
  // Legendary/mythical ignore every personal opt-out.
  assert.equal(encounterAlert(sp({ legendary: true }), false, cfg, off)?.tier, 'legendary');
  assert.equal(encounterAlert(sp({ mythical: true }), true, cfg, off)?.tier, 'mythical');
  assert.equal(encounterAlert(sp({ legendary: true }), true, cfg, off)?.shiny, true);
  // Shiny very-rare falls back to whichever tier the player kept on.
  assert.equal(encounterAlert(sp({ captureRate: 10 }), true, cfg, { alertShiny: false })?.tier, 'veryRare');
  assert.equal(encounterAlert(sp({ captureRate: 10 }), true, cfg, { alertVeryRare: false })?.tier, 'shiny');
});
