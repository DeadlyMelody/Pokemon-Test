// Account-security primitives: email verification / password-reset tokens,
// optional TOTP 2FA, and a dependency-free SMTP sender (node:net/tls).
//
// Design notes
// ------------
// * Opaque tokens are 32 random bytes; only their SHA-256 hash is stored,
//   they expire, and the DB layer consumes them atomically (single-use).
// * A TOTP secret cannot be hashed (the server must recompute codes), so it
//   is stored AES-256-GCM-encrypted under a key derived from
//   AUTH_ENCRYPTION_KEY (preferred) or SESSION_SECRET. Rotating that key
//   invalidates enrolled TOTP secrets; recovery codes still work.
// * Email is only "configured" when SMTP_HOST + SMTP_FROM + APP_BASE_URL
//   are all set (and SMTP_USER/SMTP_PASS are both set or both absent).
//   Nothing here ever pretends a mail was sent: sendMail either completes
//   the SMTP DATA phase or throws.
import crypto from 'node:crypto';
import net from 'node:net';
import tls from 'node:tls';

// ---------------------------------------------------------------- email ---
export const normalizeEmail = (raw: unknown): string =>
  String(raw ?? '').trim().toLowerCase().slice(0, 254);

// Conservative shape check: one @, dotted domain, no whitespace/controls
// (also blocks SMTP header injection through the address).
export function isValidEmail(raw: unknown): boolean {
  const email = normalizeEmail(raw);
  if (!email || email.length > 254) return false;
  if (/[\s<>()[\]\\,;:"\u0000-\u001f\u007f]/.test(email)) return false;
  const m = email.match(/^[^@]{1,64}@([a-z0-9-]+\.)+[a-z]{2,}$/);
  return !!m && !email.startsWith('.') && !email.includes('..');
}

// ------------------------------------------------------------- passwords --
// Policy for NEW / CHANGED passwords only; login never applies it, so
// existing accounts with shorter passwords keep working. The 72-byte cap
// matches bcrypt's input limit (longer input would be silently truncated).
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_BYTES = 72;
export function validateNewPassword(password: unknown): string | null {
  const pw = String(password ?? '');
  if (pw.length < PASSWORD_MIN_LENGTH)
    return `סיסמה קצרה מדי (לפחות ${PASSWORD_MIN_LENGTH} תווים)`;
  if (Buffer.byteLength(pw, 'utf8') > PASSWORD_MAX_BYTES)
    return `סיסמה ארוכה מדי (עד ${PASSWORD_MAX_BYTES} בתים)`;
  return null;
}

// --------------------------------------------------------------- tokens ---
export type AuthTokenPurpose = 'verify_email' | 'reset_password';
export const VERIFY_TOKEN_TTL_MS = 24 * 3600 * 1000;
export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

export const generateOpaqueToken = (): string =>
  crypto.randomBytes(32).toString('base64url');

export const hashToken = (token: string): string =>
  crypto.createHash('sha256').update(String(token)).digest('hex');

// Pure expiry/single-use decision, mirrored by the atomic UPDATE in index.ts
// (WHERE used_at=0 AND expires_at>now ... RETURNING id).
export function isTokenUsable(
  row: { used_at?: unknown; expires_at?: unknown } | null | undefined,
  atMs: number,
): boolean {
  if (!row) return false;
  return Number(row.used_at || 0) === 0 && Number(row.expires_at || 0) > atMs;
}

// ----------------------------------------------------------------- TOTP ---
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
export function base32Decode(s: string): Buffer {
  const clean = String(s).toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0, value = 0; const out: number[] = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx < 0) throw new Error('invalid base32');
    value = (value << 5) | idx; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return Buffer.from(out);
}

export const generateTotpSecret = (): string =>
  base32Encode(crypto.randomBytes(20)); // 160-bit secret (RFC 4226 §4)

export function totpCode(secretBase32: string, atMs: number, digits = 6, periodSec = 30): string {
  const counter = Math.floor(atMs / 1000 / periodSec);
  return hotpCode(secretBase32, counter, digits);
}
export function hotpCode(secretBase32: string, counter: number, digits = 6): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const digest = crypto.createHmac('sha1', base32Decode(secretBase32)).update(msg).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = ((digest[offset] & 0x7f) << 24) | (digest[offset + 1] << 16)
    | (digest[offset + 2] << 8) | digest[offset + 3];
  return String(binary % 10 ** digits).padStart(digits, '0');
}

// Returns the matched counter, or -1. Accepts ±1 period of clock skew but
// never a counter <= lastUsedCounter, so a captured code cannot be replayed
// inside its validity window.
export function verifyTotp(
  secretBase32: string, code: unknown, atMs: number, lastUsedCounter = -1,
): number {
  const clean = String(code ?? '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(clean)) return -1;
  const current = Math.floor(atMs / 1000 / 30);
  for (const counter of [current, current - 1, current + 1]) {
    if (counter <= lastUsedCounter) continue;
    const expected = Buffer.from(hotpCode(secretBase32, counter));
    const given = Buffer.from(clean);
    if (expected.length === given.length && crypto.timingSafeEqual(expected, given))
      return counter;
  }
  return -1;
}

export const totpOtpauthUrl = (secretBase32: string, account: string, issuer = 'PokeNerds'): string =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`
  + `?secret=${secretBase32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;

// ------------------------------------------------------- secret storage ---
const deriveKey = (keyMaterial: string): Buffer =>
  crypto.createHash('sha256').update(`pokenerds-auth-v1:${keyMaterial}`).digest();

// Format: v1.<iv>.<authTag>.<ciphertext> (base64url parts).
export function encryptSecret(plaintext: string, keyMaterial: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveKey(keyMaterial), iv);
  const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'),
    body.toString('base64url')].join('.');
}
export function decryptSecret(stored: string, keyMaterial: string): string {
  const [version, iv, tag, body] = String(stored || '').split('.');
  if (version !== 'v1' || !iv || !tag || !body) throw new Error('bad encrypted secret');
  const decipher = crypto.createDecipheriv('aes-256-gcm', deriveKey(keyMaterial),
    Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')),
    decipher.final()]).toString('utf8');
}

// -------------------------------------------------------- recovery codes --
export function generateRecoveryCodes(count = 8): string[] {
  return Array.from({ length: count }, () => {
    const raw = crypto.randomBytes(6).toString('hex').toUpperCase(); // 12 hex chars
    return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
  });
}
export const hashRecoveryCode = (code: unknown): string =>
  crypto.createHash('sha256')
    .update(String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''))
    .digest('hex');
export const looksLikeRecoveryCode = (code: unknown): boolean =>
  /^[A-Za-z0-9]{4}-?[A-Za-z0-9]{4}-?[A-Za-z0-9]{4}$/.test(String(code ?? '').trim());

// ----------------------------------------------------------------- SMTP ---
export interface SmtpConfig {
  configured: boolean;
  host: string; port: number; secure: boolean; starttls: boolean;
  user: string; pass: string; from: string; fromAddress: string;
  appBaseUrl: string;
  /** Why email is unavailable (for server logs / operator), never secrets. */
  missing: string[];
}

const truthy = (v: string | undefined) => /^(1|true|yes)$/i.test(String(v || '').trim());

export function smtpConfigFromEnv(env: NodeJS.ProcessEnv = process.env): SmtpConfig {
  const host = String(env.SMTP_HOST || '').trim();
  const from = String(env.SMTP_FROM || '').trim();
  const fromAddress = (from.match(/<([^<>]+)>/)?.[1] || from).trim().toLowerCase();
  const user = String(env.SMTP_USER || '');
  const pass = String(env.SMTP_PASS || '');
  const port = Number(env.SMTP_PORT || 0) || 0;
  const secure = env.SMTP_SECURE === undefined ? port === 465 : truthy(env.SMTP_SECURE);
  const appBaseUrl = String(env.APP_BASE_URL || '').trim().replace(/\/+$/, '');

  const missing: string[] = [];
  if (!host || /[\s\r\n]/.test(host)) missing.push('SMTP_HOST');
  if (!isValidEmail(fromAddress) || /[\r\n]/.test(from)) missing.push('SMTP_FROM');
  if (!/^https?:\/\/[^\s/]+/i.test(appBaseUrl)) missing.push('APP_BASE_URL');
  if (!!user !== !!pass) missing.push('SMTP_USER/SMTP_PASS (set both or neither)');
  if (port && (port < 1 || port > 65535)) missing.push('SMTP_PORT');

  return {
    configured: missing.length === 0,
    host, port: port || (secure ? 465 : 587), secure,
    starttls: !secure && String(env.SMTP_STARTTLS ?? '1') !== '0',
    user, pass, from, fromAddress, appBaseUrl, missing,
  };
}

// Verification is enforced only when mail can actually be delivered.
// AUTH_REQUIRE_EMAIL_VERIFICATION=0 opts out even with SMTP configured;
// =1 without SMTP is a misconfiguration the caller must surface (503),
// never a silently locked-out account.
export function emailVerificationMode(env: NodeJS.ProcessEnv = process.env) {
  const smtp = smtpConfigFromEnv(env);
  const flag = String(env.AUTH_REQUIRE_EMAIL_VERIFICATION ?? '').trim();
  const required = smtp.configured && flag !== '0';
  const misconfigured = flag === '1' && !smtp.configured;
  return { smtp, required, misconfigured };
}

export const authActionLink = (appBaseUrl: string, action: 'verify' | 'reset', token: string): string =>
  `${appBaseUrl}/?auth_action=${action}&token=${encodeURIComponent(token)}`;

export function authEmailContent(purpose: AuthTokenPurpose, link: string) {
  if (purpose === 'verify_email') return {
    subject: 'PokeNerds — אימות כתובת האימייל',
    text: [
      'שלום,',
      '',
      'כדי לאמת את כתובת האימייל של חשבון ה-PokeNerds שלך, פתחו את הקישור:',
      link,
      '',
      'הקישור תקף ל-24 שעות וניתן לשימוש פעם אחת.',
      'אם לא נרשמתם ל-PokeNerds, אפשר להתעלם מההודעה.',
    ].join('\n'),
  };
  return {
    subject: 'PokeNerds — איפוס סיסמה',
    text: [
      'שלום,',
      '',
      'התקבלה בקשה לאיפוס סיסמת חשבון ה-PokeNerds שלך. לבחירת סיסמה חדשה:',
      link,
      '',
      'הקישור תקף לשעה אחת וניתן לשימוש פעם אחת. לאחר האיפוס כל החיבורים הקיימים ינותקו.',
      'אם לא ביקשתם איפוס, אפשר להתעלם מההודעה — הסיסמה לא שונתה.',
    ].join('\n'),
  };
}

const headerSafe = (v: string) => !/[\r\n]/.test(v);

export function buildMimeMessage(cfg: SmtpConfig, to: string, subject: string, text: string): string {
  if (!isValidEmail(to) || !headerSafe(cfg.from) || !headerSafe(subject))
    throw new Error('invalid mail header');
  const encodedSubject = `=?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`;
  const body = Buffer.from(text, 'utf8').toString('base64').replace(/(.{76})/g, '$1\r\n');
  return [
    `From: ${cfg.from}`,
    `To: ${to}`,
    `Subject: ${encodedSubject}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${cfg.fromAddress.split('@')[1]}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    body,
    '',
  ].join('\r\n');
}

// Minimal SMTP client: EHLO, optional STARTTLS upgrade, AUTH LOGIN,
// MAIL/RCPT/DATA with dot-stuffing. Rejects on any non-2xx/3xx step and on
// timeout; resolves only after the server accepts the message (250).
export function sendMail(
  cfg: SmtpConfig, msg: { to: string; subject: string; text: string },
  timeoutMs = 15_000,
): Promise<void> {
  if (!cfg.configured) return Promise.reject(new Error(`SMTP not configured (missing: ${cfg.missing.join(', ')})`));
  const payload = buildMimeMessage(cfg, msg.to, msg.subject, msg.text); // validates headers first
  const to = normalizeEmail(msg.to);

  return new Promise((resolve, reject) => {
    let socket: net.Socket | tls.TLSSocket;
    let buffer = '';
    let pendingReply = ''; // accumulated multiline reply (EHLO extensions)
    let settled = false;
    const waiters: { resolve: (r: { code: number; text: string }) => void; reject: (e: Error) => void }[] = [];
    const lines: { code: number; text: string }[] = [];

    const fail = (e: Error) => {
      if (settled) return; settled = true;
      try { socket?.destroy(); } catch { /* already gone */ }
      reject(e);
    };
    const onData = (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      let idx: number;
      while ((idx = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, idx); buffer = buffer.slice(idx + 2);
        const m = line.match(/^(\d{3})([ -])(.*)$/);
        if (!m) continue;
        if (m[2] === '-') { pendingReply += line + '\n'; continue; }
        const reply = { code: Number(m[1]), text: pendingReply + line };
        pendingReply = '';
        const waiter = waiters.shift();
        if (waiter) waiter.resolve(reply); else lines.push(reply);
      }
    };
    const readReply = (): Promise<{ code: number; text: string }> => {
      const ready = lines.shift();
      if (ready) return Promise.resolve(ready);
      return new Promise((res, rej) => waiters.push({ resolve: res, reject: rej }));
    };
    const command = async (line: string, expect: number[]): Promise<{ code: number; text: string }> => {
      socket.write(line + '\r\n');
      const reply = await readReply();
      if (!expect.includes(reply.code))
        throw new Error(`SMTP ${line.split(' ')[0]} rejected (${reply.code})`);
      return reply;
    };
    const attach = (s: net.Socket | tls.TLSSocket) => {
      socket = s;
      s.setTimeout(timeoutMs, () => fail(new Error('SMTP timeout')));
      s.on('data', onData);
      s.on('error', fail);
    };

    (async () => {
      const raw = cfg.secure
        ? tls.connect({ host: cfg.host, port: cfg.port, servername: cfg.host })
        : net.connect({ host: cfg.host, port: cfg.port });
      attach(raw);
      await new Promise<void>((res, rej) => {
        raw.once(cfg.secure ? 'secureConnect' : 'connect', res);
        raw.once('error', rej);
      });
      const greeting = await readReply();
      if (greeting.code !== 220) throw new Error(`SMTP greeting rejected (${greeting.code})`);
      const ehloName = cfg.fromAddress.split('@')[1] || 'localhost';
      let ehlo = await command(`EHLO ${ehloName}`, [250]);

      if (cfg.starttls && /\bSTARTTLS\b/i.test(ehlo.text)) {
        await command('STARTTLS', [220]);
        raw.removeAllListeners('data'); raw.removeAllListeners('error');
        buffer = ''; lines.length = 0;
        const upgraded = tls.connect({ socket: raw, servername: cfg.host });
        attach(upgraded);
        await new Promise<void>((res, rej) => {
          upgraded.once('secureConnect', res); upgraded.once('error', rej);
        });
        ehlo = await command(`EHLO ${ehloName}`, [250]);
      } else if (cfg.starttls && cfg.user) {
        // Never send credentials over a plaintext connection the server
        // would not upgrade.
        throw new Error('SMTP server does not offer STARTTLS; refusing plaintext AUTH');
      }

      if (cfg.user) {
        await command('AUTH LOGIN', [334]);
        await command(Buffer.from(cfg.user).toString('base64'), [334]);
        await command(Buffer.from(cfg.pass).toString('base64'), [235]);
      }
      await command(`MAIL FROM:<${cfg.fromAddress}>`, [250]);
      await command(`RCPT TO:<${to}>`, [250, 251]);
      await command('DATA', [354]);
      socket.write(payload.replace(/^\./gm, '..') + '.\r\n');
      const accepted = await readReply();
      if (accepted.code !== 250) throw new Error(`SMTP DATA rejected (${accepted.code})`);
      settled = true;
      try { socket.write('QUIT\r\n'); socket.end(); } catch { /* done anyway */ }
      resolve();
    })().catch(fail);
  });
}
