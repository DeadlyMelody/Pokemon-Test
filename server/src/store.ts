// Real-money store (עמוד רכישה): package catalog + grant/verify logic.
// Pure module (no DB, no network) so every money rule is unit-tested:
// prices live ONLY here / in the admin-edited blob on the server, the
// client never sends an amount, and a grant happens only after a
// verified PayPal capture whose amount+currency match the order row.
export type StoreCategory = 'premium' | 'gold' | 'silver' | 'combo' | 'tickets';
export const STORE_CATEGORIES: { id: StoreCategory | 'all'; he: string }[] = [
  { id: 'all', he: 'הכול' },
  { id: 'premium', he: 'פרימיום' },
  { id: 'gold', he: 'זהב' },
  { id: 'silver', he: 'כסף' },
  { id: 'combo', he: 'חבילות משולבות' },
  { id: 'tickets', he: 'כרטיסי זימון' },
];

export interface StorePackage {
  id: string;
  category: StoreCategory;
  title: string;
  desc: string;
  priceIls: number;          // shekels, 2 decimals — server-side truth
  priceBefore: number;       // optional struck-through "before" price (0 = none)
  gold: number;
  silver: number;
  premiumDays: number;
  tickets: { bannerId: string; qty: number }[];
  badge: '' | 'popular' | 'best' | 'new' | 'sale';
  art: number;               // pokemon artwork id for the card
  active: boolean;
  sort: number;
}

const p = (x: Partial<StorePackage> & Pick<StorePackage, 'id' | 'category' | 'title' | 'priceIls'>): StorePackage => ({
  desc: '', priceBefore: 0, gold: 0, silver: 0, premiumDays: 0, tickets: [], badge: '',
  art: 25, active: true, sort: 0, ...x,
});

// Proposed prices (ILS) — Yahav approves/edits in ערוך עמוד / admin.
// Anchored to the in-game economy: 1 gold = 1,000 silver (exchange),
// premium 30d costs 150 gold in-game.
export const DEFAULT_STORE_PACKAGES: StorePackage[] = [
  p({ id: 'premium-7', category: 'premium', title: 'פרימיום — 7 ימים', priceIls: 9.9,
    premiumDays: 7, art: 133, sort: 10,
    desc: 'אזור פרימיום, בונוס יומי ומסגרת זהב לשבוע.' }),
  p({ id: 'premium-30', category: 'premium', title: 'פרימיום — 30 יום', priceIls: 24.9,
    premiumDays: 30, art: 151, badge: 'popular', sort: 11,
    desc: 'חודש מלא של פרימיום: אזור פרימיום, בונוס יומי ומסגרת זהב.' }),
  p({ id: 'premium-90', category: 'premium', title: 'פרימיום — 90 יום', priceIls: 59.9,
    premiumDays: 90, art: 493, sort: 12,
    desc: 'שלושה חודשי פרימיום במחיר משתלם ליום.' }),
  p({ id: 'gold-100', category: 'gold', title: '100 זהב', priceIls: 9.9,
    gold: 100, art: 52, sort: 20, desc: 'זהב לקוסמטיקס, שדרוגים וחנות הפרמיום.' }),
  p({ id: 'gold-550', category: 'gold', title: '550 זהב', priceIls: 44.9,
    gold: 550, art: 59, badge: 'popular', sort: 21, desc: 'יותר זהב בפחות כסף — החבילה האהובה.' }),
  p({ id: 'gold-1200', category: 'gold', title: '1,200 זהב', priceIls: 89.9,
    gold: 1200, art: 150, badge: 'best', sort: 22, desc: 'הערך הכי טוב לזהב בחנות.' }),
  p({ id: 'silver-100k', category: 'silver', title: '100,000 כסף', priceIls: 9.9,
    silver: 100000, art: 39, sort: 30, desc: 'כסף לכדורים, שיקויים, TM ושדרוגים.' }),
  p({ id: 'silver-550k', category: 'silver', title: '550,000 כסף', priceIls: 44.9,
    silver: 550000, art: 143, badge: 'popular', sort: 31, desc: 'מלאי כסף רציני להרפתקה ארוכה.' }),
  p({ id: 'silver-1200k', category: 'silver', title: '1,200,000 כסף', priceIls: 89.9,
    silver: 1200000, art: 248, badge: 'best', sort: 32, desc: 'הערך הכי טוב לכסף בחנות.' }),
  p({ id: 'combo-starter', category: 'combo', title: 'חבילת מתחילים', priceIls: 34.9,
    gold: 200, silver: 200000, premiumDays: 7, art: 25, badge: 'popular', sort: 40,
    desc: '200 זהב + 200,000 כסף + שבוע פרימיום — התחלה חזקה.' }),
  p({ id: 'combo-mega', category: 'combo', title: 'חבילת מגה', priceIls: 99.9,
    gold: 700, silver: 700000, premiumDays: 30, art: 384, badge: 'best', sort: 41,
    tickets: [{ bannerId: 'legendary', qty: 5 }],
    desc: '700 זהב + 700,000 כסף + חודש פרימיום + 5 כרטיסי זימון אגדיים.' }),
  p({ id: 'tickets-starters-10', category: 'tickets', title: '10 כרטיסי זימון התחלתיים',
    priceIls: 14.9, art: 1, sort: 50,
    tickets: [{ bannerId: 'starters', qty: 10 }],
    desc: 'עשרה זימונים בבאנר ההתחלתיים — כל 27 ההתחלתיים.' }),
  p({ id: 'tickets-pseudo-10', category: 'tickets', title: '10 כרטיסי זימון פסאודו־אגדיים',
    priceIls: 19.9, art: 445, sort: 51,
    tickets: [{ bannerId: 'pseudo', qty: 10 }],
    desc: 'עשרה זימונים בבאנר הפסאודו־אגדיים, קווי ה־600.' }),
  p({ id: 'tickets-legendary-5', category: 'tickets', title: '5 כרטיסי זימון אגדיים',
    priceIls: 24.9, art: 249, badge: 'popular', sort: 52,
    tickets: [{ bannerId: 'legendary', qty: 5 }],
    desc: 'חמישה זימונים בבאנר האגדיים.' }),
  p({ id: 'tickets-legendary-15', category: 'tickets', title: '15 כרטיסי זימון אגדיים',
    priceIls: 59.9, art: 483, badge: 'best', sort: 53,
    tickets: [{ bannerId: 'legendary', qty: 15 }],
    desc: 'חמישה־עשר זימוני אגדיים במחיר הכי משתלם לכרטיס.' }),
];

const CATS = new Set(['premium', 'gold', 'silver', 'combo', 'tickets']);
const int = (v: any, min: number, max: number) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : min;
};
export const roundIls = (v: number) => Math.round(v * 100) / 100;

// Admin blob -> safe catalog. Unknown/junk rows drop out; ids are
// slugified and deduped; a package must grant something and cost > 0.
export function sanitizeStorePackages(raw: any): StorePackage[] {
  const list = Array.isArray(raw) ? raw
    : Array.isArray(raw?.packages) ? raw.packages : null;
  if (!list) return DEFAULT_STORE_PACKAGES.map(x => ({ ...x }));
  const seen = new Set<string>();
  const out: StorePackage[] = [];
  for (const r of list.slice(0, 60)) {
    if (!r || typeof r !== 'object') continue;
    const id = String(r.id || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 48);
    if (!id || seen.has(id) || !CATS.has(r.category)) continue;
    const priceIls = roundIls(Number(r.priceIls));
    if (!Number.isFinite(priceIls) || priceIls < 1 || priceIls > 10000) continue;
    const tickets = (Array.isArray(r.tickets) ? r.tickets : [])
      .map((t: any) => ({
        bannerId: String(t?.bannerId || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 48),
        qty: int(t?.qty, 0, 1000),
      }))
      .filter((t: any) => t.bannerId && t.qty > 0).slice(0, 6);
    const pkg: StorePackage = {
      id, category: r.category,
      title: String(r.title || id).slice(0, 80),
      desc: String(r.desc || '').slice(0, 220),
      priceIls,
      // Only a real higher "before" price shows; anything else is none.
      priceBefore: (() => { const b = roundIls(Number(r.priceBefore));
        return Number.isFinite(b) && b > priceIls && b <= 20000 ? b : 0; })(),
      gold: int(r.gold, 0, 1000000),
      silver: int(r.silver, 0, 100000000),
      premiumDays: int(r.premiumDays, 0, 3650),
      tickets,
      badge: ['popular', 'best', 'new', 'sale'].includes(r.badge) ? r.badge : '',
      art: int(r.art, 1, 1025),
      active: r.active !== false,
      sort: int(r.sort, 0, 9999),
    };
    if (!pkg.gold && !pkg.silver && !pkg.premiumDays && !pkg.tickets.length) continue;
    seen.add(id); out.push(pkg);
  }
  return out.length ? out.sort((a, b) => a.sort - b.sort) : DEFAULT_STORE_PACKAGES.map(x => ({ ...x }));
}

// What the player receives, as display lines (banner titles injected).
export function grantLines(pkg: StorePackage, bannerTitle: (id: string) => string): string[] {
  const lines: string[] = [];
  if (pkg.premiumDays) lines.push(`פרימיום ל־${pkg.premiumDays} ימים`);
  if (pkg.gold) lines.push(`${pkg.gold.toLocaleString('he-IL')} זהב`);
  if (pkg.silver) lines.push(`${pkg.silver.toLocaleString('he-IL')} כסף`);
  for (const t of pkg.tickets) lines.push(`${t.qty} כרטיסי ${bannerTitle(t.bannerId)}`);
  return lines;
}

// Savings vs the worst unit price in the same single-currency family
// (gold per ₪, silver per ₪, premium day per ₪, ticket per ₪ within the
// same banner). Combo packages compare against buying parts separately
// at base unit prices. Returns 0 when there is nothing to compare.
export function savingsPct(pkg: StorePackage, all: StorePackage[]): number {
  const active = all.filter(x => x.active);
  const unit = (pick: (x: StorePackage) => number, same?: (x: StorePackage) => boolean) => {
    const rows = active.filter(x => pick(x) > 0 && x.priceIls > 0 && (!same || same(x))
      && x.category !== 'combo');
    if (!rows.length) return 0;
    return Math.max(...rows.map(x => x.priceIls / pick(x))); // worst ₪ per unit
  };
  let separate = 0;
  if (pkg.gold) separate += pkg.gold * unit(x => x.gold);
  if (pkg.silver) separate += pkg.silver * unit(x => x.silver);
  if (pkg.premiumDays) separate += pkg.premiumDays * unit(x => x.premiumDays);
  for (const t of pkg.tickets)
    separate += t.qty * unit(
      x => x.tickets.filter(y => y.bannerId === t.bannerId).reduce((s, y) => s + y.qty, 0),
      x => x.tickets.every(y => y.bannerId === t.bannerId));
  if (separate <= pkg.priceIls) return 0;
  return Math.round((1 - pkg.priceIls / separate) * 100);
}

// ---- checkout input: quantity, gift, terms (pure) ----
export const MAX_QTY = 10;
export interface CheckoutInput { qty: number; giftUsername: string; termsAccepted: boolean }
export function validateCheckoutInput(body: any):
  { ok: true; input: CheckoutInput } | { ok: false; error: string } {
  const qtyRaw = body?.qty === undefined ? 1 : Number(body.qty);
  if (!Number.isInteger(qtyRaw) || qtyRaw < 1 || qtyRaw > MAX_QTY)
    return { ok: false, error: `כמות לא תקינה — אפשר בין 1 ל־${MAX_QTY} יחידות` };
  if (body?.termsAccepted !== true)
    return { ok: false,
      error: 'כדי להמשיך צריך לאשר את תנאי הרכישה וביטול העסקה' };
  const giftUsername = String(body?.giftUsername || '').trim().slice(0, 40);
  return { ok: true, input: { qty: qtyRaw, giftUsername, termsAccepted: true } };
}

// Order snapshot for qty units: contents and price scale together,
// computed here on the server — the client never sends an amount.
export function scalePackage(pkg: StorePackage, qty: number): StorePackage {
  const q = Math.max(1, Math.min(MAX_QTY, Math.floor(qty) || 1));
  return { ...pkg,
    priceIls: roundIls(pkg.priceIls * q),
    priceBefore: pkg.priceBefore ? roundIls(pkg.priceBefore * q) : 0,
    gold: pkg.gold * q, silver: pkg.silver * q,
    premiumDays: pkg.premiumDays * q,
    tickets: pkg.tickets.map(t => ({ ...t, qty: t.qty * q })) };
}

export const discountPct = (pkg: StorePackage): number =>
  pkg.priceBefore > pkg.priceIls && pkg.priceBefore > 0
    ? Math.round((1 - pkg.priceIls / pkg.priceBefore) * 100) : 0;

// ---- PayPal capture verification (pure) ----
// The capture response must be COMPLETED, for the exact amount+currency
// of our order row, and reference our order id (custom_id / invoice_id).
export interface CaptureCheck { ok: boolean; reason: string; captureId: string }
export function verifyCapture(capture: any, expected: {
  amountIls: number; currency: string; orderId: string;
}): CaptureCheck {
  const unit = capture?.purchase_units?.[0];
  const cap = unit?.payments?.captures?.[0];
  const captureId = String(cap?.id || '');
  if (capture?.status !== 'COMPLETED' || cap?.status !== 'COMPLETED')
    return { ok: false, reason: 'status', captureId };
  const amount = Number(cap?.amount?.value);
  const currency = String(cap?.amount?.currency_code || '');
  if (currency !== expected.currency) return { ok: false, reason: 'currency', captureId };
  if (!Number.isFinite(amount) || Math.abs(amount - expected.amountIls) > 0.005)
    return { ok: false, reason: 'amount', captureId };
  const ref = String(unit?.custom_id || unit?.invoice_id || cap?.custom_id || '');
  if (ref && ref !== expected.orderId) return { ok: false, reason: 'reference', captureId };
  return { ok: true, reason: '', captureId };
}

export const ORDER_STATUSES = ['created', 'approved', 'granted', 'failed', 'cancelled'] as const;
export type OrderStatus = typeof ORDER_STATUSES[number];
// Only these transitions may grant — the DB update is conditional on the
// current status, so a replayed capture can never grant twice.
export const canGrant = (status: string) => status === 'created' || status === 'approved';
