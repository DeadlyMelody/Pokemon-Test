// Summoning (gacha banners): banner stage, ticket pulls with a
// cinematic portal reveal, odds/pool info, history, and the admin
// banner editor (inside ערוך עמוד, admin only — server enforces).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, fmt, Icon, CurrencyIcon, PageHead, Modal, TypeBadges, GradeBadge,
  EditorSelect, confirmDialog, capName, itemSprite, fmtDateTime } from './lib';

const TIERS = ['S', 'A', 'B', 'C', 'D'];
const TIER_RANK: any = { D: 0, C: 1, B: 2, A: 3, S: 4 };
const DROP_HE: any = {
  starter: 'ניצחון על פוקימון מקו התחלתי (כולל צורות מפותחות) בקרב שדה',
  pseudo: 'ניצחון על פסאודו־אגדי (כל קו ההתפתחות) בקרב שדה',
  legendary: 'ניצחון על פוקימון אגדי בקרב שדה',
  mythical: 'ניצחון על פוקימון מיתולוגי בקרב שדה',
  any: 'כל ניצחון בקרב שדה',
  none: 'לא נופל מקרבות',
};
const bestTierOf = (results: any[]) =>
  results.reduce((best, r) => TIER_RANK[r.tier] > TIER_RANK[best] ? r.tier : best, 'D');

function countdownText(endsAt: number, nowMs: number) {
  const left = endsAt - nowMs;
  if (left <= 0) return 'הבאנר הסתיים';
  const d = Math.floor(left / 86400000);
  const h = Math.floor(left / 3600000) % 24;
  const m = Math.floor(left / 60000) % 60;
  const s = Math.floor(left / 1000) % 60;
  return d > 0 ? `נותרו ${d} ימים ו־${h} שעות`
    : `נותרו ${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function ResultCard({ r, big }: any) {
  return (
    <div className={`summon-result tier-${r.tier} ${big ? 'big' : ''} ${r.shiny ? 'shiny' : ''}`}>
      <span className="summon-result-glow" aria-hidden />
      {r.isNew && <span className="summon-new-badge">חדש!</span>}
      {r.featured && <span className="summon-featured-badge">Rate-Up</span>}
      <span className={`summon-tier-badge tier-${r.tier}`}>{r.tier}</span>
      {r.kind === 'pokemon' ? <>
        <img className="summon-result-art" src={r.artwork} alt={capName(r.name)} loading="lazy"
          onError={(e: any) => { e.currentTarget.src = r.sprite || itemSprite('poke-ball'); }} />
        <b className="summon-result-name">{capName(r.name)}{r.shiny ? ' ✨' : ''}</b>
        <span className="summon-result-sub">
          <TypeBadges types={r.types} />
          <span>Lv.{r.level}</span>
          <GradeBadge grade={r.ivGrade || r.tier} pct={r.ivPercent} />
        </span>
        <small className="summon-result-loc">
          {r.shiny ? 'שייני! · ' : ''}{r.location === 'team' ? 'הצטרף לצוות' : 'נשלח ל־PC'}
        </small>
      </> : <>
        <img className="summon-result-art item" src={r.sprite || itemSprite(r.itemId)}
          alt={r.he} loading="lazy"
          onError={(e: any) => { e.currentTarget.src = itemSprite('poke-ball'); }} />
        <b className="summon-result-name">{r.he}{r.qty > 1 ? ` ×${r.qty}` : ''}</b>
        <span className="summon-result-sub"><span dir="ltr">{r.en}</span></span>
        <small className="summon-result-loc">נוסף לתיק</small>
      </>}
    </div>
  );
}

const STARS = Array.from({ length: 70 }, (_, i) => ({
  left: (i * 37.7) % 100, top: (i * 53.3) % 100,
  size: 2 + (i % 4), delay: (i % 12) * 0.35,
}));

function PullOverlay({ pull, onSkip, onAdvance, onAgain, onClose, canAgain }: any) {
  const { phase, results, idx, banner, count } = pull;
  const best = bestTierOf(results);
  if (phase === 'portal') {
    return createPortal(
      <div className={`summon-overlay portal tier-${best}`} role="dialog" aria-label="זימון">
        {STARS.map((s, i) => (
          <i key={i} className="summon-star" aria-hidden style={{
            left: `${s.left}%`, top: `${s.top}%`, width: s.size, height: s.size,
            animationDelay: `${s.delay}s` }} />))}
        <span className="summon-beam b1" aria-hidden /><span className="summon-beam b2" aria-hidden />
        <span className="summon-beam b3" aria-hidden />
        <div className="summon-portal">
          <span className="summon-ring r1" aria-hidden /><span className="summon-ring r2" aria-hidden />
          <span className="summon-ring r3" aria-hidden />
          <div className="summon-ball" aria-hidden>
            <span className="summon-ball-top" /><span className="summon-ball-band" />
            <span className="summon-ball-btn" />
          </div>
        </div>
        <h3 className="summon-portal-title">{banner.title}</h3>
        <p className="summon-portal-sub">השער נפתח… {count > 1 ? `×${count}` : ''}</p>
        <button className="btn ghost summon-skip" onClick={onSkip}>דלג ⏭</button>
      </div>, document.body);
  }
  if (phase === 'reveal') {
    const r = results[idx];
    return createPortal(
      <div className={`summon-overlay reveal tier-${r.tier}`} role="dialog" aria-label="תוצאת זימון"
        onClick={onAdvance}>
        {STARS.slice(0, 40).map((s, i) => (
          <i key={i} className="summon-star" aria-hidden style={{
            left: `${s.left}%`, top: `${s.top}%`, width: s.size, height: s.size,
            animationDelay: `${s.delay}s` }} />))}
        <p className="summon-reveal-count" dir="ltr">{idx + 1} / {results.length}</p>
        <div key={idx} className="summon-reveal-card"><ResultCard r={r} big /></div>
        <p className="summon-reveal-hint">
          {idx + 1 < results.length ? 'לחץ להמשך' : 'לחץ לסיכום'}</p>
        <button className="btn ghost summon-skip"
          onClick={(e: any) => { e.stopPropagation(); onSkip(); }}>דלג להכול ⏭</button>
      </div>, document.body);
  }
  return createPortal(
    <div className={`summon-overlay grid tier-${best}`} role="dialog" aria-label="סיכום זימון">
      <h3 className="summon-grid-title">{banner.title} — תוצאות</h3>
      <div className={`summon-grid ${results.length === 1 ? 'single' : ''}`}>
        {results.map((r: any, i: number) => <ResultCard key={i} r={r} />)}
      </div>
      <div className="summon-grid-actions">
        <button className="btn gold-btn big-btn" disabled={!canAgain} onClick={onAgain}>
          🎟️ זמן שוב ×{count}
        </button>
        <button className="btn primary big-btn" onClick={onClose}>חזרה לבאנרים</button>
      </div>
      {!canAgain && <p className="summon-grid-note">אין מספיק כרטיסים לזימון נוסף</p>}
    </div>, document.body);
}

export function SummoningView({ ctx }: any) {
  const { boot, refresh, say, go } = ctx;
  const [data, setData] = useState<any>(null);
  const [selectedId, setSelectedId] = useState('');
  const [busy, setBusy] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [pull, setPull] = useState<any>(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const timer = useRef<any>(null);

  const load = () => api('/api/summon').then((d: any) => {
    setData(d);
    setSelectedId((cur: string) =>
      d.banners.some((b: any) => b.id === cur) ? cur : d.banners[0]?.id || '');
  }).catch((e: any) => say(e.message, 'error'));
  useEffect(() => { load(); }, []);
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => { clearInterval(t); if (timer.current) clearTimeout(timer.current); };
  }, []);

  const banner = useMemo(() =>
    (data?.banners || []).find((b: any) => b.id === selectedId) || data?.banners?.[0],
  [data, selectedId]);

  if (!data) return <div className="card">טוען באנרי זימון…</div>;
  if (!banner) return (
    <div>
      <PageHead theme="summoning" title="זימון" sub="באנרי זימון פוקימונים ופריטים" />
      <div className="card center">אין באנרים פעילים כרגע — חזור בקרוב.</div>
    </div>);

  const featured = (banner.pool || []).filter((p: any) => p.featured);
  const heroPool = featured.length ? featured : (banner.pool || []).slice(0, 3);
  const pity = banner.pity || { count: 0, every: 0, tier: 'A' };
  const pityLeft = pity.every > 0 ? Math.max(1, pity.every - pity.count) : 0;

  const doPull = async (count: number) => {
    if (busy) return;
    setBusy(`pull-${count}`);
    try {
      const r = await api('/api/summon/pull', { body: { bannerId: banner.id, count } });
      setData((d: any) => ({
        ...d, gold: r.gold, silver: r.silver,
        banners: d.banners.map((b: any) => b.id === banner.id
          ? { ...b, tickets: r.tickets, pity: { ...b.pity, ...r.pity } } : b),
      }));
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      setPull({ phase: reduced ? 'grid' : 'portal', results: r.results,
        idx: 0, banner, count });
      if (!reduced) {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() =>
          setPull((p: any) => p && p.phase === 'portal' ? { ...p, phase: 'reveal' } : p), 2800);
      }
      refresh();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy('');
  };
  const buyTicket = async (currency: string, qty: number) => {
    const price = currency === 'gold' ? banner.ticketGoldPrice : banner.ticketSilverPrice;
    const curHe = currency === 'gold' ? 'זהב' : 'כסף';
    if (!(await confirmDialog(
      `לקנות ${qty} כרטיסי זימון ל"${banner.title}" תמורת ${fmt(price * qty)} ${curHe}?`,
      { title: 'קניית כרטיסי זימון', confirmText: 'קנה' }))) return;
    setBusy(`buy-${currency}-${qty}`);
    try {
      const r = await api('/api/summon/buy-ticket',
        { body: { bannerId: banner.id, qty, currency } });
      setData((d: any) => ({
        ...d, gold: r.gold, silver: r.silver,
        banners: d.banners.map((b: any) => b.id === banner.id
          ? { ...b, tickets: r.tickets } : b),
      }));
      say(`נקנו ${qty} כרטיסי זימון ל"${banner.title}"`, 'success',
        { image: banner.ticketSprite });
      refresh();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy('');
  };
  const closePull = () => { setPull(null); load(); refresh(); };

  const heroMain = banner.kind === 'pokemon'
    ? (heroPool[1] || heroPool[0]) : null;
  const heroSide = banner.kind === 'pokemon'
    ? heroPool.filter((p: any) => p !== heroMain) : [];
  const heroWord = heroMain ? capName(heroMain.name) : banner.title;

  return (
    <div className="summon-page">
      <section className="summon-cine" style={{ ['--accent' as any]: banner.accent }}>
        <span className="summon-cine-bg" aria-hidden />
        <span className="summon-cine-word" aria-hidden dir="ltr">{heroWord}</span>
        <span className="summon-stage-stars" aria-hidden>
          {STARS.slice(0, 46).map((s, i) => (
            <i key={i} style={{ left: `${s.left}%`, top: `${s.top}%`,
              width: s.size, height: s.size, animationDelay: `${s.delay}s` }} />))}
        </span>
        <span className="summon-cine-petals" aria-hidden>
          {STARS.slice(0, 18).map((s, i) => (
            <i key={i} style={{ left: `${(s.left * 1.7) % 100}%`,
              animationDelay: `${(i % 9) * 1.3}s`,
              animationDuration: `${9 + (i % 5) * 2}s` }} />))}
        </span>

        {banner.kind === 'pokemon' ? (
          <div className="summon-cine-hero" aria-hidden>
            {heroSide.map((p: any, i: number) => (
              <img key={p.speciesId} className={`summon-cine-side s${i}`}
                src={p.artwork} alt="" loading="lazy"
                onError={(e: any) => { e.currentTarget.src = p.sprite; }} />))}
            {heroMain && (
              <img className="summon-cine-main" src={heroMain.artwork} alt=""
                onError={(e: any) => { e.currentTarget.src = heroMain.sprite; }} />)}
            <span className="summon-cine-floor" />
          </div>
        ) : (
          <div className="summon-cine-hero items" aria-hidden>
            {(banner.itemRewards || []).slice(0, 3).map((r: any, i: number) => (
              <img key={r.itemId} className={`summon-cine-item s${i}`}
                src={r.sprite || itemSprite(r.itemId)} alt="" loading="lazy" />))}
            <span className="summon-cine-floor" />
          </div>
        )}
        {heroMain && (
          <div className="summon-cine-nameplate">
            <span className="summon-cine-name-icon">✦</span>
            <span className="summon-cine-name-text">
              <b dir="ltr">{capName(heroMain.name)}</b>
              <small>{heroMain.featured ? 'Rate-Up ★★★★★' : `Lv.${banner.level} · ${banner.subtitle}`}</small>
            </span>
            {heroMain.featured && <span className="summon-cine-up">UP!</span>}
          </div>
        )}

        <div className="summon-cine-top">
          <span className="summon-cine-brand">✦ זימון</span>
          <span className="summon-cine-wallet">
            <span className="summon-cine-pill">
              <CurrencyIcon kind="gold" size={18} /><b dir="ltr">{fmt(data.gold)}</b>
            </span>
            <span className="summon-cine-pill">
              <CurrencyIcon kind="silver" size={18} /><b dir="ltr">{fmt(data.silver)}</b>
            </span>
            <span className="summon-cine-pill tickets">
              <img src={banner.ticketSprite} alt="" /><b dir="ltr">×{fmt(banner.tickets)}</b>
            </span>
          </span>
        </div>

        <nav className="summon-cine-rail" aria-label="באנרים">
          {data.banners.map((b: any) => {
            const art = (b.pool || []).find((p: any) => p.featured)?.artwork
              || b.pool?.[1]?.artwork || b.pool?.[0]?.artwork
              || b.itemRewards?.[0]?.sprite;
            return (
              <button key={b.id}
                className={`summon-cine-thumb ${b.id === banner.id ? 'active' : ''}`}
                style={{ ['--accent' as any]: b.accent }}
                onClick={() => setSelectedId(b.id)} title={b.title}>
                {art && <img src={art} alt="" loading="lazy"
                  onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />}
                <span className="summon-cine-thumb-shade" aria-hidden />
                {b.endsAt > 0 && <span className="summon-cine-event">EVENT</span>}
                <span className="summon-cine-thumb-text">
                  <b>{b.title}</b>
                  <small><img src={b.ticketSprite} alt="" /> ×{fmt(b.tickets)}</small>
                </span>
              </button>);
          })}
        </nav>

        <div className="summon-cine-content">
          <span className="summon-cine-kicker">
            {banner.kind === 'pokemon'
              ? `באנר פוקימונים מובלט · Lv.${banner.level}` : 'באנר כדורים ופריטים מובלט'}
            {featured.length > 0 && banner.featuredRatePct > 0
              ? ` · Rate-Up ${banner.featuredRatePct}%` : ''}
          </span>
          <h3 className="summon-cine-title">{banner.title}</h3>
          <p className="summon-cine-subtitle">{banner.subtitle}</p>
          {banner.endsAt > 0 && (
            <p className="summon-cine-countdown">◷ {countdownText(banner.endsAt, nowMs)}</p>)}
          <div className="summon-cine-guarantees">
            <p>כל זימון <b dir="ltr">×10</b> מבטיח לפחות תוצאה אחת בדרגה <b>{banner.tenGuaranteeTier}</b> ומעלה.</p>
            {pity.every > 0 && (
              <p>דרגה <b>{pity.tier}</b> ומעלה מובטחת תוך <b>{pityLeft}</b> זימונים
                {' '}<span dir="ltr">({pity.count}/{pity.every})</span>.</p>)}
          </div>
          <p className="summon-cine-desc">{banner.desc}</p>
          <div className="summon-cine-chips">
            <span className="summon-chip">
              🎟️ {DROP_HE[banner.ticketDropCategory]}
              {banner.ticketDropChancePct > 0 ? ` (${banner.ticketDropChancePct}%)` : ''}
            </span>
            {banner.kind === 'pokemon' && banner.shinyChancePct > 0 && (
              <span className="summon-chip">✨ שייני {banner.shinyChancePct}%</span>)}
          </div>
          {pity.every > 0 && (
            <div className="summon-cine-pity" aria-hidden>
              <i style={{ width: `${Math.min(100, (pity.count / pity.every) * 100)}%` }} />
            </div>
          )}
        </div>

        <div className="summon-cine-bottom">
          <div className="summon-cine-rateup">
            {heroPool.length > 0 && <>
              <small>{featured.length ? 'מובלטי Rate-Up' : 'מהמאגר'}</small>
              <span className="summon-cine-portraits">
                {heroPool.slice(0, 3).map((p: any) => (
                  <span key={p.speciesId} className="summon-cine-portrait"
                    title={capName(p.name)}>
                    <img src={p.artwork} alt={capName(p.name)} loading="lazy"
                      onError={(e: any) => { e.currentTarget.src = p.sprite; }} />
                    {p.featured && <em>UP!</em>}
                  </span>))}
              </span>
            </>}
            <span className="summon-cine-icons">
              <button className="summon-cine-icon" title="סיכויים ומאגר"
                onClick={() => setInfoOpen(true)}><Icon name="info" size={19} /></button>
              <button className="summon-cine-icon" title="היסטוריית זימונים"
                onClick={() => setHistoryOpen(true)}><Icon name="list" size={19} /></button>
            </span>
          </div>

          <div className="summon-cine-actions">
            {(banner.ticketGoldPrice > 0 || banner.ticketSilverPrice > 0) && (
              <span className="summon-cine-buy">
                {banner.ticketGoldPrice > 0 && <>
                  <button disabled={!!busy} onClick={() => buyTicket('gold', 1)}>
                    כרטיס ×1 · {fmt(banner.ticketGoldPrice)} זהב</button>
                  <button disabled={!!busy} onClick={() => buyTicket('gold', 10)}>
                    ×10 · {fmt(banner.ticketGoldPrice * 10)} זהב</button>
                </>}
                {banner.ticketSilverPrice > 0 && <>
                  <button disabled={!!busy} onClick={() => buyTicket('silver', 1)}>
                    כרטיס ×1 · {fmt(banner.ticketSilverPrice)} כסף</button>
                  <button disabled={!!busy} onClick={() => buyTicket('silver', 10)}>
                    ×10 · {fmt(banner.ticketSilverPrice * 10)} כסף</button>
                </>}
              </span>
            )}
            <button className="summon-cine-pull" disabled={!!busy || banner.tickets < 1}
              onClick={() => doPull(1)}>
              <img src={banner.ticketSprite} alt="" />
              <span><b dir="ltr">×1</b> זימון</span>
            </button>
            <button className="summon-cine-pull ten" disabled={!!busy || banner.tickets < 10}
              onClick={() => doPull(10)}>
              <img src={banner.ticketSprite} alt="" />
              <span><b dir="ltr">×10</b> זימון</span>
              <small>מובטח {banner.tenGuaranteeTier}+</small>
            </button>
          </div>
        </div>

        {banner.tickets < 1 && (
          <p className="summon-cine-notickets">
            אין כרטיסים לבאנר הזה. {banner.ticketDropChancePct > 0
              ? <>צא ל<a href="#" onClick={(e: any) => { e.preventDefault(); go('battle'); }}>
                  קרבות שדה</a> — {DROP_HE[banner.ticketDropCategory]}
                  {' '}({banner.ticketDropChancePct}% סיכוי לכרטיס).</>
              : 'כרטיסים לבאנר הזה נקנים בלבד.'}
          </p>
        )}
      </section>

      {infoOpen && (
        <Modal wide title={`סיכויים ומאגר — ${banner.title}`} onClose={() => setInfoOpen(false)}>
          <div className="summon-info">
            {banner.kind === 'pokemon' ? <>
              <h4>דרגות IV</h4>
              <table className="summon-odds-table">
                <thead><tr><th>דרגה</th><th>סיכוי</th><th>טווח IV</th><th>צבע האור</th></tr></thead>
                <tbody>
                  {TIERS.map(t => (
                    <tr key={t}>
                      <td><span className={`summon-tier-badge inline tier-${t}`}>{t}</span></td>
                      <td dir="ltr">{banner.odds?.[t] ?? 0}%</td>
                      <td dir="ltr">{banner.ivRanges[t].min}–{banner.ivRanges[t].max}%</td>
                      <td>{t === 'S' ? 'זהב־כתום קשת' : t === 'A' ? 'זהב'
                        : t === 'B' ? 'סגול' : 'כחול'}</td>
                    </tr>))}
                </tbody>
              </table>
              <p className="muted">
                רמת הפוקימון: {banner.level} · שייני: {banner.shinyChancePct}%
                {featured.length > 0 && banner.featuredRatePct > 0
                  ? ` · Rate-Up: ${banner.featuredRatePct}% מהזימונים מהמינים המסומנים ★` : ''}
                {' '}· שאר המינים בסיכוי שווה.
              </p>
              <h4>המאגר ({banner.pool.length})</h4>
              <div className="summon-pool-grid">
                {banner.pool.map((p: any) => (
                  <span key={p.speciesId} className={`summon-pool-mon ${p.featured ? 'featured' : ''}`}
                    title={`${capName(p.name)}${p.featured ? ' · Rate-Up' : ''}`}>
                    <img src={p.artwork} alt={capName(p.name)} loading="lazy"
                      onError={(e: any) => { e.currentTarget.src = p.sprite; }} />
                    <small>{capName(p.name)}{p.featured ? ' ★' : ''}</small>
                  </span>))}
              </div>
            </> : <>
              <h4>פרסים</h4>
              <table className="summon-odds-table">
                <thead><tr><th>פריט</th><th>כמות</th><th>סיכוי</th><th>דרגה</th></tr></thead>
                <tbody>
                  {banner.itemRewards.map((r: any) => (
                    <tr key={r.itemId}>
                      <td><img className="summon-info-item" src={r.sprite || itemSprite(r.itemId)} alt="" />
                        {' '}{r.he} <small dir="ltr">({r.en})</small></td>
                      <td>×{r.qty}</td>
                      <td dir="ltr">{r.chancePct}%</td>
                      <td><span className={`summon-tier-badge inline tier-${r.tier}`}>{r.tier}</span></td>
                    </tr>))}
                </tbody>
              </table>
            </>}
            <h4>כרטיסים, Pity והבטחות</h4>
            <ul className="summon-rules">
              <li>כרטיס נופל מ{DROP_HE[banner.ticketDropCategory]}
                {banner.ticketDropChancePct > 0 ? ` — ${banner.ticketDropChancePct}% סיכוי` : ''}.
                תפיסה לא מפילה כרטיס, רק ניצחון.</li>
              {banner.ticketGoldPrice > 0 &&
                <li>אפשר לקנות כרטיס ב־{fmt(banner.ticketGoldPrice)} זהב.</li>}
              {banner.ticketSilverPrice > 0 &&
                <li>אפשר לקנות כרטיס ב־{fmt(banner.ticketSilverPrice)} כסף.</li>}
              {pity.every > 0 && <li>Pity: אחרי {pity.every - 1} זימונים בלי דרגה {pity.tier} ומעלה,
                הזימון הבא מובטח {pity.tier}+. כרגע: {pity.count}/{pity.every}.</li>}
              <li>זימון ×10 מבטיח לפחות תוצאה אחת בדרגה {banner.tenGuaranteeTier} ומעלה.</li>
              {banner.endsAt > 0 && <li>הבאנר פעיל עד {fmtDateTime(banner.endsAt)}.</li>}
            </ul>
          </div>
        </Modal>
      )}
      {historyOpen && (
        <Modal wide title="היסטוריית זימונים" onClose={() => setHistoryOpen(false)}>
          {!(data.history || []).length
            ? <p className="muted center">עוד לא זימנת כלום — הזימון הראשון מחכה.</p>
            : <div className="summon-history">
                {data.history.map((h: any) => (
                  <div key={h.id} className="summon-history-row">
                    <img src={h.kind === 'pokemon' ? h.artwork
                      : h.itemSprite || itemSprite(h.itemId)} alt="" loading="lazy" />
                    <span className="summon-history-main">
                      <b>{h.kind === 'pokemon' ? capName(h.name)
                        : `${h.itemHe}${h.qty > 1 ? ` ×${h.qty}` : ''}`}{h.shiny ? ' ✨' : ''}</b>
                      <small>{h.bannerTitle} · {fmtDateTime(h.createdAt)}</small>
                    </span>
                    <span className={`summon-tier-badge inline tier-${h.tier}`}>{h.tier}</span>
                    {h.kind === 'pokemon' && <GradeBadge grade={h.tier} pct={h.ivPercent} />}
                  </div>))}
              </div>}
        </Modal>
      )}
      {pull && (
        <PullOverlay pull={pull}
          canAgain={banner.tickets >= pull.count && !busy}
          onSkip={() => { if (timer.current) clearTimeout(timer.current);
            setPull((p: any) => ({ ...p, phase: 'grid' })); }}
          onAdvance={() => setPull((p: any) => p.idx + 1 < p.results.length
            ? { ...p, idx: p.idx + 1 } : { ...p, phase: 'grid' })}
          onAgain={() => { setPull(null); doPull(pull.count); }}
          onClose={closePull} />
      )}
    </div>
  );
}

// ---------------- admin banner editor (ערוך עמוד) ----------------
const parseIds = (text: string) => [...new Set(text.split(/[,\s]+/)
  .map(x => Math.round(Number(x))).filter(x => x > 0))];
const parseRewards = (text: string) => text.split(',').map(part => {
  const [itemId, qty, weight, tier] = part.split(':').map(x => (x || '').trim());
  return itemId ? { itemId: itemId.toLowerCase(), qty: Number(qty) || 1,
    weight: Number(weight) || 1, tier: TIERS.includes(tier) ? tier : 'B' } : null;
}).filter(Boolean);
const rewardsText = (list: any[]) => (list || [])
  .map(r => `${r.itemId}:${r.qty}:${r.weight}:${r.tier}`).join(', ');
const toLocalInput = (ms: number) => {
  if (!ms) return '';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export function SummonEditor({ say, onSaved, registerSaveAll }: any) {
  const [banners, setBanners] = useState<any[] | null>(null);
  const [sel, setSel] = useState(0);
  const [idsText, setIdsText] = useState('');
  const [featuredText, setFeaturedText] = useState('');
  const [itemsText, setItemsText] = useState('');
  const [busy, setBusy] = useState(false);
  const original = useRef('');

  const adopt = (list: any[], keepSel = 0) => {
    setBanners(list);
    original.current = JSON.stringify(list);
    const i = Math.max(0, Math.min(keepSel, list.length - 1));
    setSel(i);
    syncTexts(list[i]);
  };
  const syncTexts = (b: any) => {
    setIdsText((b?.speciesIds || []).join(', '));
    setFeaturedText((b?.featuredSpeciesIds || []).join(', '));
    setItemsText(rewardsText(b?.itemRewards || []));
  };
  useEffect(() => {
    api('/api/admin/summon/banners')
      .then((r: any) => adopt(r.banners))
      .catch((e: any) => say(e.message, 'error'));
  }, []);

  const b = banners?.[sel];
  const patch = (fields: any) => setBanners((list: any) =>
    list.map((x: any, i: number) => i === sel ? { ...x, ...fields } : x));
  const select = (i: number) => { setSel(i); syncTexts(banners?.[i]); };
  const move = (dir: number) => {
    if (!banners) return;
    const j = sel + dir;
    if (j < 0 || j >= banners.length) return;
    const list = [...banners];
    [list[sel], list[j]] = [list[j], list[sel]];
    setBanners(list.map((x, i) => ({ ...x, sort: (i + 1) * 10 })));
    setSel(j);
  };
  const create = () => {
    if (!banners) return;
    const id = `banner-${Date.now().toString(36)}`;
    const fresh = {
      id, title: 'באנר חדש', subtitle: '', desc: '', kind: 'pokemon',
      poolCategory: 'custom', speciesIds: [], itemRewards: [],
      featuredSpeciesIds: [], featuredRatePct: 0,
      tierOdds: { S: 1, A: 9, B: 30, C: 40, D: 20 },
      ivRanges: { S: { min: 90, max: 100 }, A: { min: 75, max: 89 },
        B: { min: 55, max: 74 }, C: { min: 35, max: 54 }, D: { min: 0, max: 34 } },
      level: 5, shinyChancePct: 0.5, ticketDropCategory: 'any',
      ticketDropChancePct: 2, ticketGoldPrice: 0, ticketSilverPrice: 0,
      startsAt: 0, endsAt: 0, published: false,
      sort: (banners.length + 1) * 10, accent: '#ffb020',
      pityEvery: 50, pityTier: 'A', tenGuaranteeTier: 'B',
    };
    const list = [...banners, fresh];
    setBanners(list); setSel(list.length - 1); syncTexts(fresh);
  };
  const remove = async () => {
    if (!banners || !b) return;
    if (!(await confirmDialog(`למחוק את הבאנר "${b.title}"? כרטיסים שכבר נאספו לבאנר יישארו בלי שימוש.`,
      { title: 'מחיקת באנר', confirmText: 'מחק', danger: true }))) return;
    const list = banners.filter((_: any, i: number) => i !== sel);
    setBanners(list);
    const i = Math.max(0, Math.min(sel, list.length - 1));
    setSel(i); syncTexts(list[i]);
  };
  const dirty = !!banners && JSON.stringify(banners) !== original.current;
  const saveAll = async () => {
    if (!dirty) return [];
    try {
      const r = await api('/api/admin/summon/banners',
        { method: 'PUT', body: { banners } });
      adopt(r.banners, sel);
      onSaved?.();
      return [{ label: 'באנרי זימון', ok: true }];
    } catch (e: any) {
      return [{ label: 'באנרי זימון', ok: false, error: e.message || 'השמירה נכשלה' }];
    }
  };
  const saveRef = useRef(saveAll); saveRef.current = saveAll;
  useEffect(() => {
    registerSaveAll?.(() => saveRef.current(), dirty ? ['באנרי זימון'] : []);
  });
  const reset = async () => {
    if (!(await confirmDialog('לאפס את כל הבאנרים לברירות המחדל? העריכות יימחקו.',
      { title: 'איפוס באנרים', confirmText: 'אפס', danger: true }))) return;
    setBusy(true);
    try {
      const r = await api('/api/admin/summon/banners',
        { method: 'PUT', body: { reset: true } });
      adopt(r.banners, 0);
      say('הבאנרים אופסו לברירות המחדל', 'success');
      onSaved?.();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy(false);
  };

  if (!banners) return <p className="muted">טוען באנרים…</p>;
  const numField = (label: string, value: any, set: (v: number) => void,
    step: any = 1, hint?: string) => (
    <label className="page-edit-field"><span>{label}</span>
      <input type="number" dir="ltr" step={step} value={value ?? ''}
        onChange={e => set(e.target.value === '' ? 0 : Number(e.target.value))} />
      {hint && <small>{hint}</small>}
    </label>);
  const textField = (label: string, value: any, set: (v: string) => void,
    hint?: string, ltr = false) => (
    <label className="page-edit-field"><span>{label}</span>
      <input dir={ltr ? 'ltr' : undefined} value={value ?? ''}
        onChange={e => set(e.target.value)} />
      {hint && <small>{hint}</small>}
    </label>);

  return (
    <div className="summon-editor">
      <div className="summon-editor-list">
        {banners.map((x: any, i: number) => (
          <button key={x.id + i} className={`summon-editor-tab ${i === sel ? 'active' : ''}`}
            style={{ ['--accent' as any]: x.accent }} onClick={() => select(i)}>
            <b>{x.title}</b>
            <small dir="ltr">{x.id}</small>
            <small>{x.published ? 'מפורסם' : 'מוסתר'}</small>
          </button>))}
        <button className="btn small" onClick={create}>+ באנר חדש</button>
        <button className="btn small ghost danger" disabled={busy} onClick={reset}>
          איפוס לברירות מחדל</button>
      </div>
      {b && (
        <div className="summon-editor-form">
          <div className="summon-editor-row">
            <button className="btn small ghost" onClick={() => move(-1)} disabled={sel === 0}>↑ למעלה</button>
            <button className="btn small ghost" onClick={() => move(1)}
              disabled={sel >= banners.length - 1}>↓ למטה</button>
            <label className="page-edit-bool">
              <input type="checkbox" checked={!!b.published}
                onChange={e => patch({ published: e.target.checked })} />
              <span>מפורסם לשחקנים</span>
            </label>
            <button className="btn small ghost danger" onClick={remove}>מחק באנר</button>
          </div>
          <div className="page-edit-fields">
            {textField('מזהה (id)', b.id, v => patch({ id: v }),
              'אותיות אנגליות/מספרים/מקף. שינוי id מנתק כרטיסים קיימים!', true)}
            {textField('כותרת', b.title, v => patch({ title: v }))}
            {textField('כותרת משנה', b.subtitle, v => patch({ subtitle: v }))}
            <label className="page-edit-field"><span>צבע הדגשה</span>
              <input type="color" value={b.accent}
                onChange={e => patch({ accent: e.target.value })} />
            </label>
            <label className="page-edit-field"><span>סוג באנר</span>
              <EditorSelect value={b.kind} onChange={(v: string) => patch({ kind: v })}
                options={[{ value: 'pokemon', label: 'פוקימונים' },
                  { value: 'ball', label: 'כדורים' }, { value: 'item', label: 'פריטים' }]} />
            </label>
            <label className="page-edit-field"><span>קטגוריית מאגר</span>
              <EditorSelect value={b.poolCategory}
                onChange={(v: string) => patch({ poolCategory: v })}
                options={[{ value: 'starter', label: 'התחלתיים' },
                  { value: 'pseudo', label: 'פסאודו־אגדיים' },
                  { value: 'legendary', label: 'אגדיים' },
                  { value: 'mythical', label: 'מיתולוגיים' },
                  { value: 'custom', label: 'מותאם (ids)' },
                  { value: 'item', label: 'פריטים' }]} />
            </label>
          </div>
          <label className="page-edit-field summon-editor-wide"><span>תיאור</span>
            <textarea rows={3} value={b.desc}
              onChange={e => patch({ desc: e.target.value })} />
          </label>
          {b.kind === 'pokemon' ? <>
            <label className="page-edit-field summon-editor-wide">
              <span>מיני המאגר — ids מופרדים בפסיק</span>
              <textarea dir="ltr" rows={2} value={idsText}
                onChange={e => { setIdsText(e.target.value);
                  patch({ speciesIds: parseIds(e.target.value) }); }} />
              <small>ריק = נגזר מהקטגוריה (אגדיים/מיתולוגיים מהדגלים, התחלתיים/פסאודו צורות ראשונות).</small>
            </label>
            <label className="page-edit-field summon-editor-wide">
              <span>מיני Rate-Up — ids מופרדים בפסיק</span>
              <textarea dir="ltr" rows={1} value={featuredText}
                onChange={e => { setFeaturedText(e.target.value);
                  patch({ featuredSpeciesIds: parseIds(e.target.value) }); }} />
            </label>
            <div className="page-edit-fields">
              {numField('Rate-Up %', b.featuredRatePct,
                v => patch({ featuredRatePct: v }), 0.5,
                'אחוז הזימונים שיוצאים מהמינים המסומנים')}
              {numField('רמת פוקימון', b.level, v => patch({ level: v }))}
              {numField('סיכוי שייני %', b.shinyChancePct,
                v => patch({ shinyChancePct: v }), 0.01)}
            </div>
            <h5>סיכויי דרגות IV (%) וטווחי IV</h5>
            <div className="summon-editor-tiers">
              {TIERS.map(t => (
                <div key={t} className="summon-editor-tier">
                  <span className={`summon-tier-badge inline tier-${t}`}>{t}</span>
                  {numField('סיכוי %', b.tierOdds[t],
                    v => patch({ tierOdds: { ...b.tierOdds, [t]: v } }), 0.1)}
                  {numField('IV מינ׳', b.ivRanges[t].min,
                    v => patch({ ivRanges: { ...b.ivRanges,
                      [t]: { ...b.ivRanges[t], min: v } } }))}
                  {numField('IV מקס׳', b.ivRanges[t].max,
                    v => patch({ ivRanges: { ...b.ivRanges,
                      [t]: { ...b.ivRanges[t], max: v } } }))}
                </div>))}
            </div>
            <small className="muted">הסיכויים מנורמלים ל־100% בזמן הגלגול.</small>
          </> : (
            <label className="page-edit-field summon-editor-wide">
              <span>פרסי פריטים — item-id:כמות:משקל:דרגה, מופרדים בפסיק</span>
              <textarea dir="ltr" rows={3} value={itemsText}
                onChange={e => { setItemsText(e.target.value);
                  patch({ itemRewards: parseRewards(e.target.value) }); }} />
              <small dir="ltr">poke-ball:10:30:D, master-ball:1:1:S</small>
            </label>
          )}
          <h5>כרטיסים</h5>
          <div className="page-edit-fields">
            <label className="page-edit-field"><span>דרופ מקרב שדה — קטגוריה</span>
              <EditorSelect value={b.ticketDropCategory}
                onChange={(v: string) => patch({ ticketDropCategory: v })}
                options={[{ value: 'starter', label: 'קו התחלתי' },
                  { value: 'pseudo', label: 'פסאודו־אגדי' },
                  { value: 'legendary', label: 'אגדי' },
                  { value: 'mythical', label: 'מיתולוגי' },
                  { value: 'any', label: 'כל ניצחון' },
                  { value: 'none', label: 'אין דרופ' }]} />
            </label>
            {numField('סיכוי דרופ %', b.ticketDropChancePct,
              v => patch({ ticketDropChancePct: v }), 0.5,
              'רק ניצחון (הריגה) בקרב שדה, לא תפיסה')}
            {numField('מחיר כרטיס — זהב', b.ticketGoldPrice,
              v => patch({ ticketGoldPrice: v }), 1, '0 = לא נמכר בזהב')}
            {numField('מחיר כרטיס — כסף', b.ticketSilverPrice,
              v => patch({ ticketSilverPrice: v }), 1, '0 = לא נמכר בכסף')}
          </div>
          <h5>Pity והבטחות</h5>
          <div className="page-edit-fields">
            {numField('Pity כל כמה זימונים', b.pityEvery,
              v => patch({ pityEvery: v }), 1, '0 = כבוי')}
            <label className="page-edit-field"><span>דרגת Pity מובטחת</span>
              <EditorSelect value={b.pityTier}
                onChange={(v: string) => patch({ pityTier: v })}
                options={TIERS.map(t => ({ value: t, label: `${t} ומעלה` }))} />
            </label>
            <label className="page-edit-field"><span>הבטחת ×10</span>
              <EditorSelect value={b.tenGuaranteeTier}
                onChange={(v: string) => patch({ tenGuaranteeTier: v })}
                options={TIERS.map(t => ({ value: t, label: `לפחות אחד ${t}+` }))} />
            </label>
          </div>
          <h5>תאריכים</h5>
          <div className="page-edit-fields">
            <label className="page-edit-field"><span>מתחיל</span>
              <input type="datetime-local" value={toLocalInput(b.startsAt)}
                onChange={e => patch({ startsAt: e.target.value
                  ? new Date(e.target.value).getTime() : 0 })} />
              <small>ריק = פתוח מיד</small>
            </label>
            <label className="page-edit-field"><span>מסתיים</span>
              <input type="datetime-local" value={toLocalInput(b.endsAt)}
                onChange={e => patch({ endsAt: e.target.value
                  ? new Date(e.target.value).getTime() : 0 })} />
              <small>ריק = בלי סוף</small>
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
