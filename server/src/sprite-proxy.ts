// Sprite proxy + cache.
//
// Browsers were loading every Pokemon/item/trainer image straight from
// raw.githubusercontent.com / play.pokemonshowdown.com, which can hang for
// minutes. Now the client asks our own origin (/sprites/*, /sprites-sd/*),
// the server fetches upstream once (jsDelivr CDN first for PokeAPI, raw as
// fallback), caches in memory + on disk, and serves with a 1-year immutable
// cache header so repeat views never touch the network.
//
// SSRF safety: the upstream host is hard-coded, and only a strict allowlist
// of relative sprite paths (png/gif under pokemon/ or items/ for PokeAPI;
// ani*/gen5*/trainers/ for Showdown) is accepted. No user-supplied host,
// scheme, query string, or path traversal can reach the fetch.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const POKEAPI_UPSTREAMS = [
  'https://cdn.jsdelivr.net/gh/PokeAPI/sprites@master/sprites',
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites',
];
const SHOWDOWN_UPSTREAMS = ['https://play.pokemonshowdown.com/sprites'];

const SEGMENT = /^[a-z0-9][a-z0-9._-]*$/i;

// Returns the normalized relative path, or null when not allowlisted.
export function validateSpritePath(kind: 'pokeapi' | 'showdown', raw: string): string | null {
  let p = String(raw || '');
  try { p = decodeURIComponent(p); } catch { return null; }
  p = p.replace(/^\/+/, '');
  if (!p || p.length > 160 || p.includes('\\') || p.includes('?') || p.includes('#')) return null;
  const parts = p.split('/');
  if (parts.length < 2 || parts.length > 6) return null;
  if (!parts.every(seg => SEGMENT.test(seg) && seg !== '.' && seg !== '..')) return null;
  const file = parts[parts.length - 1].toLowerCase();
  if (!/\.(png|gif)$/.test(file)) return null;
  const top = parts[0].toLowerCase();
  if (kind === 'pokeapi') {
    if (top !== 'pokemon' && top !== 'items') return null;
  } else {
    if (!/^(ani|ani-back|ani-shiny|ani-back-shiny|gen5|gen5-back|gen5-shiny|gen5-back-shiny|gen5ani|gen5ani-back|gen5ani-shiny|gen5ani-back-shiny|trainers)$/.test(top)) return null;
  }
  return parts.join('/');
}

const CACHE_DIR = process.env.SPRITE_CACHE_DIR
  || path.join(process.cwd(), 'data', 'sprite-cache');
const MEM_MAX_BYTES = 64 * 1024 * 1024;
const mem = new Map<string, { buf: Buffer; type: string; etag: string }>();
let memBytes = 0;
const negative = new Map<string, number>(); // key -> expiry (404s)
const inflight = new Map<string, Promise<any>>();

function memSet(key: string, entry: { buf: Buffer; type: string; etag: string }) {
  const old = mem.get(key);
  if (old) memBytes -= old.buf.length;
  mem.set(key, entry);
  memBytes += entry.buf.length;
  while (memBytes > MEM_MAX_BYTES && mem.size > 1) {
    const first = mem.keys().next().value as string;
    memBytes -= mem.get(first)!.buf.length;
    mem.delete(first);
  }
}

function diskPath(key: string) {
  const hash = crypto.createHash('sha256').update(key).digest('hex');
  return path.join(CACHE_DIR, hash.slice(0, 2), hash);
}

async function fetchUpstream(kind: 'pokeapi' | 'showdown', rel: string) {
  const bases = kind === 'pokeapi' ? POKEAPI_UPSTREAMS : SHOWDOWN_UPSTREAMS;
  // Race the upstreams: whichever answers first wins (one of them can hang).
  const attempts = bases.map(async base => {
    const res = await fetch(`${base}/${rel}`, {
      signal: AbortSignal.timeout(6000),
      headers: { 'user-agent': 'PokeNerds sprite proxy' },
      redirect: 'error',
    });
    if (res.status === 404) throw Object.assign(new Error('404'), { notFound: true });
    if (!res.ok) throw new Error(String(res.status));
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length || buf.length > 4 * 1024 * 1024) throw new Error('bad body');
    return { buf, type: rel.toLowerCase().endsWith('.gif') ? 'image/gif' : 'image/png' };
  });
  try { return await Promise.any(attempts); }
  catch (e: any) {
    const errs = e?.errors || [];
    return errs.length && errs.every((x: any) => x?.notFound) ? 'not-found' as const : null;
  }
}

async function loadSprite(kind: 'pokeapi' | 'showdown', rel: string) {
  const key = `${kind}/${rel}`;
  const hit = mem.get(key);
  if (hit) { mem.delete(key); mem.set(key, hit); return { ...hit, cache: 'memory' }; }
  if ((negative.get(key) || 0) > Date.now()) return 'not-found' as const;
  const pending = inflight.get(key);
  if (pending) return pending;
  const job = (async () => {
    // Disk cache (survives restarts within the same container/volume).
    try {
      const buf = await fs.promises.readFile(diskPath(key));
      if (buf.length) {
        const entry = { buf, type: rel.toLowerCase().endsWith('.gif') ? 'image/gif' : 'image/png',
          etag: `"${crypto.createHash('sha256').update(buf).digest('hex').slice(0, 32)}"` };
        memSet(key, entry);
        return { ...entry, cache: 'disk' };
      }
    } catch { /* miss */ }
    const got = await fetchUpstream(kind, rel);
    if (got === 'not-found') { negative.set(key, Date.now() + 10 * 60 * 1000); return got; }
    if (!got) return null;
    const entry = { ...got, etag: `"${crypto.createHash('sha256').update(got.buf).digest('hex').slice(0, 32)}"` };
    memSet(key, entry);
    fs.promises.mkdir(path.dirname(diskPath(key)), { recursive: true })
      .then(() => fs.promises.writeFile(diskPath(key), got.buf)).catch(() => {});
    return { ...entry, cache: 'upstream' };
  })();
  inflight.set(key, job);
  try { return await job; } finally { inflight.delete(key); }
}

export function spriteProxyHandler(kind: 'pokeapi' | 'showdown') {
  return async (req: any, res: any) => {
    const rel = validateSpritePath(kind, req.params[0] || '');
    if (!rel) return res.status(400).json({ error: 'bad sprite path' });
    const got: any = await loadSprite(kind, rel);
    if (got === 'not-found') {
      res.setHeader('Cache-Control', 'public, max-age=600');
      return res.status(404).end();
    }
    if (!got) return res.status(502).end();
    res.setHeader('Content-Type', got.type);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('ETag', got.etag);
    res.setHeader('X-Sprite-Cache', got.cache);
    if (req.headers['if-none-match'] === got.etag) return res.status(304).end();
    return res.send(got.buf);
  };
}
