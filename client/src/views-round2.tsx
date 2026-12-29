// Round-2 screens: guide/pokepedia tabs, settings, achievements/titles,
// legal pages, onboarding panel, bug-report FAB, background music (original
// WebAudio chiptune, no protected files) and seasonal snow.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  api, TYPE_HE, TYPE_COLOR, STAT_HE, fmt, timeAgo, capName, moveHe,
  SectionTitle, Empty, Modal, ItemIcon, Icon, CurrencyIcon, PageHead,
  SearchBox, TypeBadges, confirmDialog, itemSprite, sprite, artwork,
  trainerSprite, BadgeIcon, ThemeIcon, saveCosmeticSnapshot,
} from './lib';
import { PokedexView } from './views-world';

export const NOTIF_KIND_HE: any = {
  system: '🛡️ מערכת', events: '🎉 אירועים וחברים', trade: '🔁 מסחר ושוק',
  pvp: '⚔️ PvP', forum: '💬 פורום והודעות', mentions: '📣 תיוגים', achievements: '🏆 הישגים', drops: '💎 דרופים מקרבות שדה',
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
      say(`קיבלת +${rewardText(r)} על "${step.he}"`, 'success');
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
// Trophy cards: real item sprite per category in a glowing disc, progress
// meter, reward + title ribbon, search / status filter / sort / pagination.
const ACH_CAT: any = {
  'קרבות': { item: 'kings-rock', color: '#ee8130' },
  'תפיסות': { item: 'master-ball', color: '#7b2ff7' },
  'פוקידקס': { item: 'town-map', color: '#2f7fe0' },
  'מכונים ומחוזות': { item: 'gold-bottle-cap', color: '#e6a700' },
  'עושר': { item: 'nugget', color: '#f7d02c' },
  'חברתי': { item: 'soothe-bell', color: '#ff6eb4' },
  'שוק ומסחר': { item: 'star-piece', color: '#b06ee8' },
  'חווה וטיפוח': { item: 'oran-berry', color: '#3ddc84' },
};
const achCat = (c: string) => ACH_CAT[c] || { item: 'rare-candy', color: '#ffb020' };
const ACH_PER_PAGE = 12;
export function AchievementsView({ ctx }: any) {
  const { boot, say, refresh, go } = ctx;
  const [data, setData] = useState<any>(null);
  const [cat, setCat] = useState('all');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('ready');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState('');
  const load = () => api('/api/achievements').then(setData)
    .catch((e: any) => say(e.message, 'error'));
  useEffect(() => { load(); }, []);
  useEffect(() => { setPage(1); }, [cat, status, sort, q]);
  if (!data) return <p className="muted center">טוען הישגים…</p>;
  const cats = ['all', ...new Set(data.achievements.map((a: any) => a.category))];
  const query = q.trim().toLowerCase();
  const rank = (a: any) => a.claimed ? 2 : a.done ? 0 : 1;
  const list = data.achievements
    .filter((a: any) => (cat === 'all' || a.category === cat)
      && (status === 'all' || (status === 'ready' && a.done && !a.claimed)
        || (status === 'claimed' && a.claimed)
        || (status === 'progress' && !a.done && !a.claimed))
      && (!query || a.he.toLowerCase().includes(query)
        || a.title.toLowerCase().includes(query)
        || a.category.toLowerCase().includes(query)))
    .sort((a: any, b: any) => sort === 'reward'
      ? (b.gold * 1000 + b.silver) - (a.gold * 1000 + a.silver)
      : sort === 'progress'
        ? (b.progress / b.goal) - (a.progress / a.goal)
        : rank(a) - rank(b) || (b.progress / b.goal) - (a.progress / a.goal));
  const pages = Math.max(1, Math.ceil(list.length / ACH_PER_PAGE));
  const safePage = Math.min(page, pages);
  const slice = list.slice((safePage - 1) * ACH_PER_PAGE, safePage * ACH_PER_PAGE);
  const pct = data.total ? Math.round(data.claimedCount / data.total * 100) : 0;
  const claim = async (a: any) => {
    setBusy(a.id);
    try {
      const r = await api(`/api/achievements/${a.id}/claim`, { body: {} });
      say(`"${a.he}" — קיבלת +${rewardText(r)} ופתחת את התואר "${r.title}"!`, 'success',
        { image: itemSprite('gold-bottle-cap') });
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
    <div className="ach-page">
      <PageHead theme="leaderboard" title="הישגים ותארים"
        sub="גביעים, פרסים ותארים שמוצגים בפרופיל ובצ׳אט" />
      <div className="guide-hero" style={{ ['--tab' as any]: '#ffb020' }}>
        <span className="guide-hero-ghost" aria-hidden>
          <img src={itemSprite('gold-bottle-cap')} alt="" /></span>
        <span className="guide-hero-art"><img src={itemSprite('gold-bottle-cap')} alt="" /></span>
        <div className="guide-hero-text">
          <h3>אולם הגביעים
            <span className="guide-hero-count">{data.claimedCount}/{data.total}</span></h3>
          <div className="ach-hero-bar" role="progressbar" aria-valuenow={pct}
            aria-valuemin={0} aria-valuemax={100} aria-label="אחוז ההישגים שנאספו">
            <i style={{ width: pct + '%' }} /></div>
          <div className="ach-hero-stats">
            <span className="ach-hero-stat"><Icon name="trophy" size={15} /> {pct}% הושלמו</span>
            {data.readyCount > 0 && (
              <span className="ach-hero-stat gold"><Icon name="gift" size={15} />
                {data.readyCount} ממתינים לאיסוף!</span>)}
            <span className="ach-hero-stat"><Icon name="crown" size={15} />
              {data.title ? `התואר שלי: "${data.title}"` : 'עדיין אין תואר מוצג'}</span>
            {data.title && (
              <button className="ach-hero-stat" style={{ cursor: 'pointer' }}
                onClick={() => equip('')}>הסר תואר</button>)}
          </div>
        </div>
        <span className="guide-hero-sparkles" aria-hidden><i /><i /><i /><i /><i /></span>
      </div>
      <div className="ach-toolbar">
        <SearchBox value={q} placeholder="חיפוש הישג או תואר…"
          onChange={(v: string) => setQ(v)} />
        <div className="chips">
          {[['all', 'הכול', '#10204a'], ['ready', 'מוכן לאיסוף', '#ffb020'],
            ['progress', 'בתהליך', '#2f7fe0'], ['claimed', 'נאסף', '#3ddc84']]
            .map(([id, label, color]: any) => (
              <button key={id} className={`chip btn-chip ${status === id ? 'active' : ''}`}
                style={{ ['--chip' as any]: color }}
                onClick={() => setStatus(id)}>{label}</button>))}
        </div>
        <div className="chips">
          {[['ready', 'מיון: מוכנים קודם'], ['progress', 'מיון: התקדמות'],
            ['reward', 'מיון: פרס גדול']].map(([id, label]: any) => (
            <button key={id} className={`chip btn-chip ${sort === id ? 'active' : ''}`}
              style={{ ['--chip' as any]: '#7b2ff7' }}
              onClick={() => setSort(id)}>{label}</button>))}
        </div>
      </div>
      <div className="chips" style={{ marginBottom: 14 }}>
        {cats.map((c: string) => (
          <button key={c} className={`chip btn-chip ${cat === c ? 'active' : ''}`}
            style={{ ['--chip' as any]: c === 'all' ? '#10204a' : achCat(c).color }}
            onClick={() => setCat(c)}>
            {c === 'all' ? `כל הקטגוריות (${data.total})`
              : `${c} (${data.achievements.filter((a: any) => a.category === c).length})`}
          </button>))}
      </div>
      {list.length === 0 && (
        <section className="card"><Empty icon="trophy"
          text="אין הישגים שמתאימים לסינון — נסה קטגוריה או חיפוש אחרים.">
          <button className="btn primary"
            onClick={() => { setCat('all'); setStatus('all'); setQ(''); }}>נקה סינון</button>
        </Empty></section>)}
      <div className="ach-grid">
        {slice.map((a: any, i: number) => {
          const meta = achCat(a.category);
          const donePct = Math.min(100, Math.round(a.progress / a.goal * 100));
          return (
            <article key={a.id}
              className={`ach-card ${a.claimed ? 'claimed' : a.done ? 'ready' : 'locked'}`}
              style={{ ['--cat' as any]: meta.color, ...stagger(i) }}>
              <div className="ach-head">
                <span className="ach-disc">
                  <img src={itemSprite(meta.item)} alt="" loading="lazy"
                    onError={(e: any) => { e.currentTarget.src = itemSprite('gold-bottle-cap'); }} />
                </span>
                <span className="ach-title-wrap">
                  <b>{a.he}</b>
                  <span className="ach-cat-chip">{a.category}</span>
                </span>
                {a.claimed && <span className="status-chip ok">
                  <Icon name="check" size={13} /> נאסף</span>}
                {!a.claimed && a.done && <span className="status-chip gold">
                  <Icon name="gift" size={13} /> מוכן!</span>}
                {!a.claimed && !a.done && <span className="status-chip off">{donePct}%</span>}
              </div>
              {a.desc && a.desc !== a.he && <p className="ach-desc">{a.desc}</p>}
              <div className="ach-progress-row">
                <span className="ach-progress" role="progressbar" aria-valuenow={donePct}
                  aria-valuemin={0} aria-valuemax={100} aria-label={`התקדמות: ${a.he}`}>
                  <i style={{ width: donePct + '%' }} /></span>
                <span className="ach-progress-num" dir="ltr">
                  {fmt(Math.min(a.progress, a.goal))}/{fmt(a.goal)}</span>
              </div>
              <div className="ach-foot">
                {a.silver > 0 && <span className="ach-reward">
                  <CurrencyIcon kind="silver" size={16} />{fmt(a.silver)} כסף</span>}
                {a.gold > 0 && <span className="ach-reward gold">
                  <CurrencyIcon kind="gold" size={16} />{a.gold} זהב</span>}
                <span className="ach-title-ribbon"><Icon name="crown" size={13} />
                  "{a.title}"</span>
                {a.granted && !a.claimed && (
                  <span className="status-chip warn">הוענק על ידי ההנהלה</span>)}
              </div>
              <div className="ach-actions">
                {!a.claimed && a.done && (
                  <button className="btn ach-claim-btn" disabled={busy === a.id}
                    onClick={() => claim(a)}>
                    {busy === a.id ? 'אוסף…' : `אסוף פרס · ${rewardText(a)}`}</button>)}
                {a.claimed && (a.equipped
                  ? <span className="status-chip gold" style={{ flex: 1, justifyContent: 'center', padding: '9px 12px' }}>
                      <Icon name="star" size={14} /> התואר המוצג שלי</span>
                  : <button className="btn primary" onClick={() => equip(a.title)}>
                      הצג תואר זה בפרופיל</button>)}
                {!a.claimed && !a.done && (
                  <button className="btn ghost" onClick={() => go('wiki')}>
                    איך מתקדמים? למדריך ←</button>)}
              </div>
            </article>);
        })}
      </div>
      <GuidePager page={safePage} pages={pages} total={list.length}
        perPage={ACH_PER_PAGE} setPage={setPage} color="#ffb020" />
      <p className="muted center" style={{ marginTop: 14 }}>
        ההתקדמות נגזרת מהנתונים האמיתיים של החשבון.
        <button className="link-btn" onClick={() => go('wiki')}>למדריך ההישגים ←</button></p>
    </div>
  );
}

// ---------------- legal pages ----------------
const LEGAL_META: any = {
  rules: { item: 'town-map', color: '#2f7fe0', sub: 'איך משחקים הוגן' },
  terms: { item: 'kings-rock', color: '#7b2ff7', sub: 'תנאי השימוש באתר' },
  privacy: { item: 'master-ball', color: '#e64980', sub: 'מה נשמר ומה לא' },
  accessibility: { art: 113, color: '#3ddc84', sub: 'נגישות לכולם' },
  about: { art: 151, color: '#ff6eb4', sub: 'מי אנחנו ומה זה' },
};
export function LegalView({ ctx, pageId }: any) {
  const { say, go } = ctx;
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    api('/api/legal/' + (pageId || 'rules')).then(setData)
      .catch((e: any) => say(e.message, 'error'));
  }, [pageId]);
  if (!data) return <p className="muted center">טוען…</p>;
  const meta = LEGAL_META[data.page.id] || LEGAL_META.rules;
  const src = meta.art ? artwork(meta.art) : itemSprite(meta.item);
  return (
    <div className="legal-page">
      <PageHead theme="news" title="חוקים ומידע"
        sub="חוקים, תנאים, פרטיות, נגישות ואודות" />
      <nav className="legal-nav" aria-label="עמודי מידע">
        {data.pages.map((pg: any, i: number) => {
          const m = LEGAL_META[pg.id] || LEGAL_META.rules;
          return (
            <button key={pg.id}
              className={`guide-nav-card ${data.page.id === pg.id ? 'active' : ''}`}
              style={{ ['--tab' as any]: m.color, ...stagger(i) }}
              onClick={() => go('legal-' + pg.id)}>
              <span className="guide-nav-art">
                <img src={m.art ? artwork(m.art) : itemSprite(m.item)} alt="" loading="lazy"
                  onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
              </span>
              <span className="guide-nav-text"><b>{pg.he}</b><small>{m.sub}</small></span>
            </button>);
        })}
      </nav>
      <div className="guide-hero" style={{ ['--tab' as any]: meta.color }}>
        <span className="guide-hero-ghost" aria-hidden><img src={src} alt="" /></span>
        <span className="guide-hero-art"><img src={src} alt="" /></span>
        <div className="guide-hero-text">
          <h3>{data.page.he}</h3>
          <p>{meta.sub} · {data.page.body.length} סעיפים</p>
        </div>
        <span className="guide-hero-sparkles" aria-hidden><i /><i /><i /><i /><i /></span>
      </div>
      <section className="card legal-card"
        style={{ ['--legal' as any]: meta.color }}>
        {data.page.body.map((para: string, i: number) => (
          <p key={i} className={`legal-para ${i === 0 ? 'lead' : ''}`}
            style={stagger(i)}>
            <span className="legal-para-num" aria-hidden>{i + 1}</span>{para}</p>))}
      </section>
      <p className="legal-foot">שאלה או בעיה? אפשר לדווח בכל רגע מכפתור דיווח הבאג,
        או לפנות להנהלה בצ׳אט.</p>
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
  const catHead = (src: string, title: string, sub: string) => (
    <div className="settings-cat-head">
      <span className="settings-cat-disc"><img src={src} alt="" loading="lazy"
        onError={(e: any) => { e.currentTarget.style.display = 'none'; }} /></span>
      <span><h3>{title}</h3><small>{sub}</small></span>
    </div>
  );
  return (
    <div className="settings-page">
      <PageHead theme="settings" title="הגדרות" sub="חשבון, פרטיות, התראות, תצוגה וחסימות" />
      <div className="guide-hero" style={{ ['--tab' as any]: '#54709e' }}>
        <span className="guide-hero-ghost" aria-hidden><img src={artwork(133)} alt="" /></span>
        <span className="guide-hero-art"><img src={artwork(133)} alt="" /></span>
        <div className="guide-hero-text">
          <h3>{data.user.trainerName}</h3>
          <p dir="ltr" style={{ textAlign: 'start' }}>@{data.user.username}</p>
          <div className="ach-hero-stats">
            <span className="ach-hero-stat gold">
              <CurrencyIcon kind="gold" size={16} />{fmt(boot.user.gold)} זהב בארנק</span>
            <span className="ach-hero-stat"><Icon name="gear" size={15} />
              כל שינוי נשמר מיד</span>
          </div>
        </div>
        <span className="guide-hero-sparkles" aria-hidden><i /><i /><i /><i /><i /></span>
      </div>
      <div className="settings-grid">
        <section className="card" style={{ ['--set' as any]: '#f26430', ...stagger(0) }}>
          {catHead(artwork(25), 'שם מאמן ושם משתמש', 'איך קוראים לך בעולם')}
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
          <div className="settings-row">
            <span>מגדר נוכחי: <b>{boot.user.gender === 'female' ? 'אישה · מאמנת' : 'גבר · מאמן'}</b>
              <small className="muted" style={{ display: 'block' }}>שינוי מגדר עולה {data.genderChangeGold ?? 100} זהב. בגדים שלא מתאימים למגדר החדש יוסרו מהלבוש.</small></span>
            <button className="btn" disabled={busy === 'gender'} onClick={() => act('gender', async () => {
              const next = boot.user.gender === 'female' ? 'male' : 'female';
              if (!await confirmDialog(`לשנות מגדר ל${next === 'female' ? 'אישה · מאמנת' : 'גבר · מאמן'} תמורת ${data.genderChangeGold ?? 100} זהב?`,
                { confirmText: 'שנה מגדר' })) return;
              const gr: any = await api('/api/settings/gender', { body: { gender: next } }); if (gr.cosmetics) await saveCosmeticSnapshot(gr.cosmetics);
              say('המגדר שונה'); refresh(); load();
            })}>שנה ל{boot.user.gender === 'female' ? 'גבר' : 'אישה'} ב־{data.genderChangeGold ?? 100} זהב</button>
          </div>
        </section>

        <section className="card" style={{ ['--set' as any]: '#7b2ff7', ...stagger(1) }}>
          {catHead(itemSprite('master-ball'), 'סיסמה', 'שמירה על החשבון שלך')}
          <div className="settings-row">
            <label>סיסמה נוכחית
              <input type="password" value={pw.current} autoComplete="current-password" placeholder="••••••••"
                onChange={e => setPw({ ...pw, current: e.target.value })} /></label>
            <label>סיסמה חדשה
              <input type="password" value={pw.next} autoComplete="new-password" placeholder="לפחות 10 תווים"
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

        <section className="card" style={{ ['--set' as any]: '#e64980', ...stagger(2) }}>
          {catHead(itemSprite('kings-rock'), 'פרטיות', 'מה שחקנים אחרים רואים')}
          {toggle('הסתר את הצוות שלי', data.privacyTeam,
            v => save({ privacyTeam: v }), 'שחקנים אחרים לא יראו את שישיית הפוקימונים בפרופיל')}
          {toggle('הסתר סטטיסטיקות', data.privacyStats,
            v => save({ privacyStats: v }), 'ניצחונות, תפיסות, פוקידקס ושייני יוסתרו')}
          {toggle('הסתר סטטוס מחובר', data.privacyOnline,
            v => save({ privacyOnline: v }), 'לא יוצג "מחובר עכשיו" בפרופיל שלך')}
          <label className="settings-toggle">
            <span><b>מי יכול לכתוב לי הודעות פרטיות</b>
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

        <section className="card" style={{ ['--set' as any]: '#ffb020', ...stagger(3) }}>
          {catHead(itemSprite('lucky-egg'), 'העדפות התראות', 'על מה לעדכן אותך')}
          <p className="muted">כיבוי סוג התראה מונע יצירת התראות מאותו סוג מרגע הכיבוי.</p>
          <p className="muted">פופאפים מקרבות שדה כבויים כברירת מחדל — הפעל רק אם אתה רוצה לראות אותם.</p>
          {toggle('🔔 פופאפים מקרבות שדה', s.fieldBattlePopups === true,
            v => save({ settings: { fieldBattlePopups: v } },
              v ? 'פופאפים מקרבות שדה הופעלו' : 'פופאפים מקרבות שדה כובו'),
            'טוסטים של דרופים/תפיסה/הפסד, באנר כמעט־אגדי/שייני וצליל — רק בקרבות שדה. כבוי = שקט, הכול עדיין בלוג הקרב. פופאפ אגדי נפרד למטה.')}
          <p className="muted">התראת אגדי/מיתולוגי נפרדת מפופאפי קרבות השדה ופעילה כברירת מחדל.</p>
          {toggle('👑 פופאפ אגדי ומיתולוגי', s.alertLegendary !== false,
            v => save({ settings: { alertLegendary: v } },
              v ? 'פופאפ אגדי הופעל' : 'פופאפ אגדי כובה'),
            'באנר דרמטי, טוסט וצליל כשאגדי או מיתולוגי מופיע בקרב שדה. לא עוצר את השרשרת המהירה ולא תלוי בפופאפים מקרבות שדה.')}
          {toggle('🌟 התראת כמעט־אגדי', s.alertVeryRare !== false,
            v => save({ settings: { alertVeryRare: v } },
              v ? 'התראת כמעט־אגדי הופעלה' : 'התראת כמעט־אגדי כובתה'))}
          {toggle('💎 התראת נדיר מאוד', s.alertRare !== false,
            v => save({ settings: { alertRare: v } },
              v ? 'התראת נדיר מאוד הופעלה' : 'התראת נדיר מאוד כובתה'),
            'פופאפ כשפוקימון נדיר מאוד מופיע בקרב שדה. לא עוצר את השרשרת המהירה.')}
          {toggle('✨ התראת שייני', s.alertShiny !== false,
            v => save({ settings: { alertShiny: v } },
              v ? 'התראת שייני הופעלה' : 'התראת שייני כובתה'))}
          {(data.notifKinds || []).map((k: any) => (
            <React.Fragment key={k.id}>
              {toggle(k.he, s.notifPrefs?.[k.id] !== false,
                v => save({ settings: { notifPrefs: { [k.id]: v } } },
                  v ? `התראות ${k.he} הופעלו` : `התראות ${k.he} כובו`))}
            </React.Fragment>))}
        </section>

        <section className="card" style={{ ['--set' as any]: '#96d9d6', ...stagger(4) }}>
          {catHead(itemSprite('tm-normal'), 'תצוגה, מוזיקה ואפקטים', 'האווירה של המשחק שלך')}
          {toggle('מוזיקת רקע', s.music !== false,
            v => save({ settings: { music: v } }, v ? 'המוזיקה תתחיל בלחיצה הבאה' : 'המוזיקה כובתה ונשמרה'),
            'לולאת צ׳יפטיון מקורית שנוצרת בקוד — בלי קבצים מוגנים')}
          {toggle('אפקט שלג עונתי', s.snow !== false,
            v => save({ settings: { snow: v } }))}
          {toggle('אפקטים חזותיים', s.effects !== false,
            v => save({ settings: { effects: v } }))}
          {toggle('מאמני שדה אקראיים', s.fieldTrainers !== false,
            v => save({ settings: { fieldTrainers: v } },
              v ? 'מאמני שדה הופעלו' : 'מאמני שדה כובו'),
            'מאמנים יכולים לקפוץ בקרבות שדה. ניצחון = שלל כסף/זהב לפי חוזק המאמן, הפסד = איבוד 10% מהכסף. כיבוי עוצר אותם לגמרי.')}
          {toggle('אזהרה לפני פעולות בלתי הפיכות', s.confirmIrreversible !== false,
            v => save({ settings: { confirmIrreversible: v } }),
            'אישור נוסף לפני שחרור פוקימון או מחיקה')}
        </section>

        <section className="card" style={{ ['--set' as any]: '#2f7fe0', ...stagger(5) }}>
          {catHead(itemSprite('ultra-ball'), 'חסימות משתמשים', 'מי לא יכול לפנות אליך')}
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

        <section className="card danger-zone" style={stagger(6)}>
          {catHead(itemSprite('hard-stone'), 'מחיקת חשבון', 'אזור מסוכן — אי אפשר לבטל')}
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

        <section className="card" style={{ ['--set' as any]: '#3ddc84', ...stagger(7) }}>
          {catHead(itemSprite('town-map'), 'מידע וחוקים', 'כל מה שכדאי לדעת')}
          <div className="settings-legal-grid">
            {[['legal-rules', 'חוקים', 'town-map', '#2f7fe0'],
              ['legal-terms', 'תנאי שימוש', 'kings-rock', '#7b2ff7'],
              ['legal-privacy', 'פרטיות', 'master-ball', '#e64980'],
              ['legal-accessibility', 'נגישות', 'lucky-egg', '#3ddc84'],
              ['legal-about', 'אודות', 'rare-candy', '#ff6eb4'],
              ['credits', 'קרדיטים', 'star-piece', '#ffb020']].map(([id, label, item, color]: any) => (
              <button key={id} className="settings-legal-card"
                style={{ ['--tab' as any]: color }} onClick={() => go(id)}>
                <img src={itemSprite(item)} alt="" loading="lazy"
                  onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
                <b>{label}</b>
              </button>))}
          </div>
        </section>
      </div>
    </div>
  );
}
