// Real-money store page (עמוד רכישה): big banner, category row, package
// cards, balance strip, purchase confirmation with PayPal, history.
// Prices/content come from the server only; checkout creates the order
// server-side and grants only after a verified capture there.
import React, { useEffect, useState } from 'react';
import { api, fmt, fmtDate, fmtDateTime, artwork, itemSprite, Icon,
  CurrencyIcon, Modal, Empty, SectionTitle, Ltr } from './lib';

const BADGE_HE: any = { popular: 'פופולרי', best: 'משתלם', new: 'חדש', sale: 'מבצע' };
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

export function StoreView({ ctx }: any) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [cat, setCat] = useState('all');
  const [confirm, setConfirm] = useState<any>(null); // package
  const [done, setDone] = useState<any>(null);       // {title, lines}
  const [notice, setNotice] = useState('');
  const load = () => api('/api/store').then(setData)
    .catch((e: any) => setError(e.message));
  useEffect(() => { load(); }, []);
  // Return from PayPal approval: capture server-side (verified, granted
  // once) or mark cancelled, then clean the URL.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const kind = q.get('paypal'); const orderId = q.get('order') || '';
    if (!kind || !orderId) return;
    window.history.replaceState(null, '', window.location.pathname);
    if (kind === 'cancel') {
      api(`/api/store/orders/${encodeURIComponent(orderId)}/cancel`,
        { body: {} }).catch(() => {});
      setNotice('התשלום בוטל ב־PayPal — לא חויבת.');
    } else if (kind === 'return') {
      setNotice('מאמת את התשלום מול PayPal…');
      api(`/api/store/orders/${encodeURIComponent(orderId)}/capture`, { body: {} })
        .then((r: any) => { setNotice(''); setDone(r); load(); ctx.refresh(); })
        .catch((e: any) => setNotice(e.message
          || 'התשלום לא הושלם — אם חויבת, פנה לאדמין עם מספר ההזמנה.'));
    }
  }, []);
  if (error) return <section className="card"><Empty icon="alert" text={error} /></section>;
  if (!data) return <section className="card"><p className="muted center">טוען חנות…</p></section>;
  const bal = data.balance;
  const shown = data.packages.filter((x: any) => cat === 'all' || x.category === cat);
  const recommended = data.packages.find((x: any) => x.badge === 'popular')
    || data.packages[0];
  const premiumPkgs = shown.filter((x: any) => x.category === 'premium');
  const restPkgs = shown.filter((x: any) => x.category !== 'premium');
  const ben = data.benefits || { dailySilver: 1000, dailyGold: 2 };
  const card = (pkg: any, idx: number, spot = false) => (
    <article key={pkg.id}
      style={{ animationDelay: `${Math.min(idx, 11) * 70}ms` }}
      className={`store-card cat-${pkg.category} ${spot ? 'spot' : ''} `
        + `${pkg.badge === 'popular' ? 'featured' : ''} `
        + `${pkg.badge === 'best' ? 'best-card' : ''}`}>
      <span className="store-card-shine" aria-hidden />
      {pkg.badge && <span className={`store-badge ${pkg.badge}`}>
        <Icon name={pkg.badge === 'best' ? 'trophy' : pkg.badge === 'sale' ? 'gift' : 'flame'} size={14} />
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
      {spot && pkg.premiumDays > 0 && (
        <p className="store-perday">≈ <Ltr>{ils(pkg.priceIls / pkg.premiumDays)}</Ltr> ליום
          {' '}· בונוס יומי {fmt(ben.dailySilver)} כסף + {ben.dailyGold} זהב</p>)}
      <div className="store-price">
        {pkg.priceBefore > pkg.priceIls &&
          <s className="store-price-before"><Ltr>{ils(pkg.priceBefore)}</Ltr></s>}
        <Ltr>{ils(pkg.priceIls)}</Ltr></div>
      <button className={`btn store-buy ${spot ? 'gold-btn join' : 'primary'}`}
        disabled={!data.paypal.enabled}
        onClick={() => setConfirm(pkg)}>
        {spot
          ? <><Icon name="crown" size={18} /> להצטרף | <Ltr>{ils(pkg.priceIls)}</Ltr></>
          : <><Icon name="cart" size={18} />
            {data.paypal.enabled ? 'רכישה ב־PayPal' : 'התשלום ייפתח בקרוב'}</>}
      </button>
      {spot && !data.paypal.enabled &&
        <p className="muted center store-join-note">התשלום ייפתח בקרוב</p>}
    </article>);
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

      {notice && <p className="store-soon" role="status">
        <Icon name="bolt" size={17} /> {notice}</p>}
      {!data.paypal.enabled && (
        <p className="store-soon" role="status">
          <Icon name="clock" size={17} />
          התשלום ייפתח בקרוב — החבילות והמחירים כבר כאן, והרכישה תיפתח
          ברגע שהחנות תחובר ל־PayPal.
        </p>)}

      <section className="store-benefits" aria-label="הטבות פרימיום">
        <div className="store-benefits-head">
          <Icon name="star" size={20} />
          <b>{bal.isPremium
            ? `הפרימיום שלך פעיל עד ${fmtDate(bal.premiumUntil)}`
            : 'מה נותן פרימיום?'}</b>
          <span className="muted">{bal.isPremium
            ? 'אפשר להאריך בכל זמן — הימים מתווספים לסוף התקופה.'
            : 'הטבות פעילות כל עוד הפרימיום בתוקף.'}</span>
        </div>
        <div className="store-benefits-row">
          <span className="store-benefit"><Icon name="compass" size={22} />
            <b>אזור פרימיום</b><small>אזור ציד בלעדי למנויים</small></span>
          <span className="store-benefit"><Icon name="gift" size={22} />
            <b>בונוס יומי</b>
            <small>{fmt(ben.dailySilver)} כסף + {ben.dailyGold} זהב בכל יום</small></span>
          <span className="store-benefit"><Icon name="crown" size={22} />
            <b>מסגרת זהב</b><small>מסגרת מלכותית לפרופיל</small></span>
        </div>
      </section>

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

      {premiumPkgs.length > 0 && (
        <>
          <div className="store-section-head">
            <span className="store-section-icon"><Icon name="crown" size={24} /></span>
            <div><h3>פרימיום</h3>
              <p>אזור פרימיום, בונוס יומי ומסגרת זהב — בחר תקופה.</p></div>
          </div>
          <div className="store-grid spot-grid">
            {premiumPkgs.map((pkg: any, i: number) => card(pkg, i, true))}
          </div>
        </>)}
      {restPkgs.length > 0 && (
        <>
          <div className="store-section-head">
            <span className="store-section-icon gift"><Icon name="gift" size={24} /></span>
            <div><h3>חבילות</h3>
              <p>הכי הרבה בשביל הכסף — זהב, כסף וכרטיסי זימון.</p></div>
          </div>
          <div className="store-grid">
            {restPkgs.map((pkg: any, i: number) => card(pkg, i))}
          </div>
        </>)}
      {!shown.length && <Empty icon="cart" text="אין חבילות בקטגוריה הזו כרגע" />}
      {data.bitNote && <p className="store-bit-note">
        <Icon name="chat" size={16} /> {data.bitNote}</p>}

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
        <CheckoutModal pkg={confirm} balance={bal} bitNote={data.bitNote}
          terms={data.terms} close={() => setConfirm(null)} />)}
      {done && (
        <Modal title="הרכישה הושלמה" onClose={() => setDone(null)}>
          <div className="store-done">
            <span className="store-done-art"><img src={itemSprite('master-ball')} alt="" /></span>
            <h3>{done.title}</h3>
            <ul className="store-lines">
              {done.lines.map((l: string, i: number) => <li key={i}>{l}</li>)}
            </ul>
            <p className="muted">{done.giftUsername
              ? `המתנה הוענקה ל־${done.giftUsername}. תודה על התמיכה במשחק!`
              : 'הכול נוסף לחשבון שלך. תודה על התמיכה במשחק!'}</p>
            <button className="btn primary" onClick={() => setDone(null)}>מעולה</button>
          </div>
        </Modal>)}
    </div>
  );
}

// Detailed confirmation card (reference-level detail, our style):
// package art + price, quantity, gift to another player, discount line,
// itemized contents, mandatory terms, then OUR designed continue button
// which creates the order server-side and redirects to PayPal approval.
// Capture + grant happen server-side on return, exactly once.
function CheckoutModal({ pkg, balance, bitNote, terms, close }: any) {
  const [qty, setQty] = useState(1);
  const [gift, setGift] = useState(false);
  const [giftName, setGiftName] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const total = Math.round(pkg.priceIls * qty * 100) / 100;
  const before = pkg.priceBefore > pkg.priceIls
    ? Math.round(pkg.priceBefore * qty * 100) / 100 : 0;
  const disc = before ? Math.round((1 - total / before) * 100) : 0;
  const items: { icon: string; text: string }[] = [];
  if (pkg.premiumDays) items.push({ icon: 'star',
    text: `${fmt(pkg.premiumDays * qty)} ימי פרימיום` });
  if (pkg.gold) items.push({ icon: 'gold',
    text: `${fmt(pkg.gold * qty)} זהב` });
  if (pkg.silver) items.push({ icon: 'silver',
    text: `${fmt(pkg.silver * qty)} כסף` });
  for (const t of pkg.tickets || []) items.push({ icon: 'egg',
    text: `${fmt(t.qty * qty)} כרטיסי ${t.title || t.bannerId}` });
  const canGo = agreed && !busy && (!gift || giftName.trim().length > 0);
  const go = async () => {
    setBusy(true); setMsg('');
    try {
      const r = await api('/api/store/orders', { body: {
        packageId: pkg.id, qty, termsAccepted: true,
        giftUsername: gift ? giftName.trim() : '' } });
      if (!r.approvalUrl) throw new Error('no approval url');
      window.location.href = r.approvalUrl;
    } catch (e: any) {
      setBusy(false);
      setMsg(e.message || 'לא הצלחנו לפתוח תשלום — נסה שוב בעוד רגע');
    }
  };
  return (
    <Modal title={pkg.title} onClose={close}>
      <div className="store-checkout">
        <div className={`store-checkout-hero cat-${pkg.category}`}>
          <span className="store-checkout-art">
            <img src={artwork(pkg.art)} alt=""
              onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
          </span>
          <div className="store-checkout-hero-text">
            <div className="store-checkout-price">
              <Ltr>{ils(total)}</Ltr>
              {before > 0 && <s><Ltr>{ils(before)}</Ltr></s>}
            </div>
            <p>{pkg.desc}</p>
          </div>
        </div>

        <div className="store-qty-row">
          <span>כמות:</span>
          <span className="store-qty">
            <button type="button" aria-label="הוסף יחידה" disabled={qty >= 10}
              onClick={() => setQty(Math.min(10, qty + 1))}>+</button>
            <b>{qty}</b>
            <button type="button" aria-label="הורד יחידה" disabled={qty <= 1}
              onClick={() => setQty(Math.max(1, qty - 1))}>−</button>
          </span>
        </div>
        <p className="muted store-checkout-fine">
          כמה יחידות בתשלום אחד — עמלת PayPal הקבועה נגבית פעם אחת, לא על כל יחידה.
        </p>

        <label className="store-check-line">
          <input type="checkbox" checked={gift}
            onChange={e => setGift(e.target.checked)} />
          <Icon name="gift" size={17} /> מתנה לשחקן אחר
        </label>
        {gift && (
          <input className="store-gift-input" dir="ltr" value={giftName}
            placeholder="שם המשתמש של השחקן" maxLength={40}
            onChange={e => setGiftName(e.target.value)} />)}

        {disc > 0 && (
          <p className="store-discount-line">
            מבצע: הנחה <Ltr>{disc}%</Ltr> — <Ltr>{ils(total)}</Ltr>
            {' '}במקום <Ltr>{ils(before)}</Ltr>
          </p>)}

        <p className="store-get-head">
          במחיר <Ltr>{ils(total)}</Ltr> {gift ? 'השחקן יקבל מיד:' : 'תקבל מיד:'}
        </p>
        <ul className="store-get-list">
          {items.map((it, i) => (
            <li key={i}>
              {it.icon === 'gold' || it.icon === 'silver'
                ? <CurrencyIcon kind={it.icon} size={20} />
                : <Icon name={it.icon} size={19} />}
              <span>{it.text}</span>
            </li>))}
        </ul>

        <div className="store-checkout-row muted">
          <span>היתרה שלך עכשיו</span>
          <span>{fmt(balance.gold)} זהב · {fmt(balance.silver)} כסף
            {balance.isPremium ? ` · פרימיום עד ${fmtDate(balance.premiumUntil)}` : ''}</span>
        </div>

        <label className="store-check-line terms">
          <input type="checkbox" checked={agreed}
            onChange={e => setAgreed(e.target.checked)} />
          <span>אני מעל גיל 18, או שההורה שלי משלם ומסכים — וקראתי את{' '}
            <button type="button" className="store-terms-link"
              onClick={e => { e.preventDefault(); setShowTerms(true); }}>
              תנאי הרכישה וביטול העסקה</button></span>
        </label>

        {msg && <p className="store-error">{msg}</p>}
        <button type="button" className="btn gold-btn store-continue"
          disabled={!canGo} onClick={go}>
          <Icon name="shield" size={19} />
          {busy ? 'מעביר ל־PayPal…' : 'המשך לתשלום ב־PayPal'}
        </button>
        <p className="muted center store-checkout-fine">
          אפשר לשלם בכרטיס אשראי דרך PayPal — לא צריך חשבון PayPal.
        </p>
        {bitNote && <p className="store-bit-note">
          <Icon name="chat" size={16} /> {bitNote}</p>}
        {showTerms && (
          <Modal title="תנאי רכישה וביטול עסקה" onClose={() => setShowTerms(false)}>
            <div className="store-terms-text">
              {String(terms || '').split(/\n\n+/).map((para: string, i: number) => (
                <p key={i}>{para}</p>))}
            </div>
          </Modal>)}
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
  const [bitNote, setBitNote] = useState('');
  const [terms, setTerms] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/api/admin/store/packages').then((r: any) => {
      setPackages(r.packages.map((x: any) => ({ ...x,
        tickets: x.tickets.map((t: any) => ({ ...t })) })));
      setBanners(r.banners); setPaypal(r.paypal); setBitNote(r.bitNote || '');
      setTerms(r.terms || '');
    }).catch((e: any) => setError(e.message));
    api('/api/admin/store/orders').then((r: any) => setOrders(r.orders))
      .catch(() => setOrders([]));
  }, []);
  const save = async () => {
    if (!packages) return;
    setBusy(true);
    try {
      const r = await api('/api/admin/store/packages',
        { method: 'PUT', body: { packages, bitNote, terms } });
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
      <fieldset className="store-edit-card store-paypal-connect">
        <legend>כיתוב ביט</legend>
        <label>טקסט שמוצג בחנות ובחלונית הרכישה
          <input value={bitNote} maxLength={160}
            onChange={e => setBitNote(e.target.value)} /></label>
      </fieldset>
      <fieldset className="store-edit-card store-paypal-connect">
        <legend>תנאי רכישה וביטול עסקה</legend>
        <label>טקסט התנאים בחלונית הרכישה (פסקאות מופרדות בשורה ריקה)
          <textarea value={terms} rows={10} maxLength={6000}
            onChange={e => setTerms(e.target.value)} /></label>
      </fieldset>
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
          <label>מחיר לפני ₪ (0 = בלי)<input type="number" min="0" step="0.1"
            value={pkg.priceBefore || 0}
            onChange={e => set(i, { priceBefore: num(e.target.value) })} /></label>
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
              <option value="sale">מבצע</option>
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
                    <td dir="ltr">@{o.username}</td>
                    <td>{o.title}{o.qty > 1 ? ` ×${o.qty}` : ''}
                      {o.giftUsername ? ` (מתנה ל־${o.giftUsername})` : ''}</td>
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
