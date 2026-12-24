// Round-2 screens: guide/pokepedia tabs, settings, achievements/titles,
// legal pages, onboarding panel, bug-report FAB, background music (original
// WebAudio chiptune, no protected files) and seasonal snow.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  api, TYPE_HE, TYPE_COLOR, STAT_HE, fmt, timeAgo, capName, moveHe,
  SectionTitle, Empty, Modal, ItemIcon, Icon, CurrencyIcon, PageHead,
  SearchBox, TypeBadges, confirmDialog, itemSprite, sprite,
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
const GUIDE_TABS: any[] = [
  ['articles', '📖 מאמרים'], ['species', '🔴 מינים'], ['items', '🎒 פריטים'],
  ['moves', '⚔️ מהלכים'], ['types', '🧩 טיפוסים'], ['natures', '🎭 מצבים'],
  ['regions', '🗺️ מחוזות'], ['gyms', '🏅 מכונים'], ['achievements', '🏆 הישגים ותארים'],
  ['farm', '🌱 חווה'],
];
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
  // Global search: jump to the tab that has hits.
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
  return (
    <div>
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
                {GUIDE_TABS.find(t => t[0] === id)?.[1]} ({list.length})</button>))}
            {noHits &&
              <span className="muted">לא נמצאו תוצאות ל״{q.trim()}״ במדריך — נסה מילה אחרת, או חפש מין בלשונית המינים</span>}
          </div>)}
      </div>
      <div className="tabs">
        {GUIDE_TABS.map(([id, label]: any) => (
          <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label}</button>))}
      </div>
      {noHits && tab !== 'species' && (
        <section className="card"><Empty icon="search"
          text={`אין תוצאות ל״${q.trim()}״ — נסה שם בעברית או באנגלית, או נקה את החיפוש.`}>
          <button className="btn primary" onClick={() => setQ('')}>נקה חיפוש</button>
        </Empty></section>)}
      {tab === 'species' && <PokedexView ctx={ctx} wiki />}
      {!data && tab !== 'species' && <p className="muted center">טוען מדריך…</p>}
      {data && !noHits && tab === 'articles' && (
        openArticle ? (
          <section className="card">
            <button className="link-btn" onClick={() => setOpenArticle(null)}>← כל המאמרים</button>
            <h2>{openArticle.icon} {openArticle.he}</h2>
            {openArticle.body.map((p: string, i: number) => <p key={i} className="guide-para">{p}</p>)}
          </section>
        ) : (
          <div className="tiles">
            {(hits?.articles || data.articles).map((a: any) => (
              <button key={a.id} className="tile" onClick={() => setOpenArticle(a)}>
                <span className="tile-icon guide-tile-icon">{a.icon}</span>
                <span><b>{a.he}</b><small>{a.body[0].slice(0, 90)}…</small></span>
                <span className="tile-arrow">←</span>
              </button>))}
          </div>))}
      {data && !noHits && tab === 'items' && (
        <section className="card">
          <SectionTitle icon="bag">קטלוג הפריטים ({(hits?.items || data.items).length})</SectionTitle>
          <div className="guide-grid">
            {(hits?.items || data.items).map((i: any) => (
              <div key={i.id} className="guide-item">
                <ItemIcon item={i} size={40} />
                <span><b>{i.he}</b> <small className="muted" dir="ltr">{i.en || i.id}</small>
                  <small className="guide-item-desc">{i.description}</small>
                  <small className="muted">
                    {i.gold ? `${i.gold} זהב` : i.price ? `${fmt(i.price)} כסף` : 'לא נמכר בחנות'}
                    {i.category ? ` · ${i.category}` : ''}</small></span>
              </div>))}
          </div>
        </section>)}
      {data && !noHits && tab === 'moves' && <GuideMoves moves={hits?.moves || data.moves} query={query} />}
      {data && !noHits && tab === 'types' && <GuideTypes chart={data.typeChart} types={data.types} />}
      {data && !noHits && tab === 'natures' && (
        <section className="card">
          <SectionTitle icon="sparkle">25 המצבים (Natures)</SectionTitle>
          <p className="muted">מצב מחזק סטטיסטיקה אחת ב־10% ומחליש אחרת ב־10%. חמישה מצבים ניטרליים.</p>
          <div className="guide-grid">
            {(hits?.natures || data.natures).map((n: any) => (
              <div key={n.id} className="guide-item">
                <span className="guide-tile-icon">🎭</span>
                <span><b dir="ltr">{capName(n.id)}</b> <small className="muted">{n.he}</small>
                  <small className="guide-item-desc">
                    {n.up ? <>⬆️ {STAT_HE[n.up]} · ⬇️ {STAT_HE[n.down]}</> : 'ניטרלי — בלי שינוי'}</small></span>
              </div>))}
          </div>
        </section>)}
      {data && !noHits && tab === 'regions' && (
        <div className="tiles region-tiles">
          {(hits?.regions || data.regions).map((r: any) => (
            <button key={r.id} className="tile region-card" style={{ ['--region' as any]: r.color }}
              onClick={() => go('regions')}>
              <span className="tile-icon"><img src={sprite(r.starter)} alt="" /></span>
              <span><b>{r.he} · <span dir="ltr">{r.id}</span></b>
                <small>דור {r.gen} · {r.landmark}</small><small>{r.desc}</small></span>
              <span className="tile-arrow">←</span>
            </button>))}
        </div>)}
      {data && !noHits && tab === 'gyms' && (
        <section className="card">
          <SectionTitle icon="badge">72 המכונים והליגות</SectionTitle>
          {data.regions.map((r: any) => {
            const gyms = (hits?.gyms || data.gyms).filter((g: any) => g.region === r.id);
            if (!gyms.length) return null;
            return (
              <div key={r.id}>
                <h4>{r.he} · <span dir="ltr">{r.id}</span></h4>
                <div className="guide-grid">
                  {gyms.map((g: any) => (
                    <div key={g.id} className="guide-item">
                      <img src={itemSprite(g.badgeSlug)} alt="" width={36} height={36}
                        onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
                      <span><b>{g.he}</b> <small className="muted" dir="ltr">{g.en}</small>
                        <small className="guide-item-desc">{g.badge} · <span dir="ltr">{g.badgeEn}</span></small>
                        <TypeBadges types={[g.type]} /></span>
                    </div>))}
                </div>
              </div>);
          })}
        </section>)}
      {data && !noHits && tab === 'achievements' && (
        <section className="card">
          <SectionTitle icon="trophy" action={
            <button className="link-btn" onClick={() => go('achievements')}>ההישגים שלי ←</button>}>
            הישגים ותארים</SectionTitle>
          <div className="guide-grid">
            {(hits?.achievements || data.achievements).map((a: any) => (
              <div key={a.id} className="guide-item">
                <span className="guide-tile-icon">{a.icon}</span>
                <span><b>{a.he}</b> <small className="muted">{a.category}</small>
                  <small className="guide-item-desc">תואר: "{a.title}" · פרס {rewardText(a)}</small></span>
              </div>))}
          </div>
        </section>)}
      {data && !noHits && tab === 'farm' && (
        <section className="card">
          <SectionTitle icon="sprout">החווה והמדגרה</SectionTitle>
          <p className="guide-para">{data.farm.plots} חלקות שתילה. שותלים זרע או פרי, משקים כדי לקצר זמן,
            וקוצרים כמה פירות. {data.farm.juice}. ביצה במדגרה בוקעת אחרי כ־{data.farm.eggMinutes} דקות.</p>
          <div className="guide-grid">
            {data.farm.berries.map((b: any) => (
              <div key={b.id} className="guide-item">
                <img src={itemSprite(b.id)} alt="" width={36} height={36} />
                <span><b dir="ltr">{capName(b.id)}</b>
                  <small className="guide-item-desc">זמן גדילה: כ־{b.minutes} דקות</small></span>
              </div>))}
          </div>
          <button className="btn primary" onClick={() => go('farm')}>לחווה שלי ←</button>
        </section>)}
    </div>
  );
}

function GuideMoves({ moves, query }: any) {
  const [type, setType] = useState('');
  const list = moves.filter((m: any) => !type || m.type === type).slice(0, 300);
  const clsHe: any = { physical: 'פיזי', special: 'מיוחד', status: 'סטטוס' };
  return (
    <section className="card">
      <SectionTitle icon="sword">מהלכים ({moves.length})</SectionTitle>
      <div className="chips">
        <button className={`chip btn-chip ${!type ? 'active' : ''}`} onClick={() => setType('')}>כל הטיפוסים</button>
        {Object.keys(TYPE_HE).map(t => (
          <button key={t} className={`chip btn-chip ${type === t ? 'active' : ''}`}
            style={type === t ? { background: TYPE_COLOR[t], color: '#fff' } : undefined}
            onClick={() => setType(t)}>{TYPE_HE[t]}</button>))}
      </div>
      {!query && !type && <p className="muted">מוצגים {list.length} ראשונים — חפש בחיפוש הגלובלי או סנן לפי טיפוס.</p>}
      <div className="guide-moves">
        {list.map((m: any) => (
          <div key={m.name} className="guide-move">
            <b dir="ltr">{moveHe(m.name)}</b>
            <span className="type" style={{ background: TYPE_COLOR[m.type] }}>{TYPE_HE[m.type] || m.type}</span>
            <span className="muted">{clsHe[m.cls] || m.cls}</span>
            <span>{m.power ? `עוצמה ${m.power}` : '—'}</span>
            <span className="muted">{m.accuracy ? `דיוק ${m.accuracy}%` : 'תמיד פוגע'}</span>
            <span className="muted">PP {m.pp ?? '—'}</span>
            <small className="muted">
              {m.ailment ? `אפקט: ${m.ailment}${m.ailmentChance ? ` (${m.ailmentChance}%)` : ''}` : ''}
              {m.priority ? ` · עדיפות ${m.priority > 0 ? '+' : ''}${m.priority}` : ''}
              {m.drain ? ` · יניקת חיים ${m.drain}%` : ''}
              {m.healing ? ` · ריפוי ${m.healing}%` : ''}
              {(m.statChanges || []).length
                ? ' · ' + m.statChanges.map((c: any) => `${c.stat} ${c.change > 0 ? '+' : ''}${c.change}`).join(', ') : ''}
            </small>
          </div>))}
      </div>
    </section>
  );
}

function GuideTypes({ chart, types }: any) {
  const [atk, setAtk] = useState('fire');
  const [def, setDef] = useState<string[]>(['grass']);
  const toggleDef = (t: string) => setDef(cur =>
    cur.includes(t) ? cur.filter(x => x !== t) : [...cur.slice(-1), t]);
  const mult = def.reduce((m, t) => m * (chart[atk]?.[t] ?? 1), 1);
  const cell = (a: string, d: string) => chart[a]?.[d] ?? 1;
  const cellCls = (v: number) => v === 0 ? 'eff-0' : v < 1 ? 'eff-half' : v > 1 ? 'eff-2' : '';
  return (
    <section className="card">
      <SectionTitle icon="sparkle">טבלת יעילות טיפוסים</SectionTitle>
      <p className="muted">בחר טיפוס תוקף ועד שני טיפוסי מגן — המכפיל מתעדכן מיד. או קרא את הטבלה המלאה.</p>
      <div className="guide-type-picker">
        <div><b>תוקף:</b><div className="chips">
          {types.map((t: string) => (
            <button key={t} className={`chip btn-chip ${atk === t ? 'active' : ''}`}
              style={atk === t ? { background: TYPE_COLOR[t], color: '#fff' } : undefined}
              onClick={() => setAtk(t)}>{TYPE_HE[t]}</button>))}
        </div></div>
        <div><b>מגן (עד 2):</b><div className="chips">
          {types.map((t: string) => (
            <button key={t} className={`chip btn-chip ${def.includes(t) ? 'active' : ''}`}
              style={def.includes(t) ? { background: TYPE_COLOR[t], color: '#fff' } : undefined}
              onClick={() => toggleDef(t)}>{TYPE_HE[t]}</button>))}
        </div></div>
        <div className={`guide-eff-result eff-${mult}`}>
          <TypeBadges types={[atk]} /> מול <TypeBadges types={def.length ? def : ['normal']} />
          <b dir="ltr">×{mult}</b>
          <span>{mult === 0 ? 'אין השפעה' : mult >= 4 ? 'יעיל בטירוף!' : mult > 1 ? 'יעיל מאוד'
            : mult < 1 ? 'לא יעיל במיוחד' : 'נזק רגיל'}</span>
        </div>
      </div>
      <div className="guide-type-table-wrap">
        <table className="guide-type-table">
          <thead><tr><th>תוקף ↓ / מגן ←</th>
            {types.map((t: string) => <th key={t} style={{ background: TYPE_COLOR[t] }}>{TYPE_HE[t]}</th>)}</tr></thead>
          <tbody>
            {types.map((a: string) => (
              <tr key={a}><th style={{ background: TYPE_COLOR[a] }}>{TYPE_HE[a]}</th>
                {types.map((d: string) => {
                  const v = cell(a, d);
                  return <td key={d} className={cellCls(v)}>{v === 1 ? '·' : v === 0 ? '0' : v === 0.5 ? '½' : '2'}</td>;
                })}</tr>))}
          </tbody>
        </table>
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
