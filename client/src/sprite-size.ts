// Natural-size cache for Pokemon sprites.
//
// Battle/card CSS sizes sprites from their natural dimensions
// (width: calc(var(--nat-w) * scale)). If those dimensions are only
// known after the image loads, the sprite first paints at a guessed
// size and then jumps to its real size — the half-second "enlarged"
// flash seen when chaining field battles. Caching dimensions per src
// (and hiding a sprite until its real size is known) means a sprite
// only ever appears at its final size.

export interface SpriteDims { w: number; h: number }

const dimsCache = new Map<string, SpriteDims>();
const preloads = new Map<string, Promise<SpriteDims | null>>();
const decoded = new Set<string>();
export const isSpriteDecoded = (src: string) => !!src && decoded.has(src);
export const markSpriteDecoded = (src: string) => { if (src) decoded.add(src); };

export function cachedSpriteDims(src: string): SpriteDims | null {
  return (src && dimsCache.get(src)) || null;
}

export function rememberSpriteDims(src: string, w: number, h: number): SpriteDims | null {
  if (!src || !(w > 0) || !(h > 0)) return null;
  const dims = { w, h };
  dimsCache.set(src, dims);
  return dims;
}

// Dimensions to render `src` with right now: the cache wins, then a
// just-loaded measurement for this exact src. Null means "not known
// yet" — the caller keeps the sprite hidden instead of guessing.
export function resolveSpriteDims(
  src: string,
  loaded: { src: string; w: number; h: number } | null,
): SpriteDims | null {
  return cachedSpriteDims(src) || (loaded && loaded.src === src ? { w: loaded.w, h: loaded.h } : null);
}

// Warm the browser cache + dimension cache ahead of render (e.g. the
// next chained battle's foe), so the sprite can paint at final size
// on its first frame. Safe to call repeatedly for the same src.
export function preloadSprite(src: string): Promise<SpriteDims | null> {
  if (!src) return Promise.resolve(null);
  const cached = cachedSpriteDims(src);
  if (cached) { markSpriteDecoded(src); return Promise.resolve(cached); }
  let pending = preloads.get(src);
  if (!pending) {
    pending = new Promise(resolve => {
      if (typeof Image === 'undefined') { resolve(null); return; }
      const img = new Image();
      img.decoding = 'async';
      img.onload = async () => {
        const dims = rememberSpriteDims(src, img.naturalWidth, img.naturalHeight);
        // decode() before anyone swaps to this src: loaded != painted,
        // and the gap is exactly the flash between chained battles.
        try { await img.decode(); } catch { /* already loaded */ }
        markSpriteDecoded(src);
        resolve(dims);
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
    preloads.set(src, pending);
  }
  return pending;
}

// Try candidates in order until one actually decodes (fallback chain
// warming for the next encounter, before it is on screen).
export async function preloadSpriteCandidates(candidates: string[]): Promise<string> {
  for (const src of candidates) {
    if (await preloadSprite(src)) return src;
  }
  return '';
}
