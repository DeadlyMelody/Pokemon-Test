import { test } from 'node:test';
import assert from 'node:assert';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireStrongSecret, rateLimit, securityHeaders, safeEqual, CSP,
  parseAllowedOrigins, originAllowed, corsMiddleware, csrfProtection,
  classifySensitivePath, sensitiveRateLimit, suspiciousAccessMonitor,
  createSecurityEventLog, eventFromReq, safeUsername, publicError } from './security.js';
import { spriteRateOk, isImageBytes } from './sprite-proxy.js';

function runMw(mw: any, req: any) {
  const headers: any = {};
  let status = 0, nexts = 0, ended = false;
  const res: any = { statusCode: 200,
    setHeader(k: string, v: string) { headers[k] = v; },
    getHeader(k: string) { return headers[k]; },
    status(c: number) { status = c; this.statusCode = c; return this; },
    json() { return this; }, end() { ended = true; return this; } };
  mw({ method: 'GET', path: '/api/bootstrap', ip: '1.2.3.4', headers: {}, ...req },
    res, () => nexts++);
  return { headers, status, nexts, ended, res };
}
const HOST = { host: 'game.example.com' };

test('prod secret required strong', () => {
  assert.throws(() => requireStrongSecret(undefined, true));
  assert.throws(() => requireStrongSecret('short', true));
  assert.throws(() => requireStrongSecret('dev-secret-change-me', true));
  assert.equal(requireStrongSecret('kX9$mQ2!vR7#zL4&pW8@nB5%tY3^hJ6*'.repeat(2), true).length, 64);
  // Known placeholders padded past the length check must still fail.
  assert.throws(() => requireStrongSecret('change-me-please-this-is-long-enough-1234', true));
  assert.throws(() => requireStrongSecret('your-session-secret-here-0123456789abcd', true));
  assert.throws(() => requireStrongSecret('a'.repeat(64), true)); // no entropy
  assert.ok(requireStrongSecret('9f2c' + 'a1b2c3d4e5f6'.repeat(5), true));
  assert.ok(requireStrongSecret(undefined, false));
});
test('safeEqual length mismatch no throw', () => {
  assert.equal(safeEqual('a', 'abcd', crypto.timingSafeEqual), false);
  assert.equal(safeEqual('abcd', 'abcd', crypto.timingSafeEqual), true);
});

test('allowed origins: strict parsing, no wildcards', () => {
  assert.deepEqual(parseAllowedOrigins('https://a.example, https://b.example/path * ftp://x junk'),
    ['https://a.example', 'https://b.example']);
  assert.deepEqual(parseAllowedOrigins('', 'https://your-domain.example'), []);
  assert.deepEqual(parseAllowedOrigins(undefined, 'https://site.example'), ['https://site.example']);
});
test('originAllowed: same host yes, other port/subdomain no, dev localhost only in dev', () => {
  const req = { headers: HOST };
  assert.ok(originAllowed(req, 'https://game.example.com', [], true));
  assert.ok(originAllowed({ headers: { host: 'game.example.com:443' } },
    'https://game.example.com', [], true));
  assert.ok(!originAllowed(req, 'https://game.example.com:8443', [], true));
  assert.ok(!originAllowed(req, 'https://evil.game.example.com', [], true));
  assert.ok(!originAllowed(req, 'https://evil.example', [], true));
  assert.ok(originAllowed(req, 'https://evil.example', ['https://evil.example'], true));
  assert.ok(originAllowed(req, 'http://localhost:5173', [], false));
  assert.ok(!originAllowed(req, 'http://localhost:5173', [], true));
  assert.ok(!originAllowed(req, 'null', [], false));
  assert.ok(!originAllowed(req, 'javascript:alert(1)', [], false));
});

test('CORS: disallowed cross-origin API refused, allowlisted gets exact grant + preflight', () => {
  const events: any[] = [];
  const cors = corsMiddleware({ allowedOrigins: ['https://partner.example'],
    isProd: true, onEvent: (r: any, t: any) => events.push(t) });
  let r = runMw(cors, { headers: { ...HOST, origin: 'https://evil.example' } });
  assert.equal(r.status, 403); assert.equal(r.nexts, 0);
  assert.equal(r.headers['Access-Control-Allow-Origin'], undefined);
  assert.deepEqual(events, ['cors_blocked']);
  r = runMw(cors, { method: 'OPTIONS', headers: { ...HOST, origin: 'https://evil.example' } });
  assert.equal(r.status, 403);
  r = runMw(cors, { headers: { ...HOST, origin: 'https://partner.example' } });
  assert.equal(r.nexts, 1);
  assert.equal(r.headers['Access-Control-Allow-Origin'], 'https://partner.example');
  assert.equal(r.headers['Access-Control-Allow-Credentials'], 'true');
  r = runMw(cors, { method: 'OPTIONS', headers: { ...HOST, origin: 'https://partner.example' } });
  assert.equal(r.status, 204); assert.ok(r.ended);
  assert.ok(r.headers['Access-Control-Allow-Methods'].includes('DELETE'));
  // Non-browser client (no Origin) and same-origin pass.
  assert.equal(runMw(cors, { headers: HOST }).nexts, 1);
  assert.equal(runMw(cors, { headers: { ...HOST, origin: 'https://game.example.com' } }).nexts, 1);
  // Disallowed origin on static assets: no grant, no block.
  r = runMw(cors, { path: '/assets/x.png', headers: { ...HOST, origin: 'https://evil.example' } });
  assert.equal(r.nexts, 1);
  assert.equal(r.headers['Access-Control-Allow-Origin'], undefined);
});

test('CSRF: cross-origin mutation blocked; same-origin, GET, no-origin clients pass', () => {
  const events: any[] = [];
  const csrf = csrfProtection({ allowedOrigins: [], isProd: true,
    onEvent: (r: any, t: any) => events.push(t) });
  const post = (headers: any) => runMw(csrf,
    { method: 'POST', path: '/api/shop/buy', headers });
  assert.equal(post({ ...HOST, origin: 'https://evil.example' }).status, 403);
  assert.equal(post({ ...HOST, origin: 'https://sub.game.example.com' }).status, 403);
  assert.equal(post({ ...HOST, referer: 'https://evil.example/page' }).status, 403);
  assert.equal(post({ ...HOST, 'sec-fetch-site': 'cross-site' }).status, 403);
  assert.equal(post({ ...HOST, origin: 'https://game.example.com' }).nexts, 1);
  assert.equal(post({ ...HOST, referer: 'https://game.example.com/shop' }).nexts, 1);
  assert.equal(post({ ...HOST, 'sec-fetch-site': 'same-origin' }).nexts, 1);
  assert.equal(post(HOST).nexts, 1); // curl / API client, no browser signal
  // Safe methods and non-API paths are not CSRF-checked.
  assert.equal(runMw(csrf, { method: 'GET', path: '/api/bootstrap',
    headers: { ...HOST, origin: 'https://evil.example' } }).nexts, 1);
  assert.deepEqual(events, ['csrf_blocked', 'csrf_blocked', 'csrf_blocked', 'csrf_blocked']);
});

test('headers set; CSP hash matches inline theme script in index.html', () => {
  const { headers } = runMw(securityHeaders(true), { path: '/api/bootstrap' });
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(headers['X-Frame-Options'], 'DENY');
  assert.ok(headers['Strict-Transport-Security'].includes('max-age'));
  assert.ok(headers['Content-Security-Policy'].includes('upgrade-insecure-requests'));
  assert.equal(headers['Cache-Control'], 'no-store');
  assert.ok(CSP.includes("img-src 'self' data: blob: https:"));
  assert.ok(CSP.includes("frame-ancestors 'none'"));
  assert.ok(!CSP.includes("'unsafe-eval'"));
  const html = fs.readFileSync(path.resolve(
    path.dirname(fileURLToPath(import.meta.url)), '../../client/index.html'), 'utf8');
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  assert.ok(inline.length >= 1);
  for (const src of inline) {
    const hash = crypto.createHash('sha256').update(src).digest('base64');
    assert.ok(CSP.includes(`'sha256-${hash}'`), 'CSP must allow the inline theme script');
  }
});

test('rate limit blocks over max with 429 + headers + event', () => {
  const events: any[] = [];
  const mw = rateLimit({ windowMs: 60000, max: 2, name: 'x',
    onLimit: (r: any, n: string) => events.push(n) });
  const req = { ip: '1.2.3.4', headers: {} };
  assert.equal(runMw(mw, req).nexts, 1);
  const second = runMw(mw, req);
  assert.equal(second.headers['RateLimit-Remaining'], '0');
  const third = runMw(mw, req);
  assert.equal(third.status, 429); assert.equal(third.nexts, 0);
  assert.ok(Number(third.headers['Retry-After']) > 0);
  assert.deepEqual(events, ['x']);
  // A different IP has its own bucket.
  assert.equal(runMw(mw, { ip: '5.6.7.8', headers: {} }).nexts, 1);
});

test('sensitive classification covers login/register/reset/2FA/chat, not gameplay', () => {
  assert.equal(classifySensitivePath('/api/auth/login', 'POST')?.name, 'auth');
  assert.equal(classifySensitivePath('/api/auth/register', 'POST')?.name, 'auth');
  assert.equal(classifySensitivePath('/api/auth/reset-password', 'POST')?.name, 'token-verify');
  assert.equal(classifySensitivePath('/api/auth/forgot-password', 'POST')?.name, 'email-send');
  assert.equal(classifySensitivePath('/api/auth/resend-verification', 'POST')?.name, 'email-send');
  assert.equal(classifySensitivePath('/api/auth/verify-email', 'POST')?.name, 'token-verify');
  assert.equal(classifySensitivePath('/api/auth/email', 'POST')?.name, 'account-sensitive');
  assert.equal(classifySensitivePath('/api/auth/2fa/enable', 'POST')?.name, 'token-verify');
  assert.equal(classifySensitivePath('/api/settings/password', 'POST')?.name, 'account-sensitive');
  assert.equal(classifySensitivePath('/api/chat', 'POST')?.name, 'chat-write');
  assert.equal(classifySensitivePath('/api/chat/9', 'DELETE')?.name, 'chat-write');
  assert.equal(classifySensitivePath('/api/forum/3/posts', 'POST')?.name, 'forum-write');
  assert.equal(classifySensitivePath('/api/battle/action', 'POST'), null);
  assert.equal(classifySensitivePath('/api/chat', 'GET'), null);
});

test('sensitive limiter: account bucket blocks targeted guessing across IPs', () => {
  const events: any[] = [];
  const mw = sensitiveRateLimit({ onEvent: (r: any, t: any, s: any, d: string) => events.push(d) });
  // 15 attempts for one account from rotating IPs pass, the 16th is 429.
  for (let i = 0; i < 15; i++)
    assert.equal(runMw(mw, { method: 'POST', path: '/api/auth/login',
      ip: `10.0.0.${i}`, body: { username: 'Victim' } }).nexts, 1, `attempt ${i}`);
  const blocked = runMw(mw, { method: 'POST', path: '/api/auth/login',
    ip: '10.0.9.9', body: { username: 'victim' } });
  assert.equal(blocked.status, 429);
  assert.ok(events.some(d => d.includes('auth:account')));
  // Another account from a fresh IP is unaffected.
  assert.equal(runMw(mw, { method: 'POST', path: '/api/auth/login',
    ip: '10.0.9.10', body: { username: 'someone-else' } }).nexts, 1);
});

test('sensitive limiter: reset is tight (5/account/hour), chat writes per session', () => {
  const mw = sensitiveRateLimit({});
  for (let i = 0; i < 5; i++)
    assert.equal(runMw(mw, { method: 'POST', path: '/api/auth/forgot-password',
      ip: `11.0.0.${i}`, body: { email: 'a@b.example' } }).nexts, 1);
  assert.equal(runMw(mw, { method: 'POST', path: '/api/auth/forgot-password',
    ip: '11.0.9.9', body: { email: 'a@b.example' } }).status, 429);
  const chat = sensitiveRateLimit({});
  const cookie = { cookie: 'session=abc.def' };
  for (let i = 0; i < 60; i++)
    assert.equal(runMw(chat, { method: 'POST', path: '/api/chat',
      ip: '12.0.0.1', headers: cookie }).nexts, 1, `chat ${i}`);
  assert.equal(runMw(chat, { method: 'POST', path: '/api/chat',
    ip: '12.0.0.1', headers: cookie }).status, 429);
  // Gameplay endpoints are not touched by the sensitive limiter.
  for (let i = 0; i < 100; i++)
    assert.equal(runMw(chat, { method: 'POST', path: '/api/battle/action',
      ip: '12.0.0.1', headers: cookie }).nexts, 1);
});

test('event log: aggregation, bounds, summary, no password-shaped usernames', () => {
  let t = 1_000_000;
  const sunk: any[] = [];
  const log = createSecurityEventLog({ max: 3, now: () => t, sink: e => sunk.push(e) });
  const req = { ip: '1.2.3.4', method: 'POST', path: '/api/auth/login?token=secret',
    headers: { origin: 'https://evil.example', 'user-agent': 'bot' },
    body: { username: 'victim', password: 'hunter2' } };
  log.record(eventFromReq(req, 'auth_failed', 'low', 'status=401'));
  t += 1000;
  const again = log.record(eventFromReq(req, 'auth_failed', 'low', 'status=401'));
  assert.equal(again.hits, 2);
  assert.equal(log.list(10).length, 1);
  assert.equal(again.path, '/api/auth/login'); // query (tokens) stripped
  assert.equal(safeUsername('p@ss w0rd! with spaces'), '');
  assert.equal(log.summary(t).total24h, 2);
  assert.deepEqual(log.summary(t).topIps, [{ ip: '1.2.3.4', hits: 2 }]);
  for (let i = 0; i < 5; i++)
    log.record(eventFromReq({ ...req, ip: `9.9.9.${i}` }, 'scanner_probe', 'medium'));
  assert.equal(log.list(10).length, 3); // bounded ring
  assert.ok(sunk.length >= 1);
});

test('monitor: auth failure, admin 403, scanner probe, burst alert once', () => {
  const events: any[] = [];
  const mw = suspiciousAccessMonitor({ burstThreshold: 3,
    onEvent: (r: any, t: any) => events.push(t) });
  // Drive finish handlers manually: capture res.on from a custom run.
  const drive = (req: any, status: number) => {
    let onFinish: any = null;
    const res: any = { statusCode: status, setHeader() {},
      on(ev: string, fn: any) { if (ev === 'finish') onFinish = fn; } };
    mw({ ip: '1.2.3.4', headers: {}, ...req }, res, () => {});
    onFinish?.();
  };
  drive({ method: 'POST', path: '/api/auth/login', body: { username: 'x' } }, 401);
  drive({ method: 'GET', path: '/api/admin/users' }, 403);
  drive({ method: 'GET', path: '/.env' }, 200);
  drive({ method: 'GET', path: '/api/nope' }, 404);
  drive({ method: 'GET', path: '/api/nope2' }, 404);
  drive({ method: 'GET', path: '/api/bootstrap' }, 200); // normal play: silent
  assert.ok(events.includes('auth_failed'));
  assert.ok(events.includes('admin_forbidden'));
  assert.ok(events.includes('scanner_probe'));
  assert.equal(events.filter(e => e === 'suspicious_burst').length, 1);
});

test('publicError: generic 500, deliberate Hebrew/4xx pass, SQL never leaks', () => {
  assert.deepEqual(publicError(new Error('SELECT * FROM users WHERE id=$1 failed')),
    { status: 500, error: 'שגיאת שרת — נסה שוב בעוד רגע' });
  assert.equal(publicError(new Error('/app/dist-server/index.js:123 ENOENT')).status, 500);
  assert.deepEqual(publicError(new Error('אין מספיק זהב')),
    { status: 400, error: 'אין מספיק זהב' });
  assert.deepEqual(publicError(Object.assign(new Error('אין מספיק כרטיסי זימון'), { status: 400 })),
    { status: 400, error: 'אין מספיק כרטיסי זימון' });
  assert.equal(publicError(Object.assign(new Error('bad <script>'), { status: 400 })).status, 500);
  assert.equal(publicError(null).status, 500);
});

test('sprite proxy caps: per-IP rate and image magic bytes', () => {
  const t = Date.now();
  let ok = 0;
  for (let i = 0; i < 1300; i++) if (spriteRateOk('203.0.113.7', t)) ok++;
  assert.equal(ok, 1200);
  assert.ok(spriteRateOk('203.0.113.8', t));
  assert.ok(isImageBytes(Buffer.concat([Buffer.from([0x89]), Buffer.from('PNG....x')]), 'x.png'));
  assert.ok(!isImageBytes(Buffer.from('<html>nope</html>'), 'x.png'));
  assert.ok(isImageBytes(Buffer.from('GIF89a....'), 'x.gif'));
  assert.ok(!isImageBytes(Buffer.from('GIF89a....'), 'x.png'));
});
