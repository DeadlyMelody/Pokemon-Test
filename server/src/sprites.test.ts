import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore client module under test
import { showdownSlug, showdownAni, pokeapiShowdown, pokemonSpriteCandidates } from '../../client/src/lib.tsx';

test('showdown slug drops hyphens like Showdown CDN', () => {
  assert.equal(showdownSlug('mr-mime'), 'mrmime');
  assert.equal(showdownSlug('walking-wake'), 'walkingwake');
  assert.equal(showdownSlug('chi-yu'), 'chiyu');
  assert.equal(showdownSlug('nidoran-f'), 'nidoranf');
  assert.equal(showdownSlug('flabébé'), 'flabebe');
});
test('front candidates start with PokeAPI showdown GIF, fall back to ani/artwork', () => {
  const c = pokemonSpriteCandidates({ speciesId: 93, name: 'haunter' });
  assert.equal(c[0], '/sprites/pokemon/other/showdown/93.gif');
  assert.ok(c.includes('/sprites-sd/ani/haunter.gif'));
  assert.ok(c.some((u: string) => u.includes('official-artwork/93.png')));
});
test('back shiny female chain', () => {
  const c = pokemonSpriteCandidates({ speciesId: 25, name: 'pikachu', shiny: true, gender: 'female' }, true);
  assert.equal(c[0], '/sprites/pokemon/other/showdown/back/shiny/female/25.gif');
  assert.equal(c[1], '/sprites/pokemon/other/showdown/back/shiny/25.gif');
  assert.ok(c.includes('/sprites-sd/ani-back-shiny/pikachu-f.gif'));
});
test('custom species never gets a stranger showdown sprite', () => {
  const c = pokemonSpriteCandidates({ speciesId: 10001, name: 'custommon', artwork: 'https://x/art.png' });
  assert.deepEqual(c, ['https://x/art.png']);
  assert.equal(showdownAni('haunter', { back: true }),
    '/sprites-sd/ani-back/haunter.gif');
});

test('Arceus plate / Silvally / Genesect form keys win over base sprite', () => {
  const arceus = { speciesId: 493, name: 'arceus-fire', formSpriteKey: '493-fire' };
  assert.equal(pokemonSpriteCandidates(arceus)[0],
    '/sprites/pokemon/other/showdown/493-fire.gif');
  assert.equal(pokemonSpriteCandidates(arceus, true)[0],
    '/sprites/pokemon/other/showdown/back/493-fire.gif');
  assert.ok(pokemonSpriteCandidates(arceus).some((u: string) => u.includes('official-artwork/493-fire.png')));
  const silvally = { speciesId: 773, name: 'silvally-fire', formSpriteKey: '773-fire', shiny: true };
  assert.equal(pokemonSpriteCandidates(silvally)[0],
    '/sprites/pokemon/other/showdown/shiny/773-fire.gif');
  const genesect = { speciesId: 649, name: 'genesect-burn', formSpriteKey: '649-burn' };
  assert.equal(pokemonSpriteCandidates(genesect)[0],
    '/sprites/pokemon/other/showdown/649-burn.gif');
});
test('mega form ids use PokeAPI showdown GIFs front and back', () => {
  const p = { speciesId: 10034, name: 'charizard-mega-x' };
  assert.equal(pokemonSpriteCandidates(p)[0],
    '/sprites/pokemon/other/showdown/10034.gif');
  assert.equal(pokemonSpriteCandidates(p, true)[0],
    '/sprites/pokemon/other/showdown/back/10034.gif');
  assert.equal(pokeapiShowdown(335), '/sprites/pokemon/other/showdown/335.gif');
});

import { validateSpritePath } from './sprite-proxy.js';
test('sprite proxy allowlist blocks SSRF/traversal', () => {
  assert.equal(validateSpritePath('pokeapi', 'pokemon/other/showdown/93.gif'), 'pokemon/other/showdown/93.gif');
  assert.equal(validateSpritePath('pokeapi', 'items/poke-ball.png'), 'items/poke-ball.png');
  assert.equal(validateSpritePath('showdown', 'trainers/red.png'), 'trainers/red.png');
  assert.equal(validateSpritePath('pokeapi', '../etc/passwd'), null);
  assert.equal(validateSpritePath('pokeapi', 'pokemon/../../secret.png'), null);
  assert.equal(validateSpritePath('pokeapi', 'https://evil.example/x.png'), null);
  assert.equal(validateSpritePath('pokeapi', 'pokemon/1.png?x=1'), null);
  assert.equal(validateSpritePath('pokeapi', 'other/1.png'), null);
  assert.equal(validateSpritePath('showdown', 'pokemon/1.png'), null);
  assert.equal(validateSpritePath('pokeapi', 'pokemon/1.svg'), null);
});
