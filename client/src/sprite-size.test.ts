import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cachedSpriteDims, rememberSpriteDims, resolveSpriteDims, preloadSprite, preloadSpriteCandidates, isSpriteDecoded, markSpriteDecoded,
} from './sprite-size';

test('unknown sprite has no dimensions yet (caller hides it, no guessed size)', () => {
  assert.equal(cachedSpriteDims('https://x/never-seen.gif'), null);
  assert.equal(resolveSpriteDims('https://x/never-seen.gif', null), null);
});

test('remembered dimensions are served from cache on the next battle', () => {
  rememberSpriteDims('https://x/pikachu-back.gif', 65, 56);
  assert.deepEqual(cachedSpriteDims('https://x/pikachu-back.gif'), { w: 65, h: 56 });
  assert.deepEqual(resolveSpriteDims('https://x/pikachu-back.gif', null), { w: 65, h: 56 });
});

test('a loaded measurement only applies to its own src, never the next foe', () => {
  const loaded = { src: 'https://x/kyogre.gif', w: 234, h: 140 };
  assert.deepEqual(resolveSpriteDims('https://x/kyogre.gif', loaded), { w: 234, h: 140 });
  assert.equal(resolveSpriteDims('https://x/other.gif', loaded), null);
});

test('invalid dimensions are not cached', () => {
  assert.equal(rememberSpriteDims('https://x/bad.gif', 0, 0), null);
  assert.equal(cachedSpriteDims('https://x/bad.gif'), null);
});

test('preload resolves from cache without touching the network', async () => {
  rememberSpriteDims('https://x/cached.gif', 96, 96);
  assert.deepEqual(await preloadSprite('https://x/cached.gif'), { w: 96, h: 96 });
  assert.equal(await preloadSprite(''), null);
});

test('decoded tracking gates the battle crossfade swap', async () => {
  assert.equal(isSpriteDecoded('https://x/new-foe.gif'), false);
  markSpriteDecoded('https://x/new-foe.gif');
  assert.equal(isSpriteDecoded('https://x/new-foe.gif'), true);
  rememberSpriteDims('https://x/warm.gif', 80, 80);
  assert.equal(await preloadSpriteCandidates(['', 'https://x/warm.gif']), 'https://x/warm.gif');
  assert.equal(isSpriteDecoded('https://x/warm.gif'), true);
});
