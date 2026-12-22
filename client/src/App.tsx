// App shell: triple navigation (sidebar / topbar / dock), auth, starter.
import React, { useEffect, useState } from 'react';
import { api, sprite, artwork, speciesName, fmt, TypeBadges, Pokeball } from './lib';
import { Home, BattleView, TeamView, CenterView } from './views-main';
import {
  ShopView, GymsView, TrainersView, PokedexView, FarmView, TownView,
  NewsView, WinterView, MoveMasterView, PowerCalcView, WorkshopView,
} from './views-world';
import {
  MarketView, TradeView, PvpView, LeaderboardView, ForumView, MessagesView, ProfileView, ChatPanel,
} from './views-community';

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

  return (
    <div className="shell">
      <div className="bg-scene" aria-hidden>
        <div className="bg-stars" /><div className="bg-moon" /><div className="bg-hills" />
        <div className="snow">{Array.from({ length: 36 }).map((_, i) => (
          <span key={i} style={{ left: (i * 37 % 100) + '%', animationDelay: (i % 10) + 's', animationDuration: 9 + (i % 7) + 's' }}>❄</span>
        ))}</div>
      </div>
      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <button className="logo" onClick={() => go('home')}>
          <Pokeball size={34} />
          <span>Pokémon<b> Battle</b></span>
        </button>
        <div className="sidebar-user" onClick={() => go('profile')}>
          <span className="avatar">{u.trainerName.slice(0, 1)}</span>
          <span className="sidebar-user-info">
            <b>{u.trainerName}</b>
            <small>דרגה {u.level} · {u.region} · 🏅 {u.badges.length}/8</small>
            <span className="xpbar"><i style={{ width: Math.min(100, u.xp / u.xpNext * 100) + '%' }} /></span>
          </span>
        </div>
        {NAV.map(g => {
          const isCollapsed = collapsed[g.group];
          return (
            <div key={g.group || 'top'} className="nav-group">
              {g.group && (
                <button className="nav-group-title" onClick={() => setCollapsed({ ...collapsed, [g.group]: !isCollapsed })}>
                  <i />{g.group}<span className="nav-chevron">{isCollapsed ? '◂' : '▾'}</span>
                </button>
              )}
              {!isCollapsed && g.items.map(([id, icon, label]: any) => (
                <button key={label} className={`nav-item ${view === id && label !== 'מתנת שלג יומית' && label !== 'עוגיות ג׳ינג׳ר' ? 'active' : ''}`}
                  onClick={() => go(id)}>
                  <span className="nav-icon">{icon}</span>{label}
                  {id === 'premium' && <em className="new-tag">חדש</em>}
                  {id === 'town' && boot.dailyAvailable && <em className="count-tag">🎁</em>}
                  {id === 'messages' && boot.unreadMessages > 0 && <em className="count-tag">{boot.unreadMessages}</em>}
                  {id === 'winter' && label === 'מתנת שלג יומית' && boot.winterAvailable && <em className="count-tag">!</em>}
                </button>
              ))}
            </div>
          );
        })}
        <div className="sidebar-foot">
          <div>📕 מאגר מינים: {boot.speciesSynced}/1025 מסונכרן</div>
          <div className="progress mini"><i style={{ width: (boot.speciesSynced / 1025 * 100) + '%' }} /></div>
          <small>משחק מעריצים לא־מסחרי · נתונים: PokeAPI</small>
        </div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <button className="burger" onClick={() => setSidebarOpen(!sidebarOpen)} aria-label="תפריט">☰</button>
          <div className="profile-chip" onClick={() => go('profile')}>
            <span className="avatar">{u.trainerName.slice(0, 1)}</span>
            <span className="profile-chip-info">
              <b>{u.trainerName}</b>
              <small>דרגה {u.level} · עוד {fmt(Math.max(0, u.xpNext - u.xp))} XP לדרגה הבאה</small>
              <span className="xpbar"><i style={{ width: Math.min(100, u.xp / u.xpNext * 100) + '%' }} /></span>
            </span>
          </div>
          <button className="pill icon-pill" title="התראות" onClick={() => go('profile')}>
            🔔{unread > 0 && <em className="count-tag">{unread}</em>}
          </button>
          <button className="pill icon-pill" title="הודעות" onClick={() => go('messages')}>
            ✉️{boot.unreadMessages > 0 && <em className="count-tag">{boot.unreadMessages}</em>}
          </button>
          <span className="pill money" title="Silver">🥈 {fmt(u.silver)}</span>
          <span className="pill money gold" title="זהב">🥇 {u.gold}</span>
          <span className="pill money candy hide-mobile" title="ממתקי אירוע">🍬 {u.candies}</span>
          <button className="pill icon-pill gold" title="חנות הפרמיום" onClick={() => go('premium')}>⭐</button>
          <span className="spacer" />
          <span className="pill hide-mobile"><span className="online-dot" /> מחוברים: {boot.online}</span>
          <span className="pill hide-mobile">{isDay ? '☀️ יום' : '🌙 לילה'} {new Date(nowTick).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}</span>
          <span className="pill hide-mobile" title="איפוס יומי">⏳ {resetTxt}</span>
        </header>
        {(boot.dailyAvailable || boot.winterAvailable) && view !== 'town' && view !== 'winter' && (
          <div className="daily-banner" onClick={() => go(boot.dailyAvailable ? 'town' : 'winter')}>
            {boot.dailyAvailable ? '🎁 פרס יומי ממתין לך בעירייה!' : '🎁 מתנת שלג יומית מחכה באירוע החורף!'} לחץ לאיסוף ←
          </div>
        )}
        <main className="content">
          <Views view={view} ctx={ctx} />
        </main>
      </div>

      <nav className="dock">
        {[['bag','🎒','תיק'],['center','🏥','מרכז'],['battle','⚔️','קרב']].map(([id, icon, label]: any) => (
          <button key={id} className={view === id ? 'active' : ''} onClick={() => go(id)}><span>{icon}</span>{label}</button>
        ))}
        <button className="dock-ball" onClick={() => go('battle')} title={`קרב פראי · ${u.region}`}>
          <Pokeball size={58} /><small>{u.region}</small>
        </button>
        {[['team','🖥️','PC'],['town','🏛️','עירייה']].map(([id, icon, label]: any) => (
          <button key={id} className={view === id ? 'active' : ''} onClick={() => go(id)}><span>{icon}</span>{label}</button>
        ))}
        <button className={chatOpen ? 'active' : ''} onClick={() => setChatOpen(!chatOpen)}><span>💬</span>צ׳אט</button>
      </nav>
      <button className="chat-fab" onClick={() => setChatOpen(!chatOpen)} title="צ׳אט מאמנים">💬</button>
      <button className="music-fab" onClick={() => go('winter')} title="אירוע חורף">❄️</button>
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
      <div className="bg-scene" aria-hidden><div className="bg-stars" /><div className="bg-moon" /><div className="bg-hills" /></div>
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
      <div className="bg-scene" aria-hidden><div className="bg-stars" /><div className="bg-moon" /><div className="bg-hills" /></div>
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
