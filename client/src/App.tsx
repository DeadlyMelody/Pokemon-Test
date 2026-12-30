// App shell: triple navigation (sidebar / topbar / dock), auth, starter.
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { api, artwork, speciesName, fmt, Ltr, timeAgo, TypeBadges, Pokeball, Icon, CurrencyIcon, ThemeIcon, PageHead, profilePicSrc, ProfileAvatar, DressedTrainer, toast, PromptHost, useGameClock, Modal, itemSprite, trainerSprite, TYPE_COLOR, PokeImg, preloadPokemonSprite, PokeNerdsLogo, hasPanelUser, ROLE_HE, roleOfUser } from './lib';
import { TutorialOverlay } from './tutorial';
// Page chunks load on demand (React.lazy) so first paint only downloads the
// shell + lib; the landing chunk is preloaded in parallel with bootstrap
// and the rest warm up in idle time (immutable-cached after first fetch).
const chunkLoaders: Record<string, () => Promise<any>> = {
  main: () => import('./views-main'),
  world: () => import('./views-world'),
  community: () => import('./views-community'),
  admin: () => import('./views-admin'),
  round2: () => import('./views-round2'),
  round4: () => import('./views-round4'),
  cosmetics: () => import('./views-cosmetics'),
  summoning: () => import('./views-summoning'),
  store: () => import('./views-store'),
  pageEdit: () => import('./page-edit'),
};
const lazyView = (chunk: string, name: string): any => lazy(async () => {
  try {
    const m = await chunkLoaders[chunk]();
    sessionStorage.removeItem('pn-chunk-reload');
    return { default: m[name] };
  } catch (e) {
    // A tab left open across a deploy may ask for a chunk that no longer
    // exists; reload once to pick up the fresh index instead of blanking.
    if (!sessionStorage.getItem('pn-chunk-reload')) {
      sessionStorage.setItem('pn-chunk-reload', '1');
      location.reload();
      return { default: () => null };
    }
    throw e;
  }
});
const Home = lazyView('main', 'Home');
const BattleView = lazyView('main', 'BattleView');
const TeamView = lazyView('main', 'TeamView');
const CenterView = lazyView('main', 'CenterView');
const EvTrainingView = lazyView('main', 'EvTrainingView');
const ShopView = lazyView('world', 'ShopView');
const GymsView = lazyView('world', 'GymsView');
const RegionsView = lazyView('world', 'RegionsView');
const TrainersView = lazyView('world', 'TrainersView');
const PokedexView = lazyView('world', 'PokedexView');
const FarmView = lazyView('world', 'FarmView');
const TownView = lazyView('world', 'TownView');
const NewsView = lazyView('world', 'NewsView');
const WinterView = lazyView('world', 'WinterView');
const MoveMasterView = lazyView('world', 'MoveMasterView');
const PowerCalcView = lazyView('world', 'PowerCalcView');
const WorkshopView = lazyView('world', 'WorkshopView');
const CollectionBookView = lazyView('world', 'CollectionBookView');
const MarketView = lazyView('community', 'MarketView');
const TradeView = lazyView('community', 'TradeView');
const PvpView = lazyView('community', 'PvpView');
const LeaderboardView = lazyView('community', 'LeaderboardView');
const ForumView = lazyView('community', 'ForumView');
const MessagesView = lazyView('community', 'MessagesView');
const ProfileView = lazyView('community', 'ProfileView');
const PublicProfileView = lazyView('community', 'PublicProfileView');
const ChatPanel = lazyView('community', 'ChatPanel');
const NotificationsView = lazyView('community', 'NotificationsView');
const AdminView = lazyView('admin', 'AdminView');
const GuideView = lazyView('round2', 'GuideView');
const SettingsView = lazyView('round2', 'SettingsView');
const AchievementsView = lazyView('round2', 'AchievementsView');
const LegalView = lazyView('round2', 'LegalView');
const BugReportFab = lazyView('round2', 'BugReportFab');
const MusicEngine = lazyView('round2', 'MusicEngine');
const SnowOverlay = lazyView('round2', 'SnowOverlay');
const GuildsView = lazyView('round4', 'GuildsView');
const WardrobeView = lazyView('cosmetics', 'WardrobeView');
const SummoningView = lazyView('summoning', 'SummoningView');
const StoreView = lazyView('store', 'StoreView');
const PageEditFab = lazyView('pageEdit', 'PageEditFab');
// Which chunk serves a route, for preloading the landing page.
const chunkForView = (view: string): string =>
  ['battle', 'team', 'center', 'evtraining'].includes(view) ? 'main'
  : ['shop', 'bag', 'premium', 'gyms', 'regions', 'trainers', 'pokedex', 'collections',
     'farm', 'town', 'news', 'winter', 'movemaster', 'powercalc', 'workshop'].includes(view) ? 'world'
  : ['market', 'trade', 'pvp', 'leaderboard', 'forum', 'messages', 'profile',
     'public-profile', 'notifications'].includes(view) ? 'community'
  : view === 'admin' ? 'admin'
  : ['wiki', 'settings', 'achievements'].includes(view) || view.startsWith('legal-') ? 'round2'
  : view === 'guilds' ? 'round4'
  : view === 'wardrobe' ? 'cosmetics'
  : view === 'summoning' ? 'summoning'
  : view === 'store' ? 'store'
  : 'main';
import { initialTheme, applyTheme, type ThemeMode } from './theme';
import { parseRoute, routeUrl, sameRoute, emptyRoute, type GameRoute } from './routing';

const NAV: any[] = [
  { group: '', items: [['home','home','ראשי'],['profile','profile','הפרופיל שלי'],['wardrobe','sparkle','ארון הבגדים'],['summoning','sparkle','זימון'],['news','news','חדשות'],['wiki','book','מדריך ופוקיפדיה'],['achievements','trophy','הישגים ותארים'],['town','town','עירייה']] },
  { group: 'אירוע חורף 2026', items: [['winter','snow','אירוע החורף']] },
  { group: 'הרפתקה', items: [['battle','grass','קרבות שדה'],['regions','regions','מסוף טיסות'],['gyms','badge','מכונים וליגה'],['trainers','trainer','זירת מאמנים']] },
  { group: 'הפוקימונים שלי', items: [
    ['team','team','צוות ו-PC'],['bag','bag','תיק'],['shop','cart','פוקי־מארט'],['premium','star','חנות הפרמיום'],['store','star','עמוד רכישה'],
    ['center','center','פוקי־סנטר'],['pokedex','book','פוקידקס'],['collections','book','ספר אוספים'],['movemaster','cap','מאסטר המהלכים'],
    ['powercalc','calc','מחשבון עוצמה'],['evtraining','evtraining','אימון EV'],['workshop','hammer','הסדנה'],['farm','sprout','החווה'],
  ] },
  { group: 'קהילה', items: [
    ['leaderboard','trophy','לוחות מובילים'],['pvp','vs','PvP'],['trade','swap','מסחר'],
    ['market','store','שוק ובסטות'],['guilds','shield','קבוצות'],['messages','mail','הודעות'],['forum','chat','פורום'],
  ] },
  { group: 'החשבון שלי', items: [
    ['settings','shield','הגדרות'],['legal-rules','book','חוקים ומידע'],
  ] },
];

export default function App() {
  const [boot, setBoot] = useState<any>(undefined); // undefined=loading, null=logged out
  // Initial page comes from the URL so refresh / shared links keep it.
  const [initialRoute] = useState<GameRoute>(() =>
    parseRoute(location.pathname, location.search));
  // Email action links (verify/reset) must be captured here, on first
  // render: the mount effect below normalizes the URL and strips the
  // query, and AuthScreen only mounts after bootstrap resolves — by
  // then location.search is already empty and the token would be lost.
  const [authLink] = useState(() => {
    const params = new URLSearchParams(location.search);
    const action = params.get('auth_action');
    return { action: action === 'verify' || action === 'reset' ? action : '',
      token: params.get('token') || '' };
  });
  const [view, setView] = useState(initialRoute.view);
  const [profileTarget, setProfileTarget] = useState(initialRoute.profileTarget);
  const [battle, setBattle] = useState<any>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState<boolean | null>(null);
  const [collapsed, setCollapsed] = useState<any>({});
  const [nowTick, setNowTick] = useState(Date.now());
  const [battleOrigin, setBattleOrigin] = useState('');
  const [newsPostId, setNewsPostId] = useState<any>(initialRoute.newsPostId);
  const [dexSpeciesId, setDexSpeciesId] = useState<any>(initialRoute.dexSpeciesId);
  const routeRef = useRef<GameRoute>(initialRoute);
  const [viewKey, setViewKey] = useState(0);
  const [theme, setTheme] = useState<ThemeMode>(() => initialTheme());
  const toggleTheme = () => { const next = theme === 'dark' ? 'light' : 'dark'; setTheme(next); applyTheme(next); }; // remount page after in-page admin edit
  const bootRef = useRef<any>(undefined);
  // Refresh generation (audit item 16): a slow older bootstrap must
  // never overwrite a newer one that already landed.
  const refreshGenRef = useRef(0);
  const patchBoot = (patch: any) => {
    if (!bootRef.current || !patch) return;
    const next = { ...bootRef.current, ...patch };
    bootRef.current = next;
    setBoot(next);
  };
  // Day/night follows the game clock everywhere, never the device clock.
  const gameClock = useGameClock(boot?.clock);

  // Every popup in the game goes through the unified prompt style (lib).
  const say = (msg: string, kind?: any, opts?: any) => toast(msg, kind, opts);
  // Bootstrap is the single source for level/money/team: topbar, drawer,
  // profile and dialogs all read it, so it is refreshed after actions and
  // on navigation. A transient failure must not log the player out — only
  // a real 401 does.
  const refresh = async (source: string = 'action') => {
    const gen = ++refreshGenRef.current;
    try {
      const prev = bootRef.current?.user;
      // Refreshes after the first full bootstrap use the lite payload
      // (no static catalogs) merged over what we already have.
      const lite = !!bootRef.current;
      const raw = await api(lite ? '/api/bootstrap?lite=1' : '/api/bootstrap');
      if (gen !== refreshGenRef.current) return bootRef.current;
      const data = lite ? { ...bootRef.current, ...raw,
        cosmetics: { ...(bootRef.current.cosmetics || {}), ...(raw.cosmetics || {}) } } : raw;
      bootRef.current = data; setBoot(data);
      // Passive income (market sale, trade, PvP prize, transfer) lands
      // while the player is elsewhere; the 90s/nav refresh then shows a
      // balance jump with no explanation. Announce increases that this
      // refresh merely *revealed* (not ones from the player's own action,
      // which already toasts its reward).
      if (prev && data?.user && (source === 'auto' || source === 'nav')) {
        const dSilver = (data.user.silver || 0) - (prev.silver || 0);
        const dGold = (data.user.gold || 0) - (prev.gold || 0);
        const parts = [
          dSilver > 0 ? `+${fmt(dSilver)} כסף` : '',
          dGold > 0 ? `+${fmt(dGold)} זהב` : '',
        ].filter(Boolean);
        if (parts.length)
          toast(`התקבלו ${parts.join(' ו־')} — מכירה, פרס או העברה נכנסו לחשבון`, 'success',
            { key: 'passive-income' });
      }
      return data;
    } catch (e: any) {
      if (e?.status === 401 || bootRef.current === undefined) {
        bootRef.current = null; setBoot(null);
      }
      return bootRef.current;
    }
  };
  useEffect(() => {
    // Normalize the landing URL (legacy ?profile=, unknown paths) without
    // adding a history entry, then let back/forward drive the view.
    history.replaceState({ pn: true, ...initialRoute }, '', routeUrl(initialRoute));
    const onPop = () => {
      const route = parseRoute(location.pathname, location.search);
      routeRef.current = route;
      setView(route.view); setProfileTarget(route.profileTarget);
      setNewsPostId(route.newsPostId); setDexSpeciesId(route.dexSpeciesId);
      setSidebarOpen(false); window.scrollTo(0, 0);
      if (bootRef.current) refresh('nav');
    };
    window.addEventListener('popstate', onPop);
    chunkLoaders[chunkForView(initialRoute.view)]().catch(() => {});
    chunkLoaders.round2().catch(() => {});
    const warmChunks = () => ['main', 'world', 'community', 'round4', 'cosmetics', 'summoning']
      .forEach(c => chunkLoaders[c]().catch(() => {}));
    const ric = (window as any).requestIdleCallback;
    if (ric) ric(warmChunks, { timeout: 8000 }); else setTimeout(warmChunks, 4000);
    refresh();
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault(); setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    // The toolbar game clock ticks itself (useGameClock, per game
    // minute); this slower tick only drives the daily-reset countdown.
    const t = setInterval(() => setNowTick(Date.now()), 20000);
    const t2 = setInterval(() => { if (bootRef.current) refresh('auto'); }, 90000);
    return () => { clearInterval(t); clearInterval(t2); window.removeEventListener('keydown', onKey); window.removeEventListener('popstate', onPop); };
  }, []);
  // Warm own-team sprites (front+back) in idle time so battles paint instantly.
  useEffect(() => {
    const team = (boot as any)?.team || [];
    if (!team.length) return;
    const warm = () => team.forEach((p: any) => { preloadPokemonSprite(p); preloadPokemonSprite(p, true); });
    const ric = (window as any).requestIdleCallback;
    const id = ric ? ric(warm, { timeout: 3000 }) : setTimeout(warm, 800);
    return () => { if (ric) (window as any).cancelIdleCallback?.(id); else clearTimeout(id); };
  }, [(boot as any)?.team?.map((p: any) => p.id).join(',')]);
  const go = (v: string, opts: any = {}) => {
    // Starting a battle keeps the player's scroll position (no jump);
    // ordinary navigation still lands at the top.
    const y = window.scrollY;
    const route: GameRoute = { ...emptyRoute(v),
      dexSpeciesId: opts.dexSpeciesId ?? null,
      profileTarget: opts.profileTarget || '',
      newsPostId: opts.newsPostId ?? null };
    if (!sameRoute(routeRef.current, route))
      history.pushState({ pn: true, ...route }, '', routeUrl(route));
    routeRef.current = route;
    setView(v); setProfileTarget(route.profileTarget);
    setNewsPostId(route.newsPostId); setDexSpeciesId(route.dexSpeciesId);
    setSidebarOpen(false);
    if (opts.preserveScroll)
      requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)));
    else window.scrollTo(0, 0);
    if (bootRef.current) refresh('nav'); // keep level/money in sync everywhere
  };
  const openNews = (id: any) => go('news', { newsPostId: id });
  // Remember where a battle was started (trainers arena / gyms / PvP) so
  // the sidebar highlights that section during the battle, not field battles.
  const setBattleTracked = (b: any) => {
    if (b && view !== 'battle') setBattleOrigin(view);
    else if (b?.kind === 'trainer') setBattleOrigin('trainers');
    else if (b?.kind === 'gym' || b?.kind === 'league') setBattleOrigin('gyms');
    else if (b?.kind === 'pvp') setBattleOrigin('pvp');
    setBattle(b);
  };


  if (boot === undefined) {
    return (<>
      <PromptHost />
      <div className="loading-screen">
        <div className="bg-scene" aria-hidden />
        <div className="loading-card">
          <span className="loading-disc"><Pokeball size={72} spinning /></span>
          <p>טוען את העולם…</p>
          <span className="loading-bar" aria-hidden><i /></span>
          <small>רגע אחד, מכינים את האזור שלך…</small>
        </div>
      </div>
    </>);
  }
  if (!boot) return <><AuthScreen onDone={refresh} say={say} authLink={authLink} /><PromptHost /></>;
  if (!boot.team?.length) return <><StarterScreen boot={boot} refresh={refresh} say={say} /><PromptHost /></>;

  const u = boot.user;
  // Global daily reset (Israel time, admin-chosen) comes from the server.
  const resetIn = Math.max(0, Number(boot.dailyReset?.resetsAt || 0) - nowTick);
  const resetTxt = `${Math.floor(resetIn / 3600000)}:${String(Math.floor(resetIn / 60000) % 60).padStart(2, '0')}`;
  const unread = (boot.notifications || []).filter((n: any) => !n.read).length;
  const openProfile = (username: string) => {
    if (!username) return;
    if (username.toLowerCase() === u.username.toLowerCase()) { go('profile'); return; }
    setChatOpen(false); go('public-profile', { profileTarget: username });
  };
  const openPokedex = (speciesId: any) => {
    const id = Math.round(Number(speciesId));
    if (!(id > 0)) { go('pokedex'); return; }
    go('pokedex', { dexSpeciesId: id });
  };
  const ctx = { boot, refresh, patchBoot, say, go, battle, setBattle: setBattleTracked, setView, openProfile, openPokedex, openNews, openNotifications: () => setNotifOpen(true), openTutorial: () => setTutorialOpen(true) };

  // Top menu links removed by owner request (home/city/team/shop):
  // routes, sidebar drawer and bottom nav still reach every page.
  const TOPNAV: any[] = [];
  const effectiveView = view === 'battle' && battleOrigin ? battleOrigin : view;
  const topActive = (id: string) =>
    effectiveView === id || (id === 'town' && ['gyms','regions','trainers','farm','winter','news'].includes(effectiveView)) ||
    (id === 'team' && ['bag','pokedex','collections','wiki','movemaster','powercalc','workshop','center'].includes(effectiveView)) ||
    (id === 'shop' && ['premium','market','trade'].includes(effectiveView));
  return (
    <div className="shell">
      <div className="bg-scene" aria-hidden />
      <Suspense fallback={null}>
        <SnowOverlay enabled={boot.round2?.snowEnabled !== false
          && u.settings?.snow !== false && u.settings?.effects !== false} />
        <MusicEngine enabled={boot.round2?.musicEnabled !== false && u.settings?.music !== false} />
      </Suspense>
      <header className="topnav r5-topnav">
        <span className="topnav-sparkles" aria-hidden><i /><i /><i /><i /></span>
        <button className="logo r5-logo" onClick={() => go('home')} aria-label="PokeNerds — עמוד ראשי">
          <PokeNerdsLogo />
        </button>
        <nav className="topnav-links" aria-label="ניווט ראשי">
          {TOPNAV.map(([id, label]: any) => (
            <button key={id} className={topActive(id) ? 'active' : ''} onClick={() => go(id)}
              aria-current={topActive(id) ? 'page' : undefined}>
              <ThemeIcon name={id} size={27} className="topnav-theme" />
              <span>{label}</span><i className="topnav-beam" aria-hidden />
            </button>
          ))}
        </nav>
        <span className="spacer" />
        {boot.clock?.enabled !== false && (() => { const c = gameClock; return (
          <button className={`pill clock-pill ${c.isNight ? 'night' : 'day'}`}
            title="שעון המשחק — יום שלם = שעתיים אמיתיות"
            style={{ ['--clock' as any]: `${Math.round((c.hour * 60 + c.minute) / 14.4)}%` }}
            onClick={() => go('regions')}>
            <span className="clock-disc"><Icon name={c.isNight ? 'moon' : 'sun'} size={16} /></span>
            <span className="clock-text"><Ltr>{c.label}</Ltr><small>{c.isNight ? 'לילה' : 'יום'}</small></span>
          </button>); })()}
        <span className="pill money silver hide-mobile" title="יתרת כסף">
          <span className="money-disc"><CurrencyIcon kind="silver" size={21} /></span>
          <span className="money-text"><small>כסף</small><Ltr>{fmt(u.silver)}</Ltr></span></span>
        <span className="pill money gold hide-mobile" title="יתרת זהב">
          <span className="money-disc"><CurrencyIcon kind="gold" size={21} /></span>
          <span className="money-text"><small>זהב</small><Ltr>{fmt(u.gold)}</Ltr></span></span>
        <span className="pill online-pill" title="מאמנים מחוברים עכשיו">
          <span className="online-dot" /><b><Ltr>{fmt(boot.online)}</Ltr></b><span className="online-word">מחוברים</span></span>
        {boot.round2?.musicEnabled !== false && (
          <button className={`pill icon-pill music-pill ${u.settings?.music === false ? 'off' : ''}`}
            title={u.settings?.music === false ? 'הפעל מוזיקת רקע' : 'השתק מוזיקת רקע'}
            aria-label="מוזיקת רקע"
            onClick={async () => {
              const next = u.settings?.music === false;
              try {
                await api('/api/settings', { method: 'PUT', body: { settings: { music: next } } });
                say(next ? 'המוזיקה הופעלה' : 'המוזיקה הושתקה ונשמרה'); refresh();
              } catch (e: any) { say(e.message, 'error'); }
            }}><Icon name={u.settings?.music === false ? 'mute' : 'music'} size={18} /></button>)}
        <button className="pill theme-toggle" title={theme === 'dark' ? 'מעבר למצב בהיר' : 'מעבר למצב כהה'}
          aria-label="מצב בהיר או כהה" aria-pressed={theme === 'dark'} onClick={toggleTheme}>
          <span className="tt-track"><span className="tt-knob">{theme === 'dark' ? '☾' : '☀'}</span></span>
          <span className="search-word">{theme === 'dark' ? 'כהה' : 'בהיר'}</span></button>
        <button className="pill search-pill" title="חיפוש מהיר (Ctrl+K)" aria-label="חיפוש מהיר"
          onClick={() => setSearchOpen(true)}>
          <Icon name="search" size={18} /><span className="search-word">חיפוש</span>
          <kbd dir="ltr">Ctrl K</kbd></button>
        <button className="pill icon-pill" title="הודעות" aria-label="הודעות" onClick={() => go('messages')}>
          <Icon name="mail" size={19} />{boot.unreadMessages > 0 && <em className="count-tag badge-tag">{boot.unreadMessages > 99 ? '99+' : boot.unreadMessages}</em>}
        </button>
        <button className={`pill icon-pill ${unread > 0 ? 'has-unread' : ''}`} title="התראות" aria-label="התראות"
          onClick={() => setNotifOpen(!notifOpen)}>
          <Icon name="bell" size={19} />{unread > 0 && <em className="count-tag badge-tag">{unread > 99 ? '99+' : unread}</em>}
        </button>
        <button className="pill profile-pill" title="הפרופיל שלי" onClick={() => go('profile')}>
          <ProfileAvatar boot={boot} user={u} size={33} />
          <span className="profile-pill-text"><b>{u.trainerName}</b><small>דרגה {u.level}</small></span>
        </button>
        <button className="burger" onClick={() => setSidebarOpen(!sidebarOpen)} aria-label="כל המדורים"
          aria-expanded={sidebarOpen}>
          <Icon name="grid" size={19} /><span>מדורים</span>
        </button>
      </header>
      {(boot.dailyAvailable || boot.winterAvailable) && view !== 'town' && view !== 'winter' && view !== 'battle' && (
        <button className="daily-banner" onClick={() => go(boot.dailyAvailable ? 'town' : 'winter')}>
          <span className="daily-banner-disc"><Icon name="gift" size={19} /></span>
          <span className="daily-banner-text">
            <b>{boot.dailyAvailable ? 'פרס יומי ממתין לך בעירייה!' : 'מתנת שלג יומית מחכה באירוע החורף!'}</b>
            <small>אסוף אותו לפני האיפוס היומי</small></span>
          <span className="daily-banner-cta">לאיסוף ←</span>
        </button>
      )}
      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}
      <aside className={`drawer r5-drawer ${sidebarOpen ? 'open' : ''}`} aria-label="כל המדורים">
        <span className="drawer-sparkles" aria-hidden><i /><i /><i /><i /><i /></span>
        <div className="drawer-head">
          <button className="drawer-profile" title="הפרופיל שלי" onClick={() => go('profile')}>
            <span className="drawer-avatar"><DressedTrainer boot={boot} user={u} className="drawer-trainer" />
              <em className="drawer-level">Lv.{u.level}</em></span>
            <span className="drawer-profile-text">
              <b>{u.trainerName}</b>
              <span className="drawer-chips">
                <span className="drawer-chip"><Icon name="compass" size={12} /> {u.region}</span>
                <span className="drawer-chip"><Icon name="badge" size={12} /> תגים <Ltr>{u.badges.length}/72</Ltr></span>
                {ROLE_HE[roleOfUser(u)] && <span className="drawer-chip gold"><Icon name="shield" size={12} /> {ROLE_HE[roleOfUser(u)]}</span>}
                {u.isPremium && <span className="drawer-chip gold"><Icon name="star" size={12} /> פרמיום</span>}
                {u.title && <span className="drawer-chip gold"><Icon name="trophy" size={12} /> {u.title}</span>}
              </span>
              <span className="xpbar"><i style={{ width: Math.min(100, u.xp / u.xpNext * 100) + '%' }} /></span>
              <small className="drawer-profile-link">הפרופיל שלי ←</small>
            </span>
          </button>
          <button className="icon-btn" onClick={() => setSidebarOpen(false)} aria-label="סגור תפריט">✕</button>
        </div>
        {(hasPanelUser(u) ? [...NAV, { group: 'ניהול', items: [['admin','shield', ROLE_HE[roleOfUser(u)] || 'אדמין']] }] : NAV).map(g => (
          <div key={g.group || 'top'} className="nav-group">
            {g.group && <div className="nav-group-title"><i />{g.group}<span className="nav-group-line" aria-hidden /></div>}
            <div className="drawer-grid">
              {g.items.map(([id, icon, label]: any) => (
                <button key={label} className={`nav-item ${effectiveView === id ? 'active' : ''}`}
                  aria-current={effectiveView === id ? 'page' : undefined} onClick={() => go(id)}>
                  <ThemeIcon name={id} size={38} className="nav-theme" />
                  <span className="nav-label">{label}</span>
                  <span className="nav-arrow" aria-hidden>←</span>
                  {id === 'town' && boot.dailyAvailable && <em className="count-tag nav-tag">!</em>}
                  {id === 'messages' && boot.unreadMessages > 0 && <em className="count-tag nav-tag">{boot.unreadMessages}</em>}
                  {id === 'winter' && boot.winterAvailable && <em className="count-tag nav-tag">!</em>}
                  {id === 'achievements' && boot.achievementsReady > 0 && <em className="count-tag nav-tag">{boot.achievementsReady}</em>}
                  {id === 'forum' && boot.forumUnread > 0 && <em className="count-tag nav-tag">{boot.forumUnread}</em>}
                  {id === 'pvp' && boot.pvpInvitesPending > 0 && <em className="count-tag nav-tag">{boot.pvpInvitesPending}</em>}
                  {id === 'guilds' && boot.guildPending > 0 && <em className="count-tag nav-tag">{boot.guildPending}</em>}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="sidebar-foot trainer-foot">
          <div className="trainer-foot-head">
            <span className="trainer-foot-title"><Icon name="team" size={15} /> השישייה שלי</span>
            <button className="link-btn trainer-foot-link" onClick={() => go('team')}>לצוות ←</button>
          </div>
          <div className="trainer-foot-team">
            {(boot.team || []).slice(0, 6).map((p: any) => (
              <span key={p.id} className={`trainer-foot-mon ${p.hp <= 0 ? 'fainted' : ''}`}
                title={`${p.nickname || p.name || ''} · Lv.${p.level}`}>
                <PokeImg p={p} alt="" loading="lazy" />
                <i aria-hidden />
              </span>
            ))}
            {Array.from({ length: Math.max(0, 6 - (boot.team || []).length) }).map((_, i) => (
              <span key={'empty' + i} className="trainer-foot-mon empty"><Pokeball size={20} /></span>
            ))}
          </div>
          <div className="trainer-foot-stats">
            <span><span className="online-dot" /> <Ltr>{fmt(boot.online)}</Ltr> מחוברים</span>
            <span>{(() => { const c = gameClock; return <><Icon name={c.isNight ? 'moon' : 'sun'} size={13} /> <Ltr>{c.label}</Ltr> {c.isNight ? 'לילה' : 'יום'}</>; })()}</span>
            <span>איפוס בעוד <Ltr>{resetTxt}</Ltr></span>
          </div>
          <div className="trainer-foot-species">
            <span>מאגר מינים <Ltr>{fmt(boot.speciesSynced)}/{fmt(1025)}</Ltr></span>
            <div className="progress mini"><i style={{ width: (boot.speciesSynced / 1025 * 100) + '%' }} /></div>
          </div>
          <small>משחק מעריצים לא־מסחרי · נתונים: PokeAPI · <button className="link-btn" onClick={() => go('credits')}>קרדיטים</button>
            {' · '}<button className="link-btn" onClick={() => go('legal-rules')}>חוקים</button>
            {' · '}<button className="link-btn" onClick={() => go('legal-terms')}>תנאים</button>
            {' · '}<button className="link-btn" onClick={() => go('legal-privacy')}>פרטיות</button>
            {' · '}<button className="link-btn" onClick={() => go('legal-accessibility')}>נגישות</button>
            {' · '}<button className="link-btn" onClick={() => go('legal-about')}>אודות</button></small>
        </div>
      </aside>
      <main className="content">
        <Views key={viewKey} view={view} ctx={ctx} profileTarget={profileTarget} newsPostId={newsPostId} clearNewsPost={() => setNewsPostId(null)}
          dexSpeciesId={dexSpeciesId} clearDexSpecies={() => setDexSpeciesId(null)} />
      </main>
      {roleOfUser(u) === 'admin' && (
        <Suspense fallback={null}>
          <PageEditFab view={view} say={say} refresh={refresh}
            onSaved={() => setViewKey(k => k + 1)} />
        </Suspense>)}
      <nav className="dock r5-dock bottom-nav" aria-label="תפריט תחתון — ניווט מהיר">
        {[['home','בית'],['battle','קרבות שדה'],['town','עירייה'],['center','פוקי־סנטר'],
          ['shop','חנות'],['team','צוות'],['summoning','זימון']].map(([id, label]: any) => {
          const active = effectiveView === id
            || (id === 'shop' && ['premium','market','trade','bag'].includes(effectiveView));
          return (
          <button key={id} className={`${active ? 'active' : ''} ${id === 'center' ? 'dock-center' : ''}`} title={label}
            aria-current={active ? 'page' : undefined} onClick={() => go(id)}>
            {id === 'center'
              ? <span className="dock-ball" aria-hidden><Pokeball size={38} /></span>
              : <ThemeIcon name={id} size={36} className="dock-theme" />}
            <span className="dock-label">{label}</span><i className="dock-dot" aria-hidden />
            {id === 'town' && boot.dailyAvailable && <em className="count-tag dock-badge" aria-label="פרס יומי ממתין">!</em>}
          </button>); })}
      </nav>
      <button className={`chat-fab r5-chat-fab ${chatOpen ? 'open' : ''}`} onClick={() => setChatOpen(!chatOpen)}
        title="צ׳אט מאמנים" aria-label="צ׳אט מאמנים" aria-expanded={chatOpen}>
        <ThemeIcon name="chat" size={42} className="chat-fab-art" />
        <span className="chat-fab-label">צ׳אט</span>
      </button>
      <Suspense fallback={null}><BugReportFab ctx={ctx} view={view} /></Suspense>
      {chatOpen && (
        <Suspense fallback={null}>
          <ChatPanel ctx={ctx} close={() => setChatOpen(false)} />
        </Suspense>)}
      {notifOpen && <NotificationsPop ctx={ctx} close={() => setNotifOpen(false)} />}
      {searchOpen && <GlobalSearch ctx={ctx} close={() => setSearchOpen(false)} />}
      {(tutorialOpen ?? !u.tutorialDone) && (
        <TutorialOverlay ctx={ctx} onClose={() => setTutorialOpen(false)} />)}
      <PromptHost />
    </div>
  );
}


// Global quick search (round 5): pages from the nav + /api/search for
// species / items / gyms / regions / players. Ctrl+K or the topbar button.
function GlobalSearch({ ctx, close }: any) {
  const { go, openProfile } = ctx;
  const [q, setQ] = useState('');
  const [res, setRes] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) { setRes(null); return; }
    setBusy(true);
    const t = setTimeout(() => {
      api('/api/search?q=' + encodeURIComponent(query))
        .then(r => { if (r.query === query) setRes(r); })
        .catch(() => {})
        .finally(() => setBusy(false));
    }, 220);
    return () => clearTimeout(t);
  }, [q]);
  const pages = NAV.flatMap((g: any) => g.items)
    .filter(([, , label]: any) => q.trim() && label.includes(q.trim()));
  const jump = (view: string) => { close(); go(view); };
  const empty = q.trim().length >= 2 && !busy && res
    && !pages.length && !res.species.length && !res.items.length
    && !res.gyms.length && !res.regions.length && !res.players.length;
  return (
    <Modal title={<><Icon name="search" size={20} /> חיפוש מהיר</>} onClose={close}>
      <input autoFocus className="global-search-input" value={q}
        placeholder="פוקימון, פריט, מכון, מחוז, שחקן או עמוד…"
        onChange={e => setQ(e.target.value)} />
      {q.trim().length < 2 && <p className="muted">הקלד לפחות 2 תווים — בעברית או באנגלית. קיצור: <bdi dir="ltr">Ctrl+K</bdi></p>}
      {busy && <p className="muted">מחפש…</p>}
      {empty && <p className="muted">לא נמצא כלום ל״{q.trim()}״ — נסה שם אחר.</p>}
      <div className="global-search-results">
        {pages.length > 0 && <><h4>עמודים</h4>
          {pages.map(([id, , label]: any) => (
            <button key={id + label} className="search-row" onClick={() => jump(id)}>
              <ThemeIcon name={id} size={30} /><span><b>{label}</b></span><span className="muted">←</span>
            </button>))}</>}
        {res?.species?.length > 0 && <><h4>פוקימונים</h4>
          {res.species.map((sp: any) => (
            <button key={sp.id} className="search-row" onClick={() => jump('pokedex')}>
              <img src={sp.sprite} alt="" /><span><b>{sp.name}</b>
              <small className="muted"> #{sp.id} · דור {sp.generation} · BST {sp.bst}</small></span>
              <span className="muted">פוקידקס ←</span>
            </button>))}</>}
        {res?.items?.length > 0 && <><h4>פריטים</h4>
          {res.items.map((i: any) => (
            <button key={i.id} className="search-row" onClick={() => jump('shop')}>
              {i.sprite ? <img src={i.sprite} alt="" /> : <ThemeIcon name="bag" size={30} />}
              <span><b>{i.he}</b><small className="muted"> {i.en} · {i.gold ? `${i.gold} זהב` : `${fmt(i.price)} כסף`}</small></span>
              <span className="muted">חנות ←</span>
            </button>))}</>}
        {res?.gyms?.length > 0 && <><h4>מכונים</h4>
          {res.gyms.map((g: any) => (
            <button key={g.id} className="search-row" onClick={() => jump('gyms')}>
              <ThemeIcon name="gyms" size={30} />
              <span><b>{g.he}</b><small className="muted"> {g.badge} · {g.region}</small></span>
              <span className="muted">מכונים ←</span>
            </button>))}</>}
        {res?.regions?.length > 0 && <><h4>מחוזות</h4>
          {res.regions.map((r: any) => (
            <button key={r.id} className="search-row" onClick={() => jump('regions')}>
              <ThemeIcon name="regions" size={30} />
              <span><b>{r.he} ({r.id})</b><small className="muted"> {r.landmark}</small></span>
              <span className="muted">טיסות ←</span>
            </button>))}</>}
        {res?.players?.length > 0 && <><h4>שחקנים</h4>
          {res.players.map((u: any) => (
            <button key={u.username} className="search-row"
              onClick={() => { close(); openProfile(u.username); }}>
              <span className={`search-online-dot ${u.online ? 'on' : ''}`} aria-hidden />
              <span><b>{u.trainerName}</b><small className="muted"> @{u.username} · דרגה {u.level}</small></span>
              <span className="muted">פרופיל ←</span>
            </button>))}</>}
      </div>
    </Modal>
  );
}

// Bell popover: latest 10 notifications, mark-read, link to full page.
function NotificationsPop({ ctx, close }: any) {
  const { boot, refresh, say, go } = ctx;
  const [items, setItems] = useState<any[] | null>(null);
  const [total, setTotal] = useState(0);
  const load = () => api('/api/notifications?per=10&page=1')
    .then(r => { setItems(r.notifications); setTotal(r.total); })
    .catch(() => { setItems((boot.notifications || []).slice(0, 10)); setTotal((boot.notifications || []).length); });
  useEffect(() => { load(); }, []);
  const markAll = async () => {
    try {
      await api('/api/notifications/read', { body: {} });
      setItems(list => (list || []).map(n => ({ ...n, read: 1 })));
      refresh(); say('כל ההתראות סומנו כנקראו');
    } catch (e: any) { say(e.message, 'error'); }
  };
  const markOne = async (n: any) => {
    if (n.read) return;
    setItems(list => (list || []).map(x => x.id === n.id ? { ...x, read: 1 } : x));
    try { await api('/api/notifications/read', { body: { ids: [n.id] } }); refresh(); } catch { /* keep optimistic */ }
  };
  const unread = (items || []).filter(n => !n.read).length;
  return (
    <>
      <div className="notif-backdrop" onClick={close} />
      <div className="notif-pop" role="dialog" aria-label="התראות">
        <div className="notif-pop-head">
          <span className="notif-pop-title"><Icon name="bell" size={19} /> התראות
            {unread > 0 && <em className="count-tag">{unread} חדשות</em>}</span>
          <span className="row tight" style={{ margin: 0 }}>
            {unread > 0 && <button className="btn small ghost" onClick={markAll}>סמן הכול כנקרא</button>}
            <button className="icon-btn" onClick={close} aria-label="סגור">✕</button>
          </span>
        </div>
        <div className="notif-pop-list">
          {items === null && <p className="muted center">טוען התראות…</p>}
          {items !== null && items.length === 0 && (
            <div className="notif-empty"><Pokeball size={46} /><p>אין התראות עדיין.<br />כשיקרה משהו בעולם — תראה את זה כאן.</p></div>
          )}
          {(items || []).map(n => (
            <button key={n.id} className={`notif-item ${n.read ? '' : 'unread'}`} onClick={() => markOne(n)}>
              {n.image
                ? <span className="notif-thumb"><img src={n.image} alt="" loading="lazy"
                    onError={(e: any) => { e.currentTarget.style.display = 'none'; }} /></span>
                : <span className="notif-dot" aria-hidden />}
              <span className="notif-body">{n.body}
                <small>{timeAgo(n.created_at)}{n.read ? '' : ' · חדש'}</small>
              </span>
            </button>
          ))}
        </div>
        <button className="notif-pop-foot" onClick={() => { close(); go('notifications'); }}>
          צפה בכל ההתראות{total > 10 ? ` (${total})` : ''} ←
        </button>
      </div>
    </>
  );
}

function ViewsInner({ view, ctx, profileTarget, newsPostId, clearNewsPost, dexSpeciesId, clearDexSpecies }: any) {
  switch (view) {
    case 'home': return <Home ctx={ctx} />;
    case 'battle': return <BattleView ctx={ctx} />;
    case 'team': return <TeamView ctx={ctx} />;
    case 'center': return <CenterView ctx={ctx} />;
    case 'shop': case 'bag': case 'premium': return <ShopView ctx={ctx} tab={view} />;
    case 'gyms': return <GymsView ctx={ctx} />;
    case 'regions': return <RegionsView ctx={ctx} />;
    case 'trainers': return <TrainersView ctx={ctx} />;
    case 'pokedex': return <PokedexView ctx={ctx} initialSpeciesId={dexSpeciesId} onInitialConsumed={clearDexSpecies} />;
    case 'wiki': return <GuideView ctx={ctx} />;
    case 'settings': return <><SettingsView ctx={ctx} /><AuthSecurityPanel say={ctx.say} /></>;
    case 'achievements': return <AchievementsView ctx={ctx} />;
    case 'collections': return <CollectionBookView ctx={ctx} />;
    case 'farm': return <FarmView ctx={ctx} />;
    case 'town': return <TownView ctx={ctx} />;
    case 'news': return <NewsView ctx={ctx} initialPostId={newsPostId} onInitialConsumed={clearNewsPost} />;
    case 'winter': return <WinterView ctx={ctx} />;
    case 'movemaster': return <MoveMasterView ctx={ctx} />;
    case 'evtraining': return <EvTrainingView ctx={ctx} />;
    case 'powercalc': return <PowerCalcView ctx={ctx} />;
    case 'workshop': return <WorkshopView ctx={ctx} />;
    case 'market': return <MarketView ctx={ctx} />;
    case 'trade': return <TradeView ctx={ctx} />;
    case 'pvp': return <PvpView ctx={ctx} />;
    case 'leaderboard': return <LeaderboardView ctx={ctx} />;
    case 'forum': return <ForumView ctx={ctx} />;
    case 'guilds': return <GuildsView ctx={ctx} />;
    case 'messages': return <MessagesView ctx={ctx} />;
    case 'profile': return <ProfileView ctx={ctx} />;
    case 'wardrobe': return <WardrobeView ctx={ctx} />;
    case 'summoning': return <SummoningView ctx={ctx} />;
    case 'store': return <StoreView ctx={ctx} />;
    case 'public-profile': return <PublicProfileView ctx={ctx} username={profileTarget} />;
    case 'notifications': return <NotificationsView ctx={ctx} />;
    case 'credits': return <CreditsView />;
    default:
      if (view.startsWith('legal-')) return <LegalView ctx={ctx} pageId={view.slice(6)} />;
      return <Home ctx={ctx} />;
    case 'admin': return hasPanelUser(ctx.boot.user) ? <AdminView ctx={ctx} /> : <Home ctx={ctx} />;
  }
}


function Views(props: any) {
  return (
    <Suspense fallback={(
      <div className="loading-card">
        <span className="loading-disc"><Pokeball size={48} spinning /></span>
        <p>טוען…</p>
      </div>)}>
      <ViewsInner {...props} />
    </Suspense>
  );
}

function AuthScreen({ onDone, say, authLink }: any) {
  // Email action links land as /?auth_action=verify|reset&token=...
  // App captures them on first render (before URL normalization strips
  // the query) and passes them in. The token is only consumed on an
  // explicit button press, so mail-scanner prefetching cannot burn a
  // single-use link.
  const [link] = useState(() => authLink || { action: '', token: '' });
  const [mode, setMode] = useState(link.action === 'verify' ? 'verify'
    : link.action === 'reset' ? 'reset' : 'login');
  const [form, setForm] = useState({ username: '', password: '', trainerName: '', gender: '', email: '' });
  const [totpCode, setTotpCode] = useState('');
  const [needTotp, setNeedTotp] = useState(false);
  const [notice, setNotice] = useState('');
  const [config, setConfig] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api('/api/auth/config').then(setConfig).catch(() => setConfig(null));
  }, []);
  const clearLinkFromUrl = () => history.replaceState(null, '', '/');
  const submit = async () => {
    setBusy(true); setNotice('');
    try {
      if (mode === 'login') {
        await api('/api/auth/login', { body: { username: form.username,
          password: form.password, totpCode: totpCode || undefined } });
        say('ברוך שובך!'); onDone();
      } else if (mode === 'register') {
        const r = await api('/api/auth/register', { body: form });
        if (r.verificationRequired) {
          setNotice('נשלח קישור אימות לכתובת האימייל שלך. פתחו אותו כדי להשלים את ההרשמה, ואז התחברו.');
          setMode('verify-sent');
        } else {
          say(form.gender === 'female' ? 'ברוכה הבאה לעולם, מאמנת!' : 'ברוך הבא לעולם, מאמן!');
          onDone();
        }
      } else if (mode === 'forgot') {
        const r = await api('/api/auth/forgot-password', { body: { email: form.email } });
        setNotice(r.message || 'אם קיים חשבון עם כתובת זו, נשלח אליה אימייל');
      } else if (mode === 'reset') {
        await api('/api/auth/reset-password',
          { body: { token: link.token, newPassword: form.password } });
        clearLinkFromUrl();
        setForm({ ...form, password: '' });
        setNotice('הסיסמה עודכנה וכל החיבורים הקיימים נותקו. התחברו עם הסיסמה החדשה.');
        setMode('login');
      } else if (mode === 'verify') {
        await api('/api/auth/verify-email', { body: { token: link.token } });
        clearLinkFromUrl();
        say('כתובת האימייל אומתה — ברוך הבא לעולם!');
        onDone();
      } else if (mode === 'verify-sent') {
        const r = await api('/api/auth/resend-verification', { body: { email: form.email } });
        setNotice(r.message || 'אם קיים חשבון עם כתובת זו, נשלח אליה אימייל');
      }
    } catch (e: any) {
      if (e.code === 'totp_required') { setNeedTotp(true); say(e.message, 'error'); }
      else if (e.code === 'email_verification_required') {
        if (e.data?.email) setForm({ ...form, email: e.data.email });
        setNotice(e.message); setMode('verify-sent');
      } else say(e.message, 'error');
    }
    setBusy(false);
  };
  const headings: any = {
    login: ['התחברות', 'הצוות שלך מחכה לך בדיוק איפה שעזבת אותו.'],
    register: ['הרשמה', 'דקה אחת — ואתה בוחר את הפוקימון הראשון שלך.'],
    forgot: ['שכחתי סיסמה', 'נשלח קישור לאיפוס הסיסמה לכתובת האימייל המאומתת של החשבון.'],
    reset: ['בחירת סיסמה חדשה', 'לפחות 7 תווים. לאחר האיפוס כל החיבורים הקיימים ינותקו.'],
    verify: ['אימות אימייל', 'לחצו לאימות כתובת האימייל של החשבון.'],
    'verify-sent': ['אימות אימייל', 'החשבון ממתין לאימות כתובת האימייל.'],
  };
  const submitLabel: any = {
    login: 'היכנס לעולם', register: 'צור חשבון והתחל', forgot: 'שלח קישור איפוס',
    reset: 'עדכן סיסמה', verify: 'אמת את האימייל', 'verify-sent': 'שלח קישור אימות שוב',
  };
  return (
    <div className="auth-wrap r5-auth">
      <div className="bg-scene" aria-hidden />
      <span className="auth-sparkles" aria-hidden><i /><i /><i /><i /><i /><i /></span>
      <div className="auth-layout">
        <div className="auth-hero">
          <span className="auth-hero-ghost" aria-hidden><img src={artwork(6)} alt="" /></span>
          <span className="auth-kicker"><Icon name="sparkle" size={14} /> משחק מעריצים בעברית · חינם בדפדפן</span>
          <div className="logo big r5-auth-logo">
            <PokeNerdsLogo />
          </div>
          <h1>עולם פוקימון שלם,<br />בעברית, בדפדפן.</h1>
          <p className="auth-hero-sub">תפוס, אמן והילחם עם כל 1,025 המינים — מכונים, ליגה, שוק, מסחר וצ׳אט עם מאמנים אמיתיים.</p>
          <div className="auth-features">
            <span><ThemeIcon name="battle" size={27} /> קרבות ותפיסה ב־8 אזורים</span>
            <span><ThemeIcon name="pokedex" size={27} /> כל 1,025 המינים עם IV ומצב</span>
            <span><ThemeIcon name="gyms" size={27} /> מכונים, ליגה ו־PvP מול שחקנים</span>
            <span><ThemeIcon name="chat" size={27} /> שוק, מסחר, צ׳אט ופורום אמיתיים</span>
          </div>
          <div className="auth-sprites">
            {[25, 6, 133, 94, 448, 778].map(id => (
              <span key={id} className="auth-sprite-disc"><img src={artwork(id)} alt="" /></span>
            ))}
          </div>
        </div>
        <div className="auth-card">
          <span className="auth-card-ball" aria-hidden><Pokeball size={54} /></span>
          <h2>{headings[mode][0]}</h2>
          <p className="auth-card-sub">{headings[mode][1]}</p>
          {(mode === 'login' || mode === 'register') && (
            <div className="auth-tabs" role="tablist" aria-label="התחברות או הרשמה">
              <button role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''}
                onClick={() => setMode('login')}><Icon name="profile" size={16} /> התחברות</button>
              <button role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'active' : ''}
                onClick={() => setMode('register')}><Icon name="sparkle" size={16} /> הרשמה</button>
            </div>
          )}
          {notice && <p className="auth-card-sub" role="status">{notice}</p>}
          {mode === 'register' && (<>
            <label className="auth-field"><span><Icon name="trainer" size={15} /> שם מאמן/מאמנת</span>
              <input placeholder="שם לתצוגה (עברית/אנגלית)" value={form.trainerName}
                onChange={e => setForm({ ...form, trainerName: e.target.value })} /></label>
            <div className="auth-field"><span>אתה גבר או אישה?</span>
              <div className="row" role="radiogroup" aria-label="מגדר" style={{ gap: 10 }}>
                <button type="button" role="radio" aria-checked={form.gender === 'male'}
                  className={`btn ${form.gender === 'male' ? 'primary' : ''}`}
                  onClick={() => setForm({ ...form, gender: 'male' })}>גבר · מאמן</button>
                <button type="button" role="radio" aria-checked={form.gender === 'female'}
                  className={`btn ${form.gender === 'female' ? 'primary' : ''}`}
                  onClick={() => setForm({ ...form, gender: 'female' })}>אישה · מאמנת</button>
              </div>
            </div>
          </>)}
          {(mode === 'login' || mode === 'register') && (
            <label className="auth-field"><span><Icon name="profile" size={15} /> שם משתמש</span>
              <input placeholder="אנגלית, 3 עד 20 תווים" value={form.username} autoComplete="username"
                onChange={e => setForm({ ...form, username: e.target.value })} /></label>
          )}
          {(mode === 'register' || mode === 'forgot' || mode === 'verify-sent') && (
            <label className="auth-field"><span><Icon name="mail" size={15} /> אימייל
              {mode === 'register' && !config?.emailVerificationRequired ? ' (רשות, לאיפוס סיסמה)' : ''}</span>
              <input type="email" dir="ltr" placeholder="you@example.com" value={form.email}
                autoComplete="email"
                onChange={e => setForm({ ...form, email: e.target.value })}
                onKeyDown={e => e.key === 'Enter' && submit()} /></label>
          )}
          {(mode === 'login' || mode === 'register' || mode === 'reset') && (
            <label className="auth-field"><span><Icon name="lock" size={15} /> {mode === 'reset' ? 'סיסמה חדשה' : 'סיסמה'}</span>
              <input type="password"
                placeholder={mode === 'login' ? 'הסיסמה שלך' : 'לפחות 7 תווים'}
                value={form.password}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                onChange={e => setForm({ ...form, password: e.target.value })}
                onKeyDown={e => e.key === 'Enter' && submit()} /></label>
          )}
          {mode === 'login' && needTotp && (
            <label className="auth-field"><span><Icon name="shield" size={15} /> קוד אימות דו־שלבי</span>
              <input dir="ltr" inputMode="numeric" autoComplete="one-time-code"
                placeholder="123456 או קוד שחזור" value={totpCode} autoFocus
                onChange={e => setTotpCode(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && submit()} /></label>
          )}
          <button className="btn primary big-btn auth-submit"
            disabled={busy || (mode === 'register' && !form.gender)} onClick={submit}>
            {busy ? 'רגע…' : <><Pokeball size={22} /> {submitLabel[mode]}</>}
          </button>
          {mode === 'login' && (
            <button className="link-btn" onClick={() => { setNotice(''); setMode('forgot'); }}>
              שכחתי סיסמה
            </button>
          )}
          {(mode === 'login' || mode === 'register') ? (
            <button className="link-btn" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
              {mode === 'login' ? 'אין לך חשבון? הירשם בחינם' : 'כבר יש חשבון? התחבר'}
            </button>
          ) : (
            <button className="link-btn" onClick={() => { setNotice(''); setMode('login'); }}>
              חזרה להתחברות
            </button>
          )}
          <p className="tiny muted auth-legal">משחק מעריצים לא־מסחרי.<br /><span dir="ltr">Pokémon © Nintendo / Game Freak / Creatures Inc.</span><br />נתוני מינים: <span dir="ltr">PokeAPI</span>.</p>
        </div>
      </div>
    </div>
  );
}

// Account-security panel shown under Settings: email + verification state,
// optional TOTP 2FA enrollment/disable with one-time recovery codes.
function AuthSecurityPanel({ say }: any) {
  const [status, setStatus] = useState<any>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [setup, setSetup] = useState<any>(null);
  const [code, setCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const load = () => api('/api/auth/security').then((s: any) => {
    setStatus(s); setEmail(s.email || '');
  }).catch((e: any) => say(e.message, 'error'));
  useEffect(() => { load(); }, []);
  const act = async (fn: () => Promise<any>, done?: (r: any) => void) => {
    setBusy(true);
    try { const r = await fn(); done?.(r); await load(); }
    catch (e: any) { say(e.message, 'error'); }
    setBusy(false);
  };
  if (!status) return null;
  return (
    <section className="card" style={{ marginTop: 16, padding: 16 }}>
      <h3><Icon name="shield" size={16} /> אבטחת חשבון</h3>
      <p className="muted">
        אימייל: {status.email
          ? <><span dir="ltr">{status.email}</span> — {status.emailVerified ? 'מאומת' : 'טרם אומת'}</>
          : 'לא הוגדר'}
        {!status.emailConfigured && ' · שירות האימייל אינו מוגדר בשרת, לכן לא ניתן לשלוח קישורי אימות/איפוס כרגע'}
        {status.email && !status.emailVerified && status.emailVerificationRequired
          && ' · עד לאימות, ההתחברות הבאה תיחסם'}
      </p>
      <label className="auth-field"><span>כתובת אימייל</span>
        <input type="email" dir="ltr" placeholder="you@example.com" value={email}
          autoComplete="email" onChange={e => setEmail(e.target.value)} /></label>
      <label className="auth-field"><span>סיסמה נוכחית (לאישור שינויים)</span>
        <input type="password" value={password} autoComplete="current-password"
          onChange={e => setPassword(e.target.value)} /></label>
      <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
        <button className="btn" disabled={busy || !email || !password}
          onClick={() => act(() => api('/api/auth/email', { body: { email, password } }),
            r => say(r.verificationSent
              ? 'נשלח קישור אימות לכתובת החדשה'
              : 'הכתובת נשמרה; שירות האימייל אינו מוגדר בשרת'))}>
          שמור אימייל ושלח אימות
        </button>
        {status.email && !status.emailVerified && (
          <button className="btn" disabled={busy}
            onClick={() => act(() => api('/api/auth/email/resend', { body: {} }),
              () => say('קישור אימות נשלח שוב'))}>
            שלח קישור אימות שוב
          </button>
        )}
      </div>
      <hr />
      <p className="muted">אימות דו־שלבי (TOTP): {status.totpEnabled ? 'מופעל' : 'כבוי'}</p>
      {!status.totpEnabled && !setup && (
        <button className="btn" disabled={busy || !password}
          onClick={() => act(() => api('/api/auth/2fa/setup', { body: { password } }),
            r => setSetup(r))}>
          הפעל אימות דו־שלבי
        </button>
      )}
      {!status.totpEnabled && setup && (<>
        <p className="muted">הוסיפו את המפתח לאפליקציית האימות (Google Authenticator וכדומה),
          ואז הזינו את הקוד שהיא מציגה:</p>
        <p dir="ltr" style={{ wordBreak: 'break-all' }}><code>{setup.secret}</code></p>
        <p><a href={setup.otpauthUrl}>פתחו באפליקציית האימות</a></p>
        <label className="auth-field"><span>קוד מהאפליקציה</span>
          <input dir="ltr" inputMode="numeric" autoComplete="one-time-code"
            placeholder="123456" value={code} onChange={e => setCode(e.target.value)} /></label>
        <button className="btn primary" disabled={busy || !code}
          onClick={() => act(() => api('/api/auth/2fa/enable', { body: { code } }),
            r => { setSetup(null); setCode(''); setRecoveryCodes(r.recoveryCodes || []);
              say('אימות דו־שלבי הופעל'); })}>
          אשר והפעל
        </button>
      </>)}
      {recoveryCodes.length > 0 && (<>
        <p><strong>קודי שחזור — שמרו במקום בטוח, הם מוצגים פעם אחת:</strong></p>
        <ul dir="ltr">{recoveryCodes.map(c => <li key={c}><code>{c}</code></li>)}</ul>
      </>)}
      {status.totpEnabled && (<>
        <label className="auth-field"><span>קוד אימות או קוד שחזור (לכיבוי)</span>
          <input dir="ltr" autoComplete="one-time-code" placeholder="123456"
            value={code} onChange={e => setCode(e.target.value)} /></label>
        <button className="btn" disabled={busy || !password || !code}
          onClick={() => act(() => api('/api/auth/2fa/disable', { body: { password, code } }),
            () => { setCode(''); setRecoveryCodes([]); say('אימות דו־שלבי כובה'); })}>
          כבה אימות דו־שלבי
        </button>
      </>)}
    </section>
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
      say('בהצלחה, מאמן! המסע מתחיל');
      refresh();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy(false);
  };
  const pickedSp = picked ? details[picked] : null;
  return (
    <div className="starter-wrap r5-starter">
      <div className="bg-scene" aria-hidden />
      <span className="auth-sparkles" aria-hidden><i /><i /><i /><i /><i /><i /></span>
      <div className="starter-head">
        <span className="starter-professor">
          <img src={trainerSprite('oak')} alt="" onError={(e: any) => { e.currentTarget.src = artwork(151); }} />
        </span>
        <div className="starter-head-text">
          <span className="auth-kicker"><Icon name="sparkle" size={14} /> פרופסור אוק מחכה לך במעבדה</span>
          <h1>בחר את הפוקימון הראשון שלך</h1>
          <p>מכל אחד מ־9 הדורות — זה השותף שילווה אותך לאורך כל המסע.</p>
          <div className="starter-pack">
            <span><img src={itemSprite('poke-ball')} alt="" /> 10 פוקדורים</span>
            <span><img src={itemSprite('potion')} alt="" /> 5 שיקויים</span>
            <span><img src={itemSprite('miracle-seed')} alt="" /> 3 זרעים</span>
          </div>
        </div>
        <span className="starter-head-ghost" aria-hidden><img src={artwork(133)} alt="" /></span>
      </div>
      {Object.entries(boot.starters).map(([gen, ids]: any) => (
        <div key={gen} className="starter-gen">
          <h3><span className="starter-gen-disc"><Pokeball size={17} /></span> {gen}
            <em className="starter-gen-count">{ids.length} שותפים</em></h3>
          <div className="starter-row">
            {ids.map((id: number) => {
              const sp = details[id];
              const typeColor = TYPE_COLOR[(sp?.types || [])[0]] || '#2f7fe0';
              return (
                <button key={id} className={`starter-card ${picked === id ? 'picked' : ''}`}
                  style={{ ['--type' as any]: typeColor }}
                  aria-pressed={picked === id} onClick={() => setPicked(id)}>
                  <span className="starter-card-art">
                    <PokeImg p={sp || { id }} alt={sp ? speciesName(sp) : ''} loading="lazy" />
                  </span>
                  {picked === id && <span className="starter-check"><Icon name="check" size={15} /></span>}
                  <b>{sp ? speciesName(sp) : `#${id}`}</b>
                  {sp && <TypeBadges types={sp.types} />}
                  {sp && <small className="starter-bst">BST <Ltr>{sp.bst}</Ltr></small>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <div className="starter-confirm">
        {pickedSp
          ? <span className="starter-confirm-pick">
              <PokeImg p={pickedSp} alt="" />
              בחרת ב־<b>{speciesName(pickedSp)}</b> — שותף מצוין למסע!</span>
          : <span className="muted">לחץ על פוקימון כדי לבחור אותו</span>}
        <button className="btn primary big-btn starter-go" disabled={!picked || busy} onClick={choose}>
          {busy ? 'רגע…' : <><Pokeball size={22} /> זה השותף שלי!</>}
        </button>
      </div>
    </div>
  );
}

function CreditsView() {
  const [text, setText] = useState('');
  useEffect(() => { fetch('/assets/CREDITS.md').then(r => r.text()).then(setText).catch(() => setText('')); }, []);
  return (
    <div><PageHead theme="credits" title="קרדיטים וזכויות יוצרים" />
      <section className="card">
        <p>משחק מעריצים לא־מסחרי. Pokémon, שמות הפוקימונים והארטוורק © Nintendo / Game Freak / Creatures Inc.
        נתוני מינים ומהלכים: <a href="https://pokeapi.co" target="_blank" rel="noreferrer">PokeAPI</a>.</p>
        <p className="muted">רקעים ודמויות מאמן נאספו מהאינטרנט לשימוש מעריצים לא־מסחרי; המקורות מפורטים למטה. בעל זכויות שמבקש הסרה — נפנה אלינו ונסיר מיד.</p>
        <pre className="credits-pre">{text || 'טוען…'}</pre>
      </section>
    </div>
  );
}
