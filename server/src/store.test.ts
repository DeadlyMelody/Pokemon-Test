import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STORE_PACKAGES, sanitizeStorePackages, savingsPct,
  grantLines, verifyCapture, canGrant, validateCheckoutInput,
  scalePackage, discountPct, MAX_QTY } from './store.js';
import { paypalConfig, PayPalClient, resolvePayPalConfig,
  publicPayPalStatus, sanitizePayPalInput, configFromInput } from './paypal.js';
import { encryptSecret, decryptSecret } from './auth-security.js';
import { canRole } from './roles.js';

test('default catalog: every category present, prices positive', () => {
  const cats = new Set(DEFAULT_STORE_PACKAGES.map(x => x.category));
  assert.deepEqual([...cats].sort(), ['combo', 'gold', 'premium', 'silver', 'tickets']);
  for (const pkg of DEFAULT_STORE_PACKAGES) {
    assert.ok(pkg.priceIls > 0, pkg.id);
    assert.ok(pkg.gold || pkg.silver || pkg.premiumDays || pkg.tickets.length, pkg.id);
  }
});

test('sanitize: junk dropped, ids deduped, empty packages dropped', () => {
  const out = sanitizeStorePackages([
    { id: 'OK-1', category: 'gold', title: 'x', priceIls: 10, gold: 5 },
    { id: 'ok-1', category: 'gold', title: 'dup', priceIls: 10, gold: 5 },
    { id: 'bad-cat', category: 'nope', title: 'x', priceIls: 10, gold: 5 },
    { id: 'free', category: 'gold', title: 'x', priceIls: 0, gold: 5 },
    { id: 'empty', category: 'gold', title: 'x', priceIls: 10 },
    'junk', null,
  ]);
  assert.equal(out.length, 1);
  assert.equal(out[0].id, 'ok-1');
  assert.deepEqual(sanitizeStorePackages(null).length, DEFAULT_STORE_PACKAGES.length);
});

test('savings: bigger gold pack saves vs base unit price', () => {
  const all = sanitizeStorePackages(null);
  const base = all.find(x => x.id === 'gold-100')!;
  const big = all.find(x => x.id === 'gold-1200')!;
  assert.equal(savingsPct(base, all), 0);
  assert.ok(savingsPct(big, all) >= 20, String(savingsPct(big, all)));
  const combo = all.find(x => x.id === 'combo-mega')!;
  assert.ok(savingsPct(combo, all) > 0);
});

test('grant lines describe everything granted', () => {
  const combo = DEFAULT_STORE_PACKAGES.find(x => x.id === 'combo-mega')!;
  const lines = grantLines(combo, id => `זימון ${id}`);
  assert.equal(lines.length, 4);
  assert.ok(lines.some(l => l.includes('פרימיום')));
  assert.ok(lines.some(l => l.includes('זהב')));
});

const captureOk = (value = '24.90', currency = 'ILS', ref = 'order-1') => ({
  status: 'COMPLETED',
  purchase_units: [{ custom_id: ref,
    payments: { captures: [{ id: 'CAP1', status: 'COMPLETED',
      amount: { value, currency_code: currency } }] } }],
});

test('verifyCapture: exact amount+currency+reference passes', () => {
  const r = verifyCapture(captureOk(), { amountIls: 24.9, currency: 'ILS', orderId: 'order-1' });
  assert.equal(r.ok, true); assert.equal(r.captureId, 'CAP1');
});
test('verifyCapture: amount mismatch never grants', () => {
  const r = verifyCapture(captureOk('0.01'), { amountIls: 24.9, currency: 'ILS', orderId: 'order-1' });
  assert.equal(r.ok, false); assert.equal(r.reason, 'amount');
});
test('verifyCapture: currency and reference mismatch never grant', () => {
  assert.equal(verifyCapture(captureOk('24.90', 'USD'),
    { amountIls: 24.9, currency: 'ILS', orderId: 'order-1' }).reason, 'currency');
  assert.equal(verifyCapture(captureOk('24.90', 'ILS', 'other-order'),
    { amountIls: 24.9, currency: 'ILS', orderId: 'order-1' }).reason, 'reference');
  assert.equal(verifyCapture({ status: 'APPROVED', purchase_units: [] },
    { amountIls: 24.9, currency: 'ILS', orderId: 'order-1' }).ok, false);
});

test('idempotency gate: only created/approved may grant', () => {
  assert.equal(canGrant('created'), true);
  assert.equal(canGrant('approved'), true);
  assert.equal(canGrant('granted'), false);
  assert.equal(canGrant('failed'), false);
  assert.equal(canGrant('cancelled'), false);
});

test('package editing is admin-only (critical), not manager/moderator', () => {
  assert.equal(canRole('admin', 'critical'), true);
  assert.equal(canRole('manager', 'critical'), false);
  assert.equal(canRole('moderator', 'critical'), false);
  assert.equal(canRole('player', 'critical'), false);
});

test('paypal config: unconfigured without env credentials', () => {
  assert.equal(paypalConfig({}).configured, false);
  assert.equal(paypalConfig({ PAYPAL_CLIENT_ID: 'x' }).configured, false);
  const sb = paypalConfig({ PAYPAL_CLIENT_ID: 'x', PAYPAL_CLIENT_SECRET: 'y' });
  assert.equal(sb.configured, true); assert.equal(sb.env, 'sandbox');
  assert.match(sb.base, /sandbox/);
  const live = paypalConfig({ PAYPAL_CLIENT_ID: 'x', PAYPAL_CLIENT_SECRET: 'y', PAYPAL_ENV: 'live' });
  assert.equal(live.base, 'https://api-m.paypal.com');
});

test('paypal client: order amount from server, capture verified end to end', async () => {
  const calls: any[] = [];
  const fakeFetch = async (url: string, init: any) => {
    calls.push({ url, init });
    const reply = (data: any) => ({ ok: true, status: 200, json: async () => data });
    if (url.endsWith('/v1/oauth2/token'))
      return reply({ access_token: 'tok', expires_in: 3600 });
    if (url.endsWith('/v2/checkout/orders'))
      return reply({ id: 'PP-ORDER-1', status: 'CREATED' });
    if (url.includes('/capture')) return reply(captureOk());
    throw new Error('unexpected ' + url);
  };
  const client = new PayPalClient(
    paypalConfig({ PAYPAL_CLIENT_ID: 'cid', PAYPAL_CLIENT_SECRET: 'sec' }), fakeFetch);
  const created = await client.createOrder(
    { orderId: 'order-1', amountIls: 24.9, title: 'פרימיום — 30 יום' });
  assert.equal(created.paypalOrderId, 'PP-ORDER-1');
  const sentBody = JSON.parse(calls.find(c => c.url.endsWith('/v2/checkout/orders')).init.body);
  assert.equal(sentBody.purchase_units[0].amount.value, '24.90');
  assert.equal(sentBody.purchase_units[0].amount.currency_code, 'ILS');
  assert.equal(sentBody.purchase_units[0].custom_id, 'order-1');
  const capture = await client.captureOrder('PP-ORDER-1', 'order-1');
  assert.equal(verifyCapture(capture,
    { amountIls: 24.9, currency: 'ILS', orderId: 'order-1' }).ok, true);
  // Idempotency keys ride along on both calls.
  assert.ok(calls.some(c => c.init.headers?.['PayPal-Request-Id'] === 'create-order-1'));
  assert.ok(calls.some(c => c.init.headers?.['PayPal-Request-Id'] === 'capture-order-1'));
});

test('paypal admin connect: secret encrypted at rest, never in status', () => {
  const key = 'test-server-secret-material';
  const enc = encryptSecret('super-secret-value-123', key);
  assert.ok(!enc.includes('super-secret-value-123'));
  assert.equal(decryptSecret(enc, key), 'super-secret-value-123');
  // Random IV: same secret encrypts differently each save.
  assert.notEqual(encryptSecret('super-secret-value-123', key), enc);
  const resolved = resolvePayPalConfig({}, {
    clientId: 'AbCd1234EfGh5678', secretEnc: enc, env: 'sandbox',
  }, e => decryptSecret(e, key));
  assert.equal(resolved.source, 'db');
  assert.equal(resolved.cfg.configured, true);
  assert.equal(resolved.cfg.env, 'sandbox');
  const status = publicPayPalStatus(resolved);
  assert.equal(status.clientIdMasked, 'AbCd••••5678');
  assert.ok(!JSON.stringify(status).includes('super-secret'));
  assert.ok(!JSON.stringify(status).includes('AbCd1234EfGh5678'));
});

test('paypal resolve: env wins over DB, live switch, bad blob disconnected', () => {
  const key = 'k2';
  const stored = { clientId: 'DbClientId123456',
    secretEnc: encryptSecret('db-secret-123456', key), env: 'live' as const };
  const dec = (e: string) => decryptSecret(e, key);
  const dbOnly = resolvePayPalConfig({}, stored, dec);
  assert.equal(dbOnly.cfg.env, 'live');
  assert.equal(dbOnly.cfg.base, 'https://api-m.paypal.com');
  const envWins = resolvePayPalConfig(
    { PAYPAL_CLIENT_ID: 'env-id', PAYPAL_CLIENT_SECRET: 'env-secret' },
    stored, dec);
  assert.equal(envWins.source, 'env');
  assert.equal(envWins.cfg.clientId, 'env-id');
  const broken = resolvePayPalConfig({}, { ...stored, secretEnc: 'v1.bad.bad.bad' }, dec);
  assert.equal(broken.source, 'none');
  assert.equal(broken.cfg.configured, false);
});

test('paypal input sanitize: junk rejected, env normalized', () => {
  assert.equal(sanitizePayPalInput({ clientId: 'short', secret: 'x' }), null);
  assert.equal(sanitizePayPalInput(
    { clientId: 'has space in it ok', secret: 'long-enough-secret' }), null);
  const ok = sanitizePayPalInput({ clientId: 'ClientId1234567890',
    secret: 'Secret1234567890', env: 'LIVE' });
  assert.equal(ok?.env, 'live');
  assert.equal(sanitizePayPalInput({ clientId: 'ClientId1234567890',
    secret: 'Secret1234567890', env: 'whatever' })?.env, 'sandbox');
});

test('paypal test connection: fake success and 401 failure', async () => {
  const cfg = configFromInput({ clientId: 'ClientId1234567890',
    secret: 'Secret1234567890', env: 'sandbox' });
  const okFetch = async () => ({ ok: true, status: 200,
    json: async () => ({ access_token: 'tok', expires_in: 3600 }) });
  assert.deepEqual(await new PayPalClient(cfg, okFetch as any).testConnection(),
    { ok: true, status: 200 });
  const badFetch = async () => ({ ok: false, status: 401,
    json: async () => ({ error: 'invalid_client' }) });
  assert.deepEqual(await new PayPalClient(cfg, badFetch as any).testConnection(),
    { ok: false, status: 401 });
});

test('paypal connect endpoints are critical-only (manager/moderator/player denied)', () => {
  assert.equal(canRole('admin', 'critical'), true);
  assert.equal(canRole('manager', 'critical'), false);
  assert.equal(canRole('moderator', 'critical'), false);
  assert.equal(canRole('player', 'critical'), false);
});

test('checkout input: qty bounds, terms mandatory, gift name trimmed', () => {
  assert.equal(validateCheckoutInput({ termsAccepted: true }).ok, true);
  assert.equal(validateCheckoutInput({ qty: 3, termsAccepted: true }).ok, true);
  assert.equal(validateCheckoutInput({ qty: MAX_QTY, termsAccepted: true }).ok, true);
  assert.equal(validateCheckoutInput({ qty: 0, termsAccepted: true }).ok, false);
  assert.equal(validateCheckoutInput({ qty: MAX_QTY + 1, termsAccepted: true }).ok, false);
  assert.equal(validateCheckoutInput({ qty: 1.5, termsAccepted: true }).ok, false);
  assert.equal(validateCheckoutInput({ qty: 'x', termsAccepted: true }).ok, false);
  // No terms = no order, whatever else is valid.
  assert.equal(validateCheckoutInput({ qty: 1 }).ok, false);
  assert.equal(validateCheckoutInput({ qty: 1, termsAccepted: 'yes' }).ok, false);
  const gift = validateCheckoutInput(
    { qty: 2, termsAccepted: true, giftUsername: '  Friend1 ' });
  assert.equal(gift.ok && gift.input.giftUsername, 'Friend1');
});

test('scalePackage: price and contents multiply together (server truth)', () => {
  const combo = DEFAULT_STORE_PACKAGES.find(x => x.id === 'combo-mega')!;
  const scaled = scalePackage(combo, 3);
  assert.equal(scaled.priceIls, 299.7);
  assert.equal(scaled.gold, 2100);
  assert.equal(scaled.silver, 2100000);
  assert.equal(scaled.premiumDays, 90);
  assert.equal(scaled.tickets[0].qty, 15);
  assert.equal(scalePackage(combo, 99).gold, combo.gold * MAX_QTY);
  // Capture must match the scaled amount, not the single price.
  assert.equal(verifyCapture(captureOk('299.70'),
    { amountIls: scaled.priceIls, currency: 'ILS', orderId: 'order-1' }).ok, true);
  assert.equal(verifyCapture(captureOk('99.90'),
    { amountIls: scaled.priceIls, currency: 'ILS', orderId: 'order-1' }).ok, false);
});

test('priceBefore: only a real higher price survives sanitize + discount', () => {
  const out = sanitizeStorePackages([
    { id: 'a', category: 'gold', title: 'a', priceIls: 45, priceBefore: 50, gold: 5 },
    { id: 'b', category: 'gold', title: 'b', priceIls: 45, priceBefore: 45, gold: 5 },
    { id: 'c', category: 'gold', title: 'c', priceIls: 45, priceBefore: 10, gold: 5 },
    { id: 'd', category: 'gold', title: 'd', priceIls: 45, gold: 5 },
  ]);
  assert.equal(out.find(x => x.id === 'a')!.priceBefore, 50);
  assert.equal(discountPct(out.find(x => x.id === 'a')!), 10);
  for (const id of ['b', 'c', 'd']) {
    assert.equal(out.find(x => x.id === id)!.priceBefore, 0, id);
    assert.equal(discountPct(out.find(x => x.id === id)!), 0, id);
  }
  assert.equal(scalePackage(out[0], 2).priceBefore, 100);
});

test('paypal redirect: return/cancel urls sent, approval url returned', async () => {
  const calls: any[] = [];
  const fakeFetch = async (url: string, init: any) => {
    calls.push({ url, init });
    const reply = (data: any) => ({ ok: true, status: 200, json: async () => data });
    if (url.endsWith('/v1/oauth2/token'))
      return reply({ access_token: 'tok', expires_in: 3600 });
    if (url.endsWith('/v2/checkout/orders')) return reply({
      id: 'PP-2', status: 'CREATED',
      links: [{ rel: 'self', href: 'https://api/self' },
        { rel: 'approve', href: 'https://www.paypal.com/checkoutnow?token=PP-2' }] });
    throw new Error('unexpected ' + url);
  };
  const client = new PayPalClient(
    paypalConfig({ PAYPAL_CLIENT_ID: 'cid', PAYPAL_CLIENT_SECRET: 'sec' }), fakeFetch);
  const created = await client.createOrder({ orderId: 'order-9', amountIls: 49.8,
    title: 'x ×2', returnUrl: 'https://game/store?paypal=return&order=order-9',
    cancelUrl: 'https://game/store?paypal=cancel&order=order-9' });
  assert.equal(created.approvalUrl, 'https://www.paypal.com/checkoutnow?token=PP-2');
  const body = JSON.parse(calls.find(c => c.url.endsWith('/v2/checkout/orders')).init.body);
  assert.equal(body.application_context.return_url,
    'https://game/store?paypal=return&order=order-9');
  assert.equal(body.application_context.cancel_url,
    'https://game/store?paypal=cancel&order=order-9');
  assert.equal(body.purchase_units[0].amount.value, '49.80');
});

test('return capture replay: granted order can never grant again', () => {
  // The DB transition is conditional on created/approved; after the
  // first capture grants, a replayed return finds status granted.
  assert.equal(canGrant('approved'), true);
  assert.equal(canGrant('granted'), false);
  assert.equal(canGrant('cancelled'), false);
});
