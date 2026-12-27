import { test } from 'node:test';
import assert from 'node:assert';
import crypto from 'node:crypto';
import { requireStrongSecret, rateLimit, securityHeaders, safeEqual, CSP } from './security.js';

test('prod secret required strong', () => {
  assert.throws(() => requireStrongSecret(undefined, true));
  assert.throws(() => requireStrongSecret('short', true));
  assert.throws(() => requireStrongSecret('dev-secret-change-me', true));
  assert.equal(requireStrongSecret('x'.repeat(64), true).length, 64);
  assert.ok(requireStrongSecret(undefined, false));
});
test('rate limit blocks over max with 429', () => {
  const mw = rateLimit({ windowMs: 60000, max: 2 });
  let status = 0, nexts = 0;
  const res: any = { setHeader() {}, status(c: number) { status = c; return this; }, json() { return this; } };
  const req: any = { ip: '1.2.3.4' };
  mw(req, res, () => nexts++); mw(req, res, () => nexts++); mw(req, res, () => nexts++);
  assert.equal(nexts, 2); assert.equal(status, 429);
});
test('headers set, CSP allows data/https images', () => {
  const h: any = {}; const res: any = { setHeader(k: string, v: string) { h[k] = v; } };
  securityHeaders(true)({}, res, () => {});
  assert.equal(h['X-Content-Type-Options'], 'nosniff');
  assert.ok(h['Strict-Transport-Security'].includes('max-age'));
  assert.ok(CSP.includes("img-src 'self' data: blob: https:"));
  assert.ok(CSP.includes("frame-ancestors 'none'"));
});
test('safeEqual length mismatch no throw', () => {
  assert.equal(safeEqual('a', 'abcd', crypto.timingSafeEqual), false);
  assert.equal(safeEqual('abcd', 'abcd', crypto.timingSafeEqual), true);
});
