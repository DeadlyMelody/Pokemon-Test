// Security helpers: CORS allowlist, CSRF origin check, rate limiting,
// security headers, and a suspicious-access event log (memory + optional
// DB sink wired in index.ts). Auth is a httpOnly SameSite=Lax cookie, so
// CSRF defence = SameSite + strict Origin/Referer/Sec-Fetch-Site check on
// every state-changing /api request. Requests with no Origin/Referer/
// Sec-Fetch-Site (curl, server-to-server, tests) pass: browsers always
// send Origin on cross-origin POSTs and on same-origin fetch POSTs, so a
// browser-driven CSRF cannot hide by omitting it.
import crypto from 'node:crypto';

// Known placeholder/default values must never pass in production, even
// when padded past the length check (e.g. a compose ${VAR:-change-me-…}
// fallback that anyone can read in the repo and forge sessions with).
const PLACEHOLDER_SECRET = /change[-_ ]?me|placeholder|example|your[-_ ]|xxx|dev[-_ ]?secret|default[-_ ]?secret|secret[-_ ]?secret|password|letmein|insecure|do[-_ ]?not[-_ ]?use/i;
export function requireStrongSecret(secret: string | undefined, isProd: boolean): string {
  if (!isProd) return secret || 'dev-secret-change-me';
  if (!secret || secret.length < 32 || PLACEHOLDER_SECRET.test(secret)
    || new Set(secret).size < 8)
    throw new Error('SESSION_SECRET must be set to a strong random value '
      + '(>=32 chars, not a placeholder) in production');
  return secret;
}

// What an error may say to the client. 4xx errors marked with a status
// and deliberate pure-Hebrew user messages pass through; everything else
// (SQL, stack, paths, upstream bodies) becomes a generic 500. The full
// error still goes to the server error log via wrap().
export function publicError(e: any): { status: number; error: string } {
  const status = Number(e?.status || e?.statusCode || 0);
  const msg = String(e?.message || '');
  if (status >= 400 && status < 500 && msg && msg.length <= 300
    && !/[<>{}]|select |insert |update |delete from|stack|at \w+ \(/i.test(msg))
    return { status, error: msg };
  if (/^[\u0590-\u05FF0-9\s.,!?'"()\-–—:;₪%+×/]+$/.test(msg) && msg.length <= 200)
    return { status: 400, error: msg }; // deliberate Hebrew user-facing throw
  return { status: 500, error: 'שגיאת שרת — נסה שוב בעוד רגע' };
}

export function safeEqual(a: string, b: string, timingSafeEqual: (x: Buffer, y: Buffer) => boolean): boolean {
  const ba = Buffer.from(a), bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

// ---------------------------------------------------------------- events
export type SecurityEventType =
  | 'csrf_blocked' | 'cors_blocked' | 'rate_limited' | 'auth_failed'
  | 'admin_forbidden' | 'suspicious_burst' | 'scanner_probe';
export interface SecurityEvent {
  id: string; type: SecurityEventType; severity: 'low' | 'medium' | 'high';
  ip: string; method: string; path: string; origin: string;
  username: string; userId: string; details: string; userAgent: string;
  hits: number; createdAt: number; lastAt: number;
}
const clean = (v: any, max: number) =>
  String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
// Only keep a username that looks like one; a password typed into the
// wrong field must never land in the log.
export const safeUsername = (v: any) => {
  const s = clean(v, 64);
  return /^[A-Za-z0-9_@.\-]{1,64}$/.test(s) ? s : '';
};
export const reqIp = (req: any) =>
  clean(req?.ip || req?.socket?.remoteAddress || 'unknown', 64) || 'unknown';
export const reqPath = (req: any) =>
  clean(String(req?.path || req?.originalUrl || req?.url || '').split('?')[0], 200);

export function eventFromReq(req: any, type: SecurityEventType,
  severity: SecurityEvent['severity'], details = ''): Omit<SecurityEvent, 'id' | 'hits' | 'createdAt' | 'lastAt'> {
  return {
    type, severity, ip: reqIp(req), method: clean(req?.method, 10),
    path: reqPath(req), origin: clean(req?.headers?.origin, 200),
    username: safeUsername(req?.user?.username || req?.body?.username
      || req?.body?.email || req?.body?.identifier),
    userId: clean(req?.user?.id, 64), details: clean(details, 300),
    userAgent: clean(req?.headers?.['user-agent'], 160),
  };
}

// Bounded in-memory ring with aggregation: repeated identical events
// (same type+ip+path+username) inside the window bump `hits` instead of
// flooding memory/DB during an attack. The optional sink persists rows
// (upsert by id) at most once per sinkIntervalMs per aggregated event.
export function createSecurityEventLog(opts: {
  max?: number; aggregateMs?: number; sinkIntervalMs?: number;
  sink?: (ev: SecurityEvent) => void; now?: () => number;
} = {}) {
  const max = opts.max ?? 1000;
  const aggregateMs = opts.aggregateMs ?? 60_000;
  const sinkIntervalMs = opts.sinkIntervalMs ?? 10_000;
  const nowFn = opts.now || Date.now;
  const events: SecurityEvent[] = [];
  const lastSink = new Map<string, number>();
  const keyOf = (e: SecurityEvent) => `${e.type}|${e.ip}|${e.path}|${e.username}`;
  function record(input: ReturnType<typeof eventFromReq>): SecurityEvent {
    const t = nowFn();
    const probe: SecurityEvent = { ...input, id: '', hits: 1, createdAt: t, lastAt: t };
    const existing = events.find(e => keyOf(e) === keyOf(probe) && t - e.lastAt <= aggregateMs);
    if (existing) {
      existing.hits++; existing.lastAt = t;
      if (opts.sink && t - (lastSink.get(existing.id) || 0) >= sinkIntervalMs) {
        lastSink.set(existing.id, t);
        try { opts.sink({ ...existing }); } catch { /* never break a request */ }
      }
      return existing;
    }
    probe.id = crypto.randomUUID();
    events.unshift(probe);
    if (events.length > max) events.length = max;
    if (opts.sink) {
      lastSink.set(probe.id, t);
      try { opts.sink({ ...probe }); } catch { /* never break a request */ }
    }
    return probe;
  }
  return {
    record,
    list(limit = 100, type = '') {
      const n = Math.max(1, Math.min(500, Math.floor(limit) || 100));
      return events.filter(e => !type || e.type === type).slice(0, n);
    },
    summary(nowMs = nowFn()) {
      const day = events.filter(e => e.lastAt > nowMs - 24 * 3600 * 1000);
      const byType: Record<string, number> = {};
      const byIp = new Map<string, number>();
      for (const e of day) {
        byType[e.type] = (byType[e.type] || 0) + e.hits;
        byIp.set(e.ip, (byIp.get(e.ip) || 0) + e.hits);
      }
      return {
        total24h: day.reduce((s, e) => s + e.hits, 0), byType,
        topIps: [...byIp.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
          .map(([ip, hits]) => ({ ip, hits })),
        stored: events.length,
      };
    },
    clear() { events.length = 0; lastSink.clear(); },
  };
}
export type SecurityEventLog = ReturnType<typeof createSecurityEventLog>;

// ---------------------------------------------------------------- origins
// Strict allowlist from ALLOWED_ORIGINS (comma/space separated) plus
// SITE_URL. Wildcards and non-http(s) entries are dropped, never honoured.
export function parseAllowedOrigins(raw?: string, siteUrl?: string): string[] {
  const out = new Set<string>();
  for (const part of `${raw || ''} ${siteUrl || ''}`.split(/[\s,]+/)) {
    if (!part || part === '*' || part.includes('your-domain.example')) continue;
    try {
      const u = new URL(part);
      if (u.protocol === 'http:' || u.protocol === 'https:') out.add(u.origin);
    } catch { /* ignore junk */ }
  }
  return [...out];
}
const isLocalHost = (h: string) =>
  /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(h || '');

// Same-origin = Origin host equals the Host the request arrived on.
// Scheme is not compared: behind the TLS-terminating proxy req.protocol
// can read http while the browser Origin is https, and host equality is
// what separates our site from an attacker's. In dev, any localhost
// origin is allowed (Vite on :5173 proxying /api to :3000).
export function originAllowed(req: any, origin: string,
  allowedOrigins: string[], isProd: boolean): boolean {
  let u: URL;
  try { u = new URL(origin); } catch { return false; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  if (allowedOrigins.includes(u.origin)) return true;
  // headers.host keeps the port; express req.hostname strips it.
  const host = clean(req?.headers?.host || req?.hostname, 200).toLowerCase();
  const originHost = u.host.toLowerCase();
  // Exact host:port, tolerating an explicit default port in Host.
  // (A different port on the same host is a different origin and the
  // session cookie ignores ports, so it must not pass.)
  const defaultPort = u.protocol === 'https:' ? ':443' : ':80';
  if (host && (originHost === host || host === originHost + defaultPort)) return true;
  if (!isProd && isLocalHost(originHost)) return true;
  return false;
}

const CORS_METHODS = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
const CORS_HEADERS = 'Content-Type, X-CSRF-Token, X-Requested-With';

// CORS: only allowlisted (or same/dev-localhost) browser origins get
// Access-Control-*; a disallowed cross-origin /api request is refused
// outright (403) instead of being processed unreadably. No Origin
// header (non-browser client) passes untouched.
export function corsMiddleware(opts: {
  allowedOrigins: string[]; isProd: boolean;
  onEvent?: (req: any, type: SecurityEventType, sev: SecurityEvent['severity'], details: string) => void;
}) {
  return (req: any, res: any, next: any) => {
    const origin = req.headers?.origin;
    if (!origin) return next();
    res.setHeader('Vary', 'Origin');
    if (!originAllowed(req, origin, opts.allowedOrigins, opts.isProd)) {
      if (String(req.path || req.url || '').startsWith('/api/')) {
        opts.onEvent?.(req, 'cors_blocked', 'medium', `origin=${clean(origin, 120)}`);
        return res.status(403).json({ error: 'מקור הבקשה אינו מורשה' });
      }
      return next(); // static assets: simply no CORS grant
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', CORS_METHODS);
      res.setHeader('Access-Control-Allow-Headers', CORS_HEADERS);
      res.setHeader('Access-Control-Max-Age', '600');
      res.setHeader('Vary', 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers');
      return res.status(204).end();
    }
    next();
  };
}

// CSRF: state-changing /api requests carrying a browser origin signal
// (Origin, else Referer, else Sec-Fetch-Site) must prove same/allowed
// origin. Sec-Fetch-Site: cross-site is blocked even without Origin.
export function csrfProtection(opts: {
  allowedOrigins: string[]; isProd: boolean;
  onEvent?: (req: any, type: SecurityEventType, sev: SecurityEvent['severity'], details: string) => void;
}) {
  return (req: any, res: any, next: any) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
    const path = String(req.path || req.url || '');
    if (!path.startsWith('/api/')) return next();
    const block = (details: string) => {
      opts.onEvent?.(req, 'csrf_blocked', 'high', details);
      return res.status(403).json({ error: 'הבקשה נחסמה מטעמי אבטחה (CSRF) — רענן את העמוד ונסה שוב' });
    };
    const fetchSite = clean(req.headers?.['sec-fetch-site'], 30).toLowerCase();
    if (fetchSite === 'cross-site') return block('sec-fetch-site=cross-site');
    const origin = req.headers?.origin;
    if (origin) {
      return originAllowed(req, origin, opts.allowedOrigins, opts.isProd)
        ? next() : block(`origin=${clean(origin, 120)}`);
    }
    const referer = req.headers?.referer || req.headers?.referrer;
    if (referer) {
      let refOrigin = '';
      try { refOrigin = new URL(referer).origin; } catch { /* fall through */ }
      if (refOrigin && !originAllowed(req, refOrigin, opts.allowedOrigins, opts.isProd))
        return block(`referer=${clean(refOrigin, 120)}`);
    }
    next();
  };
}

// ---------------------------------------------------------------- headers
// sha256 of the inline theme script in client/index.html — without it
// script-src 'self' silently blocks that script. security.test.ts
// recomputes the hash from the file so the two cannot drift apart.
export const THEME_SCRIPT_HASH = "'sha256-FE4EMSdZPFOx7FdK9BS6eKIUFkiZ7LSMQM8LQnqs+vo='";
export const CSP = [
  "default-src 'self'",
  // PayPal JS SDK (store checkout) loads from paypal.com and renders its
  // buttons in a paypal.com iframe; everything else stays 'self'.
  `script-src 'self' ${THEME_SCRIPT_HASH} https://www.paypal.com https://www.sandbox.paypal.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://cdn.jsdelivr.net https://play.pokemonshowdown.com https://raw.githubusercontent.com https://www.paypal.com https://www.sandbox.paypal.com",
  "frame-src https://www.paypal.com https://www.sandbox.paypal.com",
  "media-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export function securityHeaders(isProd: boolean) {
  return (req: any, res: any, next: any) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy',
      isProd ? CSP + '; upgrade-insecure-requests' : CSP);
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    if (String(req.path || req.url || '').startsWith('/api/')) {
      // Authenticated game state must never sit in a shared/browser cache.
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    }
    if (isProd) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  };
}

// ---------------------------------------------------------------- rate limit
type Bucket = { count: number; resetAt: number };
export function rateLimit(opts: {
  windowMs: number; max: number; name?: string;
  key?: (req: any) => string;
  onLimit?: (req: any, name: string) => void;
}) {
  const buckets = new Map<string, Bucket>();
  const MAX_BUCKETS = 10_000; // memory bound under IP-spoofed floods
  return (req: any, res: any, next: any) => {
    const now = Date.now();
    const id = opts.key ? opts.key(req) : reqIp(req);
    let b = buckets.get(id);
    if (!b || b.resetAt <= now) {
      if (!b && buckets.size >= MAX_BUCKETS) {
        for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
        if (buckets.size >= MAX_BUCKETS)
          buckets.delete(buckets.keys().next().value); // evict oldest
      }
      b = { count: 0, resetAt: now + opts.windowMs };
      buckets.set(id, b);
    }
    b.count++;
    res.setHeader('RateLimit-Limit', String(opts.max));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, opts.max - b.count)));
    res.setHeader('RateLimit-Reset', String(Math.ceil((b.resetAt - now) / 1000)));
    if (b.count > opts.max) {
      res.setHeader('Retry-After', String(Math.ceil((b.resetAt - now) / 1000)));
      opts.onLimit?.(req, opts.name || 'rate');
      return res.status(429).json({ error: 'יותר מדי בקשות, נסה שוב בעוד רגע' });
    }
    next();
  };
}

// Sensitive-endpoint classification. Runs globally (after JSON parsing)
// so login/register/password-reset/2FA/chat writes are limited even if
// a route forgets its own limiter — including reset/2FA routes that do
// not exist yet. Keys combine IP and account identifier so neither
// credential stuffing (many accounts, one IP) nor targeted guessing
// (one account, many IPs — account bucket is IP-independent) slips by.
export interface SensitiveRule {
  name: string; windowMs: number; maxIp: number; maxAccount: number;
}
export function classifySensitivePath(path: string, method: string): SensitiveRule | null {
  const p = path.toLowerCase();
  if (method !== 'POST' && method !== 'PUT' && method !== 'PATCH' && method !== 'DELETE')
    return null;
  // Mail-sending endpoints (reset/verification resend): tight hourly cap
  // so the game cannot be used to bomb an inbox.
  if (/^\/api\/auth\/(forgot|resend|recover)/.test(p)
    || /^\/api\/auth\/email\/resend/.test(p)
    || /^\/api\/(forgot)-password/.test(p))
    return { name: 'email-send', windowMs: 3600_000, maxIp: 20, maxAccount: 5 };
  // Token submission (reset/verify) and 2FA codes: guessing budget.
  if (/^\/api\/auth\/(reset|verify|2fa|totp|otp|mfa)/.test(p) || /\/2fa(\/|$)/.test(p))
    return { name: 'token-verify', windowMs: 15 * 60_000, maxIp: 30, maxAccount: 10 };
  if (/^\/api\/auth\/email(\/|$)/.test(p))
    return { name: 'account-sensitive', windowMs: 15 * 60_000, maxIp: 20, maxAccount: 10 };
  if (/^\/api\/auth\/(login|register)/.test(p))
    return { name: 'auth', windowMs: 15 * 60_000, maxIp: 40, maxAccount: 15 };
  if (/^\/api\/settings\/(password|delete-account)/.test(p))
    return { name: 'account-sensitive', windowMs: 15 * 60_000, maxIp: 20, maxAccount: 10 };
  if (/^\/api\/(chat|messages)(\/|$)/.test(p) || /^\/api\/guilds\/[^/]+\/messages$/.test(p))
    return { name: 'chat-write', windowMs: 60_000, maxIp: 240, maxAccount: 60 };
  if (/^\/api\/forum(\/|$)/.test(p))
    return { name: 'forum-write', windowMs: 60_000, maxIp: 120, maxAccount: 20 };
  return null;
}

// Per-account key without storing the session token: hash of the cookie
// (authenticated writes) or the submitted identifier (auth endpoints).
function accountKey(req: any): string {
  const id = safeUsername(req?.body?.username || req?.body?.email
    || req?.body?.identifier).toLowerCase();
  if (id) return 'acct:' + id;
  const m = /(?:^|;\s*)session=([^;]+)/.exec(String(req?.headers?.cookie || ''));
  if (m) return 'sess:' + crypto.createHash('sha256').update(m[1]).digest('hex').slice(0, 24);
  return '';
}

export function sensitiveRateLimit(opts: {
  onEvent?: (req: any, type: SecurityEventType, sev: SecurityEvent['severity'], details: string) => void;
} = {}) {
  const limiters = new Map<string, { ip: any; acct: any }>();
  const get = (rule: SensitiveRule) => {
    let l = limiters.get(rule.name);
    if (!l) {
      const onLimit = (req: any, name: string) =>
        opts.onEvent?.(req, 'rate_limited', 'medium', `limiter=${name}`);
      l = {
        ip: rateLimit({ windowMs: rule.windowMs, max: rule.maxIp,
          name: rule.name + ':ip', onLimit }),
        acct: rateLimit({ windowMs: rule.windowMs, max: rule.maxAccount,
          name: rule.name + ':account', key: accountKey, onLimit }),
      };
      limiters.set(rule.name, l);
    }
    return l;
  };
  return (req: any, res: any, next: any) => {
    const rule = classifySensitivePath(reqPath(req), req.method || '');
    if (!rule) return next();
    const l = get(rule);
    l.ip(req, res, () => {
      if (!accountKey(req)) return next();
      l.acct(req, res, next);
    });
  };
}

// ------------------------------------------------------- suspicious access
const SCANNER_PATH = /(^|\/)(\.env|\.git|wp-admin|wp-login|phpmyadmin|adminer|\.aws|config\.php|xmlrpc\.php|vendor\/phpunit|\.sql$|backup\.(zip|sql|tar))/i;
// Watches responses: auth failures, admin 401/403, scanner probes, and
// bursts of 401/403/404/429 from one IP. Logging only — blocking stays
// with the limiters above, so legitimate play is never cut off here.
export function suspiciousAccessMonitor(opts: {
  onEvent: (req: any, type: SecurityEventType, sev: SecurityEvent['severity'], details: string) => void;
  burstThreshold?: number; burstWindowMs?: number; now?: () => number;
}) {
  const threshold = opts.burstThreshold ?? 30;
  const windowMs = opts.burstWindowMs ?? 5 * 60_000;
  const nowFn = opts.now || Date.now;
  const hits = new Map<string, { times: number[]; alertedAt: number }>();
  return (req: any, res: any, next: any) => {
    const path = reqPath(req);
    if (SCANNER_PATH.test(path) || /(\.\.|%2e%2e|%252e)/i.test(String(req.originalUrl || '')))
      opts.onEvent(req, 'scanner_probe', 'medium', `path=${path}`);
    if (typeof res.on === 'function') {
      res.on('finish', () => {
        const status = Number(res.statusCode || 0);
        if (path.startsWith('/api/auth/') && (status === 401 || status === 403))
          opts.onEvent(req, 'auth_failed', 'low', `status=${status}`);
        if (path.startsWith('/api/admin/') && (status === 401 || status === 403))
          opts.onEvent(req, 'admin_forbidden', 'medium', `status=${status}`);
        if (![401, 403, 404, 429].includes(status) || !path.startsWith('/api/')) return;
        const ip = reqIp(req), t = nowFn();
        let h = hits.get(ip);
        if (!h) { h = { times: [], alertedAt: 0 }; hits.set(ip, h); }
        h.times = h.times.filter(x => x > t - windowMs);
        h.times.push(t);
        if (hits.size > 10_000) hits.clear();
        if (h.times.length >= threshold && t - h.alertedAt > windowMs) {
          h.alertedAt = t;
          opts.onEvent(req, 'suspicious_burst', 'high',
            `${h.times.length} denied/not-found responses in ${Math.round(windowMs / 60000)}m`);
        }
      });
    }
    next();
  };
}
