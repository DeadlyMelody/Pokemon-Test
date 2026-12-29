import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {
  normalizeEmail, isValidEmail, generateOpaqueToken, hashToken, isTokenUsable,
  base32Encode, base32Decode, generateTotpSecret, hotpCode, totpCode, verifyTotp,
  encryptSecret, decryptSecret, generateRecoveryCodes, hashRecoveryCode,
  looksLikeRecoveryCode, smtpConfigFromEnv, emailVerificationMode,
  authActionLink, buildMimeMessage, sendMail, validateNewPassword,
} from './auth-security.js';

test('email validation rejects injection and malformed addresses', () => {
  assert.equal(normalizeEmail('  Foo@Example.COM '), 'foo@example.com');
  assert.ok(isValidEmail('trainer+tag@example.co.il'));
  for (const bad of ['', 'no-at', 'a@b', 'a b@example.com', 'a@example',
    'a\r\nBcc: x@y.com@example.com', '<a@example.com>', 'a..b@example.com',
    '.a@example.com', 'a@exam ple.com'])
    assert.equal(isValidEmail(bad), false, bad);
});

test('opaque tokens are unguessable and only the hash is stored', () => {
  const a = generateOpaqueToken(), b = generateOpaqueToken();
  assert.notEqual(a, b);
  assert.ok(a.length >= 40);
  assert.notEqual(hashToken(a), a);
  assert.equal(hashToken(a), hashToken(a));
});

test('token usability: expiry and single-use (used_at)', () => {
  const now = 1_000_000;
  assert.ok(isTokenUsable({ used_at: 0, expires_at: now + 1 }, now));
  assert.equal(isTokenUsable({ used_at: 0, expires_at: now }, now), false); // expired
  assert.equal(isTokenUsable({ used_at: now - 1, expires_at: now + 9999 }, now), false); // consumed
  assert.equal(isTokenUsable(null, now), false);
});

test('base32 round-trips and matches RFC 4648', () => {
  assert.equal(base32Encode(Buffer.from('foobar')), 'MZXW6YTBOI');
  assert.equal(base32Decode('MZXW6YTBOI').toString(), 'foobar');
  assert.equal(base32Decode('mzxw6-ytboi').toString(), 'foobar');
  assert.throws(() => base32Decode('not!base32'));
});

test('TOTP matches RFC 6238 test vectors (SHA-1, 8 digits)', () => {
  const secret = base32Encode(Buffer.from('12345678901234567890'));
  assert.equal(secret, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  assert.equal(totpCode(secret, 59_000, 8), '94287082');
  assert.equal(totpCode(secret, 1111111109_000, 8), '07081804');
  assert.equal(totpCode(secret, 1234567890_000, 8), '89005924');
});

test('verifyTotp: skew window, wrong code, replay, malformed code', () => {
  const secret = generateTotpSecret();
  const at = 1_700_000_000_000;
  const counter = Math.floor(at / 1000 / 30);
  const code = hotpCode(secret, counter);
  assert.equal(verifyTotp(secret, code, at, -1), counter);
  // Previous period still accepted (clock skew) when not yet used...
  assert.equal(verifyTotp(secret, hotpCode(secret, counter - 1), at, -1), counter - 1);
  // ...but replaying the current code after use is rejected.
  assert.equal(verifyTotp(secret, code, at, counter), -1);
  assert.equal(verifyTotp(secret, hotpCode(secret, counter - 1), at, counter), -1);
  // Two periods away is outside the window.
  assert.equal(verifyTotp(secret, hotpCode(secret, counter - 2), at, -1), -1);
  assert.equal(verifyTotp(secret, '000000' === code ? '111111' : '000000', at, -1), -1);
  for (const bad of ['', '12345', '1234567', 'abcdef', null, undefined])
    assert.equal(verifyTotp(secret, bad, at, -1), -1);
});

test('TOTP secret encryption: round-trip, tamper and wrong key fail', () => {
  const secret = generateTotpSecret();
  const stored = encryptSecret(secret, 'key-material-1');
  assert.ok(!stored.includes(secret));
  assert.equal(decryptSecret(stored, 'key-material-1'), secret);
  assert.throws(() => decryptSecret(stored, 'key-material-2'));
  const parts = stored.split('.');
  parts[3] = Buffer.from('tampered-ciphertext').toString('base64url');
  assert.throws(() => decryptSecret(parts.join('.'), 'key-material-1'));
  assert.throws(() => decryptSecret('', 'key-material-1'));
  assert.throws(() => decryptSecret(secret, 'key-material-1')); // plaintext not accepted
});

test('recovery codes are hashed and format-checked', () => {
  const codes = generateRecoveryCodes();
  assert.equal(codes.length, 8);
  assert.equal(new Set(codes).size, 8);
  for (const c of codes) {
    assert.ok(looksLikeRecoveryCode(c));
    assert.notEqual(hashRecoveryCode(c), c);
    assert.equal(hashRecoveryCode(c.toLowerCase().replace(/-/g, '')), hashRecoveryCode(c));
  }
  assert.equal(looksLikeRecoveryCode('123456'), false); // a TOTP code is not a recovery code
});

test('SMTP config: incomplete env means not configured, never fake-ready', () => {
  assert.equal(smtpConfigFromEnv({}).configured, false);
  assert.equal(smtpConfigFromEnv({ SMTP_HOST: 'smtp.example.com' }).configured, false);
  const base = { SMTP_HOST: 'smtp.example.com', SMTP_FROM: 'PokeNerds <no-reply@example.com>',
    APP_BASE_URL: 'https://game.example.com/' };
  const cfg = smtpConfigFromEnv(base);
  assert.equal(cfg.configured, true);
  assert.equal(cfg.fromAddress, 'no-reply@example.com');
  assert.equal(cfg.appBaseUrl, 'https://game.example.com');
  assert.equal(cfg.port, 587);
  assert.equal(smtpConfigFromEnv({ ...base, SMTP_PORT: '465' }).secure, true);
  // Half credentials are a misconfiguration, not silently ignored.
  assert.equal(smtpConfigFromEnv({ ...base, SMTP_USER: 'u' }).configured, false);
  assert.equal(smtpConfigFromEnv({ ...base, SMTP_FROM: 'not-an-email' }).configured, false);
  assert.equal(smtpConfigFromEnv({ ...base, APP_BASE_URL: 'game.example.com' }).configured, false);
});

test('verification required only when SMTP configured; =1 without SMTP is misconfigured', () => {
  const smtp = { SMTP_HOST: 'smtp.example.com', SMTP_FROM: 'no-reply@example.com',
    APP_BASE_URL: 'https://game.example.com' };
  assert.deepEqual(
    (({ required, misconfigured }) => ({ required, misconfigured }))(emailVerificationMode({})),
    { required: false, misconfigured: false });
  assert.equal(emailVerificationMode(smtp).required, true);
  assert.equal(emailVerificationMode({ ...smtp, AUTH_REQUIRE_EMAIL_VERIFICATION: '0' }).required, false);
  const bad = emailVerificationMode({ AUTH_REQUIRE_EMAIL_VERIFICATION: '1' });
  assert.equal(bad.required, false);
  assert.equal(bad.misconfigured, true);
});

test('action links and MIME headers are injection-safe', () => {
  assert.equal(authActionLink('https://g.example.com', 'reset', 'a+b/c='),
    'https://g.example.com/?auth_action=reset&token=a%2Bb%2Fc%3D');
  const cfg = smtpConfigFromEnv({ SMTP_HOST: 'smtp.example.com',
    SMTP_FROM: 'no-reply@example.com', APP_BASE_URL: 'https://g.example.com' });
  const mime = buildMimeMessage(cfg, 'user@example.com', 'איפוס סיסמה', 'hello\n.world');
  assert.match(mime, /Subject: =\?UTF-8\?B\?/);
  assert.throws(() => buildMimeMessage(cfg, 'user@example.com\r\nBcc: x@y.com', 's', 't'));
  assert.throws(() => buildMimeMessage(cfg, 'user@example.com', 's\r\nBcc: x@y.com', 't'));
});

// Fake SMTP server: plaintext AUTH LOGIN is refused by default when the
// server does not offer STARTTLS, so this uses SMTP_STARTTLS=0 (local relay).
function fakeSmtp(handler: (line: string, send: (s: string) => void) => void) {
  const received: string[] = [];
  const server = net.createServer(socket => {
    socket.write('220 fake ESMTP\r\n');
    let buf = '', inData = false;
    socket.on('data', chunk => {
      buf += chunk.toString();
      let idx: number;
      while ((idx = buf.indexOf('\r\n')) >= 0) {
        const line = buf.slice(0, idx); buf = buf.slice(idx + 2);
        received.push(line);
        if (inData) {
          if (line === '.') { inData = false; socket.write('250 queued\r\n'); }
          continue;
        }
        if (line === 'DATA') { inData = true; socket.write('354 go\r\n'); continue; }
        handler(line, s => socket.write(s));
      }
    });
  });
  return new Promise<{ port: number; received: string[]; close: () => void }>(resolve => {
    server.listen(0, '127.0.0.1', () => resolve({
      port: (server.address() as net.AddressInfo).port,
      received, close: () => server.close(),
    }));
  });
}

test('sendMail completes a real SMTP conversation', async () => {
  const fake = await fakeSmtp((line, send) => {
    if (line.startsWith('EHLO')) send('250-fake\r\n250 AUTH LOGIN\r\n');
    else if (line === 'AUTH LOGIN') send('334 VXNlcm5hbWU6\r\n');
    else if (line === Buffer.from('user').toString('base64')) send('334 UGFzc3dvcmQ6\r\n');
    else if (line === Buffer.from('pass').toString('base64')) send('235 ok\r\n');
    else if (line.startsWith('MAIL FROM') || line.startsWith('RCPT TO')) send('250 ok\r\n');
    else if (line === 'QUIT') send('221 bye\r\n');
  });
  try {
    const cfg = smtpConfigFromEnv({ SMTP_HOST: '127.0.0.1', SMTP_PORT: String(fake.port),
      SMTP_FROM: 'no-reply@example.com', APP_BASE_URL: 'https://g.example.com',
      SMTP_USER: 'user', SMTP_PASS: 'pass', SMTP_STARTTLS: '0' });
    assert.equal(cfg.configured, true);
    await sendMail(cfg, { to: 'player@example.com', subject: 'hi', text: 'line\n.hidden' });
    assert.ok(fake.received.some(l => l === 'MAIL FROM:<no-reply@example.com>'));
    assert.ok(fake.received.some(l => l === 'RCPT TO:<player@example.com>'));
    assert.ok(fake.received.includes('DATA'));
  } finally { fake.close(); }
});

test('sendMail refuses plaintext AUTH when STARTTLS is not offered', async () => {
  const fake = await fakeSmtp((line, send) => {
    if (line.startsWith('EHLO')) send('250 fake\r\n');
  });
  try {
    const cfg = smtpConfigFromEnv({ SMTP_HOST: '127.0.0.1', SMTP_PORT: String(fake.port),
      SMTP_FROM: 'no-reply@example.com', APP_BASE_URL: 'https://g.example.com',
      SMTP_USER: 'user', SMTP_PASS: 'pass' });
    await assert.rejects(sendMail(cfg, { to: 'p@example.com', subject: 's', text: 't' }),
      /STARTTLS/);
    assert.ok(!fake.received.some(l => l.startsWith('AUTH')));
  } finally { fake.close(); }
});

test('sendMail rejects when SMTP is not configured or the server refuses', async () => {
  await assert.rejects(
    sendMail(smtpConfigFromEnv({}), { to: 'p@example.com', subject: 's', text: 't' }),
    /not configured/);
  const fake = await fakeSmtp((line, send) => {
    if (line.startsWith('EHLO')) send('250 fake\r\n');
    else if (line.startsWith('MAIL FROM')) send('550 nope\r\n');
  });
  try {
    const cfg = smtpConfigFromEnv({ SMTP_HOST: '127.0.0.1', SMTP_PORT: String(fake.port),
      SMTP_FROM: 'no-reply@example.com', APP_BASE_URL: 'https://g.example.com',
      SMTP_STARTTLS: '0' });
    await assert.rejects(sendMail(cfg, { to: 'p@example.com', subject: 's', text: 't' }), /550/);
  } finally { fake.close(); }
});

test('new-password policy: min 7, max 72 bytes (bcrypt limit)', () => {
  assert.ok(validateNewPassword('short'));
  assert.ok(validateNewPassword('123456')); // 6 chars
  assert.equal(validateNewPassword('1234567'), null); // 7 chars
  assert.equal(validateNewPassword('x'.repeat(72)), null);
  assert.ok(validateNewPassword('x'.repeat(73)));
  assert.ok(validateNewPassword('ס'.repeat(37))); // 74 UTF-8 bytes
  assert.equal(validateNewPassword('ס'.repeat(36)), null); // 72 bytes
  assert.ok(validateNewPassword(''));
  assert.ok(validateNewPassword(null));
});
