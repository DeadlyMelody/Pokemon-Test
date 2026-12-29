// Admin panel (owner tools). Server verifies is_admin on every endpoint;
// this view only renders for admins.
import React, { useEffect, useRef, useState } from 'react';
import { FieldTrainersEditor } from './views-field-trainers';
import { StoreEditor } from './views-store';
import { Pager } from './shared-views';
import { api, fmt, fmtDecimal, fmtPercent, timeAgo, pname, ItemIcon, characterSrc, SectionTitle, Empty, Modal, fmtDateTime, RichEditor, RichBody, richTextOf, PageHead, TYPE_HE, TYPE_COLOR, TypeBadges, confirmDialog, promptDialog, SearchBox, FancySelect, OriginBadge, ORIGIN_OPTIONS, Icon, CurrencyIcon, itemSprite, artwork, itemImage, RoleTag, ROLE_HE, roleOfUser, cosmeticLayerSrc } from './lib';

// Living nav cards + hero per tab (same language as the guide redesign):
// real artwork/item sprites in discs, a color and a subtitle per tab.
const TABS: any[] = [
  { id: 'overview', he: 'סקירה', sub: 'דופק האתר חי', item: 'master-ball', color: '#7b2ff7',
    note: 'כל המספרים החיים של האתר במקום אחד — לחץ על כרטיס כדי לקפוץ לניהול שלו.' },
  { id: 'species', he: 'פוקימונים', sub: 'מינים ומיקומים', art: 25, color: '#f7d02c',
    note: 'עריכת מיקום, נדירות וסטטים כשכבה מעל PokeAPI, ויצירת מינים משלך.' },
  { id: 'items', he: 'פריטים', sub: 'קטלוג החנות', item: 'ultra-ball', color: '#2f7fe0',
    note: 'מחירים, סוגים, TM וספרייטים — כל מה שנמכר בחנות ובפרמיום.' },
  { id: 'grant', he: 'הענקה', sub: 'מתנות לשחקנים', item: 'rare-candy', color: '#ff6eb4',
    note: 'מטבעות, פריטים, פוקימון וביצה — לעצמך או לכל שחקן, עם התראה ולוג.' },
  { id: 'rates', he: 'אחוזי הופעה', sub: 'נדירות ומזל', item: 'lucky-egg', color: '#3ddc84',
    note: 'משקלי הופעה במפגשי שדה, שייני ו־Luck Boost יומי — נכנס לתוקף מיד.' },
  { id: 'drops', he: 'דרופים', sub: 'כל מה שנופל בקרבות', item: 'nugget', color: '#d4a017',
    note: 'כסף, זהב, ממתקים, אבני מגה, לוחות, חפצי צורה והתפתחות, אפריקורן ופריטים — סיכויים וכמויות.' },
  { id: 'field-trainers', he: 'מאמני שדה', sub: 'בוטים ושלל', art: 150, color: '#f26430',
    note: 'בוטי מאמן שקופצים בקרבות שדה — צוותים, סיכויים, שלל כסף/זהב והג׳וקר האגדי.' },
  { id: 'characters', he: 'דמויות', sub: 'מאמנים לבחירה', art: 133, color: '#b06ee8',
    note: 'דמויות המאמן שהשחקנים בוחרים בפרופיל שלהם.' },
  { id: 'cosmetics', he: 'קוסמטיקס', sub: 'בגדי מאמן ובונוסים', item: 'lucky-egg', color: '#e64980',
    note: 'קטלוג הבגדים, כמה שחקנים מחזיקים כל פריט, והענקה ידנית.' },
  { id: 'users', he: 'משתמשים', sub: 'חשבונות וצוותים', art: 448, color: '#4da3ff',
    note: 'חיפוש, עריכת מטבעות ודרגה, הענקות, חסימה, השתקה ומחיקה.' },
  { id: 'boosts', he: 'בוסטים', sub: 'אחוזים לכל משתמש', item: 'lucky-egg', color: '#ffb020',
    note: 'כל אחוז ומכפיל של משתמש נבחר — בייס, כל מקור בוסט בנפרד, וסך הכול. לאדמין בלבד.' },
  { id: 'store', he: 'עמוד רכישה', sub: 'חבילות ו־PayPal', item: 'star-piece', color: '#ffb020',
    note: 'חבילות כסף אמיתי: מחירים, תוכן, פעיל/כבוי והזמנות אחרונות. לאדמין בלבד.' },
  { id: 'chat', he: 'צ׳אט', sub: 'הודעות חיות', art: 39, color: '#ff9ec7',
    note: 'ההודעות האחרונות בצ׳אט הכללי — מחיקה, השתקה וניקוי מלא.' },
  { id: 'moderation', he: 'מודרציה', sub: 'צנזורה אוטומטית', item: 'kings-rock', color: '#e64980',
    note: 'תור האירועים שהצנזורה תפסה ורשימת המילים האסורות.' },
  { id: 'settings', he: 'הגדרות משחק', sub: 'מחירים וחוקים', item: 'metal-coat', color: '#54709e',
    note: 'עירייה, גלגל, שדה, מחוזות, סדנה, חווה, PvP, קבוצות ופרסים.' },
  { id: 'news', he: 'חדשות', sub: 'פוסטים והכרזות', item: 'town-map', color: '#ee8130',
    note: 'כתיבה ועריכה של חדשות, יומן שינויים ויומיות בעורך עשיר.' },
  { id: 'bugs', he: 'דיווחי באגים', sub: 'תור טיפול', art: 10, color: '#7ac74c',
    note: 'דיווחי השחקנים לפי סטטוס, עם הערת הנהלה שנשלחת בהתראה.' },
  { id: 'achievements', he: 'הישגים', sub: 'הענקה ואיפוס', item: 'gold-bottle-cap', color: '#ffb020',
    note: 'פתיחת הישג לאיסוף פרס או איפוס הישגים של שחקן.' },
  { id: 'collections', he: 'אוספים', sub: 'ספר האוספים', art: 493, color: '#e6a700',
    note: 'השלמות ספר האוספים שנאספו ואיפוס לפרס חוזר.' },
  { id: 'logs', he: 'לוגים', sub: 'הכול מתועד', item: 'exp-share', color: '#96d9d6',
    note: 'פעולות אדמין, צ׳אט, פורום, שוק, מסחר וקרבות.' },
  { id: 'debug', he: 'דיבאג', sub: 'שגיאות וסיבות', item: 'scope-lens', color: '#e03131',
    note: 'כל שגיאת שרת ולקוח עם סיבה, stack, endpoint ומשתמש — לאדמין בלבד.' },
  { id: 'security', he: 'אבטחה', sub: 'גישות חשודות', item: 'metal-coat', color: '#e03131',
    note: 'חסימות CSRF/CORS, חריגות קצב, כשלונות התחברות, ניסיונות גישה לאדמין וסריקות — לאדמין בלבד.' },
];
const tabMeta = (id: string) => TABS.find(t => t.id === id) || TABS[0];
const stagger = (i: number) => ({ ['--i' as any]: Math.min(i, 24) });
function AdminHero({ tab }: any) {
  const m = tabMeta(tab);
  const src = m.art ? artwork(m.art) : itemSprite(m.item);
  return (
    <div className="guide-hero admin-hero" style={{ ['--tab' as any]: m.color }}>
      <span className="guide-hero-ghost" aria-hidden><img src={src} alt="" /></span>
      <span className="guide-hero-art"><img src={src} alt="" /></span>
      <div className="guide-hero-text">
        <h3>{m.he}</h3>
        <p className="admin-hero-note">{m.note}</p>
      </div>
      <span className="guide-hero-sparkles" aria-hidden><i /><i /><i /><i /><i /></span>
    </div>
  );
}
const Chip = ({ kind = 'off', children }: any) =>
  <span className={`status-chip ${kind}`}>{children}</span>;
const KIND_HE: any = {
  ball: 'כדור תפיסה', heal: 'ריפוי HP', revive: 'החייאה', cure: 'ריפוי סטטוס',
  candy: 'סוכרייה (רמה)', stone: 'אבן התפתחות', seed: 'זרע/חווה', food: 'מזון/אושר', egg: 'ביצה', tm: 'TM/HM (לימוד מהלך)',
  material: 'חומר גלם (אפריקורן)', held: 'פריט החזקה', vitamin: 'ויטמין EV',
};
const dt = (ts: any) => fmtDateTime(ts);
// Inline layout fixes (styles.css owned in parallel — do not rely on it here):
// .admin-form label{display:grid} outranks .check-label{display:inline-flex},
// which stacked checkbox and text on separate rows; force a single row.
const CHECK_LABEL: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 8,
  cursor: 'pointer', minHeight: 24, lineHeight: 1.35 };
const CHECK_INPUT: React.CSSProperties = { width: 18, height: 18, flexShrink: 0, margin: 0 };
const TIME_CELL: React.CSSProperties = { whiteSpace: 'nowrap', flexShrink: 0 };
const ROW_TEXT: React.CSSProperties = { flex: 1, minWidth: 0, overflowWrap: 'anywhere' };
const EXPLAIN: React.CSSProperties = { maxWidth: '100%', height: 'auto', overflow: 'visible',
  whiteSpace: 'normal', overflowWrap: 'break-word', lineHeight: 1.6, boxSizing: 'border-box' };
// Opaque sticky save/cancel bar: fields scroll under it without showing through,
// and its top margin keeps the last fields clear of it at the end of the scroll.
const STICKY_ACTIONS: React.CSSProperties = { position: 'sticky', bottom: 0, zIndex: 2,
  background: '#f2f8ff', padding: '12px 20px', margin: '18px -20px 0',
  borderTop: '1px solid rgba(16,32,74,.14)', boxShadow: '0 -10px 20px rgba(16,32,74,.10)' };

// Tabs a manager (מנהל ראשי) never sees: encounter rates, drops, game
// settings/economy, and the species/item catalogs (appearance + prices).
// The server enforces the same split on every endpoint (roles.ts).
const MANAGER_HIDDEN_TABS = ['rates', 'drops', 'settings', 'species', 'items', 'debug', 'cosmetics', 'field-trainers', 'security', 'boosts', 'store'];
export function AdminView({ ctx }: any) {
  const [tab, setTab] = useState('overview');
  const myRole = roleOfUser(ctx.boot.user);
  const tabs = myRole === 'manager' ? TABS.filter(t => !MANAGER_HIDDEN_TABS.includes(t.id)) : TABS;
  const activeTab = tabs.some(t => t.id === tab) ? tab : 'overview';
  return (
    <div className="admin-page">
      <PageHead theme="admin" title={myRole === 'manager' ? 'פאנל מנהל ראשי' : 'פאנל אדמין'}
        sub={myRole === 'manager'
          ? 'ניהול שחקנים, תוכן וקהילה — סיכויים, דרופים והגדרות קריטיות שמורים לאדמין'
          : 'שליטה מלאה באתר ובמשחק — כל פעולה נרשמת בלוג האדמין'} />
      <nav className="admin-nav" aria-label="מדורי האדמין">
        {tabs.map((t, i) => (
          <button key={t.id} className={`guide-nav-card ${activeTab === t.id ? 'active' : ''}`}
            style={{ ['--tab' as any]: t.color, ...stagger(i) }}
            onClick={() => setTab(t.id)}>
            <span className="guide-nav-art">
              <img src={t.art ? artwork(t.art) : itemSprite(t.item)} alt="" loading="lazy"
                onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
            </span>
            <span className="guide-nav-text"><b>{t.he}</b><small>{t.sub}</small></span>
          </button>))}
      </nav>
      <AdminHero tab={activeTab} />
      {activeTab === 'overview' && <Overview ctx={ctx} go={setTab} />}
      {activeTab === 'species' && <SpeciesAdmin ctx={ctx} />}
      {activeTab === 'items' && <Items ctx={ctx} />}
      {activeTab === 'grant' && <Grant ctx={ctx} />}
      {activeTab === 'rates' && <Rates ctx={ctx} />}
      {activeTab === 'drops' && <DropsAdmin ctx={ctx} />}
      {activeTab === 'field-trainers' && <FieldTrainersEditor say={ctx.say} />}
      {activeTab === 'characters' && <Characters ctx={ctx} />}
      {activeTab === 'cosmetics' && <CosmeticsAdmin ctx={ctx} />}
      {activeTab === 'users' && <Users ctx={ctx} />}
      {activeTab === 'boosts' && <BoostsAdmin ctx={ctx} />}
      {activeTab === 'store' && (
        <section className="card"><StoreEditor say={ctx.say} /></section>)}
      {activeTab === 'chat' && <ChatModeration ctx={ctx} />}
      {activeTab === 'moderation' && <Moderation ctx={ctx} />}
      {activeTab === 'settings' && <GameSettings ctx={ctx} />}
      {activeTab === 'news' && <NewsAdmin ctx={ctx} />}
      {activeTab === 'bugs' && <BugsAdmin ctx={ctx} />}
      {activeTab === 'achievements' && <AchievementsAdmin ctx={ctx} />}
      {activeTab === 'collections' && <CollectionsAdmin ctx={ctx} />}
      {activeTab === 'logs' && <Logs ctx={ctx} />}
      {activeTab === 'debug' && <DebugErrors ctx={ctx} />}
      {activeTab === 'security' && <SecurityEvents ctx={ctx} />}
    </div>
  );
}

function useLoad(path: string, deps: any[] = []) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const seq = useRef(0);
  const load = () => { const mine = ++seq.current; setError(''); return api(path)
    .then((d: any) => { if (seq.current === mine) { setData(d); setError(''); } })
    .catch((e: any) => { if (seq.current === mine) setError(e.message); }); };
  useEffect(() => { load(); }, deps);
  return { data, error, load };
}

function Overview({ ctx, go }: any) {
  const { data, error } = useLoad('/api/admin/overview');
  if (error) return <section className="card"><Empty icon="alert" text={error} /></section>;
  if (!data) return <section className="card">טוען…</section>;
  const stats: any[] = [
    { label: 'משתמשים רשומים', value: data.users, tab: 'users', art: 448, color: '#4da3ff' },
    { label: 'מחוברים עכשיו', value: data.online, tab: 'users', art: 25, color: '#3ddc84', live: true },
    { label: 'פעילים היום', value: data.activeToday, tab: 'users', item: 'lucky-egg', color: '#ffb020' },
    { label: 'אדמינים', value: data.admins, tab: 'users', item: 'master-ball', color: '#7b2ff7' },
    { label: 'מנהלים ראשיים', value: data.managers || 0, tab: 'users', item: 'kings-rock', color: '#b06ee8' },
    { label: 'מפקחים', value: data.moderators || 0, tab: 'users', item: 'exp-share', color: '#0e9f8a' },
    { label: 'חסומים', value: data.banned, tab: 'users', item: 'kings-rock', color: '#e64980' },
    { label: 'פוקימונים בעולם', value: data.pokemon, tab: 'species', art: 151, color: '#ff6eb4' },
    { label: 'הודעות צ׳אט', value: data.chatMessages, tab: 'chat', art: 39, color: '#ff9ec7' },
    { label: 'אשכולות פורום', value: data.forumThreads, tab: 'logs', item: 'town-map', color: '#2f7fe0' },
    { label: 'מודעות שוק פתוחות', value: data.marketOpen, tab: 'logs', item: 'nugget', color: '#f7d02c' },
    { label: 'עסקאות שוק', value: data.marketSold, tab: 'logs', item: 'star-piece', color: '#e6a700' },
    { label: 'מסחרים', value: data.trades, tab: 'logs', item: 'exp-share', color: '#b06ee8' },
    { label: 'קרבות', value: data.battles, tab: 'logs', art: 6, color: '#ee8130' },
    { label: 'פריטים בחנות', value: `${data.itemsActive}/${data.items}`, tab: 'items', item: 'ultra-ball', color: '#2f7fe0' },
    { label: 'דמויות פעילות', value: data.characters, tab: 'characters', art: 133, color: '#b08968' },
    { label: 'מינים מסונכרנים', value: `${data.speciesSynced}/1025`, tab: 'species', art: 493, color: '#7ac74c' },
  ];
  return (
    <>
      <div className="admin-kpi-grid">
        {stats.map((st, i) => (
          <button key={st.label} className="admin-kpi" onClick={() => go(st.tab)}
            style={{ ['--kpi' as any]: st.color, ...stagger(i) }}
            title={`לניהול: ${st.label}`}>
            <span className="admin-kpi-disc">
              <img src={st.art ? artwork(st.art) : itemSprite(st.item)} alt="" loading="lazy"
                onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
            </span>
            <span className="admin-kpi-body">
              <b dir="ltr">{typeof st.value === 'number' ? fmt(st.value) : st.value}</b>
              <small>{st.live && <span className="admin-live-dot" aria-hidden />}{st.label}</small>
            </span>
            <span className="admin-kpi-go" aria-hidden>←</span>
          </button>
        ))}
      </div>
      <div className="admin-two-col">
        <section className="card">
          <SectionTitle icon="sparkle">משתמשים חדשים</SectionTitle>
          {data.recentUsers.map((u: any) => (
            <div key={u.id} className="admin-row">
              <span style={ROW_TEXT}><b>{u.trainer_name}</b> <small className="muted">@{u.username} · דרגה {u.level}</small>
                <RoleTag role={u.role} isAdmin={!!u.is_admin} /></span>
              <small className="muted" style={TIME_CELL}>{timeAgo(u.created_at)}</small>
            </div>
          ))}
        </section>
        <section className="card">
          <SectionTitle icon="list">פעולות אדמין אחרונות</SectionTitle>
          {data.recentLog.length === 0 && <Empty icon="list" text="עוד לא בוצעו פעולות אדמין." />}
          {data.recentLog.map((l: any) => (
            <div key={l.id} className="admin-row">
              <span style={ROW_TEXT}><b>{l.action}</b> <small className="muted">{l.target} · {l.details}</small></span>
              <small className="muted" style={TIME_CELL}>{timeAgo(l.created_at)}</small>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}

const EMPTY_ITEM = { id: '', he: '', en: '', price: 100, gold: 0, kind: 'food', power: 0, desc: '', icon: '', sprite: '', category: '', active: true, sort: 999, move: '', reusable: false, machine: '' };
const ITEMS_PER_PAGE = 18;
function Items({ ctx }: any) {
  const { say, refresh } = ctx;
  const { data, error, load } = useLoad('/api/admin/items');
  const [form, setForm] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [page, setPage] = useState(1);
  if (error) return <section className="card"><Empty icon="alert" text={error} /></section>;
  if (!data) return <section className="card">טוען…</section>;
  const categories = [...new Set(data.items.map((i: any) => i.category || i.kind))];
  const filtered = data.items.filter((i: any) =>
    (catFilter === 'all' || (i.category || i.kind) === catFilter) &&
    (!search || i.he.includes(search) || i.id.includes(search.toLowerCase())
      || (i.en || '').toLowerCase().includes(search.toLowerCase()) || (i.move || '').includes(search.toLowerCase()) || (i.machine || '').toLowerCase().includes(search.toLowerCase())));
  const pages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, pages);
  const items = filtered.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE);
  const save = async () => {
    try {
      if (form.isNew) await api('/api/admin/items', { body: form });
      else await api('/api/admin/items/' + form.id, { method: 'PUT', body: form });
      say('הפריט נשמר ✅'); setForm(null); load(); refresh();
    } catch (e: any) { say(e.message, 'error'); }
  };
  const remove = async (item: any) => {
    if (!await confirmDialog(`למחוק/להשבית את "${item.he}"? אם שחקנים מחזיקים אותו, הוא רק יוסתר מהחנות.`)) return;
    try {
      const r = await api('/api/admin/items/' + item.id, { method: 'DELETE' });
      say(r.mode === 'deleted' ? 'הפריט נמחק 🗑️' : `הפריט הוסתר מהחנות (מוחזק אצל ${r.held} שחקנים) 🙈`);
      load(); refresh();
    } catch (e: any) { say(e.message, 'error'); }
  };
  const toggle = async (item: any) => {
    try {
      await api('/api/admin/items/' + item.id, { method: 'PUT', body: { ...item, active: !item.active } });
      say(item.active ? 'הפריט הוסתר 🙈' : 'הפריט חזר לחנות ✅'); load(); refresh();
    } catch (e: any) { say(e.message, 'error'); }
  };
  return (
    <section className="card">
      <SectionTitle icon="cart" action={
        <button className="btn small primary" onClick={() => setForm({ ...EMPTY_ITEM, isNew: true })}>＋ פריט חדש</button>
      }>קטלוג החנות ({data.items.length})</SectionTitle>
      <div className="admin-filter-row">
        <SearchBox value={search} placeholder="חיפוש פריט / מהלך…"
          onChange={(v: string) => { setSearch(v); setPage(1); }} />
        <FancySelect label="קטגוריה" icon="bag" value={catFilter}
          onChange={(v: string) => { setCatFilter(v); setPage(1); }}
          options={[{ value: 'all', label: 'כל הקטגוריות' },
            ...categories.map((c: any) => ({ value: c, label: c === 'tm' ? 'TM · דור IX' : c }))]} />
      </div>
      <Pager page={safePage} pages={pages} total={filtered.length} perPage={ITEMS_PER_PAGE} setPage={setPage} />
      <div className="admin-table-wrap"><table className="admin-table">
        <thead><tr><th>פריט</th><th>סוג</th><th>מחיר</th><th>עוצמה</th><th>מצב</th><th>פעולות</th></tr></thead>
        <tbody>
          {items.map((i: any) => (
            <tr key={i.id} className={i.active ? '' : 'dim-row'}>
              <td><span className="item-icon small-icon"><ItemIcon item={i} /></span> <b>{i.he}</b>
                <small className="muted block" dir="ltr">{i.en || i.id}</small></td>
              <td><Chip kind="warn">{KIND_HE[i.kind] || i.kind}</Chip></td>
              <td><span className="ach-reward" style={{ padding: '2px 10px' }}><CurrencyIcon kind={i.gold ? 'gold' : 'silver'} size={16} />{i.gold ? i.gold : fmt(i.price)}</span></td>
              <td dir="ltr">{i.power ? fmtDecimal(i.power) : '—'}</td>
              <td>{i.active ? <Chip kind="ok"><span className="dot" />בחנות</Chip> : <Chip kind="off">מוסתר</Chip>}</td>
              <td className="admin-actions">
                <button className="btn small" onClick={() => setForm({ ...i })}>✏️ ערוך</button>
                <button className="btn small ghost" onClick={() => toggle(i)}>{i.active ? 'הסתר' : 'הצג'}</button>
                <button className="btn small ghost danger" onClick={() => remove(i)}>🗑️</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <Pager page={safePage} pages={pages} total={filtered.length} perPage={ITEMS_PER_PAGE} setPage={setPage} />
      {form && (
        <Modal title={form.isNew ? '➕ פריט חדש' : `✏️ עריכת ${form.he}`} onClose={() => setForm(null)} wide>
          <div className="admin-form">
            <label>מזהה (אנגלית, לא ניתן לשינוי אחר כך)
              <input dir="ltr" disabled={!form.isNew} value={form.id}
                onChange={e => setForm({ ...form, id: e.target.value.toLowerCase() })} placeholder="super-ball" /></label>
            <label>שם בעברית
              <input value={form.he} onChange={e => setForm({ ...form, he: e.target.value })} /></label>
            <label>סוג / אפקט
              <select value={form.kind} onChange={e => setForm({ ...form, kind: e.target.value })}>
                {Object.entries(KIND_HE).map(([id, label]: any) => <option key={id} value={id}>{label}</option>)}
              </select></label>
            <label>מחיר כסף
              <input type="number" min="0" value={form.price} onChange={e => setForm({ ...form, price: Number(e.target.value) })} /></label>
            <label>מחיר זהב (0 = לא בפרמיום)
              <input type="number" min="0" value={form.gold} onChange={e => setForm({ ...form, gold: Number(e.target.value) })} /></label>
            <label>עוצמה (כדור: מכפיל תפיסה · ריפוי/מזון: כמות)
              <input type="number" step="0.1" min="0" value={fmtDecimal(form.power)} onChange={e => setForm({ ...form, power: Number(e.target.value) })} /></label>
            <label>שם באנגלית
              <input dir="ltr" value={form.en || ''} onChange={e => setForm({ ...form, en: e.target.value })} placeholder="Poké Ball" /></label>
            <label>ספרייט (כתובת תמונה)
              <input dir="ltr" value={form.sprite || ''} onChange={e => setForm({ ...form, sprite: e.target.value, icon: e.target.value })} placeholder="https://…/items/poke-ball.png" /></label>
            <label>קטגוריה בחנות
              <input value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} placeholder="ball / heal / stone / food / seed" /></label>
            <label>מהלך ללימוד (TM/HM בלבד)
              <input dir="ltr" value={form.move || ''} onChange={e => setForm({ ...form, move: e.target.value.toLowerCase() })} placeholder="flamethrower" /></label>
            <label>מספר TM/HM (למשל TM125)
              <input dir="ltr" value={form.machine || ''} onChange={e => setForm({ ...form, machine: e.target.value.toUpperCase() })} placeholder="TM125" /></label>
            <label className="check-label" style={CHECK_LABEL}>
              <input type="checkbox" style={CHECK_INPUT} checked={!!form.reusable} onChange={e => setForm({ ...form, reusable: e.target.checked })} />
              רב־פעמי (HM)</label>
            <label className="span2">תיאור
              <input value={form.desc} onChange={e => setForm({ ...form, desc: e.target.value })} /></label>
            <label>סדר תצוגה
              <input type="number" value={form.sort} onChange={e => setForm({ ...form, sort: Number(e.target.value) })} /></label>
            <label className="check-label" style={CHECK_LABEL}>
              <input type="checkbox" style={CHECK_INPUT} checked={!!form.active} onChange={e => setForm({ ...form, active: e.target.checked })} />
              מוצג בחנות</label>
          </div>
          <div className="admin-form-actions" style={STICKY_ACTIONS}>
            <button className="btn primary" onClick={save}>💾 שמור פריט</button>
            <button className="btn ghost" onClick={() => setForm(null)}>ביטול</button>
          </div>
        </Modal>
      )}
    </section>
  );
}

function CosmeticsAdmin({ ctx }: any) {
  const { say } = ctx;
  const { data, error, load } = useLoad('/api/admin/cosmetics');
  if (error) return <section className="card"><Empty icon="alert" text={error} /></section>;
  if (!data) return <section className="card">טוען…</section>;
  const grantSelf = async (item: any) => {
    try {
      await api(`/api/admin/users/${ctx.boot.user.id}/cosmetic`, { body: { itemId: item.id, grant: true } });
      say(`${item.he} הוענק לך`, 'success'); load();
    } catch (e: any) { say(e.message, 'error'); }
  };
  return (
    <section className="card">
      <SectionTitle icon="sparkle">בגדי מאמן — {data.withBase} מתוך {data.users} שחקנים בחרו גוף בסיס</SectionTitle>
      <div className="wardrobe-items">
        {data.catalog.map((c: any) => (
          <article key={c.id} className="wardrobe-item">
            <span className="wardrobe-item-art"><img src={cosmeticLayerSrc(c.id, c)} alt={c.he} loading="lazy" /></span>
            <b>{c.he}</b>
            <small className="muted">{c.slot} · +{c.bonusPct}% {c.bonusKind} · {c.gold ? `${c.gold} זהב` : `${fmt(c.silver)} כסף`}</small>
            <span>בבעלות {data.owners[c.id] || 0} שחקנים</span>
            <button onClick={() => grantSelf(c)}>הענק לי</button>
          </article>
        ))}
      </div>
      <p className="muted" style={EXPLAIN}>הענקה לשחקן אחר: דרך endpoint האדמין של המשתמש, או שיוסיף בעתיד למסך המשתמשים. עריכת פריטים, בוסטים וגוף מאמן: בכפתור «עריכת ארון (אדמין)» בעמוד בוטיק המאמנים.</p>
    </section>
  );
}

function Characters({ ctx }: any) {
  const { say, refresh } = ctx;
  const { data, error, load } = useLoad('/api/admin/characters');
  const [form, setForm] = useState<any>(null);
  if (error) return <section className="card"><Empty icon="alert" text={error} /></section>;
  if (!data) return <section className="card">טוען…</section>;
  const save = async () => {
    try {
      if (form.isNew) await api('/api/admin/characters', { body: form });
      else await api('/api/admin/characters/' + form.id, { method: 'PUT', body: form });
      say('הדמות נשמרה ✅'); setForm(null); load(); refresh();
    } catch (e: any) { say(e.message, 'error'); }
  };
  const remove = async (c: any) => {
    if (!await confirmDialog(`למחוק/להשבית את הדמות "${c.label}"?`)) return;
    try {
      const r = await api('/api/admin/characters/' + c.id, { method: 'DELETE' });
      say(r.mode === 'deleted' ? 'הדמות נמחקה 🗑️' : `הדמות הושבתה (${r.users} שחקנים משתמשים בה) 🙈`);
      load(); refresh();
    } catch (e: any) { say(e.message, 'error'); }
  };
  return (
    <section className="card">
      <SectionTitle icon="trainer" action={
        <button className="btn small primary" onClick={() => setForm({ id: '', label: '', imageUrl: '', active: true, sort: 999, isNew: true })}>＋ דמות חדשה</button>
      }>דמויות מאמן לבחירת השחקנים</SectionTitle>
      <div className="admin-char-grid">
        {data.characters.map((c: any, i: number) => (
          <div key={c.id} className={`admin-char ${c.active ? '' : 'dim-row'}`} style={stagger(i)}>
            <img src={characterSrc(c)} alt={c.label} loading="lazy" />
            <b>{c.label}</b>
            <small className="muted" dir="ltr">{c.id}</small>
            <small className="muted">{c.users} שחקנים</small>{c.active ? <Chip kind="ok"><span className="dot" />פעילה</Chip> : <Chip kind="off">מושבתת</Chip>}
            <div className="admin-actions">
              <button className="btn small" onClick={() => setForm({ ...c })}>✏️ ערוך</button>
              <button className="btn small ghost danger" onClick={() => remove(c)}>🗑️</button>
            </div>
          </div>
        ))}
      </div>
      {form && (
        <Modal title={form.isNew ? '➕ דמות חדשה' : `✏️ עריכת ${form.label}`} onClose={() => setForm(null)}>
          <div className="admin-form">
            <label>מזהה (אנגלית)
              <input dir="ltr" disabled={!form.isNew} value={form.id}
                onChange={e => setForm({ ...form, id: e.target.value.toLowerCase() })} placeholder="trainer-ash" /></label>
            <label>שם לתצוגה
              <input value={form.label} onChange={e => setForm({ ...form, label: e.target.value })} /></label>
            <label className="span2">כתובת תמונה (PNG שקוף מומלץ)
              <input dir="ltr" value={form.imageUrl} onChange={e => setForm({ ...form, imageUrl: e.target.value })}
                placeholder="https://…/trainer.png" /></label>
            {form.imageUrl && <img className="admin-char-preview" src={characterSrc(form)} alt="" />}
            <label>סדר תצוגה
              <input type="number" value={form.sort} onChange={e => setForm({ ...form, sort: Number(e.target.value) })} /></label>
            <label className="check-label" style={CHECK_LABEL}>
              <input type="checkbox" style={CHECK_INPUT} checked={!!form.active} onChange={e => setForm({ ...form, active: e.target.checked })} />
              פעילה לבחירה</label>
          </div>
          <div className="admin-form-actions" style={STICKY_ACTIONS}>
            <button className="btn primary" onClick={save}>💾 שמור דמות</button>
            <button className="btn ghost" onClick={() => setForm(null)}>ביטול</button>
          </div>
        </Modal>
      )}
    </section>
  );
}

// Per-user boosts breakdown (admin only): search a user, then every
// percentage/multiplier with base + each source + total, grouped.
function BoostsAdmin({ ctx }: any) {
  const [search, setSearch] = useState('');
  const { data: list, error: listError } = useLoad(
    '/api/admin/users?search=' + encodeURIComponent(search), [search]);
  const [selected, setSelected] = useState<string | null>(null);
  const users: any[] = list?.users || [];
  const activeId = selected && users.some(u => u.id === selected)
    ? selected : (users.find(u => u.username === 'Melody')?.id || users[0]?.id || null);
  const { data, error } = useLoad(
    activeId ? `/api/admin/users/${activeId}/boosts` : '/api/admin/users/__none__/boosts',
    [activeId]);
  if (listError) return <section className="card"><Empty icon="alert" text={listError} /></section>;
  return (
    <section className="card">
      <SectionTitle icon="sparkle">בוסטים לכל משתמש</SectionTitle>
      <p className="muted" style={EXPLAIN}>
        כל שורה: בייס, כל מקור בוסט בנפרד, וסך הכול — באותן נוסחאות שהמשחק עצמו מגלגל.
      </p>
      <div className="admin-filter-row">
        <SearchBox value={search} placeholder="חיפוש לפי שם משתמש / שם מאמן…"
          onChange={(v: string) => { setSearch(v); setSelected(null); }} />
      </div>
      {!list ? 'טוען…' : users.length === 0 ? (
        <Empty icon="team" text="לא נמצא משתמש כזה" />
      ) : (
        <div className="admin-filter-row" style={{ flexWrap: 'wrap', gap: 8 }}>
          {users.slice(0, 24).map((u: any) => (
            <button key={u.id}
              className={`btn small ${u.id === activeId ? 'primary' : ''}`}
              onClick={() => setSelected(u.id)}>
              {u.trainerName} <span dir="ltr">@{u.username}</span>
            </button>
          ))}
        </div>
      )}
      {error && activeId ? <Empty icon="alert" text={error} /> : !data || data.user?.id !== activeId ? (
        activeId ? <p className="muted">טוען בוסטים…</p> : null
      ) : (
        <>
          <h3 style={{ margin: '14px 0 4px' }}>
            {data.user.trainerName} <span dir="ltr">@{data.user.username}</span>
            {' '}· דרגה {data.user.level}
          </h3>
          {(() => {
            // Summary strip: final totals only (after every boost) for
            // encounters + drops, before the full breakdown tables.
            const pick = (catId: string, keep: (r: any) => boolean) =>
              (data.categories.find((c: any) => c.id === catId)?.rows || [])
                .filter(keep);
            const enc = pick('encounters', (r: any) =>
              !r.label.startsWith('משקל מפגש'));
            const drops = pick('drops', (r: any) =>
              String(r.total).includes('%'));
            const trainers = pick('field-trainers', (r: any) =>
              r.label.startsWith('מפגש מאמן') || r.label.startsWith('ג׳וקר'));
            const short = (label: string) => label
              .replace(/^מפגש /, '').replace(/ בקרב שדה.*$/, '')
              .replace(/ — סיכוי נפילה$/, '');
            const group = (title: string, rows: any[]) => rows.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <b>{title}</b>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                  {rows.map((r: any, i: number) => (
                    <span key={i} className="pill"
                      style={{ padding: '6px 12px', fontSize: 14,
                        background: '#10204a', color: '#eaf2ff',
                        border: '1px solid rgba(255,176,32,.55)',
                        borderRadius: 999 }}>
                      {short(r.label)}: <b dir="ltr">
                        {String(r.total).match(/[\d.]+%/)?.[0] || r.total}</b>
                    </span>))}
                </div>
              </div>);
            return (
              <div style={{ marginTop: 8 }}>
                {group('סיכויי מפגש — סך הכול אחרי כל הבוסטים', [...enc, ...trainers])}
                {group('סיכויי דרופ — סך הכול אחרי כל הבוסטים', drops)}
              </div>);
          })()}
          {data.categories.map((cat: any) => (
            <div key={cat.id} style={{ marginTop: 18 }}>
              <SectionTitle icon="bolt">{cat.he}</SectionTitle>
              <div className="admin-table-wrap"><table className="admin-table">
                <thead><tr><th>מה</th><th>בייס</th><th>מקורות בוסט</th><th>סך הכול</th></tr></thead>
                <tbody>
                  {cat.rows.map((r: any, i: number) => (
                    <tr key={i}>
                      <td><b>{r.label}</b>
                        {r.note && <small className="muted block">{r.note}</small>}</td>
                      <td dir="ltr" style={{ textAlign: 'end' }}>{r.base}</td>
                      <td>{r.sources.length === 0
                        ? <span className="muted">—</span>
                        : r.sources.map((s: any, j: number) => (
                          <div key={j}>{s.label}: <b dir="ltr">{s.value}</b></div>))}</td>
                      <td dir="ltr" style={{ textAlign: 'end' }}><b>{r.total}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </div>
          ))}
        </>
      )}
    </section>
  );
}

function Users({ ctx }: any) {
  const { say, refresh } = ctx;
  const [search, setSearch] = useState('');
  const { data, error, load } = useLoad('/api/admin/users?search=' + encodeURIComponent(search), [search]);
  const [selected, setSelected] = useState<string | null>(null);
  if (error) return <section className="card"><Empty icon="alert" text={error} /></section>;
  return (
    <section className="card">
      <SectionTitle icon="team">משתמשים{data ? ` (${data.users.length})` : ''}</SectionTitle>
      <div className="admin-filter-row">
        <SearchBox value={search} placeholder="חיפוש לפי שם משתמש / שם מאמן…"
          onChange={(v: string) => setSearch(v)} />
      </div>
      {!data ? 'טוען…' : (
        <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr><th>משתמש</th><th>דרגה</th><th>מטבעות</th><th>פוקימונים</th><th>סטטוס</th><th>פעילות אחרונה</th><th /></tr></thead>
          <tbody>
            {data.users.map((u: any) => (
              <tr key={u.id} className={u.banned ? 'dim-row' : ''}>
                <td><b>{u.trainerName}</b> <RoleTag role={u.role} isAdmin={u.isAdmin} />
                  <small className="muted block" dir="ltr">@{u.username}</small></td>
                <td>{u.level}</td>
                <td><span className="ach-reward" style={{ padding: '2px 10px' }}><CurrencyIcon kind="silver" size={15} />{fmt(u.silver)}</span>{' '}<span className="ach-reward gold" style={{ padding: '2px 10px' }}><CurrencyIcon kind="gold" size={15} />{u.gold}</span></td>
                <td>{u.pokemonCount}</td>
                <td>{u.banned ? <Chip kind="bad">חסום</Chip> : u.mutedUntil > Date.now() ? <Chip kind="warn">מושתק</Chip> : u.online ? <Chip kind="ok"><span className="dot" />מחובר</Chip> : <Chip kind="off">לא מחובר</Chip>}</td>
                <td>{timeAgo(u.lastSeen)}</td>
                <td><button className="btn small primary" onClick={() => setSelected(u.id)}>ניהול</button></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
      {selected && <UserDetail ctx={ctx} userId={selected} close={() => setSelected(null)} reloadList={load} />}
    </section>
  );
}

function UserDetail({ ctx, userId, close, reloadList }: any) {
  const { say, refresh, boot } = ctx;
  const { data, error, load } = useLoad('/api/admin/users/' + userId);
  const [edit, setEdit] = useState<any>(null);
  const [grant, setGrant] = useState<any>({ speciesId: 25, level: 5, shiny: false, gender: '' });
  const [give, setGive] = useState({ itemId: 'poke-ball', qty: 1 });
  useEffect(() => { if (data?.user) setEdit({ ...data.user }); }, [data?.user?.id]);
  if (error) return <Modal title="משתמש" onClose={close}><Empty icon="alert" text={error} /></Modal>;
  if (!data || !edit) return <Modal title="משתמש" onClose={close}>טוען…</Modal>;
  const u = data.user;
  const isSelf = u.id === boot.user.id;
  const act = async (fn: () => Promise<any>, msg: string) => {
    try { await fn(); say(msg); load(); reloadList(); refresh(); }
    catch (e: any) { say(e.message, 'error'); }
  };
  const save = () => act(() => api('/api/admin/users/' + u.id, {
    method: 'PUT',
    body: { silver: edit.silver, gold: edit.gold, candies: edit.candies, level: edit.level, trainerName: edit.trainerName,
      pcCapacityOverride: edit.pcCapacityOverride },
  }), 'המשתמש עודכן ✅');
  const deleteUser = async () => {
    const typed = await promptDialog(`מחיקת משתמש היא לצמיתות ומוחקת את כל הנתונים שלו. להמשך הקלד את שם המשתמש המדויק: ${u.username}`,
      { title: 'מחיקת משתמש לצמיתות', placeholder: u.username, confirmText: 'המשך' });
    if (typed !== u.username) { if (typed != null) say('המחיקה בוטלה — השם לא תאם'); return; }
    if (!await confirmDialog(`בטוח לגמרי? למחוק את ${u.username} לצמיתות?`, { confirmText: 'מחק לצמיתות' })) return;
    try {
      await api('/api/admin/users/' + u.id, { method: 'DELETE', body: { confirm: u.username } });
      say('המשתמש נמחק 🗑️'); close(); reloadList(); refresh();
    } catch (e: any) { say(e.message, 'error'); }
  };
  return (
    <Modal title={`👤 ${u.trainerName} (@${u.username})`} onClose={close} wide>
      <p className="muted">
        נרשם {dt(u.createdAt)} · פעילות אחרונה {dt(u.lastSeen)} · {u.region} ·
        תגים {u.badges.length}/8 · ניצחונות {u.stats.wins || 0} · תפיסות {u.stats.catches || 0}
        {ROLE_HE[u.role] && ` · 🛡️ ${ROLE_HE[u.role]}`}{u.banned && ' · 🚫 חסום'}
        {u.mutedUntil > Date.now() && ` · 🔇 מושתק עד ${dt(u.mutedUntil)}`}
      </p>
      <div className="admin-form">
        <label>שם מאמן<input value={edit.trainerName} onChange={e => setEdit({ ...edit, trainerName: e.target.value })} /></label>
        <label>דרגה<input type="number" min="1" max="100" value={edit.level} onChange={e => setEdit({ ...edit, level: Number(e.target.value) })} /></label>
        <label>🪙 כסף<input type="number" min="0" value={edit.silver} onChange={e => setEdit({ ...edit, silver: Number(e.target.value) })} /></label>
        <label>⭐ זהב<input type="number" min="0" value={edit.gold} onChange={e => setEdit({ ...edit, gold: Number(e.target.value) })} /></label>
        <label>🍬 ממתקים<input type="number" min="0" value={edit.candies} onChange={e => setEdit({ ...edit, candies: Number(e.target.value) })} /></label>
        <label>קיבולת PC אישית (-1 = רגיל: בסיס+הרחבות, עכשיו +{u.pcSlotsExtra})
          <input type="number" min="-1" value={edit.pcCapacityOverride ?? -1}
            onChange={e => setEdit({ ...edit, pcCapacityOverride: Number(e.target.value) })} /></label>
      </div>
      <div className="admin-form-actions" style={STICKY_ACTIONS}>
        <button className="btn primary" onClick={save}>💾 שמור שינויים</button>
        {!isSelf && roleOfUser(boot.user) === 'admin' && (
          <FancySelect label="תפקיד צוות" icon="shield" value={u.role || 'player'}
            options={[{ value: 'player', label: 'שחקן (בלי תפקיד)' },
              { value: 'moderator', label: '🛡️ מפקח — צ׳אט ופורום בלבד' },
              { value: 'manager', label: '👑 מנהל ראשי — פאנל בלי הגדרות קריטיות' },
              { value: 'admin', label: '⭐ אדמין — הכול' }]}
            onChange={async (role: string) => {
              if (role === (u.role || 'player')) return;
              if (!await confirmDialog(
                `לשנות את התפקיד של ${u.username} ל־${ROLE_HE[role] || 'שחקן'}?`,
                { confirmText: 'שנה תפקיד' })) return;
              act(() => api('/api/admin/users/' + u.id, { method: 'PUT', body: { role } }),
                `התפקיד עודכן: ${ROLE_HE[role] || 'שחקן'} 🛡️`);
            }} />)}
        {!isSelf && <button className="btn danger" onClick={async () => {
          if (u.banned || await confirmDialog(`לחסום את ${u.username}? הוא ינותק ולא יוכל להתחבר.`, { confirmText: 'חסום' }))
            act(() => api('/api/admin/users/' + u.id, { method: 'PUT', body: { banned: !u.banned } }),
              u.banned ? 'החסימה בוטלה ✅' : 'המשתמש נחסם 🚫');
        }}>{u.banned ? 'בטל חסימה' : '🚫 חסום'}</button>}
        <button className="btn" onClick={() => act(() =>
          api('/api/admin/users/' + u.id, { method: 'PUT', body: { mutedMinutes: u.mutedUntil > Date.now() ? 0 : 60 } }),
          u.mutedUntil > Date.now() ? 'ההשתקה בוטלה 🔊' : 'הושתק מהצ׳אט לשעה 🔇')}>
          {u.mutedUntil > Date.now() ? '🔊 בטל השתקה' : '🔇 השתק שעה'}</button>
        <button className="btn" onClick={() => act(() =>
          api(`/api/admin/users/${u.id}/disconnect`, { body: {} }), 'כל החיבורים בוטלו 🔌')}>
          🔌 נתק חיבורים</button>
        {!isSelf && roleOfUser(boot.user) === 'admin' && <button className="btn danger" onClick={deleteUser}>🗑️ מחק משתמש</button>}
      </div>

      <h4>הענקת פוקימון / פריט</h4>
      <div className="admin-form">
        <label>מספר מין (1–1025)<input type="number" min="1" max="1025" value={grant.speciesId}
          onChange={e => setGrant({ ...grant, speciesId: Number(e.target.value) })} /></label>
        <label>רמה<input type="number" min="1" max="100" value={grant.level}
          onChange={e => setGrant({ ...grant, level: Number(e.target.value) })} /></label>
        <label className="check-label" style={CHECK_LABEL}><input type="checkbox" style={CHECK_INPUT} checked={grant.shiny}
          onChange={e => setGrant({ ...grant, shiny: e.target.checked })} /> שייני ✨</label>
        <label>מגדר
          <select value={grant.gender} onChange={e => setGrant({ ...grant, gender: e.target.value })}>
            <option value="">אקראי לפי מין</option>
            <option value="male">♂ זכר</option>
            <option value="female">♀ נקבה</option>
            <option value="genderless">⚲ חסר־מין</option>
          </select></label>
        <button className="btn primary" onClick={() => act(() =>
          api(`/api/admin/users/${u.id}/grant-pokemon`, { body: grant }), 'הפוקימון הוענק 🎁')}>
          הענק פוקימון</button>
        <label>פריט
          <select value={give.itemId} onChange={e => setGive({ ...give, itemId: e.target.value })}>
            {Object.values(ctx.boot.items).map((i: any) => <option key={i.id} value={i.id}>{i.he}</option>)}
          </select></label>
        <label>כמות (שלילי = הסרה)<input type="number" value={give.qty}
          onChange={e => setGive({ ...give, qty: Number(e.target.value) })} /></label>
        <button className="btn" onClick={() => act(() =>
          api(`/api/admin/users/${u.id}/give-item`, { body: give }), 'המלאי עודכן 🎒')}>
          עדכן מלאי</button>
      </div>

      <h4>צוות ({data.team.length}) ו־PC ({data.pc.length})</h4>
      <div className="admin-poke-list">
        {[...data.team, ...data.pc].map((p: any) => (
          <div key={p.id} className="admin-row">
            <span><img className="admin-mini-sprite" src={p.sprite} alt="" /> <b>{pname(p)}</b>
              <small className="muted"> Lv.{p.level} · {p.location === 'team' ? 'צוות' : 'PC'} · IV {fmtPercent(p.ivPercent, 0)}{p.shiny ? ' ✨' : ''} · HP {p.hp}/{p.maxHp}</small></span>
            <span className="admin-actions">
              <OriginBadge p={p} className="admin-origin-badge" />
              <FancySelect label="מקור לכידה" icon="target" value={p.origin || ''}
                options={ORIGIN_OPTIONS}
                onChange={(origin: string) => act(() =>
                  api('/api/admin/pokemon/' + p.id, { method: 'PUT', body: { origin } }), 'מקור הלכידה עודכן 🔴')} />
              <FancySelect label="מגדר" icon="heart" value={p.gender || 'genderless'}
                options={[{ value: 'male', label: '♂ זכר' }, { value: 'female', label: '♀ נקבה' },
                  { value: 'genderless', label: '⚲ חסר־מין' }]}
                onChange={(gender: string) => act(() =>
                  api('/api/admin/pokemon/' + p.id, { method: 'PUT', body: { gender } }), 'המגדר עודכן')} />
              <button className="btn small ghost" onClick={async () => {
                const lvl = await promptDialog(`רמה חדשה ל${pname(p)} (1–100):`,
                  { title: 'עריכת רמה', defaultValue: String(p.level) });
                if (lvl) act(() => api('/api/admin/pokemon/' + p.id, { method: 'PUT', body: { level: Number(lvl), heal: true } }), 'הרמה עודכנה ✅');
              }}>רמה</button>
              <button className="btn small ghost" onClick={() => act(() =>
                api('/api/admin/pokemon/' + p.id, { method: 'PUT', body: { heal: true } }), 'רופא ❤️')}>רפא</button>
              <button className="btn small ghost" onClick={async () => {
                const cur = ['hp','atk','def','spa','spd','spe'].map(k => p.evs?.[k] || 0).join(',');
                const v = await promptDialog(`EV ל${pname(p)} — HP,התקפה,הגנה,התקפה מיוחדת,הגנה מיוחדת,מהירות (עד 252/510):`,
                  { title: 'עריכת EV', defaultValue: cur });
                if (v == null) return;
                const n = v.split(',').map((x: string) => Number(x.trim()) || 0);
                const evs = { hp: n[0] || 0, atk: n[1] || 0, def: n[2] || 0, spa: n[3] || 0, spd: n[4] || 0, spe: n[5] || 0 };
                act(() => api('/api/admin/pokemon/' + p.id, { method: 'PUT', body: { evs } }), 'ה-EV עודכן 💪');
              }}>EV {p.evTotal || 0}</button>
              <button className="btn small ghost danger" onClick={async () => {
                if (await confirmDialog(`למחוק את ${pname(p)} של ${u.username}?`, { confirmText: 'מחק' }))
                  act(() => api('/api/admin/pokemon/' + p.id, { method: 'DELETE' }), 'הפוקימון נמחק 🗑️');
              }}>🗑️</button>
            </span>
          </div>
        ))}
        {data.team.length + data.pc.length === 0 && <Empty icon="target" text="אין פוקימונים." />}
      </div>

      <h4>מלאי</h4>
      <p>{data.inventory.length
        ? data.inventory.map((i: any) => `${i.he} ×${i.qty}`).join(' · ')
        : 'התיק ריק.'}</p>
      {!!data.chat.length && <>
        <h4>הודעות צ׳אט אחרונות</h4>
        {data.chat.map((m: any) => (
          <div key={m.id} className="admin-row"><span style={ROW_TEXT}>{m.body}</span><small className="muted" dir="ltr" style={TIME_CELL}>{dt(m.created_at)}</small></div>
        ))}
      </>}
    </Modal>
  );
}

function ChatModeration({ ctx }: any) {
  const { say, boot } = ctx;
  const { data, error, load } = useLoad('/api/admin/chat');
  if (error) return <section className="card"><Empty icon="alert" text={error} /></section>;
  if (!data) return <section className="card">טוען…</section>;
  const act = async (fn: () => Promise<any>, msg: string) => {
    try { await fn(); say(msg); load(); } catch (e: any) { say(e.message, 'error'); }
  };
  return (
    <section className="card">
      <SectionTitle icon="chat" action={roleOfUser(boot.user) === 'admin' ? (
        <button className="btn small danger" onClick={async () => {
          if (await confirmDialog('לנקות את כל הצ׳אט? כל ההודעות יימחקו.', { confirmText: 'נקה הכול' }))
            act(() => api('/api/admin/chat/clear', { body: { confirm: 'CLEAR' } }), 'הצ׳אט נוקה 🧹');
        }}>🧹 נקה צ׳אט</button>) : undefined
      }>ניהול צ׳אט ({data.messages.length} הודעות אחרונות)</SectionTitle>
      {!!data.muted.length && <p className="muted">🔇 מושתקים כרגע: {data.muted.map((m: any) =>
        `${m.trainer_name} (@${m.username}) עד ${dt(m.muted_until)}`).join(' · ')}</p>}
      {data.messages.map((m: any) => (
        <div key={m.id} className="admin-row">
          <span><b>{m.username}</b>{m.kind === 'system' ? ' 📢' : ''} <span>{m.body}</span>
            <small className="muted block">{dt(m.created_at)}</small></span>
          <span className="admin-actions">
            {m.user_id && <button className="btn small ghost" onClick={() => act(() =>
              api('/api/admin/users/' + m.user_id, { method: 'PUT', body: { mutedMinutes: 60 } }),
              `${m.username} הושתק לשעה 🔇`)}>🔇 שעה</button>}
            <button className="btn small ghost danger" onClick={() => act(() =>
              api('/api/admin/chat/' + m.id, { method: 'DELETE' }), 'ההודעה נמחקה 🗑️')}>🗑️ מחק</button>
          </span>
        </div>
      ))}
      {data.messages.length === 0 && <Empty icon="chat" text="אין הודעות בצ׳אט." />}
    </section>
  );
}

function DebugErrors({ ctx }: any) {
  const { say } = ctx;
  const [source, setSource] = useState('');
  const [qText, setQText] = useState('');
  const [open, setOpen] = useState('');
  const path = `/api/admin/debug/errors?source=${source}&q=${encodeURIComponent(qText)}`;
  const { data, error, load } = useLoad(path, [source]);
  const clear = async () => {
    if (!await confirmDialog('לנקות את כל לוג השגיאות?', { confirmText: 'נקה' })) return;
    try { await api('/api/admin/debug/errors', { method: 'DELETE' }); say('לוג השגיאות נוקה'); load(); }
    catch (e: any) { say(e.message, 'error'); }
  };
  const count24 = (s: string) => Number(data?.counts?.find((c: any) => c.source === s)?.c || 0);
  return (
    <section className="card">
      <SectionTitle icon="alert">דיבאגר — שגיאות שרת ולקוח</SectionTitle>
      <p className="muted">ב־24 השעות האחרונות: שרת {count24('server')} · לקוח {count24('client')}.
        כל שגיאה נרשמת כאן עם הסיבה, לא בפופאפ לשחקן.</p>
      <div className="chips">
        {[['', 'הכול'], ['server', 'שרת'], ['client', 'לקוח']].map(([id, label]) => (
          <button key={id} className={`chip btn-chip ${source === id ? 'active' : ''}`}
            onClick={() => setSource(id)}>{label}</button>))}
        <button className="chip btn-chip" onClick={load}>↻ רענן</button>
        <button className="chip btn-chip" onClick={clear}>נקה לוג</button>
      </div>
      <SearchBox value={qText} onChange={setQText} placeholder="חיפוש בהודעה / endpoint / משתמש…" />
      <button className="btn small" onClick={load} style={{ marginTop: 8 }}>חפש</button>
      {!!data?.top?.length && <div style={{ marginTop: 12 }}>
        <b>השגיאות הנפוצות:</b>
        {data.top.map((t: any) => (
          <div key={t.fingerprint} className="admin-row">
            <span style={ROW_TEXT}><b>×{t.c}</b> {t.message} <span className="muted" dir="ltr">{t.endpoint}</span></span>
            <small className="muted" dir="ltr" style={TIME_CELL}>{dt(t.last)}</small>
          </div>))}
      </div>}
      {error ? <Empty icon="alert" text={error} /> : !data ? 'טוען…'
        : data.rows.length === 0 ? <Empty icon="check" text="אין שגיאות. הכול נקי." />
        : data.rows.map((r: any) => (
          <div key={r.id} className="admin-row" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <span style={ROW_TEXT}>
              <Chip kind={r.source === 'server' ? 'bad' : 'warn'}>{r.source === 'server' ? 'שרת' : 'לקוח'}</Chip>{' '}
              <b>{r.message}</b><br />
              <span className="muted" dir="ltr">{r.method} {r.endpoint} {r.status || ''}</span>
              <span className="muted"> · {r.username || 'אורח'}{r.page ? ` · ${r.page}` : ''}</span>
              {open === r.id && <>
                {!!r.stack && <pre dir="ltr" style={{ whiteSpace: 'pre-wrap', fontSize: 12,
                  background: 'rgba(16,32,74,.06)', padding: 10, borderRadius: 10 }}>{r.stack}</pre>}
                {!!r.context && r.context !== '{}' && <pre dir="ltr" style={{ whiteSpace: 'pre-wrap',
                  fontSize: 12, background: 'rgba(16,32,74,.06)', padding: 10, borderRadius: 10 }}>{r.context}</pre>}
              </>}
            </span>
            <span className="admin-actions" style={{ flexShrink: 0, flexWrap: 'nowrap' }}>
              <small className="muted" dir="ltr" style={TIME_CELL}>{dt(r.created_at)}</small>
              <button className="btn small ghost" onClick={() => setOpen(open === r.id ? '' : r.id)}>
                {open === r.id ? 'סגור' : 'פירוט'}</button>
            </span>
          </div>))}
    </section>
  );
}

const SECURITY_TYPE_HE: any = {
  csrf_blocked: 'חסימת CSRF', cors_blocked: 'חסימת CORS', rate_limited: 'חריגת קצב',
  auth_failed: 'כשלון התחברות', admin_forbidden: 'גישה לאדמין נדחתה',
  suspicious_burst: 'פרץ בקשות חשוד', scanner_probe: 'סריקת קבצים',
};
function SecurityEvents({ ctx }: any) {
  const { say } = ctx;
  const [type, setType] = useState('');
  const { data, error, load } = useLoad(
    '/api/admin/security/events' + (type ? '?type=' + type : ''), [type]);
  const clear = async () => {
    if (!await confirmDialog('לנקות את לוג האבטחה?', { confirmText: 'נקה' })) return;
    try { await api('/api/admin/security/events', { method: 'DELETE' }); say('לוג האבטחה נוקה'); load(); }
    catch (e: any) { say(e.message, 'error'); }
  };
  const s = data?.summary;
  return (
    <section className="card">
      <SectionTitle icon="alert">אבטחה — גישות חשודות</SectionTitle>
      <p className="muted">ב־24 השעות האחרונות (מאז הפעלת השרת): {s?.total24h || 0} אירועים
        {s?.byType && Object.entries(s.byType).map(([t, c]: any) =>
          ` · ${SECURITY_TYPE_HE[t] || t}: ${c}`).join('')}.
        {data && !data.persisted ? ' הלוג נשמר כרגע בזיכרון בלבד.' : ''}
        {data?.allowedOrigins?.length
          ? ` מקורות חיצוניים מורשים: ${data.allowedOrigins.join(', ')}`
          : ' אין מקורות חיצוניים מורשים (רק האתר עצמו).'}</p>
      {!!s?.topIps?.length && <p className="muted">כתובות בולטות:{' '}
        {s.topIps.map((t: any) => `${t.ip} (${t.hits})`).join(' · ')}</p>}
      <div className="chips">
        {[['', 'הכול'], ...Object.entries(SECURITY_TYPE_HE)].map(([id, label]: any) => (
          <button key={id} className={`chip btn-chip ${type === id ? 'active' : ''}`}
            onClick={() => setType(id)}>{label}</button>
        ))}
        <button className="chip btn-chip" onClick={load}>↻ רענן</button>
        <button className="chip btn-chip" onClick={clear}>נקה לוג</button>
      </div>
      {error ? <Empty icon="alert" text={error} /> : !data ? 'טוען…'
        : data.rows.length === 0 ? <Empty icon="check" text="אין אירועי אבטחה. הכול שקט." />
        : data.rows.map((r: any) => (
          <div key={r.id} className="admin-row" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <span style={ROW_TEXT}>
              <Chip kind={r.severity === 'high' ? 'bad' : r.severity === 'medium' ? 'warn' : 'off'}>
                {SECURITY_TYPE_HE[r.type] || r.type}</Chip>{' '}
              {r.hits > 1 && <b>×{r.hits} </b>}
              <span className="muted" dir="ltr">{r.method} {r.path}</span>
              <span className="muted"> · {r.username || 'אורח'} · </span>
              <span className="muted" dir="ltr">{r.ip}</span>
              {r.origin && <span className="muted" dir="ltr"> · {r.origin}</span>}
              {r.details && <><br /><small className="muted" dir="ltr">{r.details}</small></>}
            </span>
            <small className="muted" dir="ltr" style={TIME_CELL}>{dt(r.lastAt)}</small>
          </div>
        ))}
    </section>
  );
}

const LOG_TYPES: any[] = [
  ['admin', 'פעולות אדמין', '#7b2ff7'], ['chat', 'צ׳אט', '#ff6eb4'], ['forum', 'פורום', '#2f7fe0'],
  ['market', 'שוק', '#e6a700'], ['trades', 'מסחר', '#b06ee8'], ['battles', 'קרבות', '#ee8130'],
];
function Logs({ ctx }: any) {
  const { say } = ctx;
  const [type, setType] = useState('admin');
  const { data, error, load } = useLoad('/api/admin/logs?type=' + type, [type]);
  const delThread = async (t: any) => {
    if (!await confirmDialog(`למחוק את האשכול "${t.title}" וכל התגובות?`, { confirmText: 'מחק' })) return;
    try { await api('/api/admin/forum/threads/' + t.id, { method: 'DELETE' }); say('האשכול נמחק 🗑️'); load(); }
    catch (e: any) { say(e.message, 'error'); }
  };
  const line = (r: any) => {
    switch (type) {
      case 'admin': return <><b>{r.action}</b> <span className="muted">{r.admin_name} · {r.target} · {r.details}</span></>;
      case 'chat': return <><b>{r.username}</b> <span>{r.body}</span></>;
      case 'forum': return <><b>{r.title}</b> <span className="muted">{r.username} · {r.replies} תגובות · {String(r.body).slice(0, 80)}</span></>;
      case 'market': return <><b>{r.seller}</b> <span className="muted">{r.item_id || 'פוקימון'} · {fmt(r.price)} כסף · {r.status}</span></>;
      case 'trades': return <><b>{r.from_name} ← {r.to_name}</b> <span className="muted">{r.status} · {r.offer_silver}/{r.request_silver} כסף</span></>;
      case 'battles': return <><b>{r.trainer_name}</b> <span className="muted">{r.kind} · {r.opponent} · {r.result}</span></>;
      default: return null;
    }
  };
  return (
    <section className="card">
      <SectionTitle icon="list">לוגים</SectionTitle>
      <div className="chips">
        {LOG_TYPES.map(([id, label, color]) => (
          <button key={id} className={`chip btn-chip ${type === id ? 'active' : ''}`}
            style={{ ['--chip' as any]: color }} onClick={() => setType(id)}>{label}</button>
        ))}
        <button className="chip btn-chip" style={{ ['--chip' as any]: '#3ddc84' }} onClick={load}>↻ רענן</button>
      </div>
      {error ? <Empty icon="alert" text={error} /> : !data ? 'טוען…' : data.rows.length === 0
        ? <Empty icon="list" text="אין רשומות." />
        : data.rows.map((r: any) => (
          <div key={r.id} className="admin-row" style={{ alignItems: 'flex-start' }}>
            <span style={ROW_TEXT}>{line(r)}</span>
            <span className="admin-actions" style={{ flexShrink: 0, flexWrap: 'nowrap' }}>
              <small className="muted" dir="ltr" style={TIME_CELL}>{dt(r.created_at)}</small>
              {type === 'forum' && <button className="btn small ghost danger" onClick={() => delThread(r)}>🗑️</button>}
            </span>
          </div>
        ))}
    </section>
  );
}

// ----- species management: location/rarity/stats edits + custom species -----
const STAT_HE: any = { hp: 'HP', atk: 'התקפה', def: 'הגנה', spa: 'התקפה מיוחדת', spd: 'הגנה מיוחדת', spe: 'מהירות' };
const EMPTY_SPECIES = {
  isNew: true, name: '', hebrew: '', types: ['normal'],
  base: { hp: 60, atk: 60, def: 60, spa: 60, spd: 60, spe: 60 },
  captureRate: 90, generation: 1, legendary: false, mythical: false,
  rarityOverride: '', zoneMode: 'custom', zoneIds: ['meadow'], wild: true, active: true,
  sprite: '', spriteShiny: '', artwork: '', flavor: '', genus: '',
  height: 10, weight: 100, baseExperience: 64, abilities: [],
  evolutions: [], learnset: [{ level: 1, move: 'tackle' }],
};
function SpeciesAdmin({ ctx }: any) {
  const { say, refresh } = ctx;
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [gen, setGen] = useState('');
  const [type, setType] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<any>(null);
  const load = () => {
    const qs = new URLSearchParams({ search, gen, type, filter, page: String(page), per: '18' });
    api('/api/admin/species?' + qs).then(setData).catch((e: any) => setError(e.message));
  };
  useEffect(() => { const t = setTimeout(load, search ? 300 : 0); return () => clearTimeout(t); },
    [search, gen, type, filter, page]);
  if (error) return <section className="card"><Empty icon="alert" text={error} /></section>;
  if (!data) return <section className="card">טוען פוקימונים…</section>;
  const meta = data.meta;
  const zoneHe = (id: string) => id === 'premium' ? 'פרימיום ★' : meta.zones.find((z: any) => z.id === id)?.he || id;
  const openEdit = async (row: any) => {
    try {
      const d = await api('/api/admin/species/' + row.id);
      const sp = d.species;
      setForm({ ...sp, zoneMode: Array.isArray(sp.zoneIds) ? 'custom' : 'auto',
        zoneIds: Array.isArray(sp.zoneIds) ? sp.zoneIds : sp.zones.filter((z: string) => z !== 'premium') });
    } catch (e: any) { say(e.message, 'error'); }
  };
  const save = async () => {
    const body = { ...form, zoneIds: form.zoneMode === 'auto' ? null : form.zoneIds };
    try {
      const r = form.isNew
        ? await api('/api/admin/species', { body })
        : await api('/api/admin/species/' + form.id, { method: 'PUT', body });
      say(form.isNew ? `הפוקימון ${r.species.name} נוצר (#${r.id}) 🎉` : 'הפוקימון נשמר ✅');
      setForm(null); load(); refresh();
    } catch (e: any) { say(e.message, 'error'); }
  };
  const remove = async (row: any) => {
    const msg = row.isCustom
      ? `למחוק את ${row.name}? אם שחקנים מחזיקים אותו, הוא רק יוסתר.`
      : `לאפס את כל העריכות של ${row.name} ולחזור לנתוני המקור?`;
    if (!await confirmDialog(msg)) return;
    try {
      const r = await api('/api/admin/species/' + row.id, { method: 'DELETE' });
      say(r.mode === 'deleted' ? 'המין נמחק 🗑️' : r.mode === 'hidden' ? 'המין הוסתר 🙈' : 'העריכות אופסו ↩️');
      load(); refresh();
    } catch (e: any) { say(e.message, 'error'); }
  };
  const set = (patch: any) => setForm({ ...form, ...patch });
  const toggleZone = (id: string) => set({
    zoneIds: form.zoneIds.includes(id) ? form.zoneIds.filter((z: string) => z !== id) : [...form.zoneIds, id] });
  return (
    <section className="card">
      <SectionTitle icon="target" action={
        <button className="btn small primary" onClick={() => setForm({ ...EMPTY_SPECIES })}>＋ פוקימון חדש משלי</button>
      }>ניהול פוקימונים ({fmt(data.total)})</SectionTitle>
      <p className="muted" style={EXPLAIN}>עריכת מיקום, נדירות, סטטים וכל השאר — נשמר כשכבה מעל נתוני PokeAPI ולא נדרס בסנכרון. מין חדש שתיצור יופיע בפוקיפדיה ובקרבות השדה לפי המיקום שתקבע.</p>
      <div className="admin-filter-row">
        <SearchBox value={search} placeholder="חיפוש שם / מספר…"
          onChange={(v: string) => { setSearch(v); setPage(1); }} />
        <FancySelect label="מחוז" icon="target" value={gen}
          onChange={(v: string) => { setGen(v); setPage(1); }}
          options={[{ value: '', label: 'כל המחוזות' },
            ...Object.entries(meta.regions).map(([g, name]: any) => ({ value: g, label: name }))]} />
        <FancySelect label="טיפוס" icon="sparkle" value={type}
          onChange={(v: string) => { setType(v); setPage(1); }}
          options={[{ value: '', label: 'כל הטיפוסים' },
            ...meta.types.map((t: string) => ({ value: t, label: TYPE_HE[t] || t, color: TYPE_COLOR[t] }))]} />
        <FancySelect label="סינון" icon="check" value={filter}
          onChange={(v: string) => { setFilter(v); setPage(1); }}
          options={[{ value: 'all', label: 'הכול' }, { value: 'custom', label: 'מותאמים אישית' },
            { value: 'edited', label: 'ערוכים' }, { value: 'hidden', label: 'מוסתרים' },
            { value: 'nowild', label: 'לא בטבע' }]} />
      </div>
      <Pager page={data.page} pages={data.pages} total={data.total} perPage={18} setPage={setPage} />
      <div className="admin-table-wrap"><table className="admin-table">
        <thead><tr><th>פוקימון</th><th>מחוז</th><th>נדירות</th><th>מיקום בטבע</th><th>מצב</th><th>פעולות</th></tr></thead>
        <tbody>
          {data.items.map((s: any) => (
            <tr key={s.id} className={s.active ? '' : 'dim-row'}>
              <td>
                {s.sprite && <img className="admin-mini-sprite" src={s.sprite} alt="" loading="lazy" />}
                {' '}<b dir="ltr">{pname(s)}</b> <small className="muted" dir="ltr">#{s.id}</small>
                {s.isCustom && <span className="tag gold-tag">מותאם אישית</span>}
                {s.hasOverride && !s.isCustom && <span className="tag">ערוך</span>}
                <small className="block"><TypeBadges types={s.types} /> <span className="muted" dir="ltr">BST {s.bst}</span></small>
              </td>
              <td dir="ltr">{s.region}</td>
              <td><Chip kind="warn">{s.rarityHe}</Chip></td>
              <td>{!s.wild ? '🚫 לא יוצא בטבע'
                : s.zones.length ? s.zones.map(zoneHe).join(' · ') : '—'}
                {Array.isArray(s.zoneIds) && <small className="muted block">מיקום ידני</small>}</td>
              <td>{!s.active ? <Chip kind="off">מוסתר</Chip> : s.legendary ? <Chip kind="gold"><Icon name="crown" size={12} /> אגדי</Chip> : s.mythical ? <Chip kind="warn"><Icon name="sparkle" size={12} /> מיוחד</Chip> : <Chip kind="ok"><span className="dot" />פעיל</Chip>}</td>
              <td className="admin-actions">
                <button className="btn small" onClick={() => openEdit(s)}>✏️ ערוך</button>
                {(s.isCustom || s.hasOverride) &&
                  <button className="btn small ghost danger" onClick={() => remove(s)}>
                    {s.isCustom ? '🗑️ מחק' : '↩️ אפס עריכות'}</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <Pager page={data.page} pages={data.pages} total={data.total} perPage={18} setPage={setPage} />
      {form && (
        <Modal title={form.isNew ? '➕ פוקימון חדש משלי' : `✏️ עריכת ${pname(form)} #${form.id}`}
          onClose={() => setForm(null)} wide>
          <div className="species-form-head"
            style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
            {(form.artwork || form.sprite) &&
              <img className="species-form-art" src={form.artwork || form.sprite} alt=""
                style={{ flexShrink: 0 }} />}
            <div style={{ display: 'grid', gap: 6, flex: '1 1 200px', minWidth: 0, justifyItems: 'start' }}>
              <b dir="ltr" style={{ lineHeight: 1.25, overflowWrap: 'anywhere' }}>{form.name || 'new-pokemon'}</b>
              <TypeBadges types={form.types} />
              <small className="muted block">
                {form.isNew ? 'מין מותאם אישית — יקבל מזהה 10001 ומעלה'
                  : form.isCustom ? 'מין מותאם אישית' : 'עריכה כשכבה מעל נתוני PokeAPI'}
              </small>
            </div>
          </div>
          <div className="admin-form">
            <label>שם באנגלית (slug)
              <input dir="ltr" value={form.name} placeholder="my-pokemon"
                onChange={e => set({ name: e.target.value.toLowerCase() })} /></label>
            <label>שם בעברית (אופציונלי)
              <input value={form.hebrew || ''} onChange={e => set({ hebrew: e.target.value })} /></label>
            <label>טיפוס ראשי
              <select value={form.types[0]} onChange={e => set({ types: [e.target.value, ...form.types.slice(1)].filter((t, i, a) => a.indexOf(t) === i) })}>
                {meta.types.map((t: string) => <option key={t} value={t}>{TYPE_HE[t] || t}</option>)}
              </select></label>
            <label>טיפוס משני
              <select value={form.types[1] || ''} onChange={e => set({ types: e.target.value ? [form.types[0], e.target.value] : [form.types[0]] })}>
                <option value="">— אין —</option>
                {meta.types.filter((t: string) => t !== form.types[0])
                  .map((t: string) => <option key={t} value={t}>{TYPE_HE[t] || t}</option>)}
              </select></label>
            <label>מחוז / דור
              <select value={form.generation} onChange={e => set({ generation: Number(e.target.value) })}>
                {Object.entries(meta.regions).map(([g, name]: any) => <option key={g} value={g}>{name} (דור {g})</option>)}
              </select></label>
            <label>דרגת נדירות
              <select value={form.rarityOverride || ''} onChange={e => set({ rarityOverride: e.target.value })}>
                {meta.rarities.map((r: any) => <option key={r.id} value={r.id}>{r.he}</option>)}
              </select></label>
            <label>שיעור תפיסה (1–255, גבוה = קל)
              <input type="number" min="1" max="255" value={form.captureRate}
                onChange={e => set({ captureRate: Number(e.target.value) })} /></label>
            <label>מיקום בטבע
              <select value={form.zoneMode} onChange={e => set({ zoneMode: e.target.value })}>
                <option value="auto">אוטומטי לפי טיפוס</option>
                <option value="custom">אזורים שאבחר בעצמי</option>
              </select></label>
            {form.zoneMode === 'custom' && (
              <div className="span2">
                <small className="muted" style={{ ...EXPLAIN, display: 'block' }}>האזורים שבהם יופיע בקרבות שדה (במחוז שלו). אזור הפרימיום תמיד כולל את כל מיני המחוז ל־VIP.</small>
                <div className="zone-checks">
                  {meta.zones.map((z: any) => (
                    <label key={z.id} className="check-label" style={CHECK_LABEL}>
                      <input type="checkbox" style={CHECK_INPUT} checked={form.zoneIds.includes(z.id)}
                        onChange={() => toggleZone(z.id)} /> {z.he}
                    </label>
                  ))}
                </div>
              </div>
            )}
            <label className="check-label" style={CHECK_LABEL}>
              <input type="checkbox" style={CHECK_INPUT} checked={form.wild !== false}
                onChange={e => set({ wild: e.target.checked })} /> זמין למציאה בטבע</label>
            <label className="check-label" style={CHECK_LABEL}>
              <input type="checkbox" style={CHECK_INPUT} checked={form.active !== false}
                onChange={e => set({ active: e.target.checked })} /> פעיל (מוצג בפוקיפדיה)</label>
            <label className="check-label" style={CHECK_LABEL}>
              <input type="checkbox" style={CHECK_INPUT} checked={!!form.legendary}
                onChange={e => set({ legendary: e.target.checked })} /> אגדי</label>
            <label className="check-label" style={CHECK_LABEL}>
              <input type="checkbox" style={CHECK_INPUT} checked={!!form.mythical}
                onChange={e => set({ mythical: e.target.checked })} /> מיוחד (מיתולוגי)</label>
          </div>
          <h4>סטטי בסיס</h4>
          <div className="admin-form species-stats">
            {Object.keys(STAT_HE).map(k => (
              <label key={k}>{STAT_HE[k]}
                <input type="number" min="1" max="255" value={form.base[k]}
                  onChange={e => set({ base: { ...form.base, [k]: Number(e.target.value) } })} /></label>
            ))}
          </div>
          <p className="muted">סך הכול (BST): <b dir="ltr">{fmtDecimal(Object.values(form.base).reduce<number>((a, n) => a + (Number(n) || 0), 0))}</b></p>
          <div className="admin-form">
            <label>ספרייט (כתובת תמונה)
              <input dir="ltr" value={form.sprite || ''} placeholder="https://…/sprite.png"
                onChange={e => set({ sprite: e.target.value })} /></label>
            <label>ארטוורק (כתובת תמונה)
              <input dir="ltr" value={form.artwork || ''} placeholder="https://…/artwork.png"
                onChange={e => set({ artwork: e.target.value })} /></label>
            <label>ספרייט שייני
              <input dir="ltr" value={form.spriteShiny || ''} placeholder="https://…/shiny.png"
                onChange={e => set({ spriteShiny: e.target.value })} /></label>
            <label>סוג / כינוי (genus)
              <input value={form.genus || ''} onChange={e => set({ genus: e.target.value })} /></label>
            <label>גובה (דצימטר)
              <input type="number" min="0" value={form.height || 0}
                onChange={e => set({ height: Number(e.target.value) })} /></label>
            <label>משקל (הקטוגרם)
              <input type="number" min="0" value={form.weight || 0}
                onChange={e => set({ weight: Number(e.target.value) })} /></label>
            <label>יכולות (מופרד בפסיקים)
              <input dir="ltr" value={(form.abilities || []).join(', ')}
                onChange={e => set({ abilities: e.target.value.split(',').map((a: string) => a.trim()).filter(Boolean) })} /></label>
            <label className="span2">תיאור פוקידקס
              <input value={form.flavor || ''} onChange={e => set({ flavor: e.target.value })} /></label>
          </div>
          <h4>מהלכים נלמדים</h4>
          {(form.learnset || []).map((l: any, i: number) => (
            <div key={i} className="species-row-edit">
              <input type="number" min="1" max="100" value={l.level} aria-label="רמה"
                onChange={e => set({ learnset: form.learnset.map((x: any, j: number) =>
                  j === i ? { ...x, level: Number(e.target.value) } : x) })} />
              <input dir="ltr" list="admin-moves" value={l.move} aria-label="מהלך"
                onChange={e => set({ learnset: form.learnset.map((x: any, j: number) =>
                  j === i ? { ...x, move: e.target.value.toLowerCase() } : x) })} />
              <button className="btn small ghost danger"
                onClick={() => set({ learnset: form.learnset.filter((_: any, j: number) => j !== i) })}>🗑️</button>
            </div>
          ))}
          <datalist id="admin-moves">{meta.moves.map((m: string) => <option key={m} value={m} />)}</datalist>
          <button className="btn small" onClick={() => set({ learnset: [...(form.learnset || []), { level: 1, move: 'tackle' }] })}>
            ＋ מהלך</button>
          <h4>התפתחויות</h4>
          {(form.evolutions || []).map((e: any, i: number) => (
            <div key={i} className="species-row-edit">
              <input type="number" min="1" value={e.to} aria-label="מזהה מין יעד" placeholder="מזהה יעד"
                onChange={ev => set({ evolutions: form.evolutions.map((x: any, j: number) =>
                  j === i ? { ...x, to: Number(ev.target.value) } : x) })} />
              <select value={e.method} aria-label="שיטה"
                onChange={ev => set({ evolutions: form.evolutions.map((x: any, j: number) =>
                  j === i ? { ...x, method: ev.target.value } : x) })}>
                <option value="level">רמה</option><option value="stone">אבן</option>
                <option value="trade">מסחר</option><option value="happiness">אושר</option>
              </select>
              <input type="number" min="1" max="100" value={e.level || ''} placeholder="רמה" aria-label="רמת התפתחות"
                onChange={ev => set({ evolutions: form.evolutions.map((x: any, j: number) =>
                  j === i ? { ...x, level: Number(ev.target.value) || undefined } : x) })} />
              <input dir="ltr" value={e.item || ''} placeholder="fire-stone" aria-label="פריט"
                onChange={ev => set({ evolutions: form.evolutions.map((x: any, j: number) =>
                  j === i ? { ...x, item: ev.target.value.toLowerCase() } : x) })} />
              <button className="btn small ghost danger"
                onClick={() => set({ evolutions: form.evolutions.filter((_: any, j: number) => j !== i) })}>🗑️</button>
            </div>
          ))}
          <button className="btn small" onClick={() => set({ evolutions: [...(form.evolutions || []), { to: 1, method: 'level', level: 16 }] })}>
            ＋ התפתחות</button>
          <div className="admin-form-actions" style={STICKY_ACTIONS}>
            <button className="btn primary" onClick={save}>💾 {form.isNew ? 'צור פוקימון' : 'שמור שינויים'}</button>
            <button className="btn ghost" onClick={() => setForm(null)}>ביטול</button>
          </div>
        </Modal>
      )}
    </section>
  );
}

function Grant({ ctx }: any) {
  const { say, refresh, boot } = ctx;
  const { data: usersData } = useLoad('/api/admin/users');
  const [userId, setUserId] = useState('self');
  const [money, setMoney] = useState({ silver: 0, gold: 0, candies: 0 });
  const [item, setItem] = useState({ itemId: 'poke-ball', qty: 10 });
  const [allQty, setAllQty] = useState(0);
  const [poke, setPoke] = useState({ enabled: false, speciesId: 25, level: 5, shiny: false, ivPercent: 80 });
  const [egg, setEgg] = useState({ enabled: false, speciesId: 0 });
  const [busy, setBusy] = useState(false);
  const catalog = Object.values(boot.items).filter((i: any) => i.active !== false);
  const submit = async (only?: string) => {
    setBusy(true);
    try {
      const body: any = { userId };
      if (!only || only === 'money') Object.assign(body, money);
      if (!only || only === 'item') body.items = [{ itemId: item.itemId, qty: item.qty }];
      if ((!only && allQty > 0) || only === 'all') body.allItemsQty = allQty || 1;
      if ((!only && poke.enabled) || only === 'pokemon')
        body.pokemon = { speciesId: poke.speciesId, level: poke.level, shiny: poke.shiny, ivPercent: poke.ivPercent };
      if ((!only && egg.enabled) || only === 'egg') body.egg = { speciesId: egg.speciesId || null };
      const r = await api('/api/admin/grant', { body });
      say(`הוענק ל־${r.target}: ${r.summary.join(' · ')}`, 'success',
        { image: body.pokemon?.speciesId ? artwork(body.pokemon.speciesId)
            : body.egg ? itemImage(boot.items?.egg, 'egg')
            : body.items?.[0] ? itemImage(boot.items?.[body.items[0].itemId], body.items[0].itemId)
            : itemSprite('rare-candy') });
      refresh();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy(false);
  };
  return (
    <section className="card">
      <SectionTitle icon="gift">הענקת משאבים</SectionTitle>
      <p className="muted" style={EXPLAIN}>הענק לעצמך או לכל שחקן: מטבעות, פריטים (כולל TM/HM), פוקימון וביצה. המקבל מקבל התראה והכול נרשם בלוג.</p>
      <div className="admin-form">
        <label>מקבל
          <select value={userId} onChange={e => setUserId(e.target.value)}>
            <option value="self">🙋 אני ({boot.user.username})</option>
            {(usersData?.users || []).filter((u: any) => u.id !== boot.user.id)
              .map((u: any) => <option key={u.id} value={u.id}>{u.trainerName} (@{u.username})</option>)}
          </select></label>
      </div>
      <h4>מטבעות</h4>
      <div className="admin-form">
        <label>כסף<input type="number" value={money.silver} onChange={e => setMoney({ ...money, silver: Number(e.target.value) })} /></label>
        <label>זהב<input type="number" value={money.gold} onChange={e => setMoney({ ...money, gold: Number(e.target.value) })} /></label>
        <label>ממתקים<input type="number" value={money.candies} onChange={e => setMoney({ ...money, candies: Number(e.target.value) })} /></label>
        <button className="btn" disabled={busy} onClick={() => submit('money')}>הענק מטבעות</button>
      </div>
      <h4>פריטים</h4>
      <div className="admin-form">
        <label>פריט
          <select value={item.itemId} onChange={e => setItem({ ...item, itemId: e.target.value })}>
            {catalog.map((i: any) => <option key={i.id} value={i.id}>{i.he}{i.en ? ` (${i.en})` : ''}</option>)}
          </select></label>
        <label>כמות<input type="number" value={item.qty} onChange={e => setItem({ ...item, qty: Number(e.target.value) })} /></label>
        <button className="btn" disabled={busy} onClick={() => submit('item')}>הענק פריט</button>
        <label>הענק הכול — כמות מכל פריט בקטלוג
          <input type="number" min="0" value={allQty} onChange={e => setAllQty(Number(e.target.value))} /></label>
        <button className="btn" disabled={busy || allQty < 1} onClick={() => submit('all')}>🎒 הענק את כל הפריטים</button>
      </div>
      <h4>פוקימון וביצה</h4>
      <div className="admin-form">
        <label className="check-label" style={CHECK_LABEL}><input type="checkbox" style={CHECK_INPUT} checked={poke.enabled}
          onChange={e => setPoke({ ...poke, enabled: e.target.checked })} /> הענק פוקימון</label>
        <label>מספר מין<input type="number" min="1" max="1025" value={poke.speciesId}
          onChange={e => setPoke({ ...poke, speciesId: Number(e.target.value) })} /></label>
        <label>רמה<input type="number" min="1" max="100" value={poke.level}
          onChange={e => setPoke({ ...poke, level: Number(e.target.value) })} /></label>
        <label>IV באחוזים<input type="number" min="0" max="100" value={poke.ivPercent}
          onChange={e => setPoke({ ...poke, ivPercent: Number(e.target.value) })} /></label>
        <label className="check-label" style={CHECK_LABEL}><input type="checkbox" style={CHECK_INPUT} checked={poke.shiny}
          onChange={e => setPoke({ ...poke, shiny: e.target.checked })} /> שייני ✨</label>
        <button className="btn" disabled={busy} onClick={() => submit('pokemon')}>הענק פוקימון</button>
        <label className="check-label" style={CHECK_LABEL}><input type="checkbox" style={CHECK_INPUT} checked={egg.enabled}
          onChange={e => setEgg({ ...egg, enabled: e.target.checked })} /> הענק ביצה למדגרה</label>
        <label>מין הביצה (0 = אקראי)<input type="number" min="0" max="1025" value={egg.speciesId}
          onChange={e => setEgg({ ...egg, speciesId: Number(e.target.value) })} /></label>
        <button className="btn" disabled={busy} onClick={() => submit('egg')}>🥚 הענק ביצה</button>
      </div>
      <div className="admin-form-actions">
        <button className="btn primary" disabled={busy} onClick={() => submit()}>🎁 הענק הכול ביחד</button>
      </div>
    </section>
  );
}

function Rates({ ctx }: any) {
  const { say } = ctx;
  const { data, error, load } = useLoad('/api/admin/rates');
  const [rates, setRates] = useState<any>(null);
  const [luck, setLuck] = useState<any>(null);
  const [luckTarget, setLuckTarget] = useState('');
  const [alertCfg, setAlertCfg] = useState<any>(null);
  useEffect(() => { if (data?.rates) setRates({ ...data.rates }); }, [data?.rates]);
  useEffect(() => { if (data?.luck) setLuck(JSON.parse(JSON.stringify(data.luck))); }, [data?.luck]);
  useEffect(() => { if (data?.legendaryAlert) setAlertCfg(JSON.parse(JSON.stringify(data.legendaryAlert))); }, [data?.legendaryAlert]);
  if (error) return <section className="card"><Empty icon="alert" text={error} /></section>;
  if (!data || !rates || !luck || !alertCfg) return <section className="card">טוען…</section>;
  const tiers = data.tiers;
  const speciesTiers = tiers.filter((t: any) => t.id !== 'shiny');
  const total = speciesTiers.reduce((s: number, t: any) => s + (Number(rates[t.id]) || 0), 0) || 1;
  const eff = (id: string) => id === 'shiny'
    ? Math.min(100, Number(rates.shiny) || 0)
    : Math.round(((Number(rates[id]) || 0) / total) * 10000) / 100;
  const save = async () => {
    try {
      const r = await api('/api/admin/rates', { method: 'PUT', body: { rates, luck, legendaryAlert: alertCfg } });
      setRates({ ...r.rates }); if (r.luck) setLuck(r.luck); if (r.legendaryAlert) setAlertCfg(r.legendaryAlert);
      say('אחוזי ההופעה, Luck Boost והתראת האגדי נשמרו ומשפיעים מיד 🎲');
    } catch (e: any) { say(e.message, 'error'); }
  };
  const reset = async () => {
    if (!await confirmDialog('לאפס את אחוזי ההופעה לברירת המחדל?', { confirmText: 'אפס' })) return;
    try {
      const r = await api('/api/admin/rates/reset', { body: {} });
      setRates({ ...r.rates }); say('אופס לברירת מחדל ↩️'); load();
    } catch (e: any) { say(e.message, 'error'); }
  };
  return (
    <section className="card">
      <SectionTitle icon="sparkle">אחוזי הופעה במפגשי שדה</SectionTitle>
      <p className="muted" style={EXPLAIN}>
        הערכים הם משקלים יחסיים שמנורמלים ל־100% בין דרגות הנדירות — אפשר עשרוניות,
        למשל נפוץ 0.9 ונדיר 0.6. שייני הוא סיכוי ישיר באחוזים לכל מפגש, בנפרד.
        השינוי נכנס לתוקף מיד בקרבות שדה.
      </p>
      <div className="admin-table-wrap"><table className="admin-table">
        <thead><tr><th>דרגת נדירות</th><th>הגדרה</th><th>משקל / אחוז</th><th>אחוז אפקטיבי</th><th>ברירת מחדל</th></tr></thead>
        <tbody>
          {tiers.map((t: any) => (
            <tr key={t.id}>
              <td><b>{t.he}</b></td>
              <td className="muted">{t.hint}</td>
              <td><input className="rate-input" type="number" min="0" step="0.1" dir="ltr" value={fmtDecimal(rates[t.id])}
                onChange={e => setRates({ ...rates, [t.id]: Number(e.target.value) })} /></td>
              <td><b dir="ltr">{fmtPercent(eff(t.id))}</b>
                <span className="rate-bar"><i style={{ width: Math.min(100, eff(t.id)) + '%' }} /></span></td>
              <td dir="ltr" className="muted">{fmtDecimal(data.defaults[t.id])}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <div className="admin-form-actions">
        <button className="btn primary" onClick={save}>💾 שמור אחוזים</button>
        <button className="btn ghost" onClick={reset}>↩️ איפוס לברירת מחדל</button>
      </div>

      <SectionTitle icon="sparkle">Luck Boost — בוסט נדירות יומי</SectionTitle>
      <p className="muted" style={EXPLAIN}>
        מאות המפגשים הראשונים בכל יום מקבלים מכפיל לסיכויי נדיר ומעלה.
        המונה מתאפס עם האיפוס היומי הגלובלי של המשחק כולו
        בשעה <b dir="ltr">{data.dailyReset?.resetTime || luck.resetTime || '00:00'}</b> שעון ישראל
        (נערך בהגדרות המשחק). שינוי נכנס לתוקף מיד.
      </p>
      <div className="row wrap" style={{ gap: 18, alignItems: 'center' }}>
        <label className="row" style={{ gap: 8 }}>
          <input type="checkbox" checked={!!luck.enabled}
            onChange={e => setLuck({ ...luck, enabled: e.target.checked })} />
          Luck Boost פעיל
        </label>
        <span className="muted">איפוס יומי גלובלי: <b dir="ltr">{data.dailyReset?.resetTime || luck.resetTime || '00:00'}</b> שעון ישראל</span>
      </div>
      <div className="admin-table-wrap"><table className="admin-table">
        <thead><tr><th>מדרגה</th><th>עד מפגשים היום</th><th>מכפיל</th></tr></thead>
        <tbody>
          {luck.tiers.map((t: any, i: number) => (
            <tr key={i}>
              <td><b>{i + 1}</b></td>
              <td><input className="rate-input" type="number" min="1" dir="ltr" value={t.upTo}
                onChange={e => { const tiers = [...luck.tiers];
                  tiers[i] = { ...tiers[i], upTo: Number(e.target.value) }; setLuck({ ...luck, tiers }); }} /></td>
              <td><input className="rate-input" type="number" min="1" step="0.05" dir="ltr" value={fmtDecimal(t.mult)}
                onChange={e => { const tiers = [...luck.tiers];
                  tiers[i] = { ...tiers[i], mult: Number(e.target.value) }; setLuck({ ...luck, tiers }); }} /></td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <SectionTitle icon="crown">התראת אגדי בקרב שדה</SectionTitle>
      <p className="muted" style={EXPLAIN}>
        כשמופיע פוקימון נדיר במפגש שדה: באנר דרמטי בזירה עם ארטוורק וזוהר, טוסט עם תמונה,
        צליל חגיגי והודעת מערכת בצ׳אט לכולם (נדיר מאוד: פופאפ אישי בלבד). השרשרת המהירה לא נעצרת — ניצחון ממשיך לקרב הבא.
      </p>
      <div className="row wrap" style={{ gap: 18, alignItems: 'center' }}>
        {[['enabled','התראה פעילה'],['chat','הודעת מערכת בצ׳אט'],['sound','צליל חגיגי']].map(([k, label]: any) => (
          <label key={k} className="row" style={{ gap: 8 }}>
            <input type="checkbox" checked={!!alertCfg[k]}
              onChange={e => setAlertCfg({ ...alertCfg, [k]: e.target.checked })} />
            {label}
          </label>
        ))}
      </div>
      <div className="row wrap" style={{ gap: 18, alignItems: 'center', marginTop: 10 }}>
        <span className="muted">דרגות שמפעילות התראה:</span>
        {[['legendary','👑 אגדי'],['mythical','🔮 מיתולוגי'],['veryRare','🌟 כמעט־אגדי'],['rare','💎 נדיר מאוד'],['shiny','✨ שייני']].map(([k, label]: any) => (
          <label key={k} className="row" style={{ gap: 8 }}>
            <input type="checkbox" checked={!!alertCfg.tiers?.[k]}
              onChange={e => setAlertCfg({ ...alertCfg, tiers: { ...alertCfg.tiers, [k]: e.target.checked } })} />
            {label}
          </label>
        ))}
      </div>
      <div className="admin-form-actions">
        <button className="btn primary" onClick={save}>💾 שמור התראת אגדי</button>
      </div>

      <div className="admin-form-actions">
        <button className="btn primary" onClick={save}>💾 שמור Luck Boost</button>
        <input placeholder="שם משתמש לאיפוס מונה" value={luckTarget}
          onChange={e => setLuckTarget(e.target.value)} style={{ minWidth: 180 }} />
        <button className="btn" disabled={!luckTarget.trim()} onClick={async () => {
          try { const r = await api('/api/admin/luck/reset-counter', { body: { target: luckTarget.trim() } });
            say(`מונה ה־Luck של ${r.scope} אופס להיום ✨`); } catch (e: any) { say(e.message, 'error'); }
        }}>אפס מונה לשחקן</button>
        <button className="btn danger" onClick={async () => {
          if (!await confirmDialog('לאפס את מונה ה־Luck היומי לכל השחקנים?', { confirmText: 'אפס לכולם' })) return;
          try { await api('/api/admin/luck/reset-counter', { body: { target: 'all' } });
            say('מונה ה־Luck אופס לכל השחקנים ✨'); } catch (e: any) { say(e.message, 'error'); }
        }}>אפס מונה לכולם</button>
      </div>
    </section>
  );
}



// Round-4 admin lists: guild management (delete/mute/rename) + live PvP
// battles/invites with cancel. Rendered inside GameSettings.
function Round4AdminLists({ ctx }: any) {
  const { say } = ctx;
  const [guilds, setGuilds] = useState<any[]>([]);
  const [pvp, setPvp] = useState<any>(null);
  const load = () => {
    api('/api/admin/guilds').then(r => setGuilds(r.guilds)).catch(() => {});
    api('/api/admin/pvp').then(setPvp).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  const guildAct = async (g: any, action: string, name?: string) => {
    try {
      await api(`/api/admin/guilds/${g.id}/action`, { body: { action, name } });
      say(action === 'delete' ? `הקבוצה ${g.name} נמחקה`
        : action === 'mute' ? `הקבוצה ${g.name} הושתקה`
        : action === 'unmute' ? `ההשתקה של ${g.name} הוסרה` : 'שם הקבוצה עודכן');
      load();
    } catch (e: any) { say(e.message, 'error'); }
  };
  return (
    <div>
      <h4>ניהול קבוצות ({guilds.length})</h4>
      {guilds.length === 0 && <p className="muted">אין קבוצות עדיין.</p>}
      {guilds.map((g: any) => (
        <div key={g.id} className="history-row">
          <span style={{ flex: 1 }}><b>{g.name} [{g.tag}]</b>
            <small className="muted"> · מנהיג {g.leaderName} · {g.members} חברים
              {' '}· קופה {fmt(g.treasurySilver)}🪙 {fmt(g.treasuryGold)}⭐{g.muted ? ' · 🔇 מושתקת' : ''}</small></span>
          <button className="btn small ghost" onClick={async () => {
            const name = window.prompt('שם חדש לקבוצה:', g.name);
            if (name) guildAct(g, 'rename', name);
          }}>שנה שם</button>
          <button className="btn small ghost" onClick={() => guildAct(g, g.muted ? 'unmute' : 'mute')}>
            {g.muted ? 'בטל השתקה' : 'השתק'}</button>
          <button className="btn small ghost danger" onClick={async () => {
            if (await confirmDialog(`למחוק את הקבוצה "${g.name}" וכל חבריה?`, { confirmText: 'מחק', danger: true }))
              guildAct(g, 'delete');
          }}>מחק</button>
        </div>
      ))}
      <h4>קרבות PvP חיים</h4>
      {!pvp && <p className="muted">טוען…</p>}
      {pvp && (pvp.battles || []).length === 0 && <p className="muted">אין קרבות PvP חיים עדיין.</p>}
      {(pvp?.battles || []).slice(0, 20).map((b: any) => (
        <div key={b.id} className="history-row">
          <span style={{ flex: 1 }}><b>{b.p1Name}</b> מול <b>{b.p2Name}</b>
            <small className="muted"> · {b.status === 'active' ? `פעיל · תור ${b.turn}` : b.status} · {timeAgo(b.createdAt)}</small></span>
          {b.status === 'active' && (
            <button className="btn small ghost danger" onClick={async () => {
              try { await api(`/api/admin/pvp/${b.id}/cancel`, { body: {} }); say('הקרב בוטל'); load(); }
              catch (e: any) { say(e.message, 'error'); }
            }}>בטל קרב</button>
          )}
        </div>
      ))}
      {pvp && (pvp.invites || []).length > 0 && (
        <p className="muted">הזמנות ממתינות: {pvp.invites.map((i: any) => `${i.from_name}→${i.to_name}`).join(' · ')}</p>
      )}
    </div>
  );
}

// ---------------- Game settings (town, wheel, quests, battle rewards) ----------------

// Dedicated drops tab: EVERYTHING a battle can drop — silver, gold,
// candies, generic mega stone, primal orbs, Arceus plates, form items,
// evolution items, apricorns and regular consumables — chances + amounts,
// plus fixed battle rewards (gym/league/trainer/PvP). Saved via the same
// config endpoint; the server logs drops.update.
function DropsAdmin({ ctx }: any) {
  const { say } = ctx;
  const [cfg, setCfg] = useState<any>(null);
  useEffect(() => {
    api('/api/admin/config').then(r => setCfg(r.config))
      .catch((e: any) => say(e.message, 'error'));
  }, []);
  if (!cfg) return <p className="muted">טוען דרופים…</p>;
  const d = cfg.drops || {};
  const setD = (k: string, v: number) => setCfg({ ...cfg, drops: { ...d, [k]: v } });
  const field = (k: string, label: string, opts: any = {}) => (
    <label key={k}>{label}{' '}
      <input type="number" min={opts.min ?? 0} max={opts.max} step={opts.step ?? 1} dir="ltr"
        style={{ width: 110 }} value={d[k] ?? ''}
        onChange={e => setD(k, Number(e.target.value))} />
    </label>);
  const pctQty = (pctK: string, qtyK: string, label: string, item: string, desc: string) => (
    <div key={pctK} className="row wrap" style={{ gap: 18, alignItems: 'center',
      padding: '10px 0', borderBottom: '1px solid rgba(16,32,74,.08)' }}>
      <img src={itemSprite(item)} alt="" width={40} height={40}
        onError={(e: any) => { e.currentTarget.style.visibility = 'hidden'; }} />
      <span style={{ flex: '1 1 260px', minWidth: 0 }}><b>{label}</b>
        <small className="muted" style={{ display: 'block', lineHeight: 1.5 }}>{desc}</small></span>
      {field(pctK, 'סיכוי %', { max: 100, step: 0.5 })}
      {field(qtyK, 'כמות', { min: 1, max: 99 })}
    </div>);
  const save = async () => {
    try {
      const r = await api('/api/admin/config', { method: 'PUT', body: {
        drops: d, gymReward: cfg.gymReward, leagueReward: cfg.leagueReward,
        trainerReward: cfg.trainerReward,
        round4: { pvpWinSilver: cfg.round4?.pvpWinSilver, pvpWinGold: cfg.round4?.pvpWinGold,
          pvpLoseSilver: cfg.round4?.pvpLoseSilver } } });
      setCfg(r.config);
      say('💎 הדרופים נשמרו ונכנסו לתוקף מיד');
    } catch (e: any) { say(e.message, 'error'); }
  };
  return (
    <div className="grid" style={{ gap: 16 }}>
      <section className="card" style={{ border: '2px solid #d4a017', boxShadow: '0 0 0 3px rgba(212,160,23,.18)' }}>
        <SectionTitle icon="crown">כסף ומטבעות מקרבות שדה</SectionTitle>
        <p className="muted" style={EXPLAIN}>
          כסף נופל בניצחון בקרב שדה לפי סיכוי הנפילה (100% = תמיד, כמו היום): רמת היריב × הכסף־לרמה, עם פיזור אקראי
          אופציונלי של ± אחוזים. זהב וממתקים נופלים לפי סיכוי, בטווח כמות.
          0% = כבוי. הכול נכנס להתראות הדרופים של השחקן.
        </p>
        <div className="row wrap" style={{ gap: 18 }}>
          {field('wildSilverPerLevel', '🪙 כסף לכל רמת יריב', { step: 0.5 })}
          {field('wildSilverChancePct', '🪙 סיכוי נפילת כסף %', { max: 100, step: 0.5 })}
          {field('wildSilverVariancePct', '🪙 פיזור כסף ±%', { max: 100, step: 5 })}
        </div>
        <div className="row wrap" style={{ gap: 18, marginTop: 12 }}>
          {field('goldChancePct', '⭐ סיכוי זהב %', { max: 100, step: 0.5 })}
          {field('goldMin', '⭐ זהב מינימום', { min: 0 })}
          {field('goldMax', '⭐ זהב מקסימום', { min: 0 })}
        </div>
        <div className="row wrap" style={{ gap: 18, marginTop: 12 }}>
          {field('candiesChancePct', '🍬 סיכוי ממתקים %', { max: 100, step: 0.5 })}
          {field('candiesMin', '🍬 ממתקים מינימום', { min: 0 })}
          {field('candiesMax', '🍬 ממתקים מקסימום', { min: 0 })}
        </div>
      </section>
      <section className="card">
        <SectionTitle icon="sparkle">חפצים נדירים מקרבות שדה</SectionTitle>
        <p className="muted" style={EXPLAIN}>
          כל קטגוריה מגלגלת בנפרד בסיום קרב שדה (ניצחון או תפיסה), והראשונה
          שמצליחה נופלת. החפצים האלה לא נמכרים בחנות — רק נמצאים בקרבות שדה.
        </p>
        {pctQty('megaStoneDropPct', 'megaStoneQty', '💎 אבן מגה כללית', 'key-stone',
          'השחקן ממיר אותה בתיק לאבן המגה הספציפית של הפוקימון שירצה לפתח לצורת Mega לצמיתות.')}
        {pctQty('primalDropPct', 'primalQty', '🔥 אבן פרימל', 'red-orb',
          'Red/Blue Orb ל־Primal Groudon/Kyogre לצמיתות.')}
        {pctQty('plateDropPct', 'plateQty', '✨ לוח Arceus', 'flame-plate',
          'לוחות Arceus משנים את טיפוסו לצמיתות (כולל זיכרונות Silvally ו־drives של Genesect).')}
        {pctQty('formItemDropPct', 'formItemQty', '🎭 חפץ צורה', 'meteorite',
          'משנה צורה לצמיתות — Deoxys, Rotom, מסכות Ogerpon, חרב Zacian ועוד.')}
        {pctQty('evoItemDropPct', 'evoItemQty', '🧬 חפץ התפתחות', 'fire-stone',
          'אבני התפתחות וחפצים כמו תפוחי Applin, שריונות Charcadet ומגילות Kubfu.')}
      </section>
      <section className="card">
        <SectionTitle icon="bag">פריטים רגילים ואפריקורן</SectionTitle>
        {pctQty('regularItemChancePct', 'regularItemQty', '🎒 פריט רגיל', 'poke-ball',
          'כדורים, שיקויים, פירות מרפא ו־Rare Candy — נבחר אקראית מהמאגר.')}
        {pctQty('apricornChancePct', 'apricornQty', '🌰 אפריקורן', 'red-apricorn',
          'חומר גלם לסדנה לייצור כדורים מיוחדים.')}
      </section>
      <section className="card">
        <SectionTitle icon="sword">פרסי קרבות קבועים</SectionTitle>
        <div className="row wrap" style={{ gap: 18 }}>
          {[['gymReward','ניצחון במכון 🪙'],['leagueReward','ניצחון בליגה 🪙'],
            ['trainerReward','ניצחון על מאמן 🪙']].map(([k, label]: any) => (
            <label key={k}>{label}{' '}
              <input type="number" min={0} dir="ltr" style={{ width: 120 }} value={cfg[k] ?? ''}
                onChange={e => setCfg({ ...cfg, [k]: Number(e.target.value) })} /></label>
          ))}
          {field('pvpSilver', 'PvP אסינכרוני — ניצחון 🪙')}
        </div>
        <div className="row wrap" style={{ gap: 18, marginTop: 12 }}>
          {[['pvpWinSilver','PvP חי — פרס ניצחון 🪙'],['pvpWinGold','PvP חי — פרס ניצחון ⭐'],
            ['pvpLoseSilver','PvP חי — פרס ניחומים 🪙']].map(([k, label]: any) => (
            <label key={k}>{label}{' '}
              <input type="number" min={0} dir="ltr" style={{ width: 120 }}
                value={cfg.round4?.[k] ?? ''}
                onChange={e => setCfg({ ...cfg, round4: { ...cfg.round4, [k]: Number(e.target.value) } })} /></label>
          ))}
        </div>
        <div style={{ marginTop: 16 }}>
          <button className="btn primary big-btn" onClick={save}>💾 שמור דרופים</button>
        </div>
      </section>
    </div>
  );
}

function GameSettings({ ctx }: any) {
  const { say } = ctx;
  const [cfg, setCfg] = useState<any>(null);
  const [quests, setQuests] = useState<any[]>([]);
  const [dailyResetTime, setDailyResetTime] = useState('00:00');
  const [turnTimer, setTurnTimer] = useState<any>({ enabled: true, seconds: 20 });
  const [flee, setFlee] = useState<any>({ costPct: 5 });
  const [lossPenalty, setLossPenalty] = useState<any>({ silver: 100 });
  const [grantAlert, setGrantAlert] = useState<any>({ enabled: true, silver: 50000,
    gold: 500, candies: 500, pokemonLevel: 80, legendary: true, shiny: true,
    itemValue: 20000, itemQty: 50, grantsPerHour: 10, pokemonPerHour: 3 });
  useEffect(() => {
    api('/api/admin/config').then(r => {
      setCfg(r.config); setQuests(r.quests);
      setDailyResetTime(r.dailyReset?.resetTime || '00:00');
      if (r.turnTimer) setTurnTimer(r.turnTimer);
      if (r.flee) setFlee(r.flee);
      if (r.lossPenalty) setLossPenalty(r.lossPenalty);
      if (r.grantAlert) setGrantAlert(r.grantAlert);
    }).catch((e: any) => say(e.message, 'error'));
  }, []);
  if (!cfg) return <p className="muted">טוען הגדרות…</p>;
  const num = (k: string) => (
    <input type="number" min={0} value={cfg[k]}
      onChange={e => setCfg({ ...cfg, [k]: Number(e.target.value) })} style={{ width: 130 }} />);
  const save = async () => {
    try {
      const r = await api('/api/admin/config', { method: 'PUT',
        body: { ...cfg, drops: undefined, dailyReset: { resetTime: dailyResetTime }, turnTimer, flee, lossPenalty, grantAlert } });
      setCfg(r.config);
      if (r.dailyReset?.resetTime) setDailyResetTime(r.dailyReset.resetTime);
      if (r.turnTimer) setTurnTimer(r.turnTimer);
      if (r.flee) setFlee(r.flee);
      if (r.lossPenalty) setLossPenalty(r.lossPenalty);
      if (r.grantAlert) setGrantAlert(r.grantAlert);
      say('⚙️ ההגדרות נשמרו ונכנסו לתוקף מיד');
    } catch (e: any) { say(e.message, 'error'); }
  };
  return (
    <div className="grid" style={{ gap: 16 }}>
      <section className="card">
        <SectionTitle icon="sun">איפוס יומי גלובלי</SectionTitle>
        <p className="muted" style={EXPLAIN}>
          שעה אחת לכל המשחק, בשעון ישראל. בשעה זו מתאפסים: מפגשי היום ו־Luck Boost,
          התקדמות ואיסוף משימות יומיות, פרס יומי, גלגל מזל, מתנת שלג, בונוס פרמיום יומי,
          מזג אוויר יומי ומוני קרבות היום. מונים מצטברים (קרבות שדה, ניצחונות, תפיסות,
          הישגים ואוספים) לא מתאפסים. שינוי השעה נכנס לתוקף מיד ומחשב תקופה חדשה.
        </p>
        <div className="row wrap" style={{ gap: 18, alignItems: 'center' }}>
          <label>שעת איפוס (שעון ישראל){' '}
            <input type="time" dir="ltr" value={dailyResetTime}
              onChange={e => setDailyResetTime(e.target.value || '00:00')}
              style={{ width: 140 }} />
          </label>
          <span className="muted">למשל 00:00 בחצות, או 04:00 לפנות בוקר.</span>
        </div>
      </section>
      <section className="card">
        <SectionTitle icon="bolt">טיימר תור בקרב</SectionTitle>
        <p className="muted" style={EXPLAIN}>
          ספירה לאחור נראית בזירה בכל קרב. כשהזמן נגמר: בקרב רגיל משוחק מהלך אקראי בטוח
          (או החלפה אוטומטית אם הלוחם התעלף), וב־PvP חי התור אבד. תפוגות רצופות של אותו
          שחקן מצטברות: בהגעה למספר התפוגות להפסד הקרב אבוד (בקרב רגיל גם עם קנס ההפסד),
          ופעולה ידנית מאפסת את המונה. נכנס לתוקף מהתור הבא.
        </p>
        <div className="row wrap" style={{ gap: 18, alignItems: 'center' }}>
          <label><input type="checkbox" checked={turnTimer.enabled !== false}
            onChange={e => setTurnTimer({ ...turnTimer, enabled: e.target.checked })} />
            {' '}⏰ טיימר תור פעיל</label>
          <label>שניות לתור{' '}
            <input type="number" min={5} max={600} dir="ltr" style={{ width: 110 }}
              value={turnTimer.seconds ?? 20} disabled={turnTimer.enabled === false}
              onChange={e => setTurnTimer({ ...turnTimer, seconds: Number(e.target.value) })} />
          </label>
          <span className="muted">בין 5 ל־600 שניות (ברירת מחדל 20). נשמר עם כפתור השמירה למטה, וגם מכפתור העריכה שמעל כל עמוד.</span>
          <label>⏰ תפוגות רצופות להפסד קרב{' '}
            <input type="number" min={0} max={10} dir="ltr" style={{ width: 90 }}
              value={turnTimer.timeoutsToForfeit ?? 2} disabled={turnTimer.enabled === false}
              onChange={e => setTurnTimer({ ...turnTimer, timeoutsToForfeit: Number(e.target.value) })} />
          </label>
          <span className="muted">ברירת מחדל 2: תפוגה ראשונה אזהרה + פעולה אוטומטית, שנייה ברצף הפסד. 0 מבטל הפסד מתפוגות.</span>
        </div>
        <div className="row wrap" style={{ gap: 18, alignItems: 'center', marginTop: 12 }}>
          <label>🏃 עלות בריחה מקרב שדה — אחוז מהכסף (Silver){' '}
            <input type="number" min={0} max={50} step={0.5} dir="ltr" style={{ width: 110 }}
              value={flee.costPct ?? 5}
              onChange={e => setFlee({ costPct: Number(e.target.value) })} />
          </label>
          <span className="muted">נגבה רק בבריחה מוצלחת. סיכויי הבריחה לפי מהירות ורמה, כשל צורך תור.</span>
        </div>
        <div className="row wrap" style={{ gap: 18, alignItems: 'center', marginTop: 12 }}>
          <label>💀 קנס הפסד קרב — כסף (Silver){' '}
            <input type="number" min={0} max={1000000} step={10} dir="ltr" style={{ width: 110 }}
              value={lossPenalty.silver ?? 100}
              onChange={e => setLossPenalty({ silver: Number(e.target.value) })} />
          </label>
          <span className="muted">נגבה כשהצוות כולו מתעלף והקרב אבוד, וגם בהפסד מתפוגות טיימר רצופות. לא יורד מתחת לאפס; 0 מבטל את הקנס.</span>
        </div>
      </section>

      <section className="card">
        <SectionTitle icon="shield">התראות הענקה חריגה ממנהל ראשי</SectionTitle>
        <p className="muted" style={EXPLAIN}>
          מנהל ראשי יכול להעניק מטבעות, פריטים ופוקימונים, וכל הענקה נרשמת בלוגים.
          כשהענקה חוצה אחד מהספים כאן, תקבל מיד התראה עם הפרטים (מי העניק, למי ומה).
          סף 0 מכבה את הבדיקה שלו. הענקות שלך כאדמין לא מתריעות.
        </p>
        <div className="row wrap" style={{ gap: 18, alignItems: 'center' }}>
          <label><input type="checkbox" checked={grantAlert.enabled !== false}
            onChange={e => setGrantAlert({ ...grantAlert, enabled: e.target.checked })} />
            {' '}🚨 התראות הענקה חריגה פעילות</label>
          <label><input type="checkbox" checked={grantAlert.legendary !== false}
            onChange={e => setGrantAlert({ ...grantAlert, legendary: e.target.checked })} />
            {' '}👑 אגדי / מיתולוגי</label>
          <label><input type="checkbox" checked={grantAlert.shiny !== false}
            onChange={e => setGrantAlert({ ...grantAlert, shiny: e.target.checked })} />
            {' '}✨ שייני</label>
        </div>
        <div className="row wrap" style={{ gap: 18, marginTop: 12 }}>
          {([['silver', '🪙 מעל כסף (Silver)'], ['gold', '⭐ מעל זהב'],
            ['candies', '🍬 מעל ממתקים'], ['pokemonLevel', '🎁 פוקימון מרמה'],
            ['itemValue', '🎒 פריטים בשווי כסף'], ['itemQty', '📦 כמות פריטים'],
            ['grantsPerHour', '⏱️ הענקות בשעה (מעל)'],
            ['pokemonPerHour', '🔥 הענקות פוקימון בשעה']] as any).map(([k, label]: any) => (
            <label key={k}>{label}{' '}
              <input type="number" min={0} dir="ltr" style={{ width: 120 }}
                value={grantAlert[k] ?? 0}
                onChange={e => setGrantAlert({ ...grantAlert, [k]: Number(e.target.value) })} />
            </label>))}
        </div>
      </section>
      <section className="card">
        <SectionTitle icon="town">עירייה ופרסים</SectionTitle>
        <div className="row wrap" style={{ gap: 18 }}>
          <label>פרס יומי — בסיס {num('dailyBase')}</label>
          <label>תוספת לכל יום רצף {num('dailyStep')}</label>
        </div>
        <h4>פרסי גלגל המזל</h4>
        {cfg.wheel.map((p: any, i: number) => (
          <div key={i} className="row wrap" style={{ marginBottom: 8 }}>
            <b>מקטע {i + 1}</b>
            <input value={p.label} style={{ width: 150 }} placeholder="תווית"
              onChange={e => { const w = [...cfg.wheel]; w[i] = { ...w[i], label: e.target.value }; setCfg({ ...cfg, wheel: w }); }} />
            <select value={p.kind} onChange={e => { const w = [...cfg.wheel]; w[i] = { ...w[i], kind: e.target.value }; setCfg({ ...cfg, wheel: w }); }}>
              <option value="silver">🪙 כסף</option><option value="gold">⭐ זהב</option><option value="candies">🍬 ממתקים</option><option value="item">🎒 פריט</option>
            </select>
            <input type="number" min={0} value={p.amount} style={{ width: 100 }} title="כמות"
              onChange={e => { const w = [...cfg.wheel]; w[i] = { ...w[i], amount: Number(e.target.value) }; setCfg({ ...cfg, wheel: w }); }} />
            {p.kind === 'item' && (
              <input value={p.itemId} style={{ width: 170 }} placeholder="מזהה פריט (poke-ball)"
                onChange={e => { const w = [...cfg.wheel]; w[i] = { ...w[i], itemId: e.target.value }; setCfg({ ...cfg, wheel: w }); }} />
            )}
            <button className="btn small ghost" disabled={cfg.wheel.length <= 2}
              onClick={() => setCfg({ ...cfg, wheel: cfg.wheel.filter((_: any, j: number) => j !== i) })}>הסר</button>
          </div>
        ))}
        <button className="btn small" disabled={cfg.wheel.length >= 12}
          onClick={() => setCfg({ ...cfg, wheel: [...cfg.wheel, { label: '100 כסף', kind: 'silver', amount: 100, itemId: '' }] })}>
          ➕ הוסף מקטע</button>
        <h4>תגמולי משימות יומיות</h4>
        <div className="row wrap" style={{ gap: 18 }}>
          {quests.map((q: any) => (
            <label key={q.id}>{q.he}{' '}
              <input type="number" min={0} style={{ width: 110 }}
                value={cfg.questRewards?.[q.id] ?? q.reward}
                onChange={e => setCfg({ ...cfg, questRewards: { ...cfg.questRewards, [q.id]: Number(e.target.value) } })} />
            </label>
          ))}
        </div>
      </section>
      <section className="card">
        <SectionTitle icon="grass">רמות בקרבות שדה</SectionTitle>
        <p className="muted" style={EXPLAIN}>השחקן בוחר טווח רמות בכל האזורים. הרמה המקסימלית הפתוחה = רמת מאמן × מכפיל
          (למשל מאמן רמה 5 עם מכפיל 2 פותח עד רמה 10, מאמן רמה 10 עד 20).</p>
        <div className="row wrap" style={{ gap: 18 }}>
          <label>מכפיל רמת מאמן{' '}
            <input type="number" min={0.5} max={10} step={0.5} style={{ width: 100 }}
              value={fmtDecimal(cfg.fieldLevels?.multiplier ?? 2)}
              onChange={e => setCfg({ ...cfg, fieldLevels: { ...cfg.fieldLevels, multiplier: Number(e.target.value) } })} /></label>
          <label>רוחב טווח{' '}
            <input type="number" min={1} max={20} style={{ width: 100 }}
              value={cfg.fieldLevels?.rangeWidth ?? 5}
              onChange={e => setCfg({ ...cfg, fieldLevels: { ...cfg.fieldLevels, rangeWidth: Number(e.target.value) } })} /></label>
          <label>רמה מקסימלית{' '}
            <input type="number" min={10} max={100} style={{ width: 100 }}
              value={cfg.fieldLevels?.maxLevel ?? 100}
              onChange={e => setCfg({ ...cfg, fieldLevels: { ...cfg.fieldLevels, maxLevel: Number(e.target.value) } })} /></label>
          <label>רמת התחלה{' '}
            <input type="number" min={1} max={50} style={{ width: 100 }}
              value={cfg.fieldLevels?.startLevel ?? 2}
              onChange={e => setCfg({ ...cfg, fieldLevels: { ...cfg.fieldLevels, startLevel: Number(e.target.value) } })} /></label>
        </div>
      </section>
      <section className="card">
        <SectionTitle icon="compass">מחוזות, שעון, שירותים ופרמיום</SectionTitle>
        <p className="muted" style={EXPLAIN}>מחיר טיסה בין 9 המחוזות, שער המרת כסף↔זהב, מחירי הרחבות ובוסטים,
          פרמיום פנימי בזהב, והפעלה/כיבוי של שעון היום־לילה (יום משחק = שעתיים אמיתיות).</p>
        <div className="row wrap" style={{ gap: 18 }}>
          {[['flightPrice','מחיר טיסה (כסף)'],['exchangeSilverPerGold','שער: כסף ל־1 זהב'],
            ['pcExpansionPrice','הרחבת PC (כסף)'],['pcExpansionSlots','מקומות PC להרחבה'],['pcBaseSlots','מקומות PC בסיס'],
            ['bagExpansionPrice','הרחבת תיק (כסף)'],['bagExpansionSlots','מקומות תיק להרחבה'],['bagBaseSlots','מקומות תיק בסיס'],
            ['marketExpansionPrice','מקומות שוק (כסף)'],['marketExpansionSlots','מקומות שוק להרחבה'],['marketBaseSlots','מקומות שוק בסיס'],
            ['boostXpPrice','בוסט XP (כסף)'],['boostMoneyPrice','בוסט כסף (כסף)'],['boostLuckPrice','בוסט מזל (כסף)'],
            ['boostFriendshipPrice','בוסט חברות (כסף)'],['boostMultiplier','מכפיל בוסט'],
            ['premium7Gold','פרמיום 7 ימים (זהב)'],['premium30Gold','פרמיום 30 יום (זהב)'],
            ['premiumDailySilver','בונוס פרמיום יומי (כסף)'],['premiumDailyGold','בונוס פרמיום יומי (זהב)'],
          ].map(([k, label]: any) => (
            <label key={k}>{label}{' '}
              <input type="number" min={0} step={k === 'boostMultiplier' ? 0.5 : 1} style={{ width: 110 }}
                value={cfg.expansion?.[k] ?? ''}
                onChange={e => setCfg({ ...cfg, expansion: { ...cfg.expansion, [k]: Number(e.target.value) } })} />
            </label>
          ))}
        </div>
        <div className="row wrap" style={{ gap: 18, marginTop: 10 }}>
          <label><input type="checkbox" checked={cfg.expansion?.clockEnabled !== false}
            onChange={e => setCfg({ ...cfg, expansion: { ...cfg.expansion, clockEnabled: e.target.checked } })} />
            {' '}שעון יום/לילה פעיל</label>
          <label><input type="checkbox" checked={cfg.expansion?.nightEffectsEnabled !== false}
            onChange={e => setCfg({ ...cfg, expansion: { ...cfg.expansion, nightEffectsEnabled: e.target.checked } })} />
            {' '}השפעות לילה (Dusk Ball, מפגשים, התפתחות)</label>
        </div>
      </section>
      <section className="card">
        <SectionTitle icon="alert">סבב 2: שמות, שלג ומוזיקה</SectionTitle>
        <div className="row wrap" style={{ gap: 18 }}>
          <label>מחיר שינוי מגדר (זהב){' '}
            <input type="number" min={0} style={{ width: 110 }}
              value={cfg.profile?.genderChangeGold ?? 100}
              onChange={e => setCfg({ ...cfg, profile: { ...cfg.profile, genderChangeGold: Number(e.target.value) } })} /></label>
          <label>מחיר שינוי שם משתמש (זהב){' '}
            <input type="number" min={0} style={{ width: 110 }}
              value={cfg.round2?.usernameChangeGold ?? 50}
              onChange={e => setCfg({ ...cfg, round2: { ...cfg.round2, usernameChangeGold: Number(e.target.value) } })} /></label>
          <label><input type="checkbox" checked={cfg.round2?.snowEnabled !== false}
            onChange={e => setCfg({ ...cfg, round2: { ...cfg.round2, snowEnabled: e.target.checked } })} />
            {' '}❄️ אפקט שלג עונתי באתר</label>
          <label><input type="checkbox" checked={cfg.round2?.musicEnabled !== false}
            onChange={e => setCfg({ ...cfg, round2: { ...cfg.round2, musicEnabled: e.target.checked } })} />
            {' '}🎵 מוזיקת רקע מותרת</label>
        </div>
        <p className="muted" style={EXPLAIN}>כל שחקן יכול גם לכבות שלג/מוזיקה לעצמו בהגדרות.
          דיווחי באגים והישגים מנוהלים בלשוניות הייעודיות; קטגוריית חדשות נבחרת בעריכת פוסט.</p>
      </section>
      <section className="card">
        <SectionTitle icon="hammer">סבב 3: סדנה, מאסטר מהלכים וחווה</SectionTitle>
        <p className="muted" style={EXPLAIN}>מחירי מאסטר המהלכים, תור ייצור הסדנה (זמנים/מחירים/הפעלת מתכונים),
          עוזר החווה והשדרוגים, עצי אפריקורן ומכירת יבול. קיבולת PC אישית נערכת בניהול המשתמש.</p>
        <div className="row wrap" style={{ gap: 18 }}>
          {[['masterTeachPrice','לימוד מהלך (כסף)'],['masterRelearnPrice','הזכרת מהלך (כסף)'],
            ['masterForgetPrice','השכחת מהלך (כסף)'],['masterReorderPrice','סידור מהלכים (כסף)'],
            ['workshopQueueMax','מקסימום ייצור במקביל'],['workshopUpgradeSilver','שדרוג סדנה — בסיס (כסף)'],
            ['farmBasePlots','ערוגות בסיס'],['farmMaxPlots','ערוגות מקסימום'],
            ['farmPlotPrice','ערוגה נוספת (כסף)'],['farmFastGrowthPrice','גדילה מהירה (כסף)'],
            ['farmDoubleYieldPrice','תפוקה כפולה (כסף)'],
            ['farmHelperSilver','עוזר חווה (כסף)'],['farmHelperGold','עוזר חווה (זהב)'],
            ['farmHelperDays','עוזר — ימים'],['farmHelperYieldBonusPct','עוזר — בונוס תפוקה %'],
            ['apricornGrowMinutes','עץ אפריקורן — דקות'],['apricornYield','עץ אפריקורן — תפוקה'],
          ].map(([k, label]: any) => (
            <label key={k}>{label}{' '}
              <input type="number" min={0} step={k === 'farmHelperDays' ? 0.5 : 1} style={{ width: 110 }}
                value={cfg.round3?.[k] ?? ''}
                onChange={e => setCfg({ ...cfg, round3: { ...cfg.round3, [k]: Number(e.target.value) } })} />
            </label>
          ))}
          {[['workshopTimeMult','מכפיל זמן ייצור'],['farmFastGrowthMult','מכפיל זמן גדילה מהירה'],
            ['cropSellMult','מכפיל מחיר מכירת יבול'],
          ].map(([k, label]: any) => (
            <label key={k}>{label}{' '}
              <input type="number" min={0} step={0.1} style={{ width: 110 }}
                value={cfg.round3?.[k] ?? ''}
                onChange={e => setCfg({ ...cfg, round3: { ...cfg.round3, [k]: Number(e.target.value) } })} />
            </label>
          ))}
        </div>
        <div className="row wrap" style={{ gap: 18, marginTop: 10 }}>
          <label><input type="checkbox" checked={cfg.round3?.workshopEnabled !== false}
            onChange={e => setCfg({ ...cfg, round3: { ...cfg.round3, workshopEnabled: e.target.checked } })} />
            {' '}הסדנה פעילה</label>
        </div>
        <h4>מתכוני סדנה — זמן (דקות), מחיר (כסף), הפעלה</h4>
        <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr><th>מתכון</th><th>דקות</th><th>כסף</th><th>פעיל</th></tr></thead>
          <tbody>
            {[['fast-ball','Fast Ball'],['lure-ball','Lure Ball'],['level-ball','Level Ball'],
              ['love-ball','Love Ball'],['friend-ball','Friend Ball'],['moon-ball','Moon Ball'],
              ['heavy-ball','Heavy Ball'],['great-ball','Great Ball'],['ultra-ball','Ultra Ball'],
              ['super-potion','Super Potion'],['hyper-potion','Hyper Potion'],
              ['max-potion','Max Potion'],['full-heal','Full Heal'],
              ['lemonade','Lemonade'],['moomoo-milk','Moomoo Milk'],
            ].map(([id, label]: any) => (
              <tr key={id}>
                <td><b dir="ltr">{label}</b></td>
                <td><input type="number" min={0} step={0.5} style={{ width: 90 }}
                  placeholder="ברירת מחדל" value={cfg.round3?.recipeMinutes?.[id] ?? ''}
                  onChange={e => setCfg({ ...cfg, round3: { ...cfg.round3,
                    recipeMinutes: { ...cfg.round3?.recipeMinutes,
                      [id]: e.target.value === '' ? undefined : Number(e.target.value) } } })} /></td>
                <td><input type="number" min={0} style={{ width: 90 }}
                  placeholder="ברירת מחדל" value={cfg.round3?.recipeSilver?.[id] ?? ''}
                  onChange={e => setCfg({ ...cfg, round3: { ...cfg.round3,
                    recipeSilver: { ...cfg.round3?.recipeSilver,
                      [id]: e.target.value === '' ? undefined : Number(e.target.value) } } })} /></td>
                <td><input type="checkbox" checked={cfg.round3?.recipeEnabled?.[id] !== false}
                  onChange={e => setCfg({ ...cfg, round3: { ...cfg.round3,
                    recipeEnabled: { ...cfg.round3?.recipeEnabled, [id]: e.target.checked } } })} /></td>
              </tr>
            ))}
          </tbody>
        </table></div>
        <p className="muted" style={EXPLAIN}>שדה ריק = ברירת המחדל של המתכון. זמן 0 = ייצור מיידי (עדיין צריך לאסוף).</p>
      </section>
      <section className="card">
        <SectionTitle icon="shield">סבב 4: קהילה — PvP חי, מסחר, בסטות, קבוצות, פורום, טיפים</SectionTitle>
        <p className="muted" style={EXPLAIN}>חוקי PvP חי (טיימאאוט, פרסים, אגדיים/פריטים), מס שליחת כסף ומינימום,
          עמלת שוק, עלות יצירת קבוצה, קטגוריות פורום וטיפי הפרופסור בצ׳אט. נשמר עם כפתור השמירה למטה.</p>
        <div className="row wrap" style={{ gap: 18 }}>
          {[['pvpTurnTimeoutSec','PvP — טיימאאוט לתור (שניות)'],['pvpInviteTimeoutSec','PvP — תפוגת הזמנה (שניות)'],
            ['transferTaxPct','מס שליחת כסף %'],['transferMinSilver','שליחה — מינימום כסף'],
            ['transferMinGold','שליחה — מינימום זהב'],['transferMaxSilver','שליחה — מקסימום כסף'],
            ['transferMaxGold','שליחה — מקסימום זהב'],
            ['marketFeePct','עמלת שוק %'],
            ['guildCreateGold','יצירת קבוצה (זהב)'],['guildMaxMembers','מקסימום חברים בקבוצה'],
            ['professorTipMinutes','טיפ פרופסור — כל כמה דקות'],
          ].map(([k, label]: any) => (
            <label key={k}>{label}{' '}
              <input type="number" min={0} step={k.includes('Pct') ? 0.5 : 1} style={{ width: 110 }}
                value={cfg.round4?.[k] ?? ''}
                onChange={e => setCfg({ ...cfg, round4: { ...cfg.round4, [k]: Number(e.target.value) } })} />
            </label>
          ))}
        </div>
        <div className="row wrap" style={{ gap: 18, marginTop: 10 }}>
          {[['pvpEnabled','⚔️ PvP חי פעיל'],['pvpAllowLegendary','אגדיים מותרים ב־PvP (אם החוקים מאפשרים)'],
            ['pvpAllowItems','פריטים מותרים ב־PvP (אם החוקים מאפשרים)'],
            ['marketGoldEnabled','⭐ מודעות שוק בזהב'],['guildsEnabled','🛡️ קבוצות פעילות'],
            ['professorTipsEnabled','🎓 טיפי פרופסור בצ׳אט'],
          ].map(([k, label]: any) => (
            <label key={k}><input type="checkbox" checked={cfg.round4?.[k] !== false}
              onChange={e => setCfg({ ...cfg, round4: { ...cfg.round4, [k]: e.target.checked } })} />
              {' '}{label}</label>
          ))}
        </div>
        <h4>קטגוריות פורום (שם / אייקון / פעיל)</h4>
        <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr><th>מזהה</th><th>שם</th><th>אייקון</th><th>פתוח לפרסום</th></tr></thead>
          <tbody>
            {(cfg.round4?.forumCategories || []).map((c: any, i: number) => (
              <tr key={c.id}>
                <td><b dir="ltr">{c.id}</b></td>
                <td><input value={c.he} style={{ width: 160 }} onChange={e => {
                  const cats = [...cfg.round4.forumCategories];
                  cats[i] = { ...cats[i], he: e.target.value };
                  setCfg({ ...cfg, round4: { ...cfg.round4, forumCategories: cats } });
                }} /></td>
                <td><input value={c.icon} style={{ width: 60 }} onChange={e => {
                  const cats = [...cfg.round4.forumCategories];
                  cats[i] = { ...cats[i], icon: e.target.value };
                  setCfg({ ...cfg, round4: { ...cfg.round4, forumCategories: cats } });
                }} /></td>
                <td><input type="checkbox" checked={c.enabled !== false} onChange={e => {
                  const cats = [...cfg.round4.forumCategories];
                  cats[i] = { ...cats[i], enabled: e.target.checked };
                  setCfg({ ...cfg, round4: { ...cfg.round4, forumCategories: cats } });
                }} /></td>
              </tr>
            ))}
          </tbody>
        </table></div>
        <h4>טיפי הפרופסור (טיפ אחד בכל שורה)</h4>
        <textarea rows={6} style={{ width: '100%' }}
          value={(cfg.round4?.professorTips || []).join('\n')}
          onChange={e => setCfg({ ...cfg, round4: { ...cfg.round4,
            professorTips: e.target.value.split('\n') } })} />
        <Round4AdminLists ctx={ctx} />
      </section>
      <section className="card">
        <p className="muted" style={EXPLAIN}>דרופים ותגמולי קרבות נערכים בלשונית דרופים; מחירי חנות בלשונית פריטים; אחוזי הופעה בלשונית אחוזי הופעה.</p>
        <button className="btn primary big-btn" onClick={save}>💾 שמור הגדרות</button>
      </section>
    </div>
  );
}

// ---------------- Auto-moderation queue ----------------
const SOURCE_HE: any = { chat: '💬 צ׳אט', forum: '🗣️ פורום', message: '✉️ הודעה פרטית' };
const STATUS_HE: any = { pending: '⏳ ממתין', restored: '↩️ שוחזר', dismissed: '✓ נסגר', muted: '🔇 הושתק', banned: '⛔ נחסם' };
function Moderation({ ctx }: any) {
  const { say } = ctx;
  const [events, setEvents] = useState<any[]>([]);
  const [words, setWords] = useState('');
  const load = () => api('/api/admin/moderation').then(r => {
    setEvents(r.events); setWords(r.bannedWords.join('\n'));
  }).catch((e: any) => say(e.message, 'error'));
  useEffect(() => { load(); }, []);
  const act = async (id: string, action: string, msg: string) => {
    try { await api(`/api/admin/moderation/${id}/action`, { body: { action } }); say(msg); load(); }
    catch (e: any) { say(e.message, 'error'); }
  };
  const saveWords = async () => {
    try { await api('/api/admin/moderation/words', { method: 'PUT',
      body: { words: words.split('\n').map(w => w.trim()).filter(Boolean) } });
      say('🛡️ רשימת המילים עודכנה'); load(); }
    catch (e: any) { say(e.message, 'error'); }
  };
  return (
    <div className="grid" style={{ gap: 16 }}>
      <section className="card">
        <SectionTitle icon="shield">תור מודרציה אוטומטית</SectionTitle>
        <p className="muted" style={EXPLAIN}>הודעות עם שפה לא נאותה, קישורים או ספאם מצונזרות אוטומטית בצ׳אט, בפורום ובהודעות פרטיות.
          3 הפרות ביום = השתקה לשעה, 5 = השתקה ליממה.</p>
        {events.length === 0 && <Empty icon="sun" text="אין אירועי מודרציה — הכול נקי" />}
        {events.map(ev => (
          <div key={ev.id} className="quest-row" style={{ alignItems: 'flex-start' }}>
            <div style={{ flex: 1 }}>
              <b>{ev.username}</b> · {SOURCE_HE[ev.source] || ev.source} · {dt(ev.created_at)}
              {' '}· <Chip kind={ev.status === 'pending' ? 'warn' : ev.status === 'banned' ? 'bad' : 'ok'}>{STATUS_HE[ev.status] || ev.status}</Chip>
              <div style={{ margin: '5px 0' }}>{ev.body}</div>
              <small className="muted">נתפס: {ev.matched} · פעולה: {ev.action}</small>
            </div>
            {ev.status === 'pending' && (
              <div className="row wrap">
                <button className="btn small" onClick={() => act(ev.id, 'restore', 'ההודעה שוחזרה')}>↩️ שחזר</button>
                <button className="btn small" onClick={() => act(ev.id, 'dismiss', 'האירוע נסגר')}>✓ סגור</button>
                <button className="btn small" onClick={() => act(ev.id, 'mute', 'המשתמש הושתק ליממה')}>🔇 השתק</button>
                <button className="btn small danger" onClick={() => act(ev.id, 'ban', 'המשתמש נחסם')}>⛔ חסום</button>
              </div>
            )}
          </div>
        ))}
      </section>
      <section className="card">
        <SectionTitle icon="alert">מילים אסורות (מילה בכל שורה)</SectionTitle>
        <textarea dir="auto" lang="he" rows={12} style={{ width: '100%' }} value={words}
          onChange={e => setWords(e.target.value)} />
        <button className="btn primary" onClick={saveWords} style={{ marginTop: 10 }}>💾 שמור רשימה</button>
      </section>
    </div>
  );
}


// ---------------- News posts ----------------
function NewsAdmin({ ctx }: any) {
  const { say } = ctx;
  const [news, setNews] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [category, setCategory] = useState('news');
  const load = () => api('/api/admin/news').then(r => setNews(r.news)).catch((e: any) => say(e.message, 'error'));
  useEffect(() => { load(); }, []);
  const submit = async () => {
    try {
      if (editId) await api(`/api/admin/news/${editId}`, { method: 'PUT', body: { title, body, category } });
      else await api('/api/admin/news', { body: { title, body, category } });
      say(editId ? '📰 הפוסט עודכן' : '📰 הפוסט פורסם');
      setTitle(''); setBody(''); setEditId(null); setCategory('news'); load();
    } catch (e: any) { say(e.message, 'error'); }
  };
  return (
    <div className="grid" style={{ gap: 16 }}>
      <section className="card">
        <SectionTitle icon="news">{editId ? 'עריכת פוסט' : 'פוסט חדש'}</SectionTitle>
        <div className="grid" style={{ gap: 10 }}>
          <input dir="auto" lang="he" placeholder="כותרת…" value={title} maxLength={160}
            onChange={e => setTitle(e.target.value)} />
          <label>קטגוריה{' '}
            <select value={category} onChange={e => setCategory(e.target.value)}>
              <option value="news">📰 חדשות</option>
              <option value="changelog">🛠️ יומן שינויים</option>
              <option value="daily">📅 יומיות</option>
            </select></label>
          <RichEditor value={body} placeholder="תוכן הפוסט — עיצוב, צבעים, תמונות וקישורים…"
            minHeight={170} onChange={setBody} />
          <div className="row wrap">
            <button className="btn primary" disabled={!title.trim() || (!richTextOf(body) && !/<img/i.test(body))} onClick={submit}>
              {editId ? '💾 שמור שינויים' : '📰 פרסם'}</button>
            {editId && <button className="btn ghost" onClick={() => { setEditId(null); setTitle(''); setBody(''); }}>ביטול</button>}
          </div>
        </div>
      </section>
      <section className="card">
        <SectionTitle icon="news">פוסטים קיימים ({news.length})</SectionTitle>
        {news.map(n => (
          <div key={n.id} className="quest-row" style={{ alignItems: 'flex-start' }}>
            <div style={{ flex: 1 }}>
              <b>{n.title}</b> <small className="muted">{dt(n.created_at)} · {{ news: '📰 חדשות', changelog: '🛠️ יומן שינויים', daily: '📅 יומיות' }[n.category as string] || '📰 חדשות'}</small>
              <RichBody html={n.body} className="news-admin-body" />
            </div>
            <div className="row wrap">
              <button className="btn small" onClick={() => { setEditId(n.id); setTitle(n.title); setBody(n.body); setCategory(n.category || 'news'); window.scrollTo(0, 0); }}>✏️ ערוך</button>
              <button className="btn small danger" onClick={async () => {
                if (!await confirmDialog(`למחוק את "${n.title}"?`, { confirmText: 'מחק' })) return;
                try { await api(`/api/admin/news/${n.id}`, { method: 'DELETE' }); say('הפוסט נמחק'); load(); }
                catch (e: any) { say(e.message, 'error'); }
              }}>🗑️ מחק</button>
            </div>
          </div>
        ))}
        {news.length === 0 && <Empty icon="news" text="אין פוסטים עדיין" />}
      </section>
    </div>
  );
}

// ---------------- Collection book claims ----------------
function CollectionsAdmin({ ctx }: any) {
  const { say } = ctx;
  const [claims, setClaims] = useState<any[]>([]);
  const load = () => api('/api/admin/collections').then(r => setClaims(r.claims)).catch((e: any) => say(e.message, 'error'));
  useEffect(() => { load(); }, []);
  const reset = async (body: any, label: string) => {
    if (!await confirmDialog(`לאפס ${label}? השחקן יוכל לאסוף את הפרס שוב.`, { confirmText: 'אפס' })) return;
    try {
      const r = await api('/api/admin/collections/reset', { body });
      say(`📖 אופסו ${r.deleted} השלמות`); load();
    } catch (e: any) { say(e.message, 'error'); }
  };
  return (
    <section className="card">
      <SectionTitle icon="book">השלמות אוספים ({claims.length})</SectionTitle>
      <p className="muted" style={EXPLAIN}>פרסי ספר האוספים שנאספו. איפוס מוחק את רישום ההשלמה ומאפשר איסוף חוזר.</p>
      {claims.map((c: any) => (
        <div key={c.user_id + c.collection_id} className="quest-row">
          <div style={{ flex: 1 }}>
            <b>{c.title}</b>
            <small className="muted"> · {c.trainer_name} (@{c.username}) · {c.reward} זהב · {dt(c.claimed_at)}</small>
          </div>
          <div className="row wrap">
            <button className="btn small" onClick={() => reset(
              { userId: c.user_id, collectionId: c.collection_id }, `את "${c.title}" של ${c.trainer_name}`)}>אפס השלמה</button>
            <button className="btn small danger" onClick={() => reset(
              { userId: c.user_id }, `את כל האוספים של ${c.trainer_name}`)}>אפס למשתמש</button>
          </div>
        </div>
      ))}
      {claims.length === 0 && <Empty icon="book" text="אף שחקן עוד לא השלים אוסף" />}
    </section>
  );
}

// ---------------- bug report queue ----------------
function BugsAdmin({ ctx }: any) {
  const { say } = ctx;
  const [data, setData] = useState<any>(null);
  const [filter, setFilter] = useState('all');
  const [notes, setNotes] = useState<any>({});
  const load = (f = filter) => api('/api/admin/bugs' + (f !== 'all' ? '?status=' + f : ''))
    .then(setData).catch((e: any) => say(e.message, 'error'));
  useEffect(() => { load(); }, []);
  if (!data) return <p className="muted">טוען דיווחים…</p>;
  const catHe = Object.fromEntries(data.categories.map((c: any) => [c.id, c.he]));
  const update = async (r: any, status: string) => {
    try {
      await api('/api/admin/bugs/' + r.id, { method: 'PUT',
        body: { status, adminNote: notes[r.id] ?? r.admin_note ?? '' } });
      say('הדיווח עודכן והמדווח קיבל התראה'); load();
    } catch (e: any) { say(e.message, 'error'); }
  };
  return (
    <div className="grid" style={{ gap: 16 }}>
      <section className="card">
        <SectionTitle icon="alert">תור דיווחי באגים
          ({Object.values(data.counts).reduce((a: any, b: any) => a + b, 0) as number})</SectionTitle>
        <div className="chips">
          <button className={`chip btn-chip ${filter === 'all' ? 'active' : ''}`}
            style={{ ['--chip' as any]: '#10204a' }}
            onClick={() => { setFilter('all'); load('all'); }}>הכול</button>
          {data.statuses.map((st: any, i: number) => (
            <button key={st.id} className={`chip btn-chip ${filter === st.id ? 'active' : ''}`}
              style={{ ['--chip' as any]: ['#ffb020', '#2f7fe0', '#3ddc84', '#e64980', '#b06ee8'][i % 5] }}
              onClick={() => { setFilter(st.id); load(st.id); }}>
              {st.he} ({data.counts[st.id] || 0})</button>))}
        </div>
        {data.reports.length === 0 && <Empty icon="alert" text="אין דיווחים בסטטוס הזה — נקי!" />}
        {data.reports.map((r: any) => (
          <div key={r.id} className="quest-row" style={{ alignItems: 'flex-start' }}>
            <div style={{ flex: 1, minWidth: 220 }}>
              <b>{catHe[r.category] || r.category}</b>
              <small className="muted"> · {r.username} · {dt(r.created_at)}
                {r.page ? ` · עמוד: ${r.page}` : ''} · סטטוס: {
                  data.statuses.find((x: any) => x.id === r.status)?.he || r.status}</small>
              <div style={EXPLAIN}>{r.body}</div>
              <input placeholder="הערת הנהלה למדווח (תישלח בהתראה)…"
                value={notes[r.id] ?? r.admin_note ?? ''} style={{ width: '100%', marginTop: 6 }}
                onChange={e => setNotes({ ...notes, [r.id]: e.target.value })} />
            </div>
            <div className="row wrap">
              <select value={r.status} onChange={e => update(r, e.target.value)}>
                {data.statuses.map((st: any) =>
                  <option key={st.id} value={st.id}>{st.he}</option>)}
              </select>
              <button className="btn small" onClick={() => update(r, r.status)}>💾 שמור הערה</button>
              <button className="btn small danger" onClick={async () => {
                if (!await confirmDialog('למחוק את הדיווח?', { confirmText: 'מחק' })) return;
                await api('/api/admin/bugs/' + r.id, { method: 'DELETE' }); load();
              }}>🗑️</button>
            </div>
          </div>))}
      </section>
    </div>
  );
}

// ---------------- achievements admin: grant / reset ----------------
function AchievementsAdmin({ ctx }: any) {
  const { say } = ctx;
  const [username, setUsername] = useState('');
  const [state, setState] = useState<any>(null);
  const lookup = async () => {
    try {
      const r = await api('/api/admin/achievements?username=' + encodeURIComponent(username));
      if (!r.userState) { say('המשתמש לא נמצא', 'error'); setState(null); return; }
      setState(r.userState);
    } catch (e: any) { say(e.message, 'error'); }
  };
  const act = async (action: string, achievementId = '') => {
    try {
      const r = await api('/api/admin/achievements/action',
        { body: { username: state.user.username, action, achievementId } });
      setState(r.userState);
      say(action === 'grant' ? 'ההישג הוענק — השחקן יאסוף את הפרס'
        : action === 'reset-all' ? 'כל ההישגים אופסו' : 'ההישג אופס');
    } catch (e: any) { say(e.message, 'error'); }
  };
  return (
    <section className="card">
      <SectionTitle icon="trophy">הישגים: הענקה ואיפוס</SectionTitle>
      <p className="muted" style={EXPLAIN}>הענקה פותחת הישג לאיסוף פרס על ידי השחקן.
        איפוס מוחק איסוף/הענקה ומאפשר השלמה מחדש (וגם מסיר תואר מוצג של אותו הישג).</p>
      <div className="row wrap">
        <input placeholder="שם משתמש…" dir="ltr" value={username}
          onChange={e => setUsername(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && lookup()} />
        <button className="btn primary" onClick={lookup}>טען שחקן</button>
        {state && <button className="btn danger" onClick={async () => {
          if (await confirmDialog(`לאפס את כל ההישגים של ${state.user.trainerName}?`,
            { confirmText: 'אפס הכול' })) act('reset-all');
        }}>אפס את כל ההישגים</button>}
      </div>
      {state && (<>
        <h4>{state.user.trainerName} (@{state.user.username})
          {state.user.title ? ` · תואר: "${state.user.title}"` : ''}</h4>
        {state.achievements.map((a: any) => (
          <div key={a.id} className="quest-row">
            <span style={{ flex: 1 }}>{a.icon} <b>{a.he}</b>
              <small className="muted"> · {a.progress}/{a.goal}
                {a.claimed ? ' · ✓ נאסף' : a.done ? ' · מוכן לאיסוף' : ''}
                {a.granted ? ' · הוענק' : ''}</small></span>
            <span className="row wrap">
              {!a.done && <button className="btn small" onClick={() => act('grant', a.id)}>הענק</button>}
              {(a.claimed || a.granted) &&
                <button className="btn small danger" onClick={() => act('reset', a.id)}>אפס</button>}
            </span>
          </div>))}
      </>)}
    </section>
  );
}
