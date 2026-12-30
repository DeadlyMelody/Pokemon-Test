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
const DISK_MAX_BYTES = 512 * 1024 * 1024;
const NEGATIVE_MAX = 5000;
const MAX_INFLIGHT_UPSTREAM = 32; // concurrent cache-miss fetches
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_PER_IP = 1200; // a Pokedex page legitimately loads 100s
const mem = new Map<string, { buf: Buffer; type: string; etag: string }>();
let memBytes = 0;
const negative = new Map<string, number>(); // key -> expiry (404s)
const inflight = new Map<string, Promise<any>>();
const ipHits = new Map<string, { count: number; resetAt: number }>();

export function spriteRateOk(ip: string, nowMs = Date.now()): boolean {
  let b = ipHits.get(ip);
  if (!b || b.resetAt <= nowMs) {
    if (!b && ipHits.size >= 10_000) ipHits.clear();
    b = { count: 0, resetAt: nowMs + RATE_WINDOW_MS };
    ipHits.set(ip, b);
  }
  return ++b.count <= RATE_MAX_PER_IP;
}
function negativeSet(key: string) {
  if (negative.size >= NEGATIVE_MAX) {
    const t = Date.now();
    for (const [k, exp] of negative) if (exp <= t) negative.delete(k);
    while (negative.size >= NEGATIVE_MAX)
      negative.delete(negative.keys().next().value as string);
  }
  negative.set(key, Date.now() + 10 * 60 * 1000);
}
// Only serve bytes that really are PNG/GIF, whatever upstream returned.
export function isImageBytes(buf: Buffer, rel: string): boolean {
  if (rel.toLowerCase().endsWith('.gif'))
    return buf.length > 6 && buf.toString('ascii', 0, 6).startsWith('GIF8');
  return buf.length > 8 && buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG';
}
// Disk cache cap: every 200 writes, prune oldest files past the budget.
let diskWrites = 0;
async function pruneDiskCache() {
  try {
    const files: { p: string; size: number; mtime: number }[] = [];
    for (const sub of await fs.promises.readdir(CACHE_DIR).catch(() => [])) {
      const dir = path.join(CACHE_DIR, sub);
      for (const name of await fs.promises.readdir(dir).catch(() => [])) {
        const p = path.join(dir, name);
        const st = await fs.promises.stat(p).catch(() => null);
        if (st?.isFile()) files.push({ p, size: st.size, mtime: st.mtimeMs });
      }
    }
    let total = files.reduce((s, f) => s + f.size, 0);
    files.sort((a, b) => a.mtime - b.mtime);
    for (const f of files) {
      if (total <= DISK_MAX_BYTES) break;
      await fs.promises.unlink(f.p).catch(() => {});
      total -= f.size;
    }
  } catch { /* cache housekeeping must never break serving */ }
}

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
    if (!buf.length || buf.length > 4 * 1024 * 1024 || !isImageBytes(buf, rel))
      throw new Error('bad body');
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
    if (inflight.size > MAX_INFLIGHT_UPSTREAM) return null; // upstream flood cap
    const got = await fetchUpstream(kind, rel);
    if (got === 'not-found') { negativeSet(key); return got; }
    if (!got) return null;
    const entry = { ...got, etag: `"${crypto.createHash('sha256').update(got.buf).digest('hex').slice(0, 32)}"` };
    memSet(key, entry);
    fs.promises.mkdir(path.dirname(diskPath(key)), { recursive: true })
      .then(() => fs.promises.writeFile(diskPath(key), got.buf))
      .then(() => { if (++diskWrites % 200 === 0) void pruneDiskCache(); })
      .catch(() => {});
    return { ...entry, cache: 'upstream' };
  })();
  inflight.set(key, job);
  try { return await job; } finally { inflight.delete(key); }
}

export function spriteProxyHandler(kind: 'pokeapi' | 'showdown') {
  return async (req: any, res: any) => {
    try {
    if (!spriteRateOk(String(req.ip || req.socket?.remoteAddress || 'unknown'))) {
      res.setHeader('Retry-After', '60');
      return res.status(429).end();
    }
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
    } catch { // never leak internals / hang on an async throw (Express 4)
      if (!res.headersSent) return res.status(502).end();
    }
  };
}

// Warm the disk cache with every battle sprite (front+back showdown
// GIFs, ids 1..1025) in the background after startup, so a chained
// encounter never waits on an upstream fetch. Gentle concurrency;
// already-cached files resolve from disk instantly.
export function warmBattleSprites() {
  const paths: string[] = [];
  for (let id = 1; id <= 1025; id++) {
    paths.push(`pokemon/other/showdown/${id}.gif`);
    paths.push(`pokemon/other/showdown/back/${id}.gif`);
  }
  let i = 0;
  const worker = async () => {
    while (i < paths.length) {
      const rel = paths[i++];
      try { await loadSprite('pokeapi', rel); } catch { /* retry on demand */ }
    }
  };
  setTimeout(() => { for (let w = 0; w < 6; w++) void worker(); }, 3000).unref?.();
}
