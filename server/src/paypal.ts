// PayPal Orders API v2 client (server-side only).
// Credentials come from environment variables when present
// (PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_ENV, PAYPAL_CURRENCY),
// otherwise from the admin panel connection stored encrypted in the DB
// (see resolvePayPalConfig) — never from chat, and the secret is never
// returned to any client. Without both credentials the store reports
// payments as not configured and no order can be created — we never
// invent an account.
// fetch is injectable so the whole flow is unit-tested with a fake PayPal.
export interface PayPalConfig {
  clientId: string; secret: string; env: 'sandbox' | 'live';
  currency: string; base: string; configured: boolean;
}
export function paypalConfig(env: Record<string, string | undefined> = process.env): PayPalConfig {
  const clientId = String(env.PAYPAL_CLIENT_ID || '').trim();
  const secret = String(env.PAYPAL_CLIENT_SECRET || '').trim();
  const live = String(env.PAYPAL_ENV || '').toLowerCase() === 'live';
  return {
    clientId, secret,
    env: live ? 'live' : 'sandbox',
    currency: (String(env.PAYPAL_CURRENCY || 'ILS').trim().toUpperCase() || 'ILS'),
    base: live ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com',
    configured: !!(clientId && secret),
  };
}

// ---- admin-panel connection (stored encrypted, secret write-only) ----
export interface StoredPayPalCredentials {
  clientId: string; secretEnc: string; env: 'sandbox' | 'live';
}
export type PayPalSource = 'env' | 'db' | 'none';
export interface ResolvedPayPal { cfg: PayPalConfig; source: PayPalSource }

// Env wins over DB so an operator override always takes precedence;
// the DB row is what the admin panel form saves.
export function resolvePayPalConfig(
  env: Record<string, string | undefined>,
  stored: StoredPayPalCredentials | null,
  decrypt: (enc: string) => string,
): ResolvedPayPal {
  const fromEnv = paypalConfig(env);
  if (fromEnv.configured) return { cfg: fromEnv, source: 'env' };
  if (stored?.clientId && stored?.secretEnc) {
    try {
      const secret = decrypt(stored.secretEnc);
      if (secret) {
        const live = stored.env === 'live';
        return { source: 'db', cfg: {
          clientId: stored.clientId, secret,
          env: live ? 'live' : 'sandbox',
          currency: fromEnv.currency,
          base: live ? 'https://api-m.paypal.com'
            : 'https://api-m.sandbox.paypal.com',
          configured: true } };
      }
    } catch { /* undecryptable (key rotated): treat as not connected */ }
  }
  return { cfg: fromEnv, source: 'none' };
}

export const maskClientId = (id: string): string =>
  id.length <= 8 ? '••••' : `${id.slice(0, 4)}••••${id.slice(-4)}`;

// What the admin UI may see: status + masked id. NEVER the secret.
export function publicPayPalStatus(r: ResolvedPayPal) {
  return { enabled: r.cfg.configured, env: r.cfg.env,
    currency: r.cfg.currency, source: r.source,
    clientIdMasked: r.cfg.configured ? maskClientId(r.cfg.clientId) : '' };
}

export function sanitizePayPalInput(body: any):
  { clientId: string; secret: string; env: 'sandbox' | 'live' } | null {
  const clientId = String(body?.clientId || '').trim();
  const secret = String(body?.secret || '').trim();
  if (clientId.length < 10 || clientId.length > 200) return null;
  if (secret.length < 10 || secret.length > 200) return null;
  if (/[\s]/.test(clientId) || /[\s]/.test(secret)) return null;
  return { clientId, secret,
    env: String(body?.env || '').toLowerCase() === 'live' ? 'live' : 'sandbox' };
}

export function configFromInput(
  input: { clientId: string; secret: string; env: 'sandbox' | 'live' },
  currency = 'ILS',
): PayPalConfig {
  const live = input.env === 'live';
  return { clientId: input.clientId, secret: input.secret, env: input.env,
    currency, configured: true,
    base: live ? 'https://api-m.paypal.com'
      : 'https://api-m.sandbox.paypal.com' };
}

type FetchFn = (url: string, init?: any) => Promise<any>;

export class PayPalClient {
  private token = '';
  private tokenExp = 0;
  constructor(private cfg: PayPalConfig, private fetchFn: FetchFn = fetch as any) {}

  private async accessToken(): Promise<string> {
    if (this.token && Date.now() < this.tokenExp - 30000) return this.token;
    const basic = Buffer.from(`${this.cfg.clientId}:${this.cfg.secret}`).toString('base64');
    const r = await this.fetchFn(`${this.cfg.base}/v1/oauth2/token`, {
      method: 'POST',
      headers: { Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.access_token)
      throw new Error(`paypal_auth_${r.status}`);
    this.token = data.access_token;
    this.tokenExp = Date.now() + Number(data.expires_in || 3600) * 1000;
    return this.token;
  }

  // Connection test for the admin panel: OAuth token only, no payment.
  // Always a fresh token so a stale cache can't mask bad credentials.
  async testConnection(): Promise<{ ok: boolean; status: number }> {
    this.token = ''; this.tokenExp = 0;
    try { await this.accessToken(); return { ok: true, status: 200 }; }
    catch (e: any) {
      const m = /paypal_auth_(\d+)/.exec(String(e?.message || ''));
      return { ok: false, status: m ? Number(m[1]) : 0 };
    }
  }

  private async call(path: string, body: any, requestId?: string) {
    const token = await this.accessToken();
    const r = await this.fetchFn(`${this.cfg.base}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...(requestId ? { 'PayPal-Request-Id': requestId } : {}) },
      body: JSON.stringify(body),
    });
    const data = await r.json().catch(() => ({}));
    return { status: r.status, ok: r.ok, data };
  }

  // Amount comes from the server-side package row — never the client.
  async createOrder(input: { orderId: string; amountIls: number; title: string;
    returnUrl?: string; cancelUrl?: string }) {
    const { ok, status, data } = await this.call('/v2/checkout/orders', {
      intent: 'CAPTURE',
      purchase_units: [{
        reference_id: input.orderId,
        custom_id: input.orderId,
        invoice_id: input.orderId,
        description: `PokeNerds — ${input.title}`.slice(0, 127),
        amount: { currency_code: this.cfg.currency,
          value: input.amountIls.toFixed(2) },
      }],
      application_context: { brand_name: 'PokeNerds', user_action: 'PAY_NOW',
        shipping_preference: 'NO_SHIPPING',
        ...(input.returnUrl ? { return_url: input.returnUrl } : {}),
        ...(input.cancelUrl ? { cancel_url: input.cancelUrl } : {}) },
    }, `create-${input.orderId}`);
    if (!ok || !data.id) throw new Error(`paypal_create_${status}`);
    // Redirect checkout: our own designed button sends the player to
    // PayPal's approval page; capture happens server-side on return.
    const approvalUrl = String((Array.isArray(data.links) ? data.links : [])
      .find((l: any) => l?.rel === 'approve' || l?.rel === 'payer-action')?.href || '');
    return { paypalOrderId: String(data.id), status: String(data.status || ''),
      approvalUrl };
  }

  // Capture is idempotent on PayPal's side via PayPal-Request-Id; our DB
  // status transition is the second lock against double granting.
  async captureOrder(paypalOrderId: string, orderId: string) {
    const { ok, status, data } = await this.call(
      `/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,
      {}, `capture-${orderId}`);
    if (!ok) {
      const issue = data?.details?.[0]?.issue || data?.name || '';
      const err: any = new Error(`paypal_capture_${status}_${issue}`);
      err.paypalIssue = issue; err.paypalStatus = status; err.paypalData = data;
      throw err;
    }
    return data;
  }
}
