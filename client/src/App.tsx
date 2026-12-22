// App shell: triple navigation (sidebar / topbar / dock), auth, starter.
import React, { useEffect, useState } from 'react';
import { api, sprite, artwork, speciesName, fmt, TypeBadges, Pokeball, trainerSrc } from './lib';
import { Home, BattleView, TeamView, CenterView } from './views-main';
import {
  ShopView, GymsView, TrainersView, PokedexView, FarmView, TownView,
  NewsView, WinterView, MoveMasterView, PowerCalcView, WorkshopView,
} from './views-world';
import {
  MarketView, TradeView, PvpView, LeaderboardView, ForumView, MessagesView, ProfileView, ChatPanel,
} from './views-community';
import { AdminView } from './views-admin';

const NAV: any[] = [
  { group: '', items: [['home','🏠','ראשי'],['news','📰','חדשות'],['wiki','📖','פוקיפדיה'],['town','🏛️','עירייה']] },
  { group: 'אירוע חורף 2026 ❄', items: [['winter','🎄','אירוע החורף'],['winter','🎁','מתנת שלג יומית'],['winter','🍪','עוגיות ג׳ינג׳ר']] },
  { group: 'הרפתקה', items: [['battle','⚔️','קרב פראי'],['gyms','🏟️','מכונים וליגה'],['trainers','🥋','זירת מאמנים']] },
  { group: 'הפוקימונים שלי', items: [
    ['team','👥','צוות ו-PC'],['bag','🎒','תיק'],['shop','🛒','פוקי־מארט'],['premium','⭐','חנות הפרמיום'],
    ['center','🏥','פוקי־סנטר'],['pokedex','📕','פוקידקס'],['movemaster','🎓','מאסטר המהלכים'],
    ['powercalc','🧮','מחשבון עוצמה'],['workshop','🔨','הסדנה'],['farm','🌾','החווה'],
  ] },
  { group: 'קהילה', items: [
    ['leaderboard','🏆','לוח מובילים'],['pvp','🆚','PvP'],['trade','🔄','מסחר'],
    ['market','🏪','שוק'],['messages','✉️','הודעות'],['forum','💬','פורום'],
  ] },
];

export default function App() {
  const [boot, setBoot] = useState<any>(undefined); // undefined=loading, null=logged out
  const [view, setView] = useState('home');
  const [toasts, setToasts] = useState<any[]>([]);
  const [battle, setBattle] = useState<any>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<any>({});
  const [nowTick, setNowTick] = useState(Date.now());

  const say = (msg: string) => {
    const id = Date.now() + Math.random();
    setToasts(t => [...t.slice(-3), { id, msg }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3800);
  };
  const refresh = async () => {
    try { setBoot(await api('/api/bootstrap')); }
    catch { setBoot(null); }
  };
  useEffect(() => {
    refresh();
    const t = setInterval(() => setNowTick(Date.now()), 20000);
    const t2 = setInterval(() => { if (boot) refresh(); }, 90000);
    return () => { clearInterval(t); clearInterval(t2); };
  }, []);
  const go = (v: string) => { setView(v); setSidebarOpen(false); window.scrollTo(0, 0); };

  const toastStack = (
    <div className="toast-stack">
      {toasts.map(t => <div key={t.id} className="toast">{t.msg}</div>)}
    </div>
  );

  if (boot === undefined) {
    return (
      <div className="loading-screen">
        <Pokeball size={72} spinning />
        <p>טוען את העולם…</p>
        <small className="muted">אם השרת החינמי נרדם, זה יכול לקחת עד דקה</small>
      </div>
    );
  }
  if (!boot) return <><AuthScreen onDone={refresh} say={say} />{toastStack}</>;
  if (!boot.team?.length) return <><StarterScreen boot={boot} refresh={refresh} say={say} />{toastStack}</>;

  const u = boot.user;
  const hour = new Date(nowTick).getHours();
  const isDay = hour >= 6 && hour < 18;
  const midnight = new Date(nowTick); midnight.setHours(24, 0, 0, 0);
  const resetIn = Math.max(0, midnight.getTime() - nowTick);
  const resetTxt = `${Math.floor(resetIn / 3600000)}:${String(Math.floor(resetIn / 60000) % 60).padStart(2, '0')}`;
  const unread = (boot.notifications || []).filter((n: any) => !n.read).length;
  const ctx = { boot, refresh, say, go, battle, setBattle, setView };

  const TOPNAV: any[] = [
    ['home', 'השחקן שלי'], ['town', 'עיר'], ['team', 'תיק פוקימונים'], ['shop', 'חנות המשחק'],
  ];
  const topActive = (id: string) =>
    view === id || (id === 'town' && ['gyms','trainers','farm','winter','news'].includes(view)) ||
    (id === 'team' && ['bag','pokedex','wiki','movemaster','powercalc','workshop','center'].includes(view)) ||
    (id === 'shop' && ['premium','market','trade'].includes(view));
  return (
    <div className="shell">
      <div className="bg-scene" aria-hidden />
      <header className="topnav">
        <button className="logo" onClick={() => go('home')}>
          <Pokeball size={32} />
          <span>Pokémon<b> Battle</b></span>
        </button>
        <nav className="topnav-links">
          {TOPNAV.map(([id, label]: any) => (
            <button key={id} className={topActive(id) ? 'active' : ''} onClick={() => go(id)}>{label}</button>
          ))}
        </nav>
        <span className="spacer" />
        <span className="pill money hide-mobile" title="כסף">🪙 {fmt(u.silver)}</span>
        <span className="pill money gold hide-mobile" title="זהב">⭐ {u.gold}</span>
        <button className="pill icon-pill" title="הודעות" onClick={() => go('messages')}>
          ✉️{boot.unreadMessages > 0 && <em className="count-tag">{boot.unreadMessages}</em>}
        </button>
        <button className="pill icon-pill" title="התראות" onClick={() => go('profile')}>
          🔔{unread > 0 && <em className="count-tag">{unread}</em>}
        </button>
        <button className="pill icon-pill" title="הפרופיל שלי" onClick={() => go('profile')}>⚙️</button>
        <button className="burger" onClick={() => setSidebarOpen(!sidebarOpen)} aria-label="כל המדורים">☰</button>
      </header>
      {(boot.dailyAvailable || boot.winterAvailable) && view !== 'town' && view !== 'winter' && (
        <div className="daily-banner" onClick={() => go(boot.dailyAvailable ? 'town' : 'winter')}>
          {boot.dailyAvailable ? '🎁 פרס יומי ממתין לך בעירייה!' : '🎁 מתנת שלג יומית מחכה באירוע החורף!'} לחץ לאיסוף ←
        </div>
      )}
      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}
      <aside className={`drawer ${sidebarOpen ? 'open' : ''}`} aria-hidden={!sidebarOpen}>
        <div className="drawer-head">
          <img className="drawer-trainer" src={trainerSrc(boot)} alt="" />
          <div>
            <b>{u.trainerName}</b>
            <small>דרגה {u.level} · {u.region} · 🏅 {u.badges.length}/8</small>
            <span className="xpbar"><i style={{ width: Math.min(100, u.xp / u.xpNext * 100) + '%' }} /></span>
          </div>
          <button className="icon-btn" onClick={() => setSidebarOpen(false)} aria-label="סגור תפריט">✕</button>
        </div>
        {(u.isAdmin ? [...NAV, { group: 'ניהול', items: [['admin','🛡️','אדמין']] }] : NAV).map(g => (
          <div key={g.group || 'top'} className="nav-group">
            {g.group && <div className="nav-group-title"><i />{g.group}</div>}
            <div className="drawer-grid">
              {g.items.map(([id, icon, label]: any) => (
                <button key={label} className={`nav-item ${view === id ? 'active' : ''}`} onClick={() => go(id)}>
                  <span className="nav-icon">{icon}</span>{label}
                  {id === 'town' && boot.dailyAvailable && <em className="count-tag">🎁</em>}
                  {id === 'messages' && boot.unreadMessages > 0 && <em className="count-tag">{boot.unreadMessages}</em>}
                  {id === 'winter' && label === 'מתנת שלג יומית' && boot.winterAvailable && <em className="count-tag">!</em>}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="sidebar-foot">
          <div>📕 מאגר מינים: {boot.speciesSynced}/1025 מסונכרן</div>
          <div className="progress mini"><i style={{ width: (boot.speciesSynced / 1025 * 100) + '%' }} /></div>
          <div className="muted">🟢 {boot.online} מחוברים · {isDay ? '☀️ יום' : '🌙 לילה'} · איפוס יומי בעוד {resetTxt}</div>
          <small>משחק מעריצים לא־מסחרי · נתונים: PokeAPI · <button className="link-btn" onClick={() => go('credits')}>קרדיטים לתמונות</button></small>
        </div>
      </aside>
      <main className="content">
        <Views view={view} ctx={ctx} />
      </main>
      <nav className="dock">
        {[['home','🏠','בית'],['battle','⚔️','קרב'],['team','👥','צוות'],['center','🏥','מרכז']].map(([id, icon, label]: any) => (
          <button key={id} className={view === id ? 'active' : ''} onClick={() => go(id)}><span>{icon}</span>{label}</button>
        ))}
        <button className={chatOpen ? 'active' : ''} onClick={() => setChatOpen(!chatOpen)}><span>💬</span>צ׳אט</button>
      </nav>
      <button className="chat-fab" onClick={() => setChatOpen(!chatOpen)} title="צ׳אט מאמנים">💬</button>
      {chatOpen && <ChatPanel ctx={ctx} close={() => setChatOpen(false)} />}
      {toastStack}
    </div>
  );
}

function Views({ view, ctx }: any) {
  switch (view) {
    case 'home': return <Home ctx={ctx} />;
    case 'battle': return <BattleView ctx={ctx} />;
    case 'team': return <TeamView ctx={ctx} />;
    case 'center': return <CenterView ctx={ctx} />;
    case 'shop': case 'bag': case 'premium': return <ShopView ctx={ctx} tab={view} />;
    case 'gyms': return <GymsView ctx={ctx} />;
    case 'trainers': return <TrainersView ctx={ctx} />;
    case 'pokedex': case 'wiki': return <PokedexView ctx={ctx} wiki={view === 'wiki'} />;
    case 'farm': return <FarmView ctx={ctx} />;
    case 'town': return <TownView ctx={ctx} />;
    case 'news': return <NewsView ctx={ctx} />;
    case 'winter': return <WinterView ctx={ctx} />;
    case 'movemaster': return <MoveMasterView ctx={ctx} />;
    case 'powercalc': return <PowerCalcView ctx={ctx} />;
    case 'workshop': return <WorkshopView ctx={ctx} />;
    case 'market': return <MarketView ctx={ctx} />;
    case 'trade': return <TradeView ctx={ctx} />;
    case 'pvp': return <PvpView ctx={ctx} />;
    case 'leaderboard': return <LeaderboardView ctx={ctx} />;
    case 'forum': return <ForumView ctx={ctx} />;
    case 'messages': return <MessagesView ctx={ctx} />;
    case 'profile': return <ProfileView ctx={ctx} />;
    case 'credits': return <CreditsView />;
    case 'admin': return ctx.boot.user.isAdmin ? <AdminView ctx={ctx} /> : <Home ctx={ctx} />;
    default: return <Home ctx={ctx} />;
  }
}

function AuthScreen({ onDone, say }: any) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ username: '', password: '', trainerName: '' });
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await api(`/api/auth/${mode}`, { body: form });
      say(mode === 'login' ? 'ברוך שובך, מאמן! 👋' : 'ברוך הבא לעולם! 🎉');
      onDone();
    } catch (e: any) { say(e.message); }
    setBusy(false);
  };
  return (
    <div className="auth-wrap">
      <div className="bg-scene" aria-hidden />
      <div className="auth-layout">
        <div className="auth-hero">
          <div className="logo big"><Pokeball size={54} /><span>Pokémon<b> Battle</b></span></div>
          <h1>עולם פוקימון שלם,<br />בעברית, בדפדפן.</h1>
          <div className="auth-features">
            <span>⚔️ קרבות ותפיסה ב־8 אזורים</span>
            <span>📕 כל 1,025 המינים עם IV וטבעות</span>
            <span>🏟️ מכונים, ליגה ו־PvP מול שחקנים</span>
            <span>🏪 שוק, מסחר, צ׳אט ופורום אמיתיים</span>
          </div>
          <div className="auth-sprites">
            {[25, 6, 133, 94, 448, 778].map(id => <img key={id} src={artwork(id)} alt="" />)}
          </div>
        </div>
        <div className="auth-card">
          <div className="hero-lights"><i className="r" /><i className="y" /><i className="g" /></div>
          <h2>{mode === 'login' ? 'התחברות מאמן' : 'הרשמת מאמן חדש'}</h2>
          {mode === 'register' && (
            <input placeholder="שם מאמן (לתצוגה, עברית/אנגלית)" value={form.trainerName}
              onChange={e => setForm({ ...form, trainerName: e.target.value })} />
          )}
          <input placeholder="שם משתמש (אנגלית, 3–20 תווים)" value={form.username} autoComplete="username"
            onChange={e => setForm({ ...form, username: e.target.value })} />
          <input type="password" placeholder="סיסמה (לפחות 6 תווים)" value={form.password}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            onChange={e => setForm({ ...form, password: e.target.value })}
            onKeyDown={e => e.key === 'Enter' && submit()} />
          <button className="btn primary big-btn" disabled={busy} onClick={submit}>
            {busy ? 'רגע…' : mode === 'login' ? '🔴 היכנס לעולם' : '🎉 צור חשבון והתחל'}
          </button>
          <button className="link-btn" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
            {mode === 'login' ? 'אין לך חשבון? הירשם בחינם' : 'כבר יש חשבון? התחבר'}
          </button>
          <p className="tiny muted">משחק מעריצים לא־מסחרי. Pokémon © Nintendo / Game Freak / Creatures Inc. נתוני מינים: PokeAPI.</p>
        </div>
      </div>
    </div>
  );
}

function StarterScreen({ boot, refresh, say }: any) {
  const [details, setDetails] = useState<any>({});
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const ids = Object.values(boot.starters).flat() as number[];
    Promise.all(ids.map(id => api('/api/species/' + id).then(r => [id, r.species]).catch(() => [id, null])))
      .then(pairs => setDetails(Object.fromEntries(pairs)));
  }, []);
  const choose = async () => {
    if (!picked) return;
    setBusy(true);
    try {
      await api('/api/starter', { body: { speciesId: picked } });
      say('בהצלחה, מאמן! המסע מתחיל 🎉');
      refresh();
    } catch (e: any) { say(e.message); }
    setBusy(false);
  };
  const pickedSp = picked ? details[picked] : null;
  return (
    <div className="starter-wrap">
      <div className="bg-scene" aria-hidden />
      <div className="starter-head">
        <span className="professor">🧑‍🔬</span>
        <div>
          <h1>בחר את הפוקימון הראשון שלך</h1>
          <p className="muted">מכל אחד מ־9 הדורות. תקבל גם חבילת מתחיל: 10 פוקדורים, 5 שיקויים ו־3 זרעים.</p>
        </div>
      </div>
      {Object.entries(boot.starters).map(([gen, ids]: any) => (
        <div key={gen} className="starter-gen">
          <h3>{gen}</h3>
          <div className="starter-row">
            {ids.map((id: number) => {
              const sp = details[id];
              return (
                <button key={id} className={`starter-card ${picked === id ? 'picked' : ''}`} onClick={() => setPicked(id)}>
                  <img src={artwork(id)} alt={sp ? speciesName(sp) : ''} loading="lazy"
                    onError={(e: any) => { e.target.src = sprite(id); }} />
                  <b>{sp ? speciesName(sp) : `#${id}`}</b>
                  {sp && <TypeBadges types={sp.types} />}
                  {sp && <small className="muted">BST {sp.bst}</small>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <div className="starter-confirm">
        {pickedSp
          ? <span>בחרת ב־<b>{speciesName(pickedSp)}</b> — שותף מצוין למסע!</span>
          : <span className="muted">לחץ על פוקימון כדי לבחור אותו</span>}
        <button className="btn primary big-btn" disabled={!picked || busy} onClick={choose}>
          {busy ? 'רגע…' : '🔴 זה השותף שלי!'}
        </button>
      </div>
    </div>
  );
}

function CreditsView() {
  const [text, setText] = useState('');
  useEffect(() => { fetch('/assets/CREDITS.md').then(r => r.text()).then(setText).catch(() => setText('')); }, []);
  return (
    <div><h2>🎨 קרדיטים וזכויות יוצרים</h2>
      <section className="card">
        <p>משחק מעריצים לא־מסחרי. Pokémon, שמות הפוקימונים והארטוורק © Nintendo / Game Freak / Creatures Inc.
        נתוני מינים ומהלכים: <a href="https://pokeapi.co" target="_blank" rel="noreferrer">PokeAPI</a>.</p>
        <p className="muted">רקעים ודמויות מאמן נאספו מהאינטרנט לשימוש מעריצים לא־מסחרי; המקורות מפורטים למטה. בעל זכויות שמבקש הסרה — נפנה אלינו ונסיר מיד.</p>
        <pre className="credits-pre">{text || 'טוען…'}</pre>
      </section>
    </div>
  );
}
