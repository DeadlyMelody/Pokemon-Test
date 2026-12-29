// PayPal Orders API v2 client (server-side only).
// Credentials come from environment variables ONLY — never from the DB,
// the admin panel or chat:
//   PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET
//   PAYPAL_ENV=sandbox|live   (default: sandbox unless 'live')
//   PAYPAL_CURRENCY=ILS       (default ILS)
// Without both credentials the store reports payments as not configured
// and no order can be created — we never invent an account.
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
  async createOrder(input: { orderId: string; amountIls: number; title: string }) {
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
        shipping_preference: 'NO_SHIPPING' },
    }, `create-${input.orderId}`);
    if (!ok || !data.id) throw new Error(`paypal_create_${status}`);
    return { paypalOrderId: String(data.id), status: String(data.status || '') };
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
