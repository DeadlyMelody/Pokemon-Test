// Admin debugger helpers: normalize any server/client error into one row
// shape, with secrets redacted before it ever reaches the DB or the panel.
const SECRET_KEY = /pass|secret|token|cookie|authorization|api[-_]?key|session/i;

export const clip = (v: any, max: number) => String(v ?? '').slice(0, max);

// Deep-redact + truncate a request body / context object for the log.
export function redactContext(value: any, depth = 0): any {
  if (value == null || depth > 4) return value == null ? value : '…';
  if (typeof value === 'string') return clip(value, 300);
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.slice(0, 20).map(v => redactContext(v, depth + 1));
  const out: any = {};
  for (const [k, v] of Object.entries(value).slice(0, 40))
    out[k] = SECRET_KEY.test(k) ? '[מוסתר]' : redactContext(v, depth + 1);
  return out;
}

export interface ErrorRow {
  source: 'server' | 'client';
  message: string; stack: string; endpoint: string; method: string;
  status: number; userId: string; username: string; page: string;
  context: string; fingerprint: string;
}

// Stable grouping key: same bug = same fingerprint (digits/ids normalized).
export function errorFingerprint(source: string, endpoint: string, message: string): string {
  const norm = `${source}|${endpoint}|${message}`
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, '<id>')
    .replace(/\d+/g, '#').toLowerCase();
  let h = 5381;
  for (let i = 0; i < norm.length; i++) h = ((h << 5) + h + norm.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export function normalizeError(input: any): ErrorRow {
  const source = input?.source === 'client' ? 'client' : 'server';
  const message = clip(input?.message || 'שגיאה לא ידועה', 500);
  const endpoint = clip(input?.endpoint || '', 300);
  return {
    source, message,
    stack: clip(input?.stack || '', 6000),
    endpoint,
    method: clip(input?.method || '', 10).toUpperCase(),
    status: Math.max(0, Math.min(999, Math.floor(Number(input?.status) || 0))),
    userId: clip(input?.userId || '', 80),
    username: clip(input?.username || '', 80),
    page: clip(input?.page || '', 300),
    context: clip(JSON.stringify(redactContext(input?.context ?? {})), 3000),
    fingerprint: errorFingerprint(source, endpoint, message),
  };
}
