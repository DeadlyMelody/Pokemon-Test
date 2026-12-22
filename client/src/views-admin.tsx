// Admin panel (owner tools). Server verifies is_admin on every endpoint;
// this view only renders for admins.
import React, { useEffect, useState } from 'react';
import { api, fmt, timeAgo, pname, ItemIcon, characterSrc, SectionTitle, Empty, Modal, fmtDateTime } from './lib';

const TABS: any[] = [
  ['overview', '📊 סקירה'], ['items', '🛒 פריטים'], ['characters', '🧑‍🎨 דמויות'],
  ['users', '👥 משתמשים'], ['chat', '💬 צ׳אט'], ['logs', '📜 לוגים'],
];
const KIND_HE: any = {
  ball: 'כדור תפיסה', heal: 'ריפוי HP', revive: 'החייאה', cure: 'ריפוי סטטוס',
  candy: 'סוכרייה (רמה)', stone: 'אבן התפתחות', seed: 'זרע/חווה', food: 'מזון/אושר', egg: 'ביצה',
};
const dt = (ts: any) => fmtDateTime(ts);

export function AdminView({ ctx }: any) {
  const [tab, setTab] = useState('overview');
  return (
    <div>
      <h2>🛡️ פאנל אדמין</h2>
      <p className="muted">ניהול המשחק דרך המשתמש שלך. כל פעולה נרשמת בלוג האדמין.</p>
      <div className="tabs admin-tabs">
        {TABS.map(([id, label]) => (
          <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      {tab === 'overview' && <Overview ctx={ctx} go={setTab} />}
      {tab === 'items' && <Items ctx={ctx} />}
      {tab === 'characters' && <Characters ctx={ctx} />}
      {tab === 'users' && <Users ctx={ctx} />}
      {tab === 'chat' && <ChatModeration ctx={ctx} />}
      {tab === 'logs' && <Logs ctx={ctx} />}
    </div>
  );
}

function useLoad(path: string, deps: any[] = []) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const load = () => api(path).then(setData).catch((e: any) => setError(e.message));
  useEffect(() => { load(); }, deps);
  return { data, error, load };
}

function Overview({ ctx, go }: any) {
  const { data, error } = useLoad('/api/admin/overview');
  if (error) return <section className="card"><Empty icon="⛔" text={error} /></section>;
  if (!data) return <section className="card">טוען…</section>;
  const stats: any[] = [
    ['👥 משתמשים', data.users, 'users'], ['🟢 מחוברים עכשיו', data.online, 'users'],
    ['📅 פעילים היום', data.activeToday, 'users'], ['🛡️ אדמינים', data.admins, 'users'],
    ['🚫 חסומים', data.banned, 'users'], ['🔴 פוקימונים בעולם', data.pokemon, 'users'],
    ['💬 הודעות צ׳אט', data.chatMessages, 'chat'], ['🗣️ אשכולות פורום', data.forumThreads, 'logs'],
    ['🏪 מודעות שוק פתוחות', data.marketOpen, 'logs'], ['💰 עסקאות שוק', data.marketSold, 'logs'],
    ['🔄 מסחרים', data.trades, 'logs'], ['⚔️ קרבות', data.battles, 'logs'],
    ['🛒 פריטים בחנות', `${data.itemsActive}/${data.items}`, 'items'],
    ['🧑‍🎨 דמויות פעילות', data.characters, 'characters'],
    ['📕 מינים מסונכרנים', `${data.speciesSynced}/1025`, 'logs'],
  ];
  return (
    <>
      <div className="admin-stat-grid">
        {stats.map(([label, value, tab]: any) => (
          <button key={label} className="admin-stat" onClick={() => go(tab)}>
            <b>{typeof value === 'number' ? fmt(value) : value}</b><small>{label}</small>
          </button>
        ))}
      </div>
      <div className="admin-two-col">
        <section className="card">
          <SectionTitle icon="🆕">משתמשים חדשים</SectionTitle>
          {data.recentUsers.map((u: any) => (
            <div key={u.id} className="admin-row">
              <span><b>{u.trainer_name}</b> <small className="muted">@{u.username} · דרגה {u.level}{u.is_admin ? ' · 🛡️' : ''}</small></span>
              <small className="muted">{timeAgo(u.created_at)}</small>
            </div>
          ))}
        </section>
        <section className="card">
          <SectionTitle icon="📜">פעולות אדמין אחרונות</SectionTitle>
          {data.recentLog.length === 0 && <Empty icon="📜" text="עוד לא בוצעו פעולות אדמין." />}
          {data.recentLog.map((l: any) => (
            <div key={l.id} className="admin-row">
              <span><b>{l.action}</b> <small className="muted">{l.target} · {l.details}</small></span>
              <small className="muted">{timeAgo(l.created_at)}</small>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}

const EMPTY_ITEM = { id: '', he: '', en: '', price: 100, gold: 0, kind: 'food', power: 0, desc: '', icon: '', sprite: '', category: '', active: true, sort: 999 };
function Items({ ctx }: any) {
  const { say, refresh } = ctx;
  const { data, error, load } = useLoad('/api/admin/items');
  const [form, setForm] = useState<any>(null);
  const [search, setSearch] = useState('');
  if (error) return <section className="card"><Empty icon="⛔" text={error} /></section>;
  if (!data) return <section className="card">טוען…</section>;
  const items = data.items.filter((i: any) =>
    !search || i.he.includes(search) || i.id.includes(search.toLowerCase()));
  const save = async () => {
    try {
      if (form.isNew) await api('/api/admin/items', { body: form });
      else await api('/api/admin/items/' + form.id, { method: 'PUT', body: form });
      say('הפריט נשמר ✅'); setForm(null); load(); refresh();
    } catch (e: any) { say(e.message); }
  };
  const remove = async (item: any) => {
    if (!confirm(`למחוק/להשבית את "${item.he}"? אם שחקנים מחזיקים אותו, הוא רק יוסתר מהחנות.`)) return;
    try {
      const r = await api('/api/admin/items/' + item.id, { method: 'DELETE' });
      say(r.mode === 'deleted' ? 'הפריט נמחק 🗑️' : `הפריט הוסתר מהחנות (מוחזק אצל ${r.held} שחקנים) 🙈`);
      load(); refresh();
    } catch (e: any) { say(e.message); }
  };
  const toggle = async (item: any) => {
    try {
      await api('/api/admin/items/' + item.id, { method: 'PUT', body: { ...item, active: !item.active } });
      say(item.active ? 'הפריט הוסתר 🙈' : 'הפריט חזר לחנות ✅'); load(); refresh();
    } catch (e: any) { say(e.message); }
  };
  return (
    <section className="card">
      <SectionTitle icon="🛒" action={
        <button className="btn small primary" onClick={() => setForm({ ...EMPTY_ITEM, isNew: true })}>＋ פריט חדש</button>
      }>קטלוג החנות ({data.items.length})</SectionTitle>
      <input className="admin-search" placeholder="חיפוש פריט…" value={search} onChange={e => setSearch(e.target.value)} />
      <div className="admin-table-wrap"><table className="admin-table">
        <thead><tr><th>פריט</th><th>סוג</th><th>מחיר</th><th>עוצמה</th><th>מצב</th><th>פעולות</th></tr></thead>
        <tbody>
          {items.map((i: any) => (
            <tr key={i.id} className={i.active ? '' : 'dim-row'}>
              <td><span className="item-icon small-icon"><ItemIcon item={i} /></span> <b>{i.he}</b>
                <small className="muted block" dir="ltr">{i.en || i.id}</small></td>
              <td>{KIND_HE[i.kind] || i.kind}</td>
              <td>{i.gold ? `⭐ ${i.gold}` : `🪙 ${fmt(i.price)}`}</td>
              <td dir="ltr">{i.power || '—'}</td>
              <td>{i.active ? '✅ בחנות' : '🙈 מוסתר'}</td>
              <td className="admin-actions">
                <button className="btn small" onClick={() => setForm({ ...i })}>✏️ ערוך</button>
                <button className="btn small ghost" onClick={() => toggle(i)}>{i.active ? 'הסתר' : 'הצג'}</button>
                <button className="btn small ghost danger" onClick={() => remove(i)}>🗑️</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>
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
              <input type="number" step="0.1" min="0" value={form.power} onChange={e => setForm({ ...form, power: Number(e.target.value) })} /></label>
            <label>שם באנגלית
              <input dir="ltr" value={form.en || ''} onChange={e => setForm({ ...form, en: e.target.value })} placeholder="Poké Ball" /></label>
            <label>ספרייט (כתובת תמונה)
              <input dir="ltr" value={form.sprite || ''} onChange={e => setForm({ ...form, sprite: e.target.value, icon: e.target.value })} placeholder="https://…/items/poke-ball.png" /></label>
            <label>קטגוריה בחנות
              <input value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} placeholder="ball / heal / stone / food / seed" /></label>
            <label className="span2">תיאור
              <input value={form.desc} onChange={e => setForm({ ...form, desc: e.target.value })} /></label>
            <label>סדר תצוגה
              <input type="number" value={form.sort} onChange={e => setForm({ ...form, sort: Number(e.target.value) })} /></label>
            <label className="check-label">
              <input type="checkbox" checked={!!form.active} onChange={e => setForm({ ...form, active: e.target.checked })} />
              מוצג בחנות</label>
          </div>
          <div className="admin-form-actions">
            <button className="btn primary" onClick={save}>💾 שמור פריט</button>
            <button className="btn ghost" onClick={() => setForm(null)}>ביטול</button>
          </div>
        </Modal>
      )}
    </section>
  );
}

function Characters({ ctx }: any) {
  const { say, refresh } = ctx;
  const { data, error, load } = useLoad('/api/admin/characters');
  const [form, setForm] = useState<any>(null);
  if (error) return <section className="card"><Empty icon="⛔" text={error} /></section>;
  if (!data) return <section className="card">טוען…</section>;
  const save = async () => {
    try {
      if (form.isNew) await api('/api/admin/characters', { body: form });
      else await api('/api/admin/characters/' + form.id, { method: 'PUT', body: form });
      say('הדמות נשמרה ✅'); setForm(null); load(); refresh();
    } catch (e: any) { say(e.message); }
  };
  const remove = async (c: any) => {
    if (!confirm(`למחוק/להשבית את הדמות "${c.label}"?`)) return;
    try {
      const r = await api('/api/admin/characters/' + c.id, { method: 'DELETE' });
      say(r.mode === 'deleted' ? 'הדמות נמחקה 🗑️' : `הדמות הושבתה (${r.users} שחקנים משתמשים בה) 🙈`);
      load(); refresh();
    } catch (e: any) { say(e.message); }
  };
  return (
    <section className="card">
      <SectionTitle icon="🧑‍🎨" action={
        <button className="btn small primary" onClick={() => setForm({ id: '', label: '', imageUrl: '', active: true, sort: 999, isNew: true })}>＋ דמות חדשה</button>
      }>דמויות מאמן לבחירת השחקנים</SectionTitle>
      <div className="admin-char-grid">
        {data.characters.map((c: any) => (
          <div key={c.id} className={`admin-char ${c.active ? '' : 'dim-row'}`}>
            <img src={characterSrc(c)} alt={c.label} loading="lazy" />
            <b>{c.label}</b>
            <small className="muted" dir="ltr">{c.id}</small>
            <small className="muted">{c.users} שחקנים · {c.active ? '✅ פעילה' : '🙈 מושבתת'}</small>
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
            <label className="check-label">
              <input type="checkbox" checked={!!form.active} onChange={e => setForm({ ...form, active: e.target.checked })} />
              פעילה לבחירה</label>
          </div>
          <div className="admin-form-actions">
            <button className="btn primary" onClick={save}>💾 שמור דמות</button>
            <button className="btn ghost" onClick={() => setForm(null)}>ביטול</button>
          </div>
        </Modal>
      )}
    </section>
  );
}

function Users({ ctx }: any) {
  const { say, refresh } = ctx;
  const [search, setSearch] = useState('');
  const { data, error, load } = useLoad('/api/admin/users?search=' + encodeURIComponent(search), [search]);
  const [selected, setSelected] = useState<string | null>(null);
  if (error) return <section className="card"><Empty icon="⛔" text={error} /></section>;
  return (
    <section className="card">
      <SectionTitle icon="👥">משתמשים{data ? ` (${data.users.length})` : ''}</SectionTitle>
      <input className="admin-search" placeholder="חיפוש לפי שם משתמש / שם מאמן…"
        value={search} onChange={e => setSearch(e.target.value)} />
      {!data ? 'טוען…' : (
        <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr><th>משתמש</th><th>דרגה</th><th>מטבעות</th><th>פוקימונים</th><th>סטטוס</th><th>פעילות אחרונה</th><th /></tr></thead>
          <tbody>
            {data.users.map((u: any) => (
              <tr key={u.id} className={u.banned ? 'dim-row' : ''}>
                <td><b>{u.trainerName}</b> {u.isAdmin && '🛡️'}
                  <small className="muted block" dir="ltr">@{u.username}</small></td>
                <td>{u.level}</td>
                <td>🪙 {fmt(u.silver)} · ⭐ {u.gold}</td>
                <td>{u.pokemonCount}</td>
                <td>{u.banned ? '🚫 חסום' : u.mutedUntil > Date.now() ? '🔇 מושתק' : u.online ? '🟢 מחובר' : '⚪ לא מחובר'}</td>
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
  const [grant, setGrant] = useState({ speciesId: 25, level: 5, shiny: false });
  const [give, setGive] = useState({ itemId: 'poke-ball', qty: 1 });
  useEffect(() => { if (data?.user) setEdit({ ...data.user }); }, [data?.user?.id]);
  if (error) return <Modal title="משתמש" onClose={close}><Empty icon="⛔" text={error} /></Modal>;
  if (!data || !edit) return <Modal title="משתמש" onClose={close}>טוען…</Modal>;
  const u = data.user;
  const isSelf = u.id === boot.user.id;
  const act = async (fn: () => Promise<any>, msg: string) => {
    try { await fn(); say(msg); load(); reloadList(); refresh(); }
    catch (e: any) { say(e.message); }
  };
  const save = () => act(() => api('/api/admin/users/' + u.id, {
    method: 'PUT',
    body: { silver: edit.silver, gold: edit.gold, candies: edit.candies, level: edit.level, trainerName: edit.trainerName },
  }), 'המשתמש עודכן ✅');
  const deleteUser = async () => {
    const typed = prompt(`מחיקת משתמש היא לצמיתות ומוחקת את כל הנתונים שלו.\nלהמשך הקלד את שם המשתמש המדויק: ${u.username}`);
    if (typed !== u.username) { if (typed != null) say('המחיקה בוטלה — השם לא תאם'); return; }
    if (!confirm(`בטוח לגמרי? למחוק את ${u.username} לצמיתות?`)) return;
    try {
      await api('/api/admin/users/' + u.id, { method: 'DELETE', body: { confirm: u.username } });
      say('המשתמש נמחק 🗑️'); close(); reloadList(); refresh();
    } catch (e: any) { say(e.message); }
  };
  return (
    <Modal title={`👤 ${u.trainerName} (@${u.username})`} onClose={close} wide>
      <p className="muted">
        נרשם {dt(u.createdAt)} · פעילות אחרונה {dt(u.lastSeen)} · {u.region} ·
        תגים {u.badges.length}/8 · ניצחונות {u.stats.wins || 0} · תפיסות {u.stats.catches || 0}
        {u.isAdmin && ' · 🛡️ אדמין'}{u.banned && ' · 🚫 חסום'}
        {u.mutedUntil > Date.now() && ` · 🔇 מושתק עד ${dt(u.mutedUntil)}`}
      </p>
      <div className="admin-form">
        <label>שם מאמן<input value={edit.trainerName} onChange={e => setEdit({ ...edit, trainerName: e.target.value })} /></label>
        <label>דרגה<input type="number" min="1" max="100" value={edit.level} onChange={e => setEdit({ ...edit, level: Number(e.target.value) })} /></label>
        <label>🪙 כסף<input type="number" min="0" value={edit.silver} onChange={e => setEdit({ ...edit, silver: Number(e.target.value) })} /></label>
        <label>⭐ זהב<input type="number" min="0" value={edit.gold} onChange={e => setEdit({ ...edit, gold: Number(e.target.value) })} /></label>
        <label>🍬 ממתקים<input type="number" min="0" value={edit.candies} onChange={e => setEdit({ ...edit, candies: Number(e.target.value) })} /></label>
      </div>
      <div className="admin-form-actions">
        <button className="btn primary" onClick={save}>💾 שמור שינויים</button>
        {!isSelf && <button className="btn" onClick={() => act(() =>
          api('/api/admin/users/' + u.id, { method: 'PUT', body: { isAdmin: !u.isAdmin } }),
          u.isAdmin ? 'הרשאת האדמין נשללה' : 'הוענקה הרשאת אדמין 🛡️')}>
          {u.isAdmin ? 'שלול אדמין' : '🛡️ הענק אדמין'}</button>}
        {!isSelf && <button className="btn danger" onClick={() => {
          if (u.banned || confirm(`לחסום את ${u.username}? הוא ינותק ולא יוכל להתחבר.`))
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
        {!isSelf && <button className="btn danger" onClick={deleteUser}>🗑️ מחק משתמש</button>}
      </div>

      <h4>🎁 הענקת פוקימון / פריט</h4>
      <div className="admin-form">
        <label>מספר מין (1–1025)<input type="number" min="1" max="1025" value={grant.speciesId}
          onChange={e => setGrant({ ...grant, speciesId: Number(e.target.value) })} /></label>
        <label>רמה<input type="number" min="1" max="100" value={grant.level}
          onChange={e => setGrant({ ...grant, level: Number(e.target.value) })} /></label>
        <label className="check-label"><input type="checkbox" checked={grant.shiny}
          onChange={e => setGrant({ ...grant, shiny: e.target.checked })} /> שייני ✨</label>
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

      <h4>👥 צוות ({data.team.length}) ו־PC ({data.pc.length})</h4>
      <div className="admin-poke-list">
        {[...data.team, ...data.pc].map((p: any) => (
          <div key={p.id} className="admin-row">
            <span><img className="admin-mini-sprite" src={p.sprite} alt="" /> <b>{pname(p)}</b>
              <small className="muted"> Lv.{p.level} · {p.location === 'team' ? 'צוות' : 'PC'} · IV {p.ivPercent}%{p.shiny ? ' ✨' : ''} · HP {p.hp}/{p.maxHp}</small></span>
            <span className="admin-actions">
              <button className="btn small ghost" onClick={() => {
                const lvl = prompt(`רמה חדשה ל${pname(p)} (1–100):`, String(p.level));
                if (lvl) act(() => api('/api/admin/pokemon/' + p.id, { method: 'PUT', body: { level: Number(lvl), heal: true } }), 'הרמה עודכנה ✅');
              }}>רמה</button>
              <button className="btn small ghost" onClick={() => act(() =>
                api('/api/admin/pokemon/' + p.id, { method: 'PUT', body: { heal: true } }), 'רופא ❤️')}>רפא</button>
              <button className="btn small ghost danger" onClick={() => {
                if (confirm(`למחוק את ${pname(p)} של ${u.username}?`))
                  act(() => api('/api/admin/pokemon/' + p.id, { method: 'DELETE' }), 'הפוקימון נמחק 🗑️');
              }}>🗑️</button>
            </span>
          </div>
        ))}
        {data.team.length + data.pc.length === 0 && <Empty icon="🔴" text="אין פוקימונים." />}
      </div>

      <h4>🎒 מלאי</h4>
      <p>{data.inventory.length
        ? data.inventory.map((i: any) => `${i.he} ×${i.qty}`).join(' · ')
        : 'התיק ריק.'}</p>
      {!!data.chat.length && <>
        <h4>💬 הודעות צ׳אט אחרונות</h4>
        {data.chat.map((m: any) => (
          <div key={m.id} className="admin-row"><span>{m.body}</span><small className="muted">{dt(m.created_at)}</small></div>
        ))}
      </>}
    </Modal>
  );
}

function ChatModeration({ ctx }: any) {
  const { say } = ctx;
  const { data, error, load } = useLoad('/api/admin/chat');
  if (error) return <section className="card"><Empty icon="⛔" text={error} /></section>;
  if (!data) return <section className="card">טוען…</section>;
  const act = async (fn: () => Promise<any>, msg: string) => {
    try { await fn(); say(msg); load(); } catch (e: any) { say(e.message); }
  };
  return (
    <section className="card">
      <SectionTitle icon="💬" action={
        <button className="btn small danger" onClick={() => {
          if (confirm('לנקות את כל הצ׳אט? כל ההודעות יימחקו.'))
            act(() => api('/api/admin/chat/clear', { body: { confirm: 'CLEAR' } }), 'הצ׳אט נוקה 🧹');
        }}>🧹 נקה צ׳אט</button>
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
      {data.messages.length === 0 && <Empty icon="💬" text="אין הודעות בצ׳אט." />}
    </section>
  );
}

const LOG_TYPES: any[] = [
  ['admin', '🛡️ פעולות אדמין'], ['chat', '💬 צ׳אט'], ['forum', '🗣️ פורום'],
  ['market', '🏪 שוק'], ['trades', '🔄 מסחר'], ['battles', '⚔️ קרבות'],
];
function Logs({ ctx }: any) {
  const { say } = ctx;
  const [type, setType] = useState('admin');
  const { data, error, load } = useLoad('/api/admin/logs?type=' + type, [type]);
  const delThread = async (t: any) => {
    if (!confirm(`למחוק את האשכול "${t.title}" וכל התגובות?`)) return;
    try { await api('/api/admin/forum/threads/' + t.id, { method: 'DELETE' }); say('האשכול נמחק 🗑️'); load(); }
    catch (e: any) { say(e.message); }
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
      <SectionTitle icon="📜">לוגים</SectionTitle>
      <div className="chips">
        {LOG_TYPES.map(([id, label]) => (
          <button key={id} className={`chip btn-chip ${type === id ? 'active' : ''}`} onClick={() => setType(id)}>{label}</button>
        ))}
        <button className="chip btn-chip" onClick={load}>↻ רענן</button>
      </div>
      {error ? <Empty icon="⛔" text={error} /> : !data ? 'טוען…' : data.rows.length === 0
        ? <Empty icon="📜" text="אין רשומות." />
        : data.rows.map((r: any) => (
          <div key={r.id} className="admin-row">
            <span>{line(r)}</span>
            <span className="admin-actions">
              <small className="muted">{dt(r.created_at)}</small>
              {type === 'forum' && <button className="btn small ghost danger" onClick={() => delThread(r)}>🗑️</button>}
            </span>
          </div>
        ))}
    </section>
  );
}
