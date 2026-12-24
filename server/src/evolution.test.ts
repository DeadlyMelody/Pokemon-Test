// Evolution consent + special-condition tests (pure logic).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickEvolution, evoReady, evolutionOptions } from './round3.js';

const ctx = (over: any = {}) => ({
  level: 50, happiness: 255, isDay: true, knownMoveTypes: [], knownMoves: [],
  heldItem: null, gender: 'male', partySpecies: [], partyTypes: [],
  atk: 100, def: 100, refused: [], ...over,
});

test('refused evolution is never offered again (level/stone/trade)', () => {
  const evos = [{ to: 2, method: 'level-up', level: 16 }];
  assert.equal(pickEvolution(evos, 'level', ctx())?.to, 2);
  assert.equal(pickEvolution(evos, 'level', ctx({ refused: [2] })), null);
  assert.equal(pickEvolution([{ to: 26, method: 'use-item', item: 'thunder-stone' }],
    'stone', ctx({ refused: [26] }), 'thunder-stone'), null);
  assert.equal(pickEvolution([{ to: 65, method: 'trade' }],
    'trade', ctx({ refused: [65] })), null);
  const opt = evolutionOptions(evos, ctx({ refused: [2] }))[0];
  assert.equal(opt.ready, false);
  assert.match(opt.reasonHe, /לעולם/);
});

test('gender evolutions: female Kirlia/Snorunt/Combee only', () => {
  const kirlia = [{ to: 475, method: 'use-item', item: 'dawn-stone', gender: 'male' },
    { to: 282, method: 'level-up', level: 30 }];
  assert.equal(pickEvolution(kirlia, 'level', ctx({ gender: 'female' }))?.to, 282);
  const combee = [{ to: 416, method: 'level-up', level: 21, gender: 'female' }];
  assert.equal(pickEvolution(combee, 'level', ctx({ gender: 'male' })), null);
  assert.equal(pickEvolution(combee, 'level', ctx({ gender: 'female' }))?.to, 416);
});

test('known move, party, relative stats, rain, held item conditions', () => {
  // Piloswine -> Mamoswine knows Ancient Power
  const pilo = [{ to: 473, method: 'level-up', knownMove: 'ancient-power' }];
  assert.equal(pickEvolution(pilo, 'level', ctx()), null);
  assert.equal(pickEvolution(pilo, 'level', ctx({ knownMoves: ['ancient-power'] }))?.to, 473);
  // Mantyke -> Mantine with Remoraid in party
  const mantyke = [{ to: 226, method: 'level-up', partySpecies: 223 }];
  assert.equal(pickEvolution(mantyke, 'level', ctx({ partySpecies: [25] })), null);
  assert.equal(pickEvolution(mantyke, 'level', ctx({ partySpecies: [223] }))?.to, 226);
  // Pancham -> Pangoro with a Dark type in party
  const pancham = [{ to: 675, method: 'level-up', level: 32, partyType: 'dark' }];
  assert.equal(pickEvolution(pancham, 'level', ctx({ partyTypes: ['normal'] })), null);
  assert.equal(pickEvolution(pancham, 'level', ctx({ partyTypes: ['dark'] }))?.to, 675);
  // Tyrogue relative stats
  const tyrogue = [
    { to: 106, method: 'level-up', level: 20, relativeStats: 1 },
    { to: 107, method: 'level-up', level: 20, relativeStats: -1 },
    { to: 237, method: 'level-up', level: 20, relativeStats: 0 }];
  assert.equal(pickEvolution(tyrogue, 'level', ctx({ atk: 120, def: 80 }))?.to, 106);
  assert.equal(pickEvolution(tyrogue, 'level', ctx({ atk: 80, def: 120 }))?.to, 107);
  assert.equal(pickEvolution(tyrogue, 'level', ctx({ atk: 90, def: 90 }))?.to, 237);
  // Sliggoo -> Goodra in rain
  const sliggoo = [{ to: 706, method: 'level-up', level: 50, rain: true }];
  assert.equal(pickEvolution(sliggoo, 'level', ctx({ isRaining: false })), null);
  assert.equal(pickEvolution(sliggoo, 'level', ctx({ isRaining: true }))?.to, 706);
  // Gligar -> Gliscor holding Razor Fang at night
  const gligar = [{ to: 472, method: 'level-up', heldItem: 'razor-fang', time: 'night' }];
  assert.equal(pickEvolution(gligar, 'level', ctx({ isDay: false })), null);
  assert.equal(pickEvolution(gligar, 'level',
    ctx({ isDay: false, heldItem: 'razor-fang' }))?.to, 472);
});

test('Eevee: all eight paths resolve', () => {
  const eevee = [
    { to: 134, method: 'use-item', item: 'water-stone' },
    { to: 135, method: 'use-item', item: 'thunder-stone' },
    { to: 136, method: 'use-item', item: 'fire-stone' },
    { to: 196, method: 'level-up', happiness: 220, time: 'day' },
    { to: 197, method: 'level-up', happiness: 220, time: 'night' },
    { to: 470, method: 'use-item', item: 'leaf-stone' },
    { to: 471, method: 'use-item', item: 'ice-stone' },
    { to: 700, method: 'level-up', happiness: 220, moveType: 'fairy' }];
  for (const [item, to] of [['water-stone', 134], ['thunder-stone', 135],
    ['fire-stone', 136], ['leaf-stone', 470], ['ice-stone', 471]] as const)
    assert.equal(pickEvolution(eevee, 'stone', ctx(), item)?.to, to);
  assert.equal(pickEvolution(eevee, 'level', ctx())?.to, 196);
  assert.equal(pickEvolution(eevee, 'level', ctx({ isDay: false }))?.to, 197);
  assert.equal(pickEvolution(eevee, 'level',
    ctx({ knownMoveTypes: ['fairy'] }))?.to, 700);
});
