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
  assert.equal(c[0], 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/showdown/93.gif');
  assert.ok(c.includes('https://play.pokemonshowdown.com/sprites/ani/haunter.gif'));
  assert.ok(c.some((u: string) => u.includes('official-artwork/93.png')));
});
test('back shiny female chain', () => {
  const c = pokemonSpriteCandidates({ speciesId: 25, name: 'pikachu', shiny: true, gender: 'female' }, true);
  assert.equal(c[0], 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/showdown/back/shiny/female/25.gif');
  assert.equal(c[1], 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/showdown/back/shiny/25.gif');
  assert.ok(c.includes('https://play.pokemonshowdown.com/sprites/ani-back-shiny/pikachu-f.gif'));
});
test('custom species never gets a stranger showdown sprite', () => {
  const c = pokemonSpriteCandidates({ speciesId: 10001, name: 'custommon', artwork: 'https://x/art.png' });
  assert.deepEqual(c, ['https://x/art.png']);
  assert.equal(showdownAni('haunter', { back: true }),
    'https://play.pokemonshowdown.com/sprites/ani-back/haunter.gif');
});

test('mega form ids use PokeAPI showdown GIFs front and back', () => {
  const p = { speciesId: 10034, name: 'charizard-mega-x' };
  assert.equal(pokemonSpriteCandidates(p)[0],
    'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/showdown/10034.gif');
  assert.equal(pokemonSpriteCandidates(p, true)[0],
    'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/showdown/back/10034.gif');
  assert.equal(pokeapiShowdown(335), 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/showdown/335.gif');
});
