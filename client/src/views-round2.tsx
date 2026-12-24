// Round-2 screens: guide/pokepedia tabs, settings, achievements/titles,
// legal pages, onboarding panel, bug-report FAB, background music (original
// WebAudio chiptune, no protected files) and seasonal snow.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  api, TYPE_HE, TYPE_COLOR, STAT_HE, fmt, timeAgo, capName, moveHe,
  SectionTitle, Empty, Modal, ItemIcon, Icon, CurrencyIcon, PageHead,
  SearchBox, TypeBadges, confirmDialog, itemSprite, sprite, artwork,
  trainerSprite, BadgeIcon, ThemeIcon,
} from './lib';
import { PokedexView } from './views-world';

export const NOTIF_KIND_HE: any = {
  system: '🛡️ מערכת', events: '🎉 אירועים וחברים', trade: '🔁 מסחר ושוק',
  pvp: '⚔️ PvP', forum: '💬 פורום והודעות', mentions: '📣 תיוגים', achievements: '🏆 הישגים',
};
export const NEWS_CAT_HE: any = { news: '📰 חדשות', changelog: '🛠️ יומן שינויים', daily: '📅 יומיות' };
const rewardText = (r: any) => [
  r.silver ? `${fmt(r.silver)} כסף` : '', r.gold ? `${r.gold} זהב` : '',
].filter(Boolean).join(' + ') || '—';

// ---------------- onboarding panel (home) ----------------
export function OnboardingPanel({ ctx }: any) {
  const { boot, go, say, refresh } = ctx;
  const [state, setState] = useState<any>(boot.onboarding || null);
  const [busy, setBusy] = useState('');
  useEffect(() => { setState(boot.onboarding || null); }, [boot.onboarding]);
  if (!state) return null;
  if (state.claimedCount >= state.total) return null; // finished: hide forever
  const claim = async (step: any) => {
    setBusy(step.id);
    try {
      const r = await api(`/api/onboarding/${step.id}/claim`, { body: {} });
      setState(r.onboarding);
      say(`🎁 קיבלת ${rewardText(r)} על "${step.he}"`);
      refresh();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy('');
  };
  const next = state.steps.find((s: any) => !s.claimed);
  return (
    <section className="card onboarding-card">
      <SectionTitle icon="compass" action={
        <span className="chip gold-chip">{state.claimedCount}/{state.total} הושלמו</span>}>
        צעדים ראשונים — משימות היכרות עם פרסים</SectionTitle>
      <div className="progress"><i style={{ width: (state.claimedCount / state.total * 100) + '%' }} /></div>
      <div className="steps-grid">
        {state.steps.map((s: any) => (
          <div key={s.id} className={`step onboarding-step ${s.claimed ? 'done' : s.done ? 'ready' : ''}`}
            title={s.desc}>
            <span className="step-icon">{s.claimed ? <Icon name="check" size={17} /> : s.icon}</span>
            <span className="onboarding-step-text">
              <b>{s.he}</b>
              <small>{s.claimed ? 'הפרס נאסף ✓' : `פרס: ${rewardText(s)}`}</small>
            </span>
            {!s.claimed && (s.done
              ? <button className="btn small primary" disabled={busy === s.id} onClick={() => claim(s)}>
                  {busy === s.id ? '…' : 'אסוף פרס'}</button>
              : <button className="btn small ghost" onClick={() => go(s.view)}>לשם ←</button>)}
          </div>
        ))}
      </div>
      {next && !next.done && (
        <button className="btn primary" onClick={() => go(next.view)}>
          הצעד הבא: {next.he} ←</button>)}
    </section>
  );
}

// ---------------- bug report (from anywhere) ----------------
export function BugReportFab({ ctx, view }: any) {
  const { say } = ctx;
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState('other');
  const [body, setBody] = useState('');
  const [mine, setMine] = useState<any[]>([]);
  const [cats, setCats] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const loadMine = () => api('/api/bugs/mine')
    .then(r => { setMine(r.reports); setCats(r.categories); }).catch(() => {});
  useEffect(() => { if (open) loadMine(); }, [open]);
  const submit = async () => {
    setBusy(true);
    try {
      await api('/api/bugs', { body: { category, body, page: view } });
      say('🐞 הדיווח נשלח להנהלה — תודה! נעדכן אותך בהתראה כשיְטופל');
      setBody(''); loadMine();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy(false);
  };
  const statusHe: any = { open: '⏳ פתוח', in_progress: '🛠️ בטיפול', resolved: '✅ טופל', wontfix: '🚫 לא יתוקן', duplicate: '♻️ כפול' };
  return (<>
    <button className="bug-fab" title="דיווח באג" aria-label="דיווח באג" onClick={() => setOpen(true)}>
      🐞<span>דיווח באג</span></button>
    {open && (
      <Modal title="🐞 דיווח באג" onClose={() => setOpen(false)}>
        <div className="grid" style={{ gap: 10 }}>
          <label>קטגוריה
            <select value={category} onChange={e => setCategory(e.target.value)} style={{ width: '100%' }}>
              {(cats.length ? cats : [{ id: 'other', he: 'אחר' }]).map((c: any) =>
                <option key={c.id} value={c.id}>{c.he}</option>)}
            </select></label>
          <label>מה קרה? (מה עשית, מה ציפית, מה קרה בפועל)
            <textarea value={body} rows={4} maxLength={2000} dir="auto" lang="he"
              placeholder="למשל: בקרב שדה לחצתי על כדור והמסך נתקע…"
              onChange={e => setBody(e.target.value)} style={{ width: '100%' }} /></label>
          <small className="muted">העמוד הנוכחי ({view}) יצורף לדיווח אוטומטית.</small>
          <button className="btn primary" disabled={busy || body.trim().length < 5} onClick={submit}>
            {busy ? 'שולח…' : 'שלח דיווח'}</button>
          {mine.length > 0 && (<>
            <h4 style={{ margin: '6px 0 0' }}>הדיווחים שלי</h4>
            {mine.map(r => (
              <div key={r.id} className="quest-row" style={{ alignItems: 'flex-start' }}>
                <div style={{ flex: 1 }}>
                  <b>{statusHe[r.status] || r.status}</b>
                  <small className="muted"> · {timeAgo(r.created_at)}{r.page ? ` · ${r.page}` : ''}</small>
                  <div>{r.body}</div>
                  {r.admin_note && <small>💬 הנהלה: {r.admin_note}</small>}
                </div>
              </div>))}
          </>)}
        </div>
      </Modal>)}
  </>);
}

// ---------------- background music: original WebAudio chiptune ----------------
// A gentle original loop synthesized in code — no audio files, nothing
// protected. Starts only after a user gesture (browser policy).
const MELODY: [number, number][] = [ // [midi, beats] — original calm loop
  [72, 1], [76, 1], [79, 1], [76, 1], [74, 1], [72, 1], [69, 2],
  [71, 1], [74, 1], [76, 1], [74, 1], [72, 2], [0, 2],
  [69, 1], [72, 1], [76, 1], [79, 1], [81, 1], [79, 1], [76, 2],
  [74, 1], [71, 1], [72, 2], [0, 2],
];
const BASS = [48, 55, 45, 52, 41, 48, 43, 50];
export function MusicEngine({ enabled }: { enabled: boolean }) {
  const stateRef = useRef<any>(null);
  useEffect(() => {
    if (!enabled) {
      if (stateRef.current) { stateRef.current.stop(); stateRef.current = null; }
      return;
    }
    let cancelled = false;
    const start = () => {
      if (cancelled || stateRef.current) return;
      try {
        const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
        if (!AC) return;
        const ac = new AC();
        const gain = ac.createGain(); gain.gain.value = 0.045; gain.connect(ac.destination);
        const beat = 0.42;
        let step = 0, nextAt = ac.currentTime + 0.1;
        const note = (midi: number, at: number, dur: number, type: string, vol: number) => {
          if (!midi) return;
          const o = ac.createOscillator(), g = ac.createGain();
          o.type = type; o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
          g.gain.setValueAtTime(vol, at);
          g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
          o.connect(g); g.connect(gain); o.start(at); o.stop(at + dur + 0.02);
        };
        const timer = setInterval(() => {
          while (nextAt < ac.currentTime + 1.2) {
            const [midi, beats] = MELODY[step % MELODY.length];
            note(midi, nextAt, beats * beat * 0.95, 'triangle', 0.9);
            if (step % 4 === 0) note(BASS[(step / 4) % BASS.length | 0], nextAt, beat * 3.6, 'sine', 0.55);
            nextAt += beats * beat; step++;
          }
        }, 300);
        stateRef.current = { stop: () => { clearInterval(timer); ac.close().catch(() => {}); } };
      } catch { /* audio unavailable — stay silent */ }
    };
    window.addEventListener('pointerdown', start, { once: true });
    window.addEventListener('keydown', start, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener('pointerdown', start);
      window.removeEventListener('keydown', start);
      if (stateRef.current) { stateRef.current.stop(); stateRef.current = null; }
    };
  }, [enabled]);
  return null;
}

// ---------------- seasonal snow ----------------
export function SnowOverlay({ enabled }: { enabled: boolean }) {
  const flakes = useMemo(() => Array.from({ length: 42 }, (_, i) => ({
    left: (i * 37.7) % 100, size: 4 + (i % 5) * 2,
    delay: -(i * 0.7) % 14, duration: 9 + (i % 7) * 1.6, drift: (i % 3 - 1) * 26,
  })), []);
  if (!enabled) return null;
  return (
    <div className="snow-overlay" aria-hidden>
      {flakes.map((f, i) => (
        <i key={i} style={{
          left: f.left + '%', width: f.size, height: f.size,
          animationDelay: f.delay + 's', animationDuration: f.duration + 's',
          ['--drift' as any]: f.drift + 'px',
        }} />))}
    </div>
  );
}

// ---------------- guide / pokepedia ----------------
// Design standard (set by the owner): every screen is a living, bold,
// theme-colored experience — artwork nav cards, a hero banner per tab,
// colorful category/type cards, meters, glowing badges, entrance and
// hover motion. No flat lists, no generic emoji icons.
const GUIDE_TABS: any[] = [
  { id: 'articles', he: 'מאמרים', sub: 'איך משחקים', art: 151, color: '#ff6eb4' },
  { id: 'species', he: 'מינים', sub: 'כל 1,025', art: 25, color: '#f7d02c' },
  { id: 'items', he: 'פריטים', sub: 'קטלוג מלא', item: 'ultra-ball', color: '#2f7fe0' },
  { id: 'moves', he: 'מהלכים', sub: 'עוצמה ואפקטים', item: 'tm-normal', color: '#ee8130' },
  { id: 'types', he: 'טיפוסים', sub: 'טבלת יעילות', art: 133, color: '#7ac74c' },
  { id: 'natures', he: 'מצבים', sub: '25 Natures', item: 'adamant-mint', color: '#f95587' },
  { id: 'regions', he: 'מחוזות', sub: '9 עולמות', art: 279, color: '#4da3ff' },
  { id: 'gyms', he: 'מכונים', sub: '72 תגים', art: 95, color: '#b08968' },
  { id: 'achievements', he: 'הישגים ותארים', sub: 'פרסים ותארים', item: 'gold-bottle-cap', color: '#ffb020' },
  { id: 'farm', he: 'חווה', sub: 'פירות וביצים', item: 'oran-berry', color: '#3ddc84' },
];
const tabMeta = (id: string) => GUIDE_TABS.find(t => t.id === id) || GUIDE_TABS[0];
const CAT_HE: any = {
  ball: 'כדורי תפיסה', heal: 'ריפוי', revive: 'החייאה', status: 'מרפאי סטטוס',
  stone: 'אבני התפתחות', candy: 'סוכריות', berry: 'פירות יער', seed: 'זרעים',
  drink: 'משקאות', vitamin: 'ויטמיני EV', tm: 'מהלכי TM', egg: 'ביצים',
  boost: 'בוסטים', special: 'מיוחדים', held: 'פריטי החזקה', apricorn: 'Apricorns',
  service: 'שירותים', premium: 'פרמיום', misc: 'שונות', food: 'מזון',
};
const CAT_COLOR: any = {
  ball: '#e3350d', heal: '#ff6eb4', revive: '#ffb020', status: '#3ddc84',
  stone: '#7b5ea7', candy: '#4da3ff', berry: '#7ac74c', seed: '#a8a77a',
  drink: '#57b6ff', vitamin: '#e64980', tm: '#96d9d6', egg: '#e2bf65',
  boost: '#f26430', special: '#b06ee8', held: '#54709e', apricorn: '#c98a4b',
};
function GuideHero({ tab, count, children }: any) {
  const m = tabMeta(tab);
  const src = m.art ? artwork(m.art) : itemSprite(m.item);
  return (
    <div className="guide-hero" style={{ ['--tab' as any]: m.color }}>
      <span className="guide-hero-ghost" aria-hidden><img src={src} alt="" /></span>
      <span className="guide-hero-art"><img src={src} alt="" /></span>
      <div className="guide-hero-text">
        <h3>{m.he}{count != null && <span className="guide-hero-count">{fmt(count)}</span>}</h3>
        <p>{m.sub}</p>
        {children}
      </div>
      <span className="guide-hero-sparkles" aria-hidden><i /><i /><i /><i /><i /></span>
    </div>
  );
}
const stagger = (i: number) => ({ ['--i' as any]: Math.min(i, 24) });

export function GuidePager({ page, pages, total, perPage, setPage, color = '#ffb020' }: any) {
  if (pages <= 1) return total ? (
    <div className="guide-pager"><span className="guide-pager-count">מציג את כל {fmt(total)}</span></div>
  ) : null;
  const from = (page - 1) * perPage + 1, to = Math.min(total, page * perPage);
  const nums = [...new Set([1, 2, page - 1, page, page + 1, pages - 1, pages]
    .filter(n => n >= 1 && n <= pages))].sort((a, b) => a - b);
  const goPage = (n: number) => {
    setPage(Math.max(1, Math.min(pages, n)));
    document.querySelector('.guide-hero')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  return (
    <div className="guide-pager" style={{ ['--pager' as any]: color }}>
      <span className="guide-pager-count">מציג <b dir="ltr">{from}–{to}</b> מתוך <b>{fmt(total)}</b>
        · עמוד {page}/{pages}</span>
      <span className="guide-pager-btns">
        <button disabled={page <= 1} onClick={() => goPage(1)} title="עמוד ראשון">⏮</button>
        <button disabled={page <= 1} onClick={() => goPage(page - 1)}>› הקודם</button>
        {nums.map((n, i) => (
          <span key={n} className="guide-pager-numwrap">
            {i > 0 && nums[i - 1] < n - 1 && <span className="guide-pager-dots">…</span>}
            <button className={n === page ? 'active' : ''} onClick={() => goPage(n)}>{n}</button>
          </span>))}
        <button disabled={page >= pages} onClick={() => goPage(page + 1)}>הבא ‹</button>
        <button disabled={page >= pages} onClick={() => goPage(pages)} title="עמוד אחרון">⏭</button>
      </span>
    </div>
  );
}
const usePaged = (list: any[], perPage: number, resetKey: string) => {
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [resetKey]);
  const pages = Math.max(1, Math.ceil(list.length / perPage));
  const safe = Math.min(page, pages);
  return { page: safe, pages, setPage, slice: list.slice((safe - 1) * perPage, safe * perPage) };
};

export function GuideView({ ctx }: any) {
  const { say, go } = ctx;
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState('articles');
  const [q, setQ] = useState('');
  const [openArticle, setOpenArticle] = useState<any>(null);
  useEffect(() => {
    api('/api/guide').then(setData).catch((e: any) => say(e.message, 'error'));
  }, []);
  const query = q.trim().toLowerCase();
  const match = (...parts: any[]) => !query
    || parts.some(p => String(p || '').toLowerCase().includes(query));
  const hits = useMemo(() => {
    if (!data || !query) return null;
    return {
      articles: data.articles.filter((a: any) => match(a.he, ...a.body)),
      items: data.items.filter((i: any) => match(i.he, i.en, i.id, i.description)),
      moves: data.moves.filter((m: any) => match(m.name, TYPE_HE[m.type])),
      natures: data.natures.filter((n: any) => match(n.id, n.he)),
      regions: data.regions.filter((r: any) => match(r.id, r.he, r.desc)),
      gyms: data.gyms.filter((g: any) => match(g.he, g.en, g.badge, g.region)),
      achievements: data.achievements.filter((a: any) => match(a.he, a.title, a.category)),
      types: (data.types || []).filter((t: any) => match(t, TYPE_HE[t])),
      farm: (data.farm?.berries || []).filter((b: any) => match(b.id, 'חווה', 'מדגרה', 'ביצה')),
    };
  }, [data, query]);
  useEffect(() => {
    if (!hits) return;
    const order = ['articles', 'items', 'moves', 'types', 'natures', 'regions', 'gyms', 'achievements', 'farm'];
    if (tab !== 'species' && !(hits as any)[tab]?.length) {
      const first = order.find(id => (hits as any)[id]?.length);
      if (first) setTab(first);
    }
  }, [hits]); // eslint-disable-line react-hooks/exhaustive-deps
  const noHits = !!hits && Object.values(hits).every((l: any) => !l.length);
  const itemsList = hits?.items || data?.items || [];
  const itemsPaged = usePaged(itemsList, 24, query);
  const achList = hits?.achievements || data?.achievements || [];
  const achPaged = usePaged(achList, 24, query);
  const counts: any = data ? {
    articles: data.articles.length, species: 1025, items: data.items.length,
    moves: data.moves.length, types: 18, natures: 25, regions: data.regions.length,
    gyms: data.gyms.length, achievements: data.achievements.length,
    farm: data.farm?.berries?.length,
  } : {};
  return (
    <div className="guide-page">
      <PageHead theme="wiki" title="מדריך ופוקיפדיה"
        sub="מאמרי עזרה, פריטים, מהלכים, טיפוסים, מצבים, מחוזות, מכונים והישגים" />
      <div className="card guide-search">
        <SearchBox value={q} placeholder="חיפוש גלובלי במדריך — מאמר, פריט, מהלך, מכון…"
          onChange={(v: string) => setQ(v)} />
        {hits && (
          <div className="chips" style={{ marginTop: 8 }}>
            {Object.entries(hits).map(([id, list]: any) => list.length > 0 && (
              <button key={id} className={`chip btn-chip ${tab === id ? 'active' : ''}`}
                onClick={() => setTab(id)}>
                {tabMeta(id).he} ({list.length})</button>))}
            {noHits &&
              <span className="muted">לא נמצאו תוצאות ל״{q.trim()}״ במדריך — נסה מילה אחרת, או חפש מין בלשונית המינים</span>}
          </div>)}
      </div>
      <nav className="guide-nav" aria-label="מדורי המדריך">
        {GUIDE_TABS.map((t, i) => (
          <button key={t.id} className={`guide-nav-card ${tab === t.id ? 'active' : ''}`}
            style={{ ['--tab' as any]: t.color, ...stagger(i) }}
            onClick={() => { setTab(t.id); setOpenArticle(null); }}>
            <span className="guide-nav-art">
              <img src={t.art ? artwork(t.art) : itemSprite(t.item)} alt="" loading="lazy"
                onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
            </span>
            <span className="guide-nav-text"><b>{t.he}</b><small>{t.sub}</small></span>
            {counts[t.id] != null && <span className="guide-nav-count">{fmt(counts[t.id])}</span>}
          </button>))}
      </nav>
      {noHits && tab !== 'species' && (
        <section className="card"><Empty icon="search"
          text={`אין תוצאות ל״${q.trim()}״ — נסה שם בעברית או באנגלית, או נקה את החיפוש.`}>
          <button className="btn primary" onClick={() => setQ('')}>נקה חיפוש</button>
        </Empty></section>)}
      {tab === 'species' && <><GuideHero tab="species" count={1025} /><PokedexView ctx={ctx} wiki /></>}
      {!data && tab !== 'species' && <p className="muted center">טוען מדריך…</p>}
      {data && !noHits && tab === 'articles' && (
        openArticle ? (
          <section className="card guide-article-open">
            <GuideHero tab="articles" />
            <button className="link-btn" onClick={() => setOpenArticle(null)}>← כל המאמרים</button>
            <h2>{openArticle.he}</h2>
            {openArticle.body.map((p: string, i: number) => <p key={i} className="guide-para">{p}</p>)}
          </section>
        ) : (
          <>
            <GuideHero tab="articles" count={(hits?.articles || data.articles).length} />
            <div className="guide-cards">
              {(hits?.articles || data.articles).map((a: any, i: number) => (
                <button key={a.id} className="guide-article-card" style={stagger(i)}
                  onClick={() => setOpenArticle(a)}>
                  <span className="guide-article-num">{i + 1}</span>
                  <span className="guide-article-text"><b>{a.he}</b>
                    <small>{a.body[0].slice(0, 110)}…</small></span>
                  <span className="tile-arrow">←</span>
                </button>))}
            </div>
          </>))}
      {data && !noHits && tab === 'items' && (
        <section className="card guide-panel">
          <GuideHero tab="items" count={itemsList.length} />
          <div className="guide-cards items">
            {itemsPaged.slice.map((it: any, i: number) => {
              const color = CAT_COLOR[it.category] || '#54709e';
              return (
                <article key={it.id} className="guide-item-card"
                  style={{ ['--cat' as any]: color, ...stagger(i) }}>
                  <span className="guide-item-disc"><ItemIcon item={it} size={54} /></span>
                  <div className="guide-item-body">
                    <b>{it.he}</b>
                    <small className="guide-item-en" dir="ltr">{it.en || it.id}</small>
                    {it.description && <small className="guide-item-desc">{it.description}</small>}
                    <span className="guide-item-foot">
                      <span className="guide-cat-chip">{CAT_HE[it.category] || it.category || 'פריט'}</span>
                      <span className={`guide-price ${it.gold ? 'gold' : ''}`}>
                        <CurrencyIcon kind={it.gold ? 'gold' : 'silver'} size={16} />
                        {it.gold ? `${it.gold} זהב` : it.price ? `${fmt(it.price)} כסף` : 'לא נמכר'}
                      </span>
                    </span>
                  </div>
                </article>);
            })}
          </div>
          <GuidePager {...itemsPaged} total={itemsList.length} perPage={24} color="#2f7fe0" />
        </section>)}
      {data && !noHits && tab === 'moves' && <GuideMoves moves={hits?.moves || data.moves} query={query} />}
      {data && !noHits && tab === 'types' && <GuideTypes chart={data.typeChart} types={data.types} />}
      {data && !noHits && tab === 'natures' && (
        <section className="card guide-panel">
          <GuideHero tab="natures" count={25}>
            <p className="guide-hero-note">מצב מחזק סטטיסטיקה אחת ב־10% ומחליש אחרת ב־10%. חמישה ניטרליים.</p>
          </GuideHero>
          <div className="guide-cards natures">
            {(hits?.natures || data.natures).map((n: any, i: number) => (
              <article key={n.id} className={`guide-nature-card ${n.up ? '' : 'neutral'}`} style={stagger(i)}>
                <span className="guide-nature-disc">
                  <img src={itemSprite(`${n.id}-mint`)} alt="" loading="lazy"
                    onError={(e: any) => { e.currentTarget.src = itemSprite('adamant-mint'); }} />
                </span>
                <b dir="ltr">{capName(n.id)}</b>
                <small className="muted">{n.he}</small>
                {n.up ? (
                  <span className="guide-nature-stats">
                    <span className="stat-up">▲ {STAT_HE[n.up]} +10%</span>
                    <span className="stat-down">▼ {STAT_HE[n.down]} −10%</span>
                  </span>
                ) : <span className="guide-nature-neutral">ניטרלי · בלי שינוי</span>}
              </article>))}
          </div>
        </section>)}
      {data && !noHits && tab === 'regions' && (
        <>
          <GuideHero tab="regions" count={data.regions.length} />
          <div className="guide-cards regions">
            {(hits?.regions || data.regions).map((r: any, i: number) => (
              <button key={r.id} className="guide-region-card"
                style={{ ['--region' as any]: r.color || '#4da3ff', ...stagger(i) }}
                onClick={() => go('regions')}>
                <span className="guide-region-ghost" aria-hidden><img src={artwork(r.starter)} alt="" /></span>
                <img className="guide-region-art" src={artwork(r.starter)} alt="" loading="lazy" />
                <span className="guide-region-text">
                  <b>{r.he} · <span dir="ltr">{r.id}</span></b>
                  <small>דור {r.gen} · {r.landmark}</small>
                  <small>{r.desc}</small>
                </span>
                <span className="tile-arrow">←</span>
              </button>))}
          </div>
        </>)}
      {data && !noHits && tab === 'gyms' && (
        <section className="card guide-panel">
          <GuideHero tab="gyms" count={data.gyms.length} />
          {data.regions.map((r: any) => {
            const gyms = (hits?.gyms || data.gyms).filter((g: any) => g.region === r.id);
            if (!gyms.length) return null;
            return (
              <div key={r.id} className="guide-gym-region">
                <h4 className="guide-region-title" style={{ ['--region' as any]: r.color || '#4da3ff' }}>
                  <img src={sprite(r.starter)} alt="" /> {r.he} · <span dir="ltr">{r.id}</span>
                  <span className="guide-region-title-count">{gyms.length} מכונים</span>
                </h4>
                <div className="guide-cards gyms">
                  {gyms.map((g: any, i: number) => (
                    <article key={g.id} className="guide-gym-card"
                      style={{ ['--type' as any]: TYPE_COLOR[g.type] || '#888', ...stagger(i) }}>
                      <span className="guide-gym-stage">
                        <img className="guide-gym-leader" src={trainerSprite(g.leader)} alt={g.en} loading="lazy"
                          onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
                        <span className="guide-gym-badge">
                          <BadgeIcon slug={g.badgeSlug} seed={g.id} owned size={46}
                            color={TYPE_COLOR[g.type]} />
                        </span>
                      </span>
                      <div className="guide-gym-body">
                        <b>{g.he} <small className="muted" dir="ltr">{g.en}</small></b>
                        <small className="guide-item-desc">{g.badge} · <span dir="ltr">{g.badgeEn}</span></small>
                        <span className="guide-gym-foot">
                          <TypeBadges types={[g.type]} />
                          <span className="guide-gym-team">
                            {(g.team || []).slice(0, 4).map(([sp, lvl]: any) => (
                              <img key={sp} src={sprite(sp)} alt="" title={`רמה ${lvl}`} loading="lazy" />))}
                          </span>
                        </span>
                      </div>
                    </article>))}
                </div>
              </div>);
          })}
        </section>)}
      {data && !noHits && tab === 'achievements' && (
        <section className="card guide-panel">
          <GuideHero tab="achievements" count={achList.length}>
            <button className="btn primary small" onClick={() => go('achievements')}>ההישגים שלי ←</button>
          </GuideHero>
          <div className="guide-cards achievements">
            {achPaged.slice.map((a: any, i: number) => (
              <article key={a.id} className="guide-ach-card" style={stagger(i)}>
                <span className="guide-ach-disc"><ThemeIcon name="leaderboard" size={44} /></span>
                <div>
                  <b>{a.he}</b> <small className="muted">{a.category}</small>
                  <small className="guide-item-desc">תואר: "{a.title}"</small>
                  <span className="guide-price gold">{rewardText(a)}</span>
                </div>
              </article>))}
          </div>
        </section>)}
      {data && !noHits && tab === 'farm' && (
        <section className="card guide-panel">
          <GuideHero tab="farm" count={data.farm.berries.length}>
            <p className="guide-hero-note">{data.farm.plots} חלקות שתילה · {data.farm.juice} ·
              ביצה בוקעת אחרי כ־{data.farm.eggMinutes} דקות</p>
          </GuideHero>
          <div className="guide-cards farm">
            {data.farm.berries.map((b: any, i: number) => (
              <article key={b.id} className="guide-berry-card" style={stagger(i)}>
                <span className="guide-item-disc berry"><img src={itemSprite(b.id)} alt="" loading="lazy" /></span>
                <b dir="ltr">{capName(b.id)}</b>
                <small className="guide-item-desc">זמן גדילה: כ־{b.minutes} דקות</small>
                <span className="guide-berry-bar"><i style={{ width: Math.min(100, b.minutes) + '%' }} /></span>
              </article>))}
          </div>
          <button className="btn primary" onClick={() => go('farm')}>לחווה שלי ←</button>
        </section>)}
    </div>
  );
}

function Meter({ label, value, max, text, color }: any) {
  const pct = value == null ? 0 : Math.max(4, Math.min(100, (value / max) * 100));
  return (
    <span className="guide-meter">
      <small>{label}</small>
      <span className="guide-meter-track"><i style={{ width: pct + '%', background: color }} /></span>
      <b dir="ltr">{text}</b>
    </span>
  );
}
function GuideMoves({ moves, query }: any) {
  const [type, setType] = useState('');
  const filtered = moves.filter((m: any) => !type || m.type === type);
  const paged = usePaged(filtered, 24, type + '|' + query);
  const list = paged.slice;
  const clsHe: any = { physical: 'פיזי', special: 'מיוחד', status: 'סטטוס' };
  const clsIcon: any = { physical: 'sword', special: 'sparkle', status: 'shield' };
  return (
    <section className="card guide-panel">
      <GuideHero tab="moves" count={moves.length} />
      <div className="guide-type-chips">
        <button className={`guide-type-chip all ${!type ? 'active' : ''}`} onClick={() => setType('')}>
          כל הטיפוסים</button>
        {Object.keys(TYPE_HE).map(t => (
          <button key={t} className={`guide-type-chip ${type === t ? 'active' : ''}`}
            style={{ ['--type' as any]: TYPE_COLOR[t] }}
            onClick={() => setType(type === t ? '' : t)}>{TYPE_HE[t]}</button>))}
      </div>
      <p className="muted">{fmt(filtered.length)} מהלכים{type ? ` מטיפוס ${TYPE_HE[type]}` : ''} — {Math.ceil(filtered.length / 24)} עמודים, בלי גלילה אינסופית.</p>
      <div className="guide-cards moves">
        {list.map((m: any, i: number) => {
          const color = TYPE_COLOR[m.type] || '#888';
          const effect = [
            m.ailment ? `${m.ailment}${m.ailmentChance ? ` ${m.ailmentChance}%` : ''}` : '',
            m.flinchChance ? `הרתעה ${m.flinchChance}%` : '',
            m.priority ? `עדיפות ${m.priority > 0 ? '+' : ''}${m.priority}` : '',
            m.drain ? `יניקת חיים ${m.drain}%` : '',
            m.healing ? `ריפוי ${m.healing}%` : '',
            ...(m.statChanges || []).map((c: any) =>
              `${STAT_HE[c.stat] || c.stat} ${c.change > 0 ? '+' : ''}${c.change}`),
          ].filter(Boolean).join(' · ');
          return (
            <article key={m.name} className="guide-move-card"
              style={{ ['--type' as any]: color, ...stagger(i) }}>
              <header>
                <b dir="ltr">{moveHe(m.name)}</b>
                <span className="guide-move-cls"><Icon name={clsIcon[m.cls] || 'sword'} size={14} />
                  {clsHe[m.cls] || m.cls}</span>
              </header>
              <span className="type" style={{ background: color }}>{TYPE_HE[m.type] || m.type}</span>
              <Meter label="עוצמה" value={m.power} max={150} color={color}
                text={m.power ?? '—'} />
              <Meter label="דיוק" value={m.accuracy ?? 100} max={100} color="#2fbf71"
                text={m.accuracy ? m.accuracy + '%' : 'תמיד'} />
              <Meter label="PP" value={m.pp} max={40} color="#4da3ff" text={m.pp ?? '—'} />
              {effect && <small className="guide-move-effect">{effect}</small>}
            </article>);
        })}
      </div>
      <GuidePager {...paged} total={filtered.length} perPage={24} color="#ee8130" />
    </section>
  );
}

function GuideTypes({ chart, types }: any) {
  const [atk, setAtk] = useState('fire');
  const [def, setDef] = useState<string[]>(['grass']);
  const [hover, setHover] = useState<any>(null);
  const toggleDef = (t: string) => setDef(cur =>
    cur.includes(t) ? cur.filter(x => x !== t) : [...cur.slice(-1), t]);
  const mult = def.reduce((m, t) => m * (chart[atk]?.[t] ?? 1), 1);
  const cell = (a: string, d: string) => chart[a]?.[d] ?? 1;
  const cellCls = (v: number) => v === 0 ? 'eff-0' : v < 1 ? 'eff-half' : v > 1 ? 'eff-2' : 'eff-1';
  return (
    <section className="card guide-panel">
      <GuideHero tab="types" count={18}>
        <p className="guide-hero-note">בחר תוקף ועד שני מגנים, או רחף ולחץ על תא בטבלה.</p>
      </GuideHero>
      <div className="guide-type-picker">
        <div><b>תוקף:</b>
          <div className="guide-type-chips">
            {types.map((t: string) => (
              <button key={t} className={`guide-type-chip ${atk === t ? 'active' : ''}`}
                style={{ ['--type' as any]: TYPE_COLOR[t] }}
                onClick={() => setAtk(t)}>{TYPE_HE[t]}</button>))}
          </div></div>
        <div><b>מגן (עד 2):</b>
          <div className="guide-type-chips">
            {types.map((t: string) => (
              <button key={t} className={`guide-type-chip ${def.includes(t) ? 'active' : ''}`}
                style={{ ['--type' as any]: TYPE_COLOR[t] }}
                onClick={() => toggleDef(t)}>{TYPE_HE[t]}</button>))}
          </div></div>
        <div className={`guide-eff-result eff-${mult}`} key={`${atk}-${def.join('-')}`}>
          <TypeBadges types={[atk]} /> <span className="guide-eff-vs">נגד</span>
          <TypeBadges types={def.length ? def : ['normal']} />
          <b dir="ltr">×{mult}</b>
          <span>{mult === 0 ? 'אין השפעה' : mult >= 4 ? 'יעיל בטירוף!' : mult > 1 ? 'יעיל מאוד'
            : mult < 1 ? 'לא יעיל במיוחד' : 'נזק רגיל'}</span>
        </div>
      </div>
      <div className="guide-type-table-wrap">
        <table className="guide-type-table" onMouseLeave={() => setHover(null)}>
          <thead><tr><th className="guide-type-corner">תוקף ↓ · מגן ←</th>
            {types.map((t: string) => (
              <th key={t} style={{ background: TYPE_COLOR[t] }}
                className={hover?.d === t ? 'hl' : ''}>{TYPE_HE[t]}</th>))}</tr></thead>
          <tbody>
            {types.map((a: string) => (
              <tr key={a} className={hover?.a === a ? 'hl-row' : ''}>
                <th style={{ background: TYPE_COLOR[a] }}
                  className={hover?.a === a ? 'hl' : ''}>{TYPE_HE[a]}</th>
                {types.map((d: string) => {
                  const v = cell(a, d);
                  const active = hover?.a === a && hover?.d === d;
                  return (
                    <td key={d}
                      className={`${cellCls(v)} ${hover?.d === d ? 'hl-col' : ''} ${active ? 'hl-cell' : ''}`}
                      title={`${TYPE_HE[a]} נגד ${TYPE_HE[d]}: ×${v}`}
                      onMouseEnter={() => setHover({ a, d })}
                      onClick={() => { setAtk(a); setDef([d]); }}>
                      {v === 1 ? '·' : v === 0 ? '0' : v === 0.5 ? '½' : '2'}
                    </td>);
                })}</tr>))}
          </tbody>
        </table>
      </div>
      <div className="guide-type-legend">
        <span className="eff-2">2 יעיל מאוד</span>
        <span className="eff-half">½ לא יעיל</span>
        <span className="eff-0">0 אין השפעה</span>
        <span className="eff-1">· רגיל</span>
      </div>
    </section>
  );
}

// ---------------- achievements & titles ----------------
export function AchievementsView({ ctx }: any) {
  const { boot, say, refresh, go } = ctx;
  const [data, setData] = useState<any>(null);
  const [cat, setCat] = useState('all');
  const [busy, setBusy] = useState('');
  const load = () => api('/api/achievements').then(setData)
    .catch((e: any) => say(e.message, 'error'));
  useEffect(() => { load(); }, []);
  if (!data) return <p className="muted center">טוען הישגים…</p>;
  const cats = ['all', ...new Set(data.achievements.map((a: any) => a.category))];
  const list = data.achievements.filter((a: any) => cat === 'all' || a.category === cat);
  const claim = async (a: any) => {
    setBusy(a.id);
    try {
      const r = await api(`/api/achievements/${a.id}/claim`, { body: {} });
      say(`🏆 "${a.he}" — קיבלת ${rewardText(r)} ופתחת את התואר "${r.title}"!`);
      await load(); refresh();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy('');
  };
  const equip = async (title: string) => {
    try {
      await api('/api/achievements/title', { body: { title } });
      say(title ? `התואר "${title}" מוצג עכשיו בפרופיל ובצ׳אט` : 'התואר הוסר');
      await load(); refresh();
    } catch (e: any) { say(e.message, 'error'); }
  };
  return (
    <div>
      <PageHead theme="leaderboard" title="הישגים ותארים"
        sub={`${data.claimedCount}/${data.total} נאספו${data.readyCount ? ` · ${data.readyCount} ממתינים לאיסוף!` : ''}`}>
        <span className="page-head-chip">
          {data.title ? `התואר שלי: "${data.title}"` : 'עדיין אין תואר מוצג'}</span>
        {data.title && <button className="dex-filter-btn" onClick={() => equip('')}>הסר תואר</button>}
      </PageHead>
      <div className="chips" style={{ marginBottom: 12 }}>
        {cats.map((c: string) => (
          <button key={c} className={`chip btn-chip ${cat === c ? 'active' : ''}`} onClick={() => setCat(c)}>
            {c === 'all' ? 'הכול' : c}</button>))}
      </div>
      <div className="guide-grid achievements-grid">
        {list.map((a: any) => (
          <section key={a.id} className={`card achievement-card ${a.claimed ? 'claimed' : a.done ? 'ready' : ''}`}>
            <div className="achievement-head">
              <span className="guide-tile-icon big">{a.icon}</span>
              <span style={{ flex: 1 }}><b>{a.he}</b>
                <small className="muted" style={{ display: 'block' }}>{a.category} · תואר "{a.title}"</small></span>
              {a.claimed && <span className="chip gold-chip">✓ נאסף</span>}
              {!a.claimed && a.done && <span className="chip gold-chip">מוכן לאיסוף!</span>}
            </div>
            <div className="progress"><i style={{ width: Math.min(100, a.progress / a.goal * 100) + '%' }} /></div>
            <small className="muted">{fmt(a.progress)}/{fmt(a.goal)} · פרס {rewardText(a)}
              {a.granted && !a.claimed ? ' · הוענק על ידי ההנהלה' : ''}</small>
            <div className="row wrap" style={{ marginTop: 8 }}>
              {!a.claimed && a.done && (
                <button className="btn small primary" disabled={busy === a.id} onClick={() => claim(a)}>
                  {busy === a.id ? '…' : `אסוף ${rewardText(a)}`}</button>)}
              {a.claimed && (a.equipped
                ? <span className="chip gold-chip">⭐ התואר המוצג</span>
                : <button className="btn small" onClick={() => equip(a.title)}>הצג תואר זה</button>)}
            </div>
          </section>))}
      </div>
      <p className="muted center" style={{ marginTop: 14 }}>
        ההתקדמות נגזרת מהנתונים האמיתיים של החשבון.
        <button className="link-btn" onClick={() => go('wiki')}>למדריך ההישגים ←</button></p>
    </div>
  );
}

// ---------------- legal pages ----------------
export function LegalView({ ctx, pageId }: any) {
  const { say, go } = ctx;
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    api('/api/legal/' + (pageId || 'rules')).then(setData)
      .catch((e: any) => say(e.message, 'error'));
  }, [pageId]);
  if (!data) return <p className="muted center">טוען…</p>;
  return (
    <div>
      <PageHead theme="news" title={`${data.page.icon} ${data.page.he}`}
        sub="חוקים, תנאים, פרטיות, נגישות ואודות" />
      <div className="tabs">
        {data.pages.map((p: any) => (
          <button key={p.id} className={data.page.id === p.id ? 'active' : ''}
            onClick={() => go('legal-' + p.id)}>{p.icon} {p.he}</button>))}
      </div>
      <section className="card legal-card">
        {data.page.body.map((p: string, i: number) => <p key={i} className="guide-para">{p}</p>)}
      </section>
    </div>
  );
}

// ---------------- settings ----------------
export function SettingsView({ ctx }: any) {
  const { boot, say, refresh, go } = ctx;
  const [data, setData] = useState<any>(null);
  const [trainerName, setTrainerName] = useState('');
  const [username, setUsername] = useState('');
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [deletePw, setDeletePw] = useState('');
  const [blocks, setBlocks] = useState<any>(null);
  const [busy, setBusy] = useState('');
  const load = () => Promise.all([
    api('/api/settings').then(r => { setData(r); setTrainerName(r.user.trainerName); }),
    api('/api/blocks').then(setBlocks).catch(() => {}),
  ]).catch((e: any) => say(e.message, 'error'));
  useEffect(() => { load(); }, []);
  if (!data) return <p className="muted center">טוען הגדרות…</p>;
  const s = data.settings;
  const save = async (patch: any, msg = 'ההגדרות נשמרו') => {
    try {
      const r = await api('/api/settings', { method: 'PUT', body: patch });
      setData((d: any) => ({ ...d, settings: r.settings, user: r.user,
        privacyTeam: r.user.privacyTeam, privacyStats: r.user.privacyStats,
        privacyOnline: r.user.privacyOnline }));
      say(msg); refresh();
    } catch (e: any) { say(e.message, 'error'); }
  };
  const toggle = (label: string, checked: boolean, onChange: (v: boolean) => void, hint?: string) => (
    <label className="settings-toggle">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span><b>{label}</b>{hint && <small className="muted" style={{ display: 'block' }}>{hint}</small>}</span>
    </label>
  );
  const act = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try { await fn(); } catch (e: any) { say(e.message, 'error'); }
    setBusy('');
  };
  return (
    <div>
      <PageHead theme="profile" title="הגדרות" sub="חשבון, פרטיות, התראות, תצוגה וחסימות" />
      <div className="settings-grid">
        <section className="card">
          <SectionTitle icon="profile">שם מאמן ושם משתמש</SectionTitle>
          <div className="settings-row">
            <label>שם מאמן (לתצוגה)
              <input value={trainerName} maxLength={30} dir="auto" lang="he" placeholder={data.user.trainerName}
                onChange={e => setTrainerName(e.target.value)} /></label>
            <button className="btn primary" disabled={busy === 'name'} onClick={() => act('name', async () => {
              const r = await api('/api/settings/trainer-name', { body: { trainerName } });
              say(`שם המאמן עודכן ל־"${r.user.trainerName}"`); refresh(); load();
            })}>שמור שם</button>
          </div>
          <div className="settings-row">
            <label>שם משתמש חדש (להתחברות) — עולה {data.usernameChangeGold} זהב
              <input value={username} maxLength={20} dir="ltr"
                placeholder={`הנוכחי: ${data.user.username}`} autoComplete="username" onChange={e => setUsername(e.target.value)} /></label>
            <button className="btn" disabled={busy === 'username' || !username}
              onClick={() => act('username', async () => {
                if (!await confirmDialog(
                  `לשנות שם משתמש ל־${username} תמורת ${data.usernameChangeGold} זהב? ההתחברות הבאה תהיה עם השם החדש.`,
                  { confirmText: 'שנה שם' })) return;
                const r = await api('/api/settings/username', { body: { username } });
                say(`שם המשתמש שונה ל־${r.user.username}`); setUsername(''); refresh(); load();
              })}>שנה ב־{data.usernameChangeGold} זהב</button>
          </div>
          <small className="muted">יש לך {fmt(boot.user.gold)} זהב. שם המאמן חינם; שם המשתמש בתשלום זהב (מחיר ההנהלה).</small>
        </section>

        <section className="card">
          <SectionTitle icon="shield">סיסמה</SectionTitle>
          <div className="settings-row">
            <label>סיסמה נוכחית
              <input type="password" value={pw.current} autoComplete="current-password" placeholder="••••••••"
                onChange={e => setPw({ ...pw, current: e.target.value })} /></label>
            <label>סיסמה חדשה
              <input type="password" value={pw.next} autoComplete="new-password" placeholder="לפחות 6 תווים"
                onChange={e => setPw({ ...pw, next: e.target.value })} /></label>
            <label>אישור סיסמה חדשה
              <input type="password" value={pw.confirm} autoComplete="new-password" placeholder="חזור על הסיסמה החדשה"
                onChange={e => setPw({ ...pw, confirm: e.target.value })} /></label>
            <button className="btn primary" disabled={busy === 'pw'} onClick={() => act('pw', async () => {
              if (pw.next !== pw.confirm) throw new Error('הסיסמאות החדשות לא תואמות');
              await api('/api/settings/password',
                { body: { currentPassword: pw.current, newPassword: pw.next } });
              say('🔐 הסיסמה שונתה. חיבורים אחרים נותקו.');
              setPw({ current: '', next: '', confirm: '' });
            })}>שנה סיסמה</button>
          </div>
        </section>

        <section className="card">
          <SectionTitle icon="eye">פרטיות</SectionTitle>
          {toggle('הסתר את הצוות שלי', data.privacyTeam,
            v => save({ privacyTeam: v }), 'שחקנים אחרים לא יראו את שישיית הפוקימונים בפרופיל')}
          {toggle('הסתר סטטיסטיקות', data.privacyStats,
            v => save({ privacyStats: v }), 'ניצחונות, תפיסות, פוקידקס ושייני יוסתרו')}
          {toggle('הסתר סטטוס מחובר', data.privacyOnline,
            v => save({ privacyOnline: v }), 'לא יוצג "מחובר עכשיו" בפרופיל שלך')}
          <label className="settings-toggle">
            <span><b>✉️ מי יכול לכתוב לי הודעות פרטיות</b>
              <small className="muted" style={{ display: 'block' }}>
                חברים = מי שאתה עוקב אחריהם. חסימות חלות תמיד, אדמין תמיד יכול.</small></span>
            <select value={s.messageFrom || 'all'}
              onChange={e => save({ settings: { messageFrom: e.target.value } },
                'הגדרת ההודעות נשמרה')}>
              <option value="all">כולם</option>
              <option value="friends">רק חברים</option>
              <option value="none">אף אחד</option>
            </select>
          </label>
        </section>

        <section className="card">
          <SectionTitle icon="bell">העדפות התראות</SectionTitle>
          <p className="muted">כיבוי סוג התראה מונע יצירת התראות מאותו סוג מרגע הכיבוי.</p>
          {(data.notifKinds || []).map((k: any) => (
            <React.Fragment key={k.id}>
              {toggle(`${k.icon} ${k.he}`, s.notifPrefs?.[k.id] !== false,
                v => save({ settings: { notifPrefs: { [k.id]: v } } },
                  v ? `התראות ${k.he} הופעלו` : `התראות ${k.he} כובו`))}
            </React.Fragment>))}
        </section>

        <section className="card">
          <SectionTitle icon="sparkle">תצוגה, מוזיקה ואפקטים</SectionTitle>
          {toggle('🎵 מוזיקת רקע', s.music !== false,
            v => save({ settings: { music: v } }, v ? 'המוזיקה תתחיל בלחיצה הבאה' : 'המוזיקה כובתה ונשמרה'),
            'לולאת צ׳יפטיון מקורית שנוצרת בקוד — בלי קבצים מוגנים')}
          {toggle('❄️ אפקט שלג עונתי', s.snow !== false,
            v => save({ settings: { snow: v } }))}
          {toggle('✨ אפקטים חזותיים', s.effects !== false,
            v => save({ settings: { effects: v } }))}
          {toggle('⚠️ אזהרה לפני פעולות בלתי הפיכות', s.confirmIrreversible !== false,
            v => save({ settings: { confirmIrreversible: v } }),
            'אישור נוסף לפני שחרור פוקימון או מחיקה')}
        </section>

        <section className="card">
          <SectionTitle icon="shield">חסימות משתמשים</SectionTitle>
          <p className="muted">משתמש חסום לא יכול לשלוח לך הודעות, הצעות מסחר או אתגרי PvP.</p>
          {blocks?.blocks?.length > 0 && blocks.blocks.map((b: any) => (
            <div key={b.id} className="quest-row">
              <span style={{ flex: 1 }}><b>{b.trainer_name}</b>
                <small className="muted"> @{b.username} · דרגה {b.level}</small></span>
              <button className="btn small" onClick={() => act('unblock' + b.id, async () => {
                await api('/api/blocks/' + b.id, { method: 'DELETE' });
                say(`החסימה של ${b.trainer_name} הוסרה`); load();
              })}>הסר חסימה</button>
            </div>))}
          {blocks && blocks.blocks.length === 0 && <p className="muted">אין חסימות פעילות.</p>}
          <div className="settings-row">
            <label>חסום משתמש
              <select id="block-select" defaultValue="">
                <option value="">בחר שחקן…</option>
                {(blocks?.players || [])
                  .filter((p: any) => !blocks.blocks.some((b: any) => b.id === p.id))
                  .map((p: any) => (
                    <option key={p.id} value={p.id}>{p.trainer_name} (@{p.username})</option>))}
              </select></label>
            <button className="btn danger" onClick={() => act('block', async () => {
              const sel = document.getElementById('block-select') as HTMLSelectElement;
              if (!sel?.value) throw new Error('בחר שחקן לחסימה');
              await api('/api/blocks', { body: { userId: sel.value } });
              say('המשתמש נחסם'); load();
            })}>חסום</button>
          </div>
        </section>

        <section className="card danger-zone">
          <SectionTitle icon="alert">מחיקת חשבון</SectionTitle>
          <p className="muted">מחיקה לצמיתות של החשבון, הצוות, הפריטים וההתקדמות. אי אפשר לבטל.
            לאישור, הזן את הסיסמה.</p>
          <div className="settings-row">
            <label>סיסמה לאישור מחיקה
              <input type="password" value={deletePw} autoComplete="current-password" placeholder="••••••••"
                onChange={e => setDeletePw(e.target.value)} /></label>
            <button className="btn danger" disabled={busy === 'delete' || !deletePw}
              onClick={() => act('delete', async () => {
                if (s.confirmIrreversible !== false && !await confirmDialog(
                  'למחוק את החשבון לצמיתות? כל הפוקימונים, הכסף וההתקדמות יימחקו ואי אפשר לשחזר.',
                  { confirmText: 'מחק לצמיתות', danger: true })) return;
                await api('/api/settings/delete-account', { body: { password: deletePw } });
                say('החשבון נמחק. להתראות, מאמן 👋');
                setTimeout(() => location.reload(), 600);
              })}>מחק חשבון לצמיתות</button>
          </div>
        </section>

        <section className="card">
          <SectionTitle icon="book">מידע וחוקים</SectionTitle>
          <div className="row wrap">
            {[['legal-rules', '📜 חוקים'], ['legal-terms', '⚖️ תנאי שימוש'],
              ['legal-privacy', '🔒 פרטיות'], ['legal-accessibility', '♿ נגישות'],
              ['legal-about', 'ℹ️ אודות'], ['credits', '🎨 קרדיטים']].map(([id, label]: any) => (
              <button key={id} className="btn small" onClick={() => go(id)}>{label}</button>))}
          </div>
        </section>
      </div>
    </div>
  );
}
