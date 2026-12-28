// Security helpers: rate limiting, headers, secret validation.
export function requireStrongSecret(secret: string | undefined, isProd: boolean): string {
  if (!isProd) return secret || 'dev-secret-change-me';
  if (!secret || secret.length < 32 || secret === 'dev-secret-change-me')
    throw new Error('SESSION_SECRET must be set to a strong value (>=32 chars) in production');
  return secret;
}

type Bucket = { count: number; resetAt: number };
export function rateLimit(opts: { windowMs: number; max: number; key?: (req: any) => string }) {
  const buckets = new Map<string, Bucket>();
  return (req: any, res: any, next: any) => {
    const now = Date.now();
    const id = opts.key ? opts.key(req) : (req.ip || req.socket?.remoteAddress || 'unknown');
    let b = buckets.get(id);
    if (!b || b.resetAt <= now) { b = { count: 0, resetAt: now + opts.windowMs }; buckets.set(id, b); }
    b.count++;
    if (buckets.size > 10000) for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
    if (b.count > opts.max) {
      res.setHeader('Retry-After', String(Math.ceil((b.resetAt - now) / 1000)));
      return res.status(429).json({ error: 'יותר מדי בקשות, נסה שוב בעוד רגע' });
    }
    next();
  };
}

export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://cdn.jsdelivr.net https://play.pokemonshowdown.com https://raw.githubusercontent.com",
  "media-src 'self' data: blob:",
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
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (isProd) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  };
}

export function safeEqual(a: string, b: string, timingSafeEqual: (x: Buffer, y: Buffer) => boolean): boolean {
  const ba = Buffer.from(a), bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
