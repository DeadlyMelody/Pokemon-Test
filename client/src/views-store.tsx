// Real-money store page (עמוד רכישה): big banner, category row, package
// cards, balance strip, purchase confirmation with PayPal, history.
// Prices/content come from the server only; checkout creates the order
// server-side and grants only after a verified capture there.
import React, { useEffect, useRef, useState } from 'react';
import { api, fmt, fmtDate, fmtDateTime, artwork, itemSprite, Icon,
  CurrencyIcon, Modal, Empty, SectionTitle, Ltr } from './lib';

const BADGE_HE: any = { popular: 'הכי פופולרי', best: 'הכי משתלם', new: 'חדש' };
const STATUS_HE: any = { created: 'נפתחה', approved: 'ממתינה לתשלום',
  granted: 'הושלמה', failed: 'נכשלה', cancelled: 'בוטלה' };
const ils = (n: number) => `₪${Number(n).toFixed(2).replace(/\.00$/, '')}`;
// Category identity: icon + accent class per store category.
const CAT_META: any = {
  all: { icon: 'sparkle' }, premium: { icon: 'crown' },
  gold: { icon: 'trophy' }, silver: { icon: 'star' },
  combo: { icon: 'gift' }, tickets: { icon: 'egg' },
};
// Deterministic sparkle field for the banner (no layout shift, no JS loop).
const SPARKS = Array.from({ length: 30 }, (_, i) => ({
  left: (i * 37 + 11) % 100, top: (i * 53 + 7) % 92,
  size: 2 + (i % 4), delay: (i % 9) * 0.37, dur: 2.2 + (i % 5) * 0.55,
}));

// Load the PayPal JS SDK once (only when the server says payments are
// configured — otherwise no third-party script ever loads).
let sdkPromise: Promise<any> | null = null;
function loadPayPalSdk(clientId: string, currency: string) {
  if ((window as any).paypal) return Promise.resolve((window as any).paypal);
  if (!sdkPromise) sdkPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}`
      + `&currency=${encodeURIComponent(currency)}&intent=capture&locale=he_IL`;
    s.onload = () => resolve((window as any).paypal);
    s.onerror = () => { sdkPromise = null; reject(new Error('sdk')); };
    document.head.appendChild(s);
  });
  return sdkPromise;
}

export function StoreView({ ctx }: any) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [cat, setCat] = useState('all');
  const [confirm, setConfirm] = useState<any>(null); // package
  const [done, setDone] = useState<any>(null);       // {title, lines}
  const load = () => api('/api/store').then(setData)
    .catch((e: any) => setError(e.message));
  useEffect(() => { load(); }, []);
  if (error) return <section className="card"><Empty icon="alert" text={error} /></section>;
  if (!data) return <section className="card"><p className="muted center">טוען חנות…</p></section>;
  const bal = data.balance;
  const shown = data.packages.filter((x: any) => cat === 'all' || x.category === cat);
  const recommended = data.packages.find((x: any) => x.badge === 'popular')
    || data.packages[0];
  return (
    <div className="store-page">
      {/* Big banner (reference-inspired, game theme): premium hero art,
          balance strip and the recommended package as the call to action. */}
      <section className="store-banner">
        <span className="store-banner-rays" aria-hidden />
        <span className="store-sparks" aria-hidden>
          {SPARKS.map((s, i) => (
            <i key={i} style={{ left: `${s.left}%`, top: `${s.top}%`,
              width: s.size, height: s.size,
              animationDelay: `${s.delay}s`, animationDuration: `${s.dur}s` }} />))}
        </span>
        <span className="store-banner-ghost" aria-hidden>
          <img src={artwork(384)} alt="" /></span>
        <span className="store-float f1" aria-hidden>
          <img src={itemSprite('nugget')} alt="" /></span>
        <span className="store-float f2" aria-hidden>
          <img src={itemSprite('master-ball')} alt="" /></span>
        <span className="store-float f3" aria-hidden>
          <img src={itemSprite('rare-candy')} alt="" /></span>
        <span className="store-float f4" aria-hidden>
          <img src={itemSprite('star-piece')} alt="" /></span>
        <span className="store-float f5" aria-hidden>
          <img src={itemSprite('gold-bottle-cap')} alt="" /></span>
        <div className="store-banner-text">
          <span className="store-kicker">
            <Icon name="sparkle" size={14} /> חנות PokeNerds</span>
          <h2>שדרג את <em>ההרפתקה</em> שלך</h2>
          <p>פרימיום, זהב, כסף וכרטיסי זימון — תשלום מאובטח ב־PayPal,
            והכול נכנס לחשבון מיד אחרי התשלום.</p>
          {recommended && (
            <button className="btn gold-btn store-banner-cta"
              disabled={!data.paypal.enabled}
              onClick={() => setConfirm(recommended)}>
              <Icon name="crown" size={19} />
              {data.paypal.enabled
                ? <>{recommended.title} · <Ltr>{ils(recommended.priceIls)}</Ltr></>
                : 'התשלום ייפתח בקרוב'}
            </button>)}
        </div>
        <span className="store-banner-art" aria-hidden>
          <span className="store-banner-halo" />
          <img className="store-banner-main" src={artwork(384)} alt="" />
          <img className="store-banner-side" src={artwork(151)} alt="" />
        </span>
        <div className="store-balance" aria-label="היתרה שלך">
          <span><CurrencyIcon kind="gold" size={20} /> <b>{fmt(bal.gold)}</b> זהב</span>
          <span><CurrencyIcon kind="silver" size={20} /> <b>{fmt(bal.silver)}</b> כסף</span>
          <span className={bal.isPremium ? 'on' : ''}>
            <Icon name="star" size={18} />
            {bal.isPremium ? `פרימיום עד ${fmtDate(bal.premiumUntil)}` : 'אין פרימיום פעיל'}
          </span>
        </div>
      </section>

      {!data.paypal.enabled && (
        <p className="store-soon" role="status">
          <Icon name="clock" size={17} />
          התשלום ייפתח בקרוב — החבילות והמחירים כבר כאן, והרכישה תיפתח
          ברגע שהחנות תחובר ל־PayPal.
        </p>)}

      <div className="store-trust" aria-label="למה לקנות כאן">
        <span><Icon name="shield" size={19} /> תשלום מאובטח ב־PayPal</span>
        <span><Icon name="bolt" size={19} /> הענקה מיידית לחשבון</span>
        <span><Icon name="check" size={19} /> בלי פרטי אשראי במשחק</span>
        <span><Icon name="list" size={19} /> היסטוריית רכישות מלאה</span>
      </div>

      <nav className="store-cats" aria-label="קטגוריות חנות">
        {data.categories.map((c: any) => (
          <button key={c.id}
            className={`store-cat cat-${c.id} ${cat === c.id ? 'active' : ''}`}
            onClick={() => setCat(c.id)}>
            <Icon name={CAT_META[c.id]?.icon || 'sparkle'} size={18} />
            {c.he}
          </button>))}
      </nav>

      <div className="store-grid">
        {shown.map((pkg: any, idx: number) => (
          <article key={pkg.id}
            style={{ animationDelay: `${Math.min(idx, 11) * 70}ms` }}
            className={`store-card cat-${pkg.category} `
              + `${pkg.badge === 'popular' ? 'featured' : ''} `
              + `${pkg.badge === 'best' ? 'best-card' : ''}`}>
            <span className="store-card-shine" aria-hidden />
            {pkg.badge && <span className={`store-badge ${pkg.badge}`}>
              <Icon name={pkg.badge === 'best' ? 'trophy' : 'flame'} size={14} />
              {BADGE_HE[pkg.badge]}</span>}
            {pkg.savingsPct > 0 && <span className="store-save">
              חיסכון <Ltr>{pkg.savingsPct}%</Ltr></span>}
            <span className="store-card-art">
              <span className="store-card-ring" aria-hidden />
              <img className="store-card-ghost" src={artwork(pkg.art)} alt=""
                aria-hidden loading="lazy" />
              <img className="store-card-main" src={artwork(pkg.art)} alt=""
                loading="lazy"
                onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
              <span className="store-card-coin" aria-hidden>
                {pkg.category === 'silver'
                  ? <CurrencyIcon kind="silver" size={30} />
                  : pkg.category === 'tickets'
                    ? <img src={itemSprite('master-ball')} alt="" />
                    : <CurrencyIcon kind="gold" size={30} />}
              </span>
            </span>
            <h3>{pkg.title}</h3>
            <p className="store-card-desc">{pkg.desc}</p>
            <ul className="store-lines">
              {pkg.lines.map((l: string, i: number) => (
                <li key={i}><Icon name="check" size={15} /> {l}</li>))}
            </ul>
            <div className="store-price"><Ltr>{ils(pkg.priceIls)}</Ltr></div>
            <button className="btn primary store-buy"
              disabled={!data.paypal.enabled}
              onClick={() => setConfirm(pkg)}>
              <Icon name="cart" size={18} />
              {data.paypal.enabled ? 'רכישה ב־PayPal' : 'התשלום ייפתח בקרוב'}
            </button>
          </article>))}
        {!shown.length && <Empty icon="cart" text="אין חבילות בקטגוריה הזו כרגע" />}
      </div>

      <section className="card store-history">
        <SectionTitle icon="clock">הרכישות שלי</SectionTitle>
        {!data.history.length
          ? <p className="muted">עוד לא ביצעת רכישות. כשתקנה חבילה, היא תופיע כאן.</p>
          : (
            <div className="admin-table-wrap"><table className="admin-table">
              <thead><tr><th>חבילה</th><th>מה קיבלת</th><th>מחיר</th>
                <th>סטטוס</th><th>תאריך</th></tr></thead>
              <tbody>
                {data.history.map((h: any) => (
                  <tr key={h.id}>
                    <td><b>{h.title}</b></td>
                    <td>{h.lines.join(' · ') || '—'}</td>
                    <td dir="ltr" style={{ textAlign: 'end' }}>{ils(h.amountIls)}</td>
                    <td>{STATUS_HE[h.status] || h.status}</td>
                    <td>{fmtDateTime(h.grantedAt || h.createdAt)}</td>
                  </tr>))}
              </tbody>
            </table></div>)}
        <p className="muted store-note">
          התשלום מתבצע ב־PayPal בלבד — פרטי כרטיס אשראי לא עוברים דרך
          המשחק. ההענקה לחשבון מתבצעת רק אחרי אישור תשלום מלא מ־PayPal.
        </p>
      </section>

      {confirm && (
        <CheckoutModal pkg={confirm} paypal={data.paypal} balance={bal}
          close={() => setConfirm(null)}
          onDone={(r: any) => { setConfirm(null); setDone(r); load(); ctx.refresh(); }} />)}
      {done && (
        <Modal title="הרכישה הושלמה" onClose={() => setDone(null)}>
          <div className="store-done">
            <span className="store-done-art"><img src={itemSprite('master-ball')} alt="" /></span>
            <h3>{done.title}</h3>
            <ul className="store-lines">
              {done.lines.map((l: string, i: number) => <li key={i}>{l}</li>)}
            </ul>
            <p className="muted">הכול נוסף לחשבון שלך. תודה על התמיכה במשחק!</p>
            <button className="btn primary" onClick={() => setDone(null)}>מעולה</button>
          </div>
        </Modal>)}
    </div>
  );
}

// Confirmation summary first, then the PayPal button. The order is
// created server-side (price from the server); onApprove captures
// server-side too — the client never decides amount or granting.
function CheckoutModal({ pkg, paypal, balance, close, onDone }: any) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'paying' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  const orderRef = useRef<string>('');
  useEffect(() => {
    let dead = false;
    setState('loading');
    loadPayPalSdk(paypal.clientId, paypal.currency).then((pp: any) => {
      if (dead || !hostRef.current) return;
      hostRef.current.innerHTML = '';
      pp.Buttons({
        style: { layout: 'vertical', color: 'gold', shape: 'pill', label: 'pay' },
        createOrder: async () => {
          const r = await api('/api/store/orders', { body: { packageId: pkg.id } });
          orderRef.current = r.orderId;
          return r.paypalOrderId;
        },
        onApprove: async () => {
          setState('paying'); setMsg('מאמת תשלום ומעניק לחשבון…');
          try {
            const r = await api(`/api/store/orders/${orderRef.current}/capture`,
              { body: {} });
            onDone(r);
          } catch (e: any) {
            setState('error');
            setMsg(e.message || 'התשלום לא הושלם — נסה שוב');
          }
        },
        onCancel: () => {
          if (orderRef.current)
            api(`/api/store/orders/${orderRef.current}/cancel`, { body: {} }).catch(() => {});
          setState('idle'); setMsg('התשלום בוטל — לא חויבת.');
        },
        onError: () => { setState('error');
          setMsg('משהו השתבש מול PayPal — לא חויבת. נסה שוב בעוד רגע.'); },
      }).render(hostRef.current).then(() => { if (!dead) setState('idle'); });
    }).catch(() => { if (!dead) { setState('error');
      setMsg('לא הצלחנו לטעון את PayPal — בדוק חיבור ונסה שוב.'); } });
    return () => { dead = true; };
  }, [pkg.id]);
  return (
    <Modal title={`רכישת ${pkg.title}`} onClose={close}>
      <div className="store-checkout">
        <p>מה תקבל מיד אחרי התשלום:</p>
        <ul className="store-lines">
          {pkg.lines.map((l: string, i: number) => <li key={i}>{l}</li>)}
        </ul>
        <div className="store-checkout-row">
          <span>סך הכול לתשלום</span>
          <b dir="ltr">{ils(pkg.priceIls)}</b>
        </div>
        <div className="store-checkout-row muted">
          <span>היתרה שלך עכשיו</span>
          <span>{fmt(balance.gold)} זהב · {fmt(balance.silver)} כסף
            {balance.isPremium ? ` · פרימיום עד ${fmtDate(balance.premiumUntil)}` : ''}</span>
        </div>
        {state === 'loading' && <p className="muted center">טוען PayPal…</p>}
        {state === 'paying' && <p className="muted center">{msg}</p>}
        {msg && state !== 'paying' && (
          <p className={state === 'error' ? 'store-error' : 'muted center'}>{msg}</p>)}
        <div ref={hostRef} className="store-paypal-host" dir="ltr" />
        <p className="muted store-note">
          בלחיצה על כפתור PayPal תועבר לאישור התשלום בחשבון ה־PayPal שלך.
          ההענקה מתבצעת רק אחרי אישור מלא, ופעם אחת בלבד לכל הזמנה.
        </p>
      </div>
    </Modal>
  );
}

// ---- PayPal connection form (admin only; secret is write-only) ----
function PayPalConnect({ say }: any) {
  const [status, setStatus] = useState<any>(null);
  const [clientId, setClientId] = useState('');
  const [secret, setSecret] = useState('');
  const [env, setEnv] = useState('sandbox');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const load = () => api('/api/admin/store/paypal')
    .then((r: any) => { setStatus(r.paypal);
      if (r.paypal?.env) setEnv(r.paypal.env); })
    .catch((e: any) => setMsg(e.message));
  useEffect(() => { load(); }, []);
  const act = async (kind: string, fn: () => Promise<any>) => {
    setBusy(kind); setMsg('');
    try { await fn(); } catch (e: any) { setMsg(e.message); }
    setBusy('');
  };
  const save = () => act('save', async () => {
    const r = await api('/api/admin/store/paypal',
      { method: 'PUT', body: { clientId, secret, env } });
    setStatus(r.paypal); setSecret('');
    say('PayPal חובר — כפתורי הרכישה פתוחים', 'success');
    setMsg('נשמר. מומלץ ללחוץ "בדיקת חיבור" לוודא שהפרטים נכונים.');
  });
  const test = () => act('test', async () => {
    const body = clientId || secret ? { clientId, secret, env } : {};
    const r = await api('/api/admin/store/paypal/test', { body });
    setMsg(r.message);
  });
  const disconnect = () => act('disconnect', async () => {
    const r = await api('/api/admin/store/paypal', { method: 'DELETE' });
    setStatus(r.paypal); setClientId(''); setSecret('');
    say('PayPal נותק — הרכישה סגורה לשחקנים', 'success');
  });
  return (
    <fieldset className="store-edit-card store-paypal-connect">
      <legend>חיבור PayPal</legend>
      <p className="muted">
        {status?.enabled
          ? <>מחובר במצב <b>{status.env === 'live' ? 'Live — כסף אמיתי' : 'Sandbox — בדיקה'}</b>
            {' '}· Client ID: <span dir="ltr">{status.clientIdMasked}</span>
            {status.source === 'env' ? ' · מוגדר בשרת' : ''}</>
          : 'עדיין לא מחובר — כפתורי הרכישה סגורים לשחקנים.'}
      </p>
      <ol className="muted store-paypal-steps">
        <li>נכנסים ל־<span dir="ltr">developer.paypal.com</span> עם חשבון ה־PayPal העסקי.</li>
        <li>Apps &amp; Credentials ← Create App בשם PokeNerds.</li>
        <li>מעתיקים את ה־Client ID וה־Secret לכאן. מתחילים במצב Sandbox לבדיקה,
          ואחרי רכישת בדיקה מוצלחת עוברים ל־Live עם הפרטים של לשונית Live.</li>
      </ol>
      <label>Client ID
        <input dir="ltr" autoComplete="off" value={clientId}
          placeholder={status?.enabled ? status.clientIdMasked : ''}
          onChange={e => setClientId(e.target.value)} /></label>
      <label>Secret (לא מוצג אחרי שמירה)
        <input dir="ltr" type="password" autoComplete="new-password"
          value={secret} onChange={e => setSecret(e.target.value)} /></label>
      <label>מצב
        <select value={env} onChange={e => setEnv(e.target.value)}>
          <option value="sandbox">Sandbox — בדיקה, בלי כסף אמיתי</option>
          <option value="live">Live — כסף אמיתי</option>
        </select></label>
      <div className="store-paypal-actions">
        <button type="button" className="btn primary"
          disabled={!!busy || !clientId || !secret} onClick={save}>
          {busy === 'save' ? 'שומר…' : 'שמור וחבר'}</button>
        <button type="button" className="btn" disabled={!!busy} onClick={test}>
          {busy === 'test' ? 'בודק…' : 'בדיקת חיבור'}</button>
        {status?.enabled && status.source === 'db' && (
          <button type="button" className="btn ghost"
            disabled={!!busy} onClick={disconnect}>ניתוק</button>)}
      </div>
      {msg && <p className="muted">{msg}</p>}
    </fieldset>
  );
}

// ---- Admin package editor (ערוך עמוד של החנות + טאב אדמין) ----
export function StoreEditor({ say, onSaved, registerSaveAll }: any) {
  const [packages, setPackages] = useState<any[] | null>(null);
  const [banners, setBanners] = useState<any[]>([]);
  const [paypal, setPaypal] = useState<any>(null);
  const [orders, setOrders] = useState<any[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/api/admin/store/packages').then((r: any) => {
      setPackages(r.packages.map((x: any) => ({ ...x,
        tickets: x.tickets.map((t: any) => ({ ...t })) })));
      setBanners(r.banners); setPaypal(r.paypal);
    }).catch((e: any) => setError(e.message));
    api('/api/admin/store/orders').then((r: any) => setOrders(r.orders))
      .catch(() => setOrders([]));
  }, []);
  const save = async () => {
    if (!packages) return;
    setBusy(true);
    try {
      const r = await api('/api/admin/store/packages',
        { method: 'PUT', body: { packages } });
      setPackages(r.packages); say('חבילות החנות נשמרו', 'success'); onSaved?.();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy(false);
  };
  useEffect(() => { registerSaveAll?.(save, ['חבילות חנות']); });
  if (error) return <p className="store-error">{error}</p>;
  if (!packages) return <p className="muted">טוען חבילות…</p>;
  const set = (i: number, patch: any) =>
    setPackages(packages.map((x, j) => j === i ? { ...x, ...patch } : x));
  const num = (v: string) => Number(v) || 0;
  return (
    <div className="store-editor">
      <PayPalConnect say={say} />
      <p className="muted">
        מחירים בשקלים. חבילה כבויה לא מוצגת לשחקנים. ההענקה והמחיר
        נקבעים בשרת בלבד — שינוי כאן חל על רכישות חדשות.
      </p>
      {packages.map((pkg, i) => (
        <fieldset key={pkg.id} className="store-edit-card">
          <legend>{pkg.title} <small dir="ltr">({pkg.id})</small></legend>
          <label>שם<input value={pkg.title}
            onChange={e => set(i, { title: e.target.value })} /></label>
          <label>תיאור<input value={pkg.desc}
            onChange={e => set(i, { desc: e.target.value })} /></label>
          <label>קטגוריה
            <select value={pkg.category}
              onChange={e => set(i, { category: e.target.value })}>
              <option value="premium">פרימיום</option>
              <option value="gold">זהב</option>
              <option value="silver">כסף</option>
              <option value="combo">משולבת</option>
              <option value="tickets">כרטיסי זימון</option>
            </select></label>
          <label>מחיר ₪<input type="number" min="1" step="0.1" value={pkg.priceIls}
            onChange={e => set(i, { priceIls: num(e.target.value) })} /></label>
          <label>זהב<input type="number" min="0" value={pkg.gold}
            onChange={e => set(i, { gold: num(e.target.value) })} /></label>
          <label>כסף<input type="number" min="0" value={pkg.silver}
            onChange={e => set(i, { silver: num(e.target.value) })} /></label>
          <label>ימי פרימיום<input type="number" min="0" value={pkg.premiumDays}
            onChange={e => set(i, { premiumDays: num(e.target.value) })} /></label>
          <label>תג
            <select value={pkg.badge} onChange={e => set(i, { badge: e.target.value })}>
              <option value="">בלי תג</option>
              <option value="popular">הכי פופולרי</option>
              <option value="best">הכי משתלם</option>
              <option value="new">חדש</option>
            </select></label>
          <label>סדר<input type="number" value={pkg.sort}
            onChange={e => set(i, { sort: num(e.target.value) })} /></label>
          <label>ארט (מס׳ פוקימון)<input type="number" min="1" max="1025" value={pkg.art}
            onChange={e => set(i, { art: num(e.target.value) })} /></label>
          <label className="store-edit-check">
            <input type="checkbox" checked={pkg.active}
              onChange={e => set(i, { active: e.target.checked })} /> פעילה בחנות
          </label>
          <div className="store-edit-tickets">
            <b>כרטיסי זימון</b>
            {pkg.tickets.map((t: any, j: number) => (
              <span key={j} className="store-edit-ticket">
                <select value={t.bannerId} onChange={e => set(i, {
                  tickets: pkg.tickets.map((y: any, k: number) =>
                    k === j ? { ...y, bannerId: e.target.value } : y) })}>
                  {banners.map(b => <option key={b.id} value={b.id}>{b.title}</option>)}
                </select>
                <input type="number" min="0" value={t.qty} aria-label="כמות כרטיסים"
                  onChange={e => set(i, { tickets: pkg.tickets.map((y: any, k: number) =>
                    k === j ? { ...y, qty: num(e.target.value) } : y) })} />
                <button type="button" className="btn small ghost"
                  onClick={() => set(i, {
                    tickets: pkg.tickets.filter((_: any, k: number) => k !== j) })}>
                  הסר</button>
              </span>))}
            <button type="button" className="btn small"
              onClick={() => set(i, { tickets: [...pkg.tickets,
                { bannerId: banners[0]?.id || 'legendary', qty: 1 }] })}>
              + כרטיסים</button>
          </div>
        </fieldset>))}
      <button className="btn primary" disabled={busy} onClick={save}>
        שמור חבילות</button>
      {orders && (
        <>
          <SectionTitle icon="cart">הזמנות אחרונות</SectionTitle>
          {!orders.length ? <p className="muted">אין הזמנות עדיין.</p> : (
            <div className="admin-table-wrap"><table className="admin-table">
              <thead><tr><th>שחקן</th><th>חבילה</th><th>מחיר</th>
                <th>סטטוס</th><th>תאריך</th></tr></thead>
              <tbody>
                {orders.map((o: any) => (
                  <tr key={o.id}>
                    <td dir="ltr">@{o.username}</td><td>{o.title}</td>
                    <td dir="ltr" style={{ textAlign: 'end' }}>{ils(o.amountIls)}</td>
                    <td>{STATUS_HE[o.status] || o.status}</td>
                    <td>{fmtDateTime(o.grantedAt || o.createdAt)}</td>
                  </tr>))}
              </tbody>
            </table></div>)}
        </>)}
    </div>
  );
}
