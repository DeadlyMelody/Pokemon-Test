import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeError, redactContext, errorFingerprint } from './error-log.ts';

test('secrets are redacted from logged context', () => {
  const out = redactContext({ username: 'Melody', password: 'x', nested: { session: 'y', ok: 1 } });
  assert.equal(out.password, '[מוסתר]');
  assert.equal(out.nested.session, '[מוסתר]');
  assert.equal(out.nested.ok, 1);
});

test('normalize clips and fingerprints group the same bug', () => {
  const a = normalizeError({ source: 'server', message: 'boom 123', endpoint: '/api/battle/9', status: 500 });
  const b = normalizeError({ source: 'server', message: 'boom 456', endpoint: '/api/battle/9', status: 500 });
  assert.equal(a.fingerprint, b.fingerprint);
  assert.notEqual(errorFingerprint('client', '/x', 'boom'), a.fingerprint);
  assert.equal(normalizeError({ message: 'x'.repeat(900) }).message.length, 500);
});
