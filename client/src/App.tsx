import { useEffect, useRef, useState } from 'react';

export async function api(path: string, opts: any = {}) {
  const r = await fetch(path, {
    method: opts.method || (opts.body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'שגיאה');
  return data;
}
export const TYPE_HE: any = { normal:'רגיל',fire:'אש',water:'מים',electric:'חשמל',grass:'עשב',ice:'קרח',fighting:'לחימה',poison:'רעל',ground:'אדמה',flying:'מעופף',psychic:'על־חושי',bug:'חרק',rock:'סלע',ghost:'רוח',dragon:'דרקון',dark:'אופל',steel:'פלדה',fairy:'פיה' };
export const STAT_HE: any = { hp:'HP', atk:'התקפה', def:'הגנה', spa:'התקפה מיוחדת', spd:'הגנה מיוחדת', spe:'מהירות' };
export const pname = (p: any) => p?.hebrew || p?.name || '';
export const sprite = (id: number, shiny = false) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${shiny ? 'shiny/' : ''}${id}.png`;
export function TypeBadges({ types }: any) {
  return <span className="types">{(types || []).map((t: string) => <span key={t} className={`type t-${t}`}>{TYPE_HE[t] || t}</span>)}</span>;
}
export function HpBar({ hp, max }: any) {
  const pct = Math.max(0, Math.min(100, (hp / Math.max(1, max)) * 100));
  return <div className="hpbar"><div style={{ width: pct + '%', background: pct > 50 ? '#3ddc84' : pct > 20 ? '#ffb020' : '#ff4757' }} /><span>{hp}/{max}</span></div>;
}
export function PokeCard({ p, onClick, children }: any) {
  return (
    <div className={`poke-card ${p.shiny ? 'shiny' : ''}`} onClick={onClick}>
      <img src={p.sprite || sprite(p.speciesId || p.id, p.shiny)} alt={pname(p)} loading="lazy" />
      <div className="poke-name">{p.nickname || pname(p)} {p.shiny ? '✨' : ''}</div>
      <div className="muted">רמה {p.level} · IV {p.ivPercent}% ({p.ivGrade})</div>
      <TypeBadges types={p.types} />
      <HpBar hp={p.hp} max={p.maxHp} />
      {children}
    </div>
  );
}

const NAV: any[] = [
  { group: '', items: [['home','🏠','ראשי'],['news','📰','חדשות'],['wiki','📖','פוקיפדיה'],['town','🏛️','עירייה']] },
  { group: 'חורף 2026 ❄', items: [['winter','🎄','אירוע החורף'],['winter','🎁','מתנת שלג יומית'],['winter','🍪','עוגיות ג׳ינג׳ר']] },
  { group: 'הרפתקה', items: [['battle','⚔️','קרב'],['gyms','🏟️','מכונים'],['trainers','🥋','זירת מאמנים']] },
  { group: 'הפוקימונים שלי', items: [['team','👥','צוות ו-PC'],['bag','🎒','תיק'],['shop','🛒','חנות'],['premium','⭐','חנות הפרמיום'],['center','🏥','פוקי־סנטר'],['pokedex','📕','פוקידקס'],['movemaster','🎓','מאסטר המהלכים'],['powercalc','🧮','מחשבון עוצמה'],['workshop','🔨','הסדנה'],['farm','🌾','החווה']] },
  { group: 'קהילה', items: [['leaderboard','🏆','לוח מובילים'],['pvp','🆚','PvP'],['trade','🔄','מסחר'],['market','🏪','שוק'],['messages','✉️','הודעות'],['forum','💬','פורום']] },
];

export default function App() {
  const [boot, setBoot] = useState<any>(null);
  const [view, setView] = useState('home');
  const [toast, setToast] = useState('');
  const [battle, setBattle] = useState<any>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [nowTick, setNowTick] = useState(Date.now());

  const say = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3500); };
  const refresh = async () => { try { setBoot(await api('/api/bootstrap')); } catch { setBoot(null); } };
  useEffect(() => { refresh(); const t = setInterval(() => setNowTick(Date.now()), 30000); return () => clearInterval(t); }, []);
  const go = (v: string) => { setView(v); setSidebarOpen(false); window.scrollTo(0, 0); };

  if (!boot) return <AuthScreen onDone={refresh} say={say} toast={toast} />;
  if (!boot.team?.length) return <StarterScreen boot={boot} refresh={refresh} say={say} toast={toast} />;

  const u = boot.user;
  const hour = new Date(nowTick).getHours();
  const isDay = hour >= 6 && hour < 18;
  const midnight = new Date(); midnight.setHours(24, 0, 0, 0);
  const resetIn = Math.max(0, midnight.getTime() - nowTick);
  const resetTxt = `${Math.floor(resetIn / 3600000)}:${String(Math.floor(resetIn / 60000) % 60).padStart(2, '0')}`;
  const unread = (boot.notifications || []).filter((n: any) => !n.read).length;

  const ctx = { boot, refresh, say, go, battle, setBattle, setView };
  return (
    <div className="shell">
      <div className="snow" aria-hidden>{Array.from({ length: 40 }).map((_, i) => <span key={i} style={{ left: (i * 37 % 100) + '%', animationDelay: (i % 10) + 's', animationDuration: 8 + (i % 7) + 's' }}>❄</span>)}</div>
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="logo">🔴 Pokémon<span> Battle</span></div>
        {NAV.map(g => (
          <div key={g.group || 'top'} className="nav-group">
            {g.group && <div className="nav-group-title"><i />{g.group}</div>}
            {g.items.map(([id, icon, label]: any) => (
              <button key={label} className={`nav-item ${view === id ? 'active' : ''}`} onClick={() => go(id)}>
                <span className="nav-icon">{icon}</span>{label}
                {id === 'premium' && <em className="new-tag">חדש</em>}
                {id === 'messages' && boot.unreadMessages > 0 && <em className="count-tag">{boot.unreadMessages}</em>}
              </button>
            ))}
          </div>
        ))}
        <div className="sidebar-foot muted">מינים במאגר: {boot.speciesTotal} · מסונכרנים: {boot.speciesSynced}/1025</div>
      </aside>
      <div className="main-col">
        <header className="topbar">
          <button className="burger" onClick={() => setSidebarOpen(!sidebarOpen)}>☰</button>
          <div className="profile-chip" onClick={() => go('profile')}>
            <span className="avatar">{u.trainerName.slice(0, 1)}</span>
            <span><b>{u.trainerName}</b><small>דרגה {u.level} · עוד {Math.max(0, u.xpNext - u.xp)} XP</small>
              <span className="xpbar"><i style={{ width: Math.min(100, u.xp / u.xpNext * 100) + '%' }} /></span></span>
          </div>
          <button className="pill" onClick={() => go('profile')}>🔔{unread > 0 && <em className="count-tag">{unread}</em>}</button>
          <button className="pill" onClick={() => go('messages')}>✉️{boot.unreadMessages > 0 && <em className="count-tag">{boot.unreadMessages}</em>}</button>
          <span className="pill money">🥈 {u.silver.toLocaleString()}</span>
          <span className="pill money gold">🥇 {u.gold}</span>
          <span className="pill money candy">🍬 {u.candies}</span>
          <button className="pill" onClick={() => go('premium')}>⭐</button>
          <span className="spacer" />
          <span className="pill hide-mobile">🟢 מחוברים: {boot.online}</span>
          <span className="pill hide-mobile">{isDay ? '☀️ יום' : '🌙 לילה'}</span>
          <span className="pill hide-mobile">⏳ איפוס בעוד {resetTxt}</span>
        </header>
        {boot.dailyAvailable && <div className="daily-banner" onClick={() => go('town')}>🎁 פרס יומי ממתין לך בעירייה! לחץ לאיסוף</div>}
        <main className="content">
          <Views view={view} ctx={ctx} />
        </main>
      </div>
      <nav className="dock">
        {[['bag','🎒','תיק'],['center','🏥','מרכז'],['battle','⚔️','קרב']].map(([id, icon, label]: any) => (
          <button key={id} className={view === id ? 'active' : ''} onClick={() => go(id)}><span>{icon}</span>{label}</button>
        ))}
        <button className="dock-ball" onClick={() => go('battle')} title={u.region}><span className="pokeball" /><small>{u.region}</small></button>
        {[['team','🖥️','PC'],['town','🏛️','עירייה']].map(([id, icon, label]: any) => (
          <button key={id} className={view === id ? 'active' : ''} onClick={() => go(id)}><span>{icon}</span>{label}</button>
        ))}
        <button onClick={() => setChatOpen(!chatOpen)}><span>💬</span>צ׳אט</button>
      </nav>
      <button className="chat-fab" onClick={() => setChatOpen(!chatOpen)}>💬</button>
      {chatOpen && <ChatPanel ctx={ctx} close={() => setChatOpen(false)} />}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function AuthScreen({ onDone, say, toast }: any) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ username: '', password: '', trainerName: '' });
  const submit = async () => {
    try {
      await api(`/api/auth/${mode}`, { body: form });
      onDone();
    } catch (e: any) { say(e.message); }
  };
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="logo big">🔴 Pokémon<span> Battle</span></div>
        <p className="muted">משחק פוקימון בעברית בדפדפן — קרבות, תפיסה, מכונים, שוק וקהילה.</p>
        {mode === 'register' && <input placeholder="שם מאמן (לתצוגה)" value={form.trainerName} onChange={e => setForm({ ...form, trainerName: e.target.value })} />}
        <input placeholder="שם משתמש (אנגלית)" value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} />
        <input type="password" placeholder="סיסמה" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })}
          onKeyDown={e => e.key === 'Enter' && submit()} />
        <button className="btn primary big-btn" onClick={submit}>{mode === 'login' ? 'היכנס לעולם' : 'צור חשבון והתחל'}</button>
        <button className="link-btn" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
          {mode === 'login' ? 'אין לך חשבון? הירשם' : 'כבר יש חשבון? התחבר'}
        </button>
        <p className="tiny muted">משחק מעריצים לא־מסחרי. Pokémon © Nintendo / Game Freak / Creatures Inc.</p>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function StarterScreen({ boot, refresh, say, toast }: any) {
  const choose = async (id: number) => {
    try { await api('/api/starter', { body: { speciesId: id } }); say('בהצלחה, מאמן!'); refresh(); }
    catch (e: any) { say(e.message); }
  };
  return (
    <div className="starter-wrap">
      <h1>בחר את הפוקימון הראשון שלך</h1>
      <p className="muted">מכל אחד מ־9 הדורות. תקבל גם חבילת מתחיל עם פוקדורים ושיקויים.</p>
      {Object.entries(boot.starters).map(([gen, ids]: any) => (
        <div key={gen}>
          <h3>{gen}</h3>
          <div className="starter-row">
            {ids.map((id: number) => (
              <button key={id} className="starter-card" onClick={() => choose(id)}>
                <img src={sprite(id)} alt="" /><span>#{id}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
      {toast && <div className="toast">{toast}</div>}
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

function Home({ ctx }: any) {
  const { boot, go } = ctx;
  const u = boot.user;
  const ace = boot.team[0];
  const [rarity, setRarity] = useState('all');
  const catches = (boot.recentCatches || []).filter((c: any) => rarity === 'all' || c.rarity === rarity);
  const steps = [
    { label: 'צא לקרב ראשון', done: (u.stats.wins || 0) > 0, view: 'battle' },
    { label: 'תפוס פוקימון', done: (u.stats.catches || 0) > 0, view: 'battle' },
    { label: 'אסוף פרס יומי', done: !boot.dailyAvailable, view: 'town' },
    { label: 'נצח במכון', done: u.badges.length > 0, view: 'gyms' },
  ];
  const next = steps.find(s => !s.done);
  const tiles: any[] = [
    ['team','👥','הצוות ו-PC','נהל את השישייה והתיבה'],['center','🏥','פוקי־סנטר','ריפוי מלא לצוות'],
    ['shop','🛒','פוקי־מארט','פוקדורים, שיקויים ושדרוגים'],['gyms','🏟️','מכונים','מנהיגי המכון ותגים'],
    ['trainers','🥋','זירת מאמנים','מאמן נודד ויריבים'],['pvp','🆚','קרב שחקנים','מול צוותי שחקנים אמיתיים'],
    ['market','🏪','השוק','קנה ומכור מול שחקנים'],['trade','🔄','מסחר','החלף עם חברים'],
    ['farm','🌾','החווה','גדל פירות ובקיע ביצים'],['town','🏛️','העירייה','פרס יומי, משימות וגלגל'],
    ['pokedex','📕','פוקידקס','כל הפוקימונים וגלובל סטטס'],['leaderboard','🏆','לוח המובילים','מי הכי חזק בשרת'],
  ];
  return (
    <div className="home-grid">
      <div className="home-main">
        <section className="hero">
          <div className="hero-lights"><i className="r" /><i className="y" /><i className="g" /></div>
          <div>
            <h2>ברוך שובך, מאמן 👋</h2>
            <h1>{u.trainerName}</h1>
            <p className="muted">{u.region} · דרגה {u.level} · תגים {u.badges.length}/8</p>
            <div className="stat-pills">
              <span>🥈 {u.silver.toLocaleString()}</span><span>📕 נתפסו {new Set(boot.team.map((p: any) => p.speciesId)).size}+</span>
              <span>🏆 ניצחונות {u.stats.wins || 0}</span><span>🎯 תפיסות {u.stats.catches || 0}</span>
            </div>
            <button className="btn primary big-btn" onClick={() => go('battle')}>⚔️ צא לקרב</button>
          </div>
          {ace && <div className="ace-card">
            <img src={ace.sprite} alt="" />
            <b>ACE · {pname(ace)}</b><span>רמה {ace.level} · IV {ace.ivPercent}%</span>
            <HpBar hp={ace.hp} max={ace.maxHp} />
          </div>}
        </section>
        <section className="card">
          <h3>הצעדים הראשונים שלך</h3>
          <div className="progress"><i style={{ width: (steps.filter(s => s.done).length / steps.length * 100) + '%' }} /></div>
          <div className="chips">{steps.map(s => <span key={s.label} className={s.done ? 'chip done' : 'chip'}>{s.done ? '✓' : '○'} {s.label}</span>)}</div>
          {next && <button className="btn" onClick={() => go(next.view)}>הצעד הבא: {next.label} ←</button>}
        </section>
        <section className="card">
          <div className="row-between"><h3>השישייה שלי</h3><button className="link-btn" onClick={() => go('team')}>לניהול הצוות ←</button></div>
          <div className="poke-grid">{boot.team.map((p: any) => <PokeCard key={p.id} p={p} onClick={() => go('team')} />)}</div>
        </section>
        <button className="tile wide" onClick={() => go('battle')}><span className="tile-icon">🌿</span><span><b>קרב פראי</b><small>חפש פוקימונים באזור והילחם!</small></span></button>
        <div className="tiles">
          {tiles.map(([id, icon, label, sub]: any, i: number) => (
            <button key={label} className="tile" style={{ borderInlineStartColor: ['#ff5a3c','#3ddc84','#ffb020','#4da3ff','#b06ee8','#ff6eb4'][i % 6] }} onClick={() => go(id)}>
              <span className="tile-icon">{icon}</span><span><b>{label}</b><small>{sub}</small></span>
            </button>
          ))}
        </div>
      </div>
      <aside className="card feed">
        <h3>תפיסות אחרונות בשרת</h3>
        <div className="chips">
          {[['all','הכול'],['shiny','שייני'],['legendary','אגדי'],['rare','נדיר'],['common','נפוץ']].map(([id, label]: any) => (
            <button key={id} className={`chip btn-chip ${rarity === id ? 'active' : ''}`} onClick={() => setRarity(id)}>{label}</button>
          ))}
        </div>
        {catches.length === 0 && <p className="muted">עדיין אין תפיסות… היה הראשון!</p>}
        {catches.map((c: any, i: number) => (
          <div key={i} className={`catch-row rarity-${c.rarity}`}>
            <img src={c.sprite || sprite(c.species_id, !!c.shiny)} alt="" />
            <span><b>{c.hebrew_name || c.name}</b> רמה {c.level}{c.shiny ? ' ✨' : ''}<small>נתפס על ידי {c.trainer_name}</small></span>
          </div>
        ))}
      </aside>
    </div>
  );
}

function BattleView({ ctx }: any) {
  const { boot, battle, setBattle, say, refresh } = ctx;
  const [zone, setZone] = useState(boot.zones[0].id);
  const [busy, setBusy] = useState(false);
  const start = async (path: string, body: any = {}) => {
    setBusy(true);
    try { const r = await api(path, { body }); setBattle(r.battle); }
    catch (e: any) { say(e.message); }
    setBusy(false);
  };
  const act = async (body: any) => {
    setBusy(true);
    try {
      const r = await api('/api/battle/action', { body });
      if (r.battle) setBattle(r.battle);
      else {
        setBattle(null);
        say(r.result === 'won' ? `🏆 ניצחת! +${r.rewardSilver} Silver${r.badge ? ' · ' + r.badge : ''}`
          : r.result === 'caught' ? `🎉 תפסת את ${pname(r.caught)}!`
          : r.result === 'lost' ? 'הצוות התעלף… לך לפוקי־סנטר' : 'הקרב הסתיים');
        refresh();
      }
      if (r.log) setBattle((b: any) => b ? { ...b, log: r.log } : b);
    } catch (e: any) { say(e.message); }
    setBusy(false);
  };
  if (!battle) {
    const z = boot.zones.find((x: any) => x.id === zone);
    return (
      <div>
        <h2>⚔️ קרב פראי</h2>
        <section className="card zone-banner">
          <h3>{z.he}</h3>
          <p className="muted">רמות {z.min}–{z.max} · טיפוסים: {z.types.map((t: string) => TYPE_HE[t]).join(', ')} · מזג אוויר מחזק מהלכי {TYPE_HE[z.weather]}</p>
          <div className="chips">{boot.zones.map((x: any) => (
            <button key={x.id} className={`chip btn-chip ${zone === x.id ? 'active' : ''}`} onClick={() => setZone(x.id)}>{x.he} ({x.min}–{x.max})</button>
          ))}</div>
          <button className="btn primary big-btn" disabled={busy} onClick={() => start('/api/battle/wild', { zone })}>🌿 היכנס לדשא</button>
        </section>
        <section className="card"><h3>הצוות שלך</h3>
          <div className="poke-grid">{boot.team.map((p: any) => <PokeCard key={p.id} p={p} />)}</div>
        </section>
      </div>
    );
  }
  const opp = battle.opponent, active = battle.active;
  const balls = boot.inventory.filter((i: any) => i.kind === 'ball');
  const potions = boot.inventory.filter((i: any) => i.kind === 'heal' || i.kind === 'cure');
  return (
    <div>
      <h2>{battle.label}</h2>
      <section className="battle-arena">
        <div className="fighter opponent">
          <div className="fighter-info">
            <b>{pname(opp)} {opp.shiny ? '✨' : ''}</b> <span className="muted">רמה {opp.level} · IV {opp.ivPercent}%</span>
            <TypeBadges types={opp.types} />
            <HpBar hp={opp.hp} max={opp.maxHp} />
            {opp.status && <span className="status-tag">{opp.status}</span>}
          </div>
          <img className={`battle-sprite ${opp.ivPercent >= 85 ? 'aura' : ''}`} src={opp.sprite} alt="" />
        </div>
        <div className="fighter player">
          <img className="battle-sprite back" src={active.sprite} alt="" />
          <div className="fighter-info">
            <b>{pname(active)}</b> <span className="muted">רמה {active.level}</span>
            <TypeBadges types={active.types} />
            <HpBar hp={active.hp} max={active.maxHp} />
            {battle.playerStatus && <span className="status-tag">{battle.playerStatus}</span>}
          </div>
        </div>
      </section>
      <section className="card">
        <div className="move-grid">
          {active.moves.map((m: string) => (
            <button key={m} className="btn move-btn" disabled={busy} onClick={() => act({ action: 'move', move: m })}>{m}</button>
          ))}
        </div>
        <div className="row wrap">
          {battle.canCatch && balls.map((b: any) => (
            <button key={b.itemId} className="btn" disabled={busy} onClick={() => act({ action: 'catch', itemId: b.itemId })}>🔴 {b.he} ×{b.qty}</button>
          ))}
          {potions.map((b: any) => (
            <button key={b.itemId} className="btn" disabled={busy} onClick={() => act({ action: 'item', itemId: b.itemId })}>🧪 {b.he} ×{b.qty}</button>
          ))}
          {boot.team.filter((p: any) => p.id !== active.id && p.hp > 0).map((p: any) => (
            <button key={p.id} className="btn ghost" disabled={busy} onClick={() => act({ action: 'switch', switchTo: p.id })}>🔄 {pname(p)}</button>
          ))}
          {battle.canCatch && <button className="btn ghost" disabled={busy} onClick={() => act({ action: 'run' })}>🏃 ברח</button>}
        </div>
        <div className="battle-log">{(battle.log || []).map((l: string, i: number) => <div key={i}>{l}</div>)}</div>
      </section>
    </div>
  );
}

function TeamView({ ctx }: any) {
  const { say, refresh, boot } = ctx;
  const [data, setData] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState<any>(null);
  const load = () => api('/api/pokemon').then(setData).catch((e: any) => say(e.message));
  useEffect(() => { load(); }, []);
  if (!data) return <p className="muted">טוען…</p>;
  const act = async (fn: () => Promise<any>, msg?: string) => {
    try { const r = await fn(); if (msg) say(msg); if (r?.evolvedTo) say('✨ הפוקימון התפתח!'); load(); refresh(); }
    catch (e: any) { say(e.message); }
  };
  const pc = data.pc.filter((p: any) =>
    (pname(p).includes(search) || p.name.includes(search.toLowerCase())) &&
    (filter === 'all' || (filter === 'shiny' ? p.shiny : p.types.includes(filter))));
  const detail = selected ? [...data.team, ...data.pc].find((p: any) => p.id === selected) : null;
  return (
    <div>
      <h2>👥 צוות ו-PC</h2>
      <section className="card"><h3>השישייה ({data.team.length}/6)</h3>
        <div className="poke-grid">{data.team.map((p: any) => (
          <PokeCard key={p.id} p={p} onClick={() => setSelected(p.id)}>
            <button className="btn small" onClick={e => { e.stopPropagation(); act(() => api(`/api/pokemon/${p.id}/move`, { body: { to: 'pc' } })); }}>ל־PC</button>
          </PokeCard>))}
        </div>
      </section>
      {detail && <section className="card detail">
        <div className="row">
          <img className="detail-img" src={detail.artwork || detail.sprite} alt="" />
          <div>
            <h3>{pname(detail)} {detail.shiny ? '✨' : ''} · רמה {detail.level}</h3>
            <TypeBadges types={detail.types} />
            <p className="muted">טבע: {detail.natureHe} · אושר: {detail.happiness}/255 · IV כולל: {detail.ivPercent}% (דרגה {detail.ivGrade})</p>
            <p className="muted">מהלכים: {detail.moves.join(', ')}</p>
            {(detail.evolutions || []).map((e: any, i: number) => (
              <p key={i} className="muted">התפתחות ל־#{e.to}: {e.method}{e.level ? ` ברמה ${e.level} (אתה ב־${detail.level})` : ''}{e.item ? ` עם ${boot.items[e.item]?.he || e.item}` : ''}{e.happiness ? ` באושר ${e.happiness}+` : ''}{e.time ? ` (${e.time === 'day' ? 'יום' : 'לילה'})` : ''}</p>
            ))}
            <div className="row wrap">
              <button className="btn small" onClick={() => act(() => api(`/api/pokemon/${detail.id}/care`, { body: { action: 'pet' } }), '💛 ליטפת!')}>💛 לטף</button>
              <button className="btn small" onClick={() => act(() => api(`/api/pokemon/${detail.id}/care`, { body: { action: 'play' } }), '🎾 שיחקתם!')}>🎾 שחק</button>
              <button className="btn small" onClick={() => act(() => api(`/api/pokemon/${detail.id}/care`, { body: { action: 'feed' } }), '🍎 טעים!')}>🍎 האכל פרי</button>
              {(detail.evolutions || []).filter((e: any) => e.item).map((e: any) => (
                <button key={e.item} className="btn small" onClick={() => act(() => api(`/api/pokemon/${detail.id}/evolve-stone`, { body: { itemId: e.item } }))}>
                  ✨ פתח עם {boot.items[e.item]?.he || e.item}</button>
              ))}
            </div>
          </div>
        </div>
        <div className="iv-bars">
          {Object.keys(STAT_HE).map(k => (
            <div key={k} className="iv-row"><span>{STAT_HE[k]}</span>
              <div className="progress"><i style={{ width: (detail.ivs[k] / 31 * 100) + '%' }} /></div>
              <b>{detail.ivs[k]}/31</b><span className="muted">סטט {detail.stats[k]}</span></div>
          ))}
        </div>
      </section>}
      <section className="card"><h3>תיבת PC ({data.pc.length})</h3>
        <div className="row wrap">
          <input placeholder="חיפוש…" value={search} onChange={e => setSearch(e.target.value)} />
          <select value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="all">כל הטיפוסים</option><option value="shiny">שייני בלבד</option>
            {Object.keys(TYPE_HE).map(t => <option key={t} value={t}>{TYPE_HE[t]}</option>)}
          </select>
        </div>
        <div className="poke-grid">{pc.map((p: any) => (
          <PokeCard key={p.id} p={p} onClick={() => setSelected(p.id)}>
            <button className="btn small" onClick={e => { e.stopPropagation(); act(() => api(`/api/pokemon/${p.id}/move`, { body: { to: 'team' } })); }}>לצוות</button>
          </PokeCard>))}
        </div>
        {pc.length === 0 && <p className="muted">התיבה ריקה.</p>}
      </section>
    </div>
  );
}

function CenterView({ ctx }: any) {
  const { boot, say, refresh } = ctx;
  return (
    <div><h2>🏥 פוקי־סנטר</h2>
      <section className="card center-scene">
        <div className="nurse">👩‍⚕️</div>
        <p>ברוכים הבאים לפוקי־סנטר! הפוקימונים שלכם פצועים מהקרבות? נשמח לרפא אותם — בחינם.</p>
        <div className="poke-grid">{boot.team.map((p: any) => <PokeCard key={p.id} p={p} />)}</div>
        <button className="btn primary big-btn" onClick={async () => {
          try { await api('/api/heal', { body: {} }); say('💚 הצוות רופא במלואו!'); refresh(); }
          catch (e: any) { say(e.message); }
        }}>💚 רפא את כל הצוות</button>
      </section>
    </div>
  );
}

function ShopView({ ctx, tab }: any) {
  const { boot, say, refresh } = ctx;
  const [mode, setMode] = useState(tab === 'bag' ? 'bag' : 'buy');
  const items = Object.entries(boot.items).map(([id, v]: any) => ({ id, ...v }));
  const visible = tab === 'premium' ? items.filter(i => i.gold) : items;
  const doBuy = async (id: string) => { try { await api('/api/shop/buy', { body: { itemId: id } }); say('נקנה!'); refresh(); } catch (e: any) { say(e.message); } };
  const doSell = async (id: string) => { try { await api('/api/shop/sell', { body: { itemId: id } }); say('נמכר!'); refresh(); } catch (e: any) { say(e.message); } };
  return (
    <div><h2>{tab === 'premium' ? '⭐ חנות הפרמיום' : tab === 'bag' ? '🎒 התיק שלי' : '🛒 פוקי־מארט'}</h2>
      <div className="chips">
        {[['buy','קנייה'],['sell','מכירה'],['bag','תיק']].map(([id, label]: any) => (
          <button key={id} className={`chip btn-chip ${mode === id ? 'active' : ''}`} onClick={() => setMode(id)}>{label}</button>
        ))}
      </div>
      {mode === 'bag' ? (
        <section className="card"><div className="item-grid">
          {boot.inventory.map((i: any) => (
            <div key={i.itemId} className="item-card"><b>{i.he}</b><span className="muted">×{i.qty}</span><small>{i.desc}</small></div>
          ))}
          {boot.inventory.length === 0 && <p className="muted">התיק ריק.</p>}
        </div></section>
      ) : (
        <section className="card"><div className="item-grid">
          {(mode === 'sell' ? boot.inventory.map((i: any) => ({ id: i.itemId, ...i })) : visible).map((i: any) => (
            <div key={i.id} className="item-card">
              <b>{i.he}</b>{i.qty ? <span className="muted"> ×{i.qty}</span> : null}
              <small>{i.desc}</small>
              <span className="price">{i.gold ? `🥇 ${i.gold}` : `🥈 ${i.price}`}</span>
              <button className="btn small" onClick={() => mode === 'sell' ? doSell(i.id) : doBuy(i.id)}>{mode === 'sell' ? 'מכור' : 'קנה'}</button>
            </div>
          ))}
        </div></section>
      )}
    </div>
  );
}

function GymsView({ ctx }: any) {
  const { boot, say, setBattle, go } = ctx;
  const start = async (path: string, body: any) => {
    try { const r = await api(path, { body }); setBattle(r.battle); go('battle'); }
    catch (e: any) { say(e.message); }
  };
  return (
    <div><h2>🏟️ מכונים — Kanto</h2>
      <div className="tiles">
        {boot.gyms.map((g: any) => {
          const owned = boot.user.badges.includes(g.id);
          return <section key={g.id} className="card gym-card">
            <span className="tile-icon">{owned ? '🏅' : '⚔️'}</span>
            <b>מכון {g.he}</b><TypeBadges types={[g.type]} />
            <small className="muted">{g.badge} · צוות רמות {g.team.map((t: any) => t[1]).join('–')}</small>
            <button className="btn" onClick={() => start('/api/battle/gym', { gymId: g.id })}>{owned ? 'קרב חוזר' : 'הילחם'}</button>
          </section>;
        })}
      </div>
      <h3>👑 ליגת הפוקימון</h3>
      <div className="tiles">
        {boot.league.map((l: any) => (
          <section key={l.id} className="card gym-card">
            <span className="tile-icon">👑</span><b>{l.he}</b><TypeBadges types={[l.type]} />
            <small className="muted">רמות {l.team.map((t: any) => t[1]).join('–')}</small>
            <button className="btn" onClick={() => start('/api/battle/league', { memberId: l.id })}>הילחם</button>
          </section>
        ))}
      </div>
    </div>
  );
}

function TrainersView({ ctx }: any) {
  const { boot, say, setBattle, go } = ctx;
  const hour = new Date().getHours();
  const wandering = boot.trainers[hour % boot.trainers.length];
  const start = async (id: string) => {
    try { const r = await api('/api/battle/trainer', { body: { trainerId: id } }); setBattle(r.battle); go('battle'); }
    catch (e: any) { say(e.message); }
  };
  return (
    <div><h2>🥋 זירת מאמנים</h2>
      <section className="card"><h3>🧭 מאמן נודד (מתחלף כל שעה)</h3>
        <p>{wandering.he} · רמות {wandering.team.map((t: any) => t[1]).join('–')}</p>
        <button className="btn primary" onClick={() => start(wandering.id)}>הילחם</button>
      </section>
      <div className="tiles">{boot.trainers.map((t: any) => (
        <section key={t.id} className="card gym-card"><b>{t.he}</b>
          <small className="muted">רמות {t.team.map((x: any) => x[1]).join('–')}</small>
          <button className="btn" onClick={() => start(t.id)}>הילחם</button>
        </section>))}
      </div>
    </div>
  );
}

function PokedexView({ ctx, wiki }: any) {
  const { say } = ctx;
  const [data, setData] = useState<any>(null);
  const [q, setQ] = useState(''); const [type, setType] = useState(''); const [gen, setGen] = useState('');
  const [caught, setCaught] = useState(''); const [sort, setSort] = useState('id'); const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<any>(null);
  const load = () => {
    const params = new URLSearchParams({ search: q, type, gen, caught, sort, page: String(page) });
    api('/api/species?' + params).then(setData).catch((e: any) => say(e.message));
  };
  useEffect(load, [q, type, gen, caught, sort, page]);
  const open = async (id: number) => { try { setDetail(await api('/api/species/' + id)); } catch (e: any) { say(e.message); } };
  if (!data) return <p className="muted">טוען פוקידקס…</p>;
  const g = data.global;
  return (
    <div><h2>{wiki ? '📖 פוקיפדיה' : '📕 פוקידקס'} — נתפסו {g.caughtCount}/{g.count}</h2>
      <section className="card">
        <h3>🌍 גלובל סטטס ({g.count} מינים)</h3>
        <div className="stat-pills">
          <span>עוצמה ממוצעת {g.avgBst}</span>
          <span>💪 החזק: {g.strongest?.hebrew || g.strongest?.name} ({g.strongest?.bst})</span>
          <span>⚡ המהיר: {g.fastest?.hebrew || g.fastest?.name} ({g.fastest?.base.spe})</span>
          <span>🛡️ העמיד: {g.tankiest?.hebrew || g.tankiest?.name}</span>
        </div>
        <p className="muted">ממוצעים: {Object.keys(STAT_HE).map(k => `${STAT_HE[k]} ${g.avg[k]}`).join(' · ')}</p>
        <p className="muted">טיפוסים: {Object.entries(g.typeCounts).map(([t, c]: any) => `${TYPE_HE[t] || t} ${c}`).join(' · ')}</p>
        <p className="muted">דורות: {Object.entries(g.genCounts).map(([gen2, c]: any) => `דור ${gen2}: ${c}`).join(' · ')}</p>
      </section>
      <div className="row wrap">
        <input placeholder="חיפוש שם/מספר…" value={q} onChange={e => { setQ(e.target.value); setPage(1); }} />
        <select value={type} onChange={e => setType(e.target.value)}><option value="">כל הטיפוסים</option>
          {Object.keys(TYPE_HE).map(t => <option key={t} value={t}>{TYPE_HE[t]}</option>)}</select>
        <select value={gen} onChange={e => setGen(e.target.value)}><option value="">כל הדורות</option>
          {[1,2,3,4,5,6,7,8,9].map(n => <option key={n} value={n}>דור {n}</option>)}</select>
        <select value={caught} onChange={e => setCaught(e.target.value)}>
          <option value="">הכול</option><option value="yes">נתפסו</option><option value="no">חסרים</option></select>
        <select value={sort} onChange={e => setSort(e.target.value)}>
          <option value="id">לפי מספר</option><option value="bst">לפי עוצמה</option><option value="speed">לפי מהירות</option></select>
      </div>
      {detail && <section className="card detail">
        <button className="link-btn" onClick={() => setDetail(null)}>✕ סגור</button>
        <div className="row">
          <img className="detail-img" src={detail.species.artwork || detail.species.sprite} alt="" />
          <div>
            <h3>#{detail.species.id} {detail.species.hebrew || detail.species.name}</h3>
            <TypeBadges types={detail.species.types} />
            <p className="muted">{detail.species.genus} · דור {detail.species.generation} · דירוג עוצמה {detail.rank}/{detail.total} · BST {detail.species.bst} (ממוצע {g.avgBst})</p>
            <p className="muted">גובה {(detail.species.height / 10).toFixed(1)}מ׳ · משקל {(detail.species.weight / 10).toFixed(1)}ק״ג · שיעור תפיסה {detail.species.captureRate}</p>
            <p>{detail.species.flavor}</p>
            <p className="muted">יכולות: {detail.species.abilities.join(', ') || '—'}</p>
          </div>
        </div>
        <div className="iv-bars">{Object.keys(STAT_HE).map(k => (
          <div key={k} className="iv-row"><span>{STAT_HE[k]}</span>
            <div className="progress"><i style={{ width: Math.min(100, detail.species.base[k] / 2) + '%' }} /></div>
            <b>{detail.species.base[k]}</b><span className="muted">ממוצע {g.avg[k]}</span></div>
        ))}</div>
        <h4>שרשרת התפתחות ודרישות</h4>
        <div className="row wrap">{detail.chain.map((s: any) => (
          <span key={s.id} className="chain-item"><img src={s.sprite} alt="" />{s.hebrew || s.name}
            {(s.evolutions || []).map((e: any, i: number) => (
              <small key={i}>→ #{e.to}: {e.method}{e.level ? ` רמה ${e.level}` : ''}{e.item ? ` ${e.item}` : ''}{e.happiness ? ` אושר ${e.happiness}+` : ''}{e.time ? ` ${e.time}` : ''}</small>
            ))}</span>
        ))}</div>
        <h4>מהלכים לפי רמה</h4>
        <p className="muted">{detail.moves.map((m: any) => `${m.level}: ${m.move}${m.power ? ` (${m.power})` : ''}`).join(' · ')}</p>
      </section>}
      <div className="poke-grid">
        {data.items.map((s: any) => (
          <div key={s.id} className={`poke-card ${s.caught ? '' : 'silhouette'}`} onClick={() => open(s.id)}>
            <img src={s.sprite} alt={s.name} loading="lazy" />
            <div className="poke-name">#{s.id} {s.hebrew || s.name}</div>
            <TypeBadges types={s.types} />
            <div className="muted">BST {s.bst}{s.caught ? ' · ✓ נתפס' : ''}</div>
          </div>
        ))}
      </div>
      <div className="row">
        <button className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>← הקודם</button>
        <span>עמוד {data.page}/{data.pages} ({data.total})</span>
        <button className="btn" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>הבא →</button>
      </div>
    </div>
  );
}

function FarmView({ ctx }: any) {
  const { say, refresh } = ctx;
  const [data, setData] = useState<any>(null);
  const load = () => api('/api/farm').then(setData).catch((e: any) => say(e.message));
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, []);
  if (!data) return <p className="muted">טוען חווה…</p>;
  const act = async (path: string, body: any, msg: string) => {
    try { const r = await api(path, { body }); say(r.hatched ? `🐣 בקע ${pname(r.hatched)}!` : msg); load(); refresh(); }
    catch (e: any) { say(e.message); }
  };
  return (
    <div><h2>🌾 החווה</h2>
      <section className="card"><div className="farm-grid">
        {data.plots.map((p: any) => {
          const ready = p.crop && p.ready_at <= data.now;
          const mins = p.crop ? Math.max(0, Math.ceil((p.ready_at - data.now) / 60000)) : 0;
          return <div key={p.plot} className={`plot ${ready ? 'ready' : ''}`}>
            <span className="plot-icon">{!p.crop ? '🟫' : p.crop === 'egg' ? '🥚' : ready ? '🍓' : '🌱'}</span>
            <small>{!p.crop ? 'חלקה ריקה' : ready ? 'מוכן לקציר!' : `גדל… עוד ${mins} דק׳`}</small>
            {!p.crop && <><button className="btn small" onClick={() => act('/api/farm/plant', { plot: p.plot, crop: 'berry' }, '🌱 נשתל!')}>שתול זרע</button>
              <button className="btn small ghost" onClick={() => act('/api/farm/plant', { plot: p.plot, crop: 'egg' }, '🥚 הביצה בחממה')}>הנח ביצה</button></>}
            {ready && <button className="btn small" onClick={() => act('/api/farm/harvest', { plot: p.plot }, '🍓 קצרת 3 פירות!')}>קצור</button>}
          </div>;
        })}
      </div>
      <button className="btn" onClick={() => act('/api/farm/juice', {}, '🧃 מיץ מוכן!')}>🧃 מכבש מיץ (3 פירות → מיץ)</button>
      </section>
    </div>
  );
}

function TownView({ ctx }: any) {
  const { boot, say, refresh } = ctx;
  const [quests, setQuests] = useState<any[]>([]);
  const load = () => api('/api/town/quests').then(r => setQuests(r.quests)).catch(() => {});
  useEffect(() => { load(); }, []);
  const act = async (path: string, msg?: (r: any) => string) => {
    try { const r = await api(path, { body: {} }); say(msg ? msg(r) : 'בוצע!'); refresh(); load(); }
    catch (e: any) { say(e.message); }
  };
  return (
    <div><h2>🏛️ העירייה</h2>
      <div className="tiles">
        <section className="card gym-card"><span className="tile-icon">🎁</span><b>פרס יומי</b>
          <small className="muted">רצף: {boot.user.dailyStreak} ימים</small>
          <button className="btn primary" disabled={!boot.dailyAvailable} onClick={() => act('/api/town/daily', r => `+${r.reward} Silver! רצף ${r.streak}`)}>
            {boot.dailyAvailable ? 'אסוף' : 'נאסף היום'}</button></section>
        <section className="card gym-card"><span className="tile-icon">🎡</span><b>גלגל המזל</b>
          <small className="muted">סיבוב אחד ביום</small>
          <button className="btn primary" disabled={!boot.wheelAvailable} onClick={() => act('/api/town/wheel', r => `🎉 זכית: ${r.prize}`)}>
            {boot.wheelAvailable ? 'סובב' : 'סובבת היום'}</button></section>
      </div>
      <section className="card"><h3>📋 משימות יומיות</h3>
        {quests.map(q => (
          <div key={q.id} className="quest-row">
            <span>{q.he}</span>
            <div className="progress"><i style={{ width: (q.progress / q.goal * 100) + '%' }} /></div>
            <span className="muted">{q.progress}/{q.goal} · +{q.reward}🥈</span>
            <button className="btn small" disabled={q.claimed || q.progress < q.goal}
              onClick={() => act(`/api/town/quests/${q.id}/claim`, r => `+${r.reward} Silver!`)}>{q.claimed ? 'נאסף' : 'אסוף'}</button>
          </div>
        ))}
      </section>
    </div>
  );
}

function NewsView({ ctx }: any) {
  const [news, setNews] = useState<any[]>([]);
  useEffect(() => { api('/api/news').then(r => setNews(r.news)).catch(() => {}); }, []);
  return <div><h2>📰 חדשות</h2>{news.map(n => (
    <section key={n.id} className="card"><h3>{n.title}</h3><p>{n.body}</p>
      <small className="muted">{new Date(n.created_at).toLocaleDateString('he-IL')}</small></section>
  ))}</div>;
}

function WinterView({ ctx }: any) {
  const { boot, say, refresh, go } = ctx;
  return (
    <div><h2>❄️ אירוע חורף 2026</h2>
      <section className="card winter-banner">
        <p>🎄 העץ של השרת מקושט, סנורלקס רעב, והשלג יורד על העולם. אספו מתנת שלג יומית וצברו ממתקי אירוע 🍬 (יש לך {boot.user.candies}).</p>
        <button className="btn primary big-btn" disabled={!boot.winterAvailable} onClick={async () => {
          try { const r = await api('/api/winter/claim', { body: {} }); say(`🎁 +${r.candies} ממתקים ו־${r.cookies} עוגיות!`); refresh(); }
          catch (e: any) { say(e.message); }
        }}>{boot.winterAvailable ? '🎁 אסוף מתנת שלג' : 'נאסף היום'}</button>
      </section>
      <div className="tiles">
        {[['🎄','העץ של השרת','קשטו יחד עם הקהילה'],['🧦','הגרב הסודי','הפתעה יומית'],['🍪','עוגיות ג׳ינג׳ר','מפנקות את הצוות'],['😴','הדוכן של סנורלקס','האכילו את סנורלקס'],['🎁','קופסת Delibird','מתנות מהשליח']].map(([icon, label, sub]: any) => (
          <section key={label} className="card gym-card"><span className="tile-icon">{icon}</span><b>{label}</b>
            <small className="muted">{sub}</small>
            <button className="btn" onClick={() => go('town')}>למשימות</button></section>
        ))}
      </div>
    </div>
  );
}

function MoveMasterView({ ctx }: any) {
  const { boot, say, refresh } = ctx;
  const [pokemonId, setPokemonId] = useState(boot.team[0]?.id || '');
  const [detail, setDetail] = useState<any>(null);
  const selected = boot.team.find((p: any) => p.id === pokemonId) || boot.team[0];
  useEffect(() => { if (selected) api('/api/species/' + selected.speciesId).then(setDetail).catch(() => {}); }, [pokemonId]);
  return (
    <div><h2>🎓 מאסטר המהלכים</h2>
      <section className="card">
        <p className="muted">לימוד מהלך מה־learnset האמיתי עולה 1000 Silver.</p>
        <select value={pokemonId} onChange={e => setPokemonId(e.target.value)}>
          {boot.team.map((p: any) => <option key={p.id} value={p.id}>{pname(p)} · רמה {p.level}</option>)}
        </select>
        <div className="chips">
          {(detail?.moves || []).map((m: any) => (
            <button key={m.move} className="chip btn-chip" disabled={selected?.moves.includes(m.move)}
              onClick={async () => {
                try { await api('/api/move-master/teach', { body: { pokemonId: selected.id, move: m.move } }); say(`למד ${m.move}!`); refresh(); }
                catch (e: any) { say(e.message); }
              }}>{m.move} (רמה {m.level}{m.power ? `, עוצמה ${m.power}` : ''})</button>
          ))}
        </div>
      </section>
    </div>
  );
}

function PowerCalcView({ ctx }: any) {
  const [id, setId] = useState(25);
  const [level, setLevel] = useState(50);
  const [iv, setIv] = useState(31);
  const [detail, setDetail] = useState<any>(null);
  useEffect(() => { api('/api/species/' + id).then(setDetail).catch(() => setDetail(null)); }, [id]);
  const sp = detail?.species;
  const calc = (k: string) => {
    if (!sp) return 0;
    return k === 'hp' ? Math.floor(((2 * sp.base.hp + iv) * level) / 100) + level + 10
      : Math.floor(((2 * sp.base[k] + iv) * level) / 100) + 5;
  };
  return (
    <div><h2>🧮 מחשבון עוצמה</h2>
      <section className="card">
        <div className="row wrap">
          <label>מספר מין <input type="number" min={1} max={1025} value={id} onChange={e => setId(Number(e.target.value))} /></label>
          <label>רמה <input type="number" min={1} max={100} value={level} onChange={e => setLevel(Number(e.target.value))} /></label>
          <label>IV <input type="number" min={0} max={31} value={iv} onChange={e => setIv(Number(e.target.value))} /></label>
        </div>
        {sp && <div className="row"><img className="detail-img" src={sp.artwork || sp.sprite} alt="" />
          <div><h3>{sp.hebrew || sp.name}</h3><TypeBadges types={sp.types} />
            <div className="iv-bars">{Object.keys(STAT_HE).map(k => (
              <div key={k} className="iv-row"><span>{STAT_HE[k]}</span>
                <div className="progress"><i style={{ width: Math.min(100, calc(k) / 3) + '%' }} /></div><b>{calc(k)}</b></div>
            ))}</div></div></div>}
      </section>
    </div>
  );
}

function WorkshopView({ ctx }: any) {
  const { say, refresh } = ctx;
  const recipes = [
    ['great-ball','כדור מעולה','3 פוקדורים + 200 Silver'],
    ['super-potion','שיקוי־על','3 שיקויים + 150 Silver'],
    ['juice','מיץ פירות','3 פירות'],
  ];
  return (
    <div><h2>🔨 הסדנה</h2><div className="tiles">
      {recipes.map(([id, label, cost]: any) => (
        <section key={id} className="card gym-card"><b>{label}</b><small className="muted">{cost}</small>
          <button className="btn" onClick={async () => {
            try { await api('/api/workshop/craft', { body: { itemId: id } }); say('יוצר!'); refresh(); }
            catch (e: any) { say(e.message); }
          }}>ייצר</button></section>
      ))}
    </div></div>
  );
}

function MarketView({ ctx }: any) {
  const { boot, say, refresh } = ctx;
  const [data, setData] = useState<any>(null);
  const [price, setPrice] = useState(1000);
  const [sellId, setSellId] = useState('');
  const load = () => api('/api/market').then(setData).catch((e: any) => say(e.message));
  useEffect(() => { load(); }, []);
  if (!data) return <p className="muted">טוען שוק…</p>;
  const act = async (path: string, body: any, msg: string) => {
    try { await api(path, { body }); say(msg); load(); refresh(); } catch (e: any) { say(e.message); }
  };
  return (
    <div><h2>🏪 השוק — מודעות שחקנים אמיתיות</h2>
      <section className="card"><h3>הבסטה שלי</h3>
        <div className="row wrap">
          <select value={sellId} onChange={e => setSellId(e.target.value)}>
            <option value="">בחר פוקימון מהצוות…</option>
            {boot.team.map((p: any) => <option key={p.id} value={p.id}>{pname(p)} רמה {p.level} IV {p.ivPercent}%</option>)}
          </select>
          <input type="number" value={price} min={1} onChange={e => setPrice(Number(e.target.value))} />
          <button className="btn" disabled={!sellId} onClick={() => act('/api/market/list', { pokemonId: sellId, price }, 'המודעה פורסמה!')}>פרסם מודעה</button>
        </div>
        {data.sales.length > 0 && <p className="muted">מכירות אחרונות: {data.sales.map((s: any) => `${s.price}🥈`).join(', ')}</p>}
      </section>
      <div className="poke-grid">
        {data.listings.map((l: any) => (
          <div key={l.id} className="poke-card">
            {l.pokemon ? <><img src={l.pokemon.sprite} alt="" /><div className="poke-name">{pname(l.pokemon)} {l.pokemon.shiny ? '✨' : ''}</div>
              <div className="muted">רמה {l.pokemon.level} · IV {l.pokemon.ivPercent}% ({l.pokemon.ivGrade})</div>
              <TypeBadges types={l.pokemon.types} /></>
              : <><div className="tile-icon">📦</div><div className="poke-name">{l.item?.he}</div></>}
            <div className="price">🥈 {l.price.toLocaleString()}</div>
            <small className="muted">מוכר: {l.seller}</small>
            {l.mine
              ? <button className="btn small ghost" onClick={() => act('/api/market/cancel', { listingId: l.id }, 'המודעה בוטלה')}>בטל מודעה</button>
              : <button className="btn small" onClick={() => act('/api/market/buy', { listingId: l.id }, 'נקנה!')}>קנה</button>}
          </div>
        ))}
      </div>
      {data.listings.length === 0 && <p className="muted">אין מודעות כרגע — פרסם את הראשונה!</p>}
    </div>
  );
}

function TradeView({ ctx }: any) {
  const { boot, say, refresh } = ctx;
  const [data, setData] = useState<any>(null);
  const [toUser, setToUser] = useState('');
  const [offerId, setOfferId] = useState('');
  const [silver, setSilver] = useState(0);
  const load = () => api('/api/trades').then(setData).catch((e: any) => say(e.message));
  useEffect(() => { load(); }, []);
  if (!data) return <p className="muted">טוען מסחר…</p>;
  const act = async (path: string, body: any, msg: string) => {
    try { await api(path, { body }); say(msg); load(); refresh(); } catch (e: any) { say(e.message); }
  };
  return (
    <div><h2>🔄 מסחר בין שחקנים</h2>
      <section className="card"><h3>הצעה חדשה</h3>
        <div className="row wrap">
          <select value={toUser} onChange={e => setToUser(e.target.value)}>
            <option value="">בחר שחקן…</option>
            {data.players.map((p: any) => <option key={p.id} value={p.id}>{p.trainer_name} (דרגה {p.level})</option>)}
          </select>
          <select value={offerId} onChange={e => setOfferId(e.target.value)}>
            <option value="">בלי פוקימון</option>
            {boot.team.map((p: any) => <option key={p.id} value={p.id}>{pname(p)} רמה {p.level}</option>)}
          </select>
          <label>Silver <input type="number" value={silver} min={0} onChange={e => setSilver(Number(e.target.value))} /></label>
          <button className="btn" disabled={!toUser} onClick={() => act('/api/trades', { toUser, offerPokemon: offerId || null, offerSilver: silver }, 'ההצעה נשלחה!')}>שלח הצעה</button>
        </div>
        {data.players.length === 0 && <p className="muted">אין שחקנים אחרים עדיין — הזמן חברים להירשם!</p>}
      </section>
      {data.trades.map((t: any) => (
        <section key={t.id} className="card trade-row">
          <span>{t.incoming ? `📥 מ־${t.from_name}` : `📤 ל־${t.to_name}`}</span>
          <span>{t.offerPokemon ? `${pname(t.offerPokemon)} רמה ${t.offerPokemon.level}` : ''} {t.offer_silver ? `+ ${t.offer_silver}🥈` : ''}</span>
          <span className="muted">{t.status}</span>
          {t.status === 'pending' && t.incoming && <>
            <button className="btn small" onClick={() => act(`/api/trades/${t.id}/respond`, { accept: true }, 'המסחר בוצע!')}>אשר</button>
            <button className="btn small ghost" onClick={() => act(`/api/trades/${t.id}/respond`, { accept: false }, 'נדחה')}>דחה</button>
          </>}
        </section>
      ))}
    </div>
  );
}

function PvpView({ ctx }: any) {
  const { boot, say, setBattle, go } = ctx;
  const [players, setPlayers] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  useEffect(() => {
    api('/api/trades').then(r => setPlayers(r.players)).catch(() => {});
    api('/api/leaderboard').then(r => setHistory(r.rows)).catch(() => {});
  }, []);
  const start = async (opponentId?: string) => {
    try { const r = await api('/api/battle/pvp', { body: { opponentId } }); setBattle(r.battle); go('battle'); }
    catch (e: any) { say(e.message); }
  };
  return (
    <div><h2>🆚 PvP אסינכרוני</h2>
      <section className="card">
        <p className="muted">נלחמים מול הצוות השמור האמיתי של שחקן אחר. ניצחונות PvP שלך: {boot.user.stats.pvpWins || 0}</p>
        <button className="btn primary big-btn" onClick={() => start()}>🎲 יריב אקראי</button>
        <div className="chips">{players.map((p: any) => (
          <button key={p.id} className="chip btn-chip" onClick={() => start(p.id)}>⚔️ {p.trainer_name} (דרגה {p.level})</button>
        ))}</div>
        {players.length === 0 && <p className="muted">אין שחקנים אחרים עדיין.</p>}
      </section>
    </div>
  );
}

function LeaderboardView({ ctx }: any) {
  const [rows, setRows] = useState<any[]>([]);
  const [cat, setCat] = useState('wins');
  useEffect(() => { api('/api/leaderboard').then(r => setRows(r.rows)).catch(() => {}); }, []);
  const sorted = [...rows].sort((a, b) => (b[cat] || 0) - (a[cat] || 0));
  const cats: any = { wins: 'ניצחונות', pvpWins: 'PvP', caught: 'פוקידקס', shiny: 'שייני', badges: 'תגים', level: 'דרגה' };
  return (
    <div><h2>🏆 לוח המובילים</h2>
      <div className="chips">{Object.entries(cats).map(([id, label]: any) => (
        <button key={id} className={`chip btn-chip ${cat === id ? 'active' : ''}`} onClick={() => setCat(id)}>{label}</button>
      ))}</div>
      <div className="podium">{sorted.slice(0, 3).map((r, i) => (
        <div key={r.id} className={`podium-item p${i}`}><span>{['🥇','🥈','🥉'][i]}</span><b>{r.trainerName}</b><small>{r[cat] || 0}</small></div>
      ))}</div>
      <section className="card"><table className="table"><thead><tr><th>#</th><th>מאמן</th><th>דרגה</th><th>ניצחונות</th><th>PvP</th><th>פוקידקס</th><th>שייני</th><th>תגים</th></tr></thead>
        <tbody>{sorted.map((r, i) => (
          <tr key={r.id} className={r.me ? 'me' : ''}><td>{i + 1}</td><td>{r.trainerName}</td><td>{r.level}</td><td>{r.wins}</td><td>{r.pvpWins}</td><td>{r.caught}</td><td>{r.shiny}</td><td>{r.badges}</td></tr>
        ))}</tbody></table></section>
    </div>
  );
}

function ForumView({ ctx }: any) {
  const { say } = ctx;
  const [threads, setThreads] = useState<any[]>([]);
  const [openThread, setOpenThread] = useState<any>(null);
  const [form, setForm] = useState({ title: '', body: '' });
  const [reply, setReply] = useState('');
  const load = () => api('/api/forum').then(r => setThreads(r.threads)).catch(() => {});
  useEffect(() => { load(); }, []);
  const open = async (id: string) => { try { setOpenThread(await api('/api/forum/' + id)); } catch (e: any) { say(e.message); } };
  return (
    <div><h2>💬 פורום</h2>
      {openThread ? (
        <section className="card">
          <button className="link-btn" onClick={() => setOpenThread(null)}>← חזרה</button>
          <h3>{openThread.thread.title}</h3>
          <p>{openThread.thread.body}</p>
          <small className="muted">מאת {openThread.thread.username}</small>
          {openThread.posts.map((p: any) => <div key={p.id} className="post"><b>{p.username}:</b> {p.body}</div>)}
          <div className="row">
            <input placeholder="תגובה…" value={reply} onChange={e => setReply(e.target.value)} />
            <button className="btn" onClick={async () => {
              try { await api(`/api/forum/${openThread.thread.id}/posts`, { body: { body: reply } }); setReply(''); open(openThread.thread.id); }
              catch (e: any) { say(e.message); }
            }}>שלח</button>
          </div>
        </section>
      ) : <>
        <section className="card"><h3>אשכול חדש</h3>
          <input placeholder="כותרת" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
          <textarea placeholder="תוכן…" value={form.body} onChange={e => setForm({ ...form, body: e.target.value })} />
          <button className="btn" onClick={async () => {
            try { await api('/api/forum', { body: form }); setForm({ title: '', body: '' }); load(); say('פורסם!'); }
            catch (e: any) { say(e.message); }
          }}>פרסם</button>
        </section>
        {threads.map(t => (
          <section key={t.id} className="card thread-row" onClick={() => open(t.id)}>
            <b>{t.title}</b><small className="muted">מאת {t.username} · {t.replies} תגובות</small>
          </section>
        ))}
      </>}
    </div>
  );
}

function MessagesView({ ctx }: any) {
  const { boot, say } = ctx;
  const [data, setData] = useState<any>(null);
  const [toUser, setToUser] = useState('');
  const [body, setBody] = useState('');
  const load = () => api('/api/messages').then(setData).catch(() => {});
  useEffect(() => { load(); }, []);
  if (!data) return <p className="muted">טוען הודעות…</p>;
  return (
    <div><h2>✉️ הודעות פרטיות</h2>
      <section className="card"><div className="row wrap">
        <select value={toUser} onChange={e => setToUser(e.target.value)}>
          <option value="">בחר שחקן…</option>
          {data.players.map((p: any) => <option key={p.id} value={p.id}>{p.trainer_name}</option>)}
        </select>
        <input placeholder="הודעה…" value={body} onChange={e => setBody(e.target.value)} />
        <button className="btn" disabled={!toUser || !body} onClick={async () => {
          try { await api('/api/messages', { body: { toUser, body } }); setBody(''); load(); say('נשלח!'); }
          catch (e: any) { say(e.message); }
        }}>שלח</button>
      </div></section>
      {data.messages.map((m: any) => (
        <section key={m.id} className="card post">
          <b>{m.from_user === boot.user.id ? `אני ← ${m.to_name}` : `${m.from_name} ← אני`}:</b> {m.body}
          <small className="muted"> {new Date(m.created_at).toLocaleString('he-IL')}</small>
        </section>
      ))}
    </div>
  );
}

function ProfileView({ ctx }: any) {
  const { boot, refresh, say } = ctx;
  const u = boot.user;
  return (
    <div><h2>👤 הפרופיל שלי</h2>
      <section className="card">
        <h3>{u.trainerName} (@{u.username})</h3>
        <p className="muted">דרגה {u.level} · XP {u.xp}/{u.xpNext} · מחוז {u.region}</p>
        <div className="stat-pills">
          <span>🥈 {u.silver.toLocaleString()}</span><span>🥇 {u.gold}</span><span>🍬 {u.candies}</span>
          <span>🏅 תגים {u.badges.length}/8</span><span>🏆 ניצחונות {u.stats.wins || 0}</span>
          <span>🎯 תפיסות {u.stats.catches || 0}</span><span>🆚 PvP {u.stats.pvpWins || 0}</span>
        </div>
        <h4>🔔 התראות</h4>
        {(boot.notifications || []).map((n: any) => <div key={n.id} className="post">{n.body}</div>)}
        {(!boot.notifications || boot.notifications.length === 0) && <p className="muted">אין התראות.</p>}
        <div className="row">
          <button className="btn ghost" onClick={async () => { await api('/api/notifications/read', { body: {} }); refresh(); }}>סמן כנקרא</button>
          <button className="btn ghost" onClick={async () => { await api('/api/auth/logout', { body: {} }); location.reload(); }}>התנתק</button>
        </div>
      </section>
    </div>
  );
}

function ChatPanel({ ctx, close }: any) {
  const { say } = ctx;
  const [data, setData] = useState<any>(null);
  const [body, setBody] = useState('');
  const boxRef = useRef<HTMLDivElement>(null);
  const load = () => api('/api/chat').then(r => { setData(r); setTimeout(() => boxRef.current?.scrollTo(0, 99999), 50); }).catch(() => {});
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, []);
  const send = async () => {
    if (!body.trim()) return;
    try { await api('/api/chat', { body: { body } }); setBody(''); load(); }
    catch (e: any) { say(e.message); }
  };
  return (
    <div className="chat-panel">
      <div className="row-between"><b>💬 צ׳אט מאמנים</b><button className="link-btn" onClick={close}>✕</button></div>
      <div className="chat-online muted">מחוברים: {(data?.online || []).map((o: any) => o.trainer_name).join(', ') || '—'}</div>
      <div className="chat-messages" ref={boxRef}>
        {(data?.messages || []).map((m: any) => (
          <div key={m.id} className={m.kind === 'system' ? 'chat-system' : 'chat-msg'}>
            <b>{m.username}:</b> {m.body}
          </div>
        ))}
      </div>
      <div className="row">
        <input placeholder="כתוב הודעה…" value={body} onChange={e => setBody(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && send()} />
        <button className="btn" onClick={send}>שלח</button>
      </div>
    </div>
  );
}
