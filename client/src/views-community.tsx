// Market, trade, PvP, leaderboard, forum, messages, profile, chat.
import React, { useEffect, useRef, useState } from 'react';
import {
  api, TYPE_HE, pname, speciesName, fmt, timeAgo, itemIcon,
  TypeBadges, HpBar, GradeBadge, PokeCard, SectionTitle, Empty, Modal,
  trainerSrc, avatarSrc, fmtDate, fmtTime, ItemIcon, RichEditor, RichBody, richTextOf, Icon, Pokeball, PageHead, ThemeIcon, CurrencyIcon } from './lib';

// ---------------- Market ----------------
export function MarketView({ ctx }: any) {
  const { boot, say, refresh } = ctx;
  const [data, setData] = useState<any>(null);
  const [mine, setMine] = useState<any>(null);
  const [price, setPrice] = useState(1000);
  const [sellId, setSellId] = useState('');
  const [sellItem, setSellItem] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('new');
  const [onlyMine, setOnlyMine] = useState(false);
  const load = () => {
    api('/api/market').then(setData).catch((e: any) => say(e.message));
    api('/api/pokemon').then(setMine).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  if (!data) return <p className="muted">טוען שוק…</p>;
  const act = async (path: string, body: any, msg: string) => {
    try { await api(path, { body }); say(msg); load(); refresh(); } catch (e: any) { say(e.message); }
  };
  const myPokemon = mine ? [...mine.team, ...mine.pc] : boot.team;
  let listings = data.listings.filter((l: any) =>
    (!onlyMine || l.mine) &&
    (!search || (l.pokemon && (pname(l.pokemon).includes(search) || l.pokemon.name.includes(search.toLowerCase())))
      || (l.item && l.item.he.includes(search)) || l.seller.includes(search)));
  if (sort === 'cheap') listings = [...listings].sort((a: any, b: any) => a.price - b.price);
  if (sort === 'iv') listings = [...listings].sort((a: any, b: any) => (b.pokemon?.ivPercent || 0) - (a.pokemon?.ivPercent || 0));
  if (sort === 'level') listings = [...listings].sort((a: any, b: any) => (b.pokemon?.level || 0) - (a.pokemon?.level || 0));
  return (
    <div>
      <PageHead theme="market" title="השוק" sub="מודעות אמיתיות של שחקנים — קנה ומכור" />
      <section className="card stall-card">
        <SectionTitle icon="🧺">הבסטה שלי</SectionTitle>
        <div className="row wrap">
          <select value={sellId} onChange={e => { setSellId(e.target.value); setSellItem(''); }}>
            <option value="">בחר פוקימון למכירה…</option>
            {myPokemon.map((p: any) => (
              <option key={p.id} value={p.id}>{pname(p)} · רמה {p.level} · IV {p.ivPercent}% ({p.ivGrade}){p.shiny ? ' ✨' : ''} · {p.location === 'team' ? 'צוות' : 'PC'}</option>
            ))}
          </select>
          <select value={sellItem} onChange={e => { setSellItem(e.target.value); setSellId(''); }}>
            <option value="">או פריט מהתיק…</option>
            {boot.inventory.map((i: any) => <option key={i.itemId} value={i.itemId}>{i.he} ({i.en}) ×{i.qty}</option>)}
          </select>
          <label>מחיר 🪙 <input type="number" value={price} min={1} onChange={e => setPrice(Number(e.target.value))} style={{ width: 110 }} /></label>
          <button className="btn primary" disabled={!sellId && !sellItem}
            onClick={() => act('/api/market/list', sellId ? { pokemonId: sellId, price } : { itemId: sellItem, price }, '📣 המודעה פורסמה בבסטה!')}>
            פרסם מודעה</button>
        </div>
        <p className="muted">טיפ: IV גבוה, שייני ורמה גבוהה נמכרים ביוקר. הפוקימון עובר למודעה עד למכירה או ביטול.</p>
        {data.sales.length > 0 && (
          <div className="sales-row">
            <b>💰 מכירות אחרונות שלי:</b>
            {data.sales.slice(0, 6).map((s: any) => (
              <span key={s.id} className="chip">+{fmt(s.price)}🪙{s.buyer ? ` מ־${s.buyer}` : ''} · {timeAgo(s.sold_at)}</span>
            ))}
          </div>
        )}
      </section>
      <div className="row wrap toolbar">
        <input placeholder="🔍 חיפוש פוקימון / מוכר…" value={search} onChange={e => setSearch(e.target.value)} />
        <select value={sort} onChange={e => setSort(e.target.value)}>
          <option value="new">החדשות ביותר</option><option value="cheap">הזולות ביותר</option>
          <option value="iv">IV גבוה</option><option value="level">רמה גבוהה</option>
        </select>
        <label className="check-label"><input type="checkbox" checked={onlyMine} onChange={e => setOnlyMine(e.target.checked)} /> רק המודעות שלי</label>
        <span className="muted">{listings.length} מודעות · היתרה שלך {fmt(boot.user.silver)}🪙</span>
      </div>
      <div className="poke-grid">
        {listings.map((l: any) => (
          <div key={l.id} className={`poke-card market-card ${l.pokemon?.shiny ? 'shiny' : ''}`}>
            {l.mine && <span className="lead-tag">שלי</span>}
            {l.pokemon ? <>
              <img src={l.pokemon.sprite} alt="" />
              <div className="poke-name">{pname(l.pokemon)} {l.pokemon.shiny ? '✨' : ''}</div>
              <div className="muted">רמה {l.pokemon.level} · {l.pokemon.natureHe}</div>
              <GradeBadge grade={l.pokemon.ivGrade} pct={l.pokemon.ivPercent} />
              <TypeBadges types={l.pokemon.types} />
              <HpBar hp={l.pokemon.hp} max={l.pokemon.maxHp} />
            </> : <>
              <span className="item-icon huge"><ItemIcon item={l.item || boot.items[l.itemId]} id={l.itemId} size={64} /></span>
              <div className="poke-name">{l.item?.he}</div>
              <small className="muted">{l.item?.desc}</small>
            </>}
            <div className="price big-price">🪙 {fmt(l.price)}</div>
            <small className="muted">מוכר: {l.seller} · {timeAgo(l.createdAt)}</small>
            {l.mine
              ? <button className="btn small ghost" onClick={() => act('/api/market/cancel', { listingId: l.id }, 'המודעה בוטלה, הפוקימון חזר ל-PC')}>בטל מודעה</button>
              : <button className="btn small primary" disabled={boot.user.silver < l.price}
                  onClick={() => act('/api/market/buy', { listingId: l.id }, '🎉 נקנה! נשלח ל-PC שלך')}>
                  {boot.user.silver < l.price ? 'אין מספיק כסף' : 'קנה עכשיו'}</button>}
          </div>
        ))}
      </div>
      {listings.length === 0 && <Empty icon="🏪" text="אין מודעות כרגע — פרסם את הראשונה בבסטה שלך!" />}
    </div>
  );
}

// ---------------- Trade ----------------
export function TradeView({ ctx }: any) {
  const { boot, say, refresh } = ctx;
  const [data, setData] = useState<any>(null);
  const [players, setPlayers] = useState<any[]>([]);
  const [mine, setMine] = useState<any>(null);
  const [toUser, setToUser] = useState('');
  const [offerId, setOfferId] = useState('');
  const [requestId, setRequestId] = useState('');
  const [silver, setכסף] = useState(0);
  const [requestכסף, setRequestכסף] = useState(0);
  const load = () => {
    api('/api/trades').then(setData).catch((e: any) => say(e.message));
    api('/api/players').then(r => setPlayers(r.players)).catch(() => {});
    api('/api/pokemon').then(setMine).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  if (!data) return <p className="muted">טוען מסחר…</p>;
  const act = async (path: string, body: any, msg: string) => {
    try { await api(path, { body }); say(msg); load(); refresh(); } catch (e: any) { say(e.message); }
  };
  const partner = players.find(p => p.id === toUser);
  const myPokemon = mine ? [...mine.team, ...mine.pc] : boot.team;
  const offer = myPokemon.find((p: any) => p.id === offerId);
  const request = partner?.pokemon.find((p: any) => p.id === requestId);
  const sideCard = (title: string, p: any, silverAmt: number) => (
    <div className="trade-side">
      <b>{title}</b>
      {p ? <>
        <img src={p.sprite} alt="" />
        <span>{pname(p)} {p.shiny ? '✨' : ''}</span>
        <small className="muted">רמה {p.level} · IV {p.ivPercent}%</small>
        <TypeBadges types={p.types} />
      </> : <span className="muted">בלי פוקימון</span>}
      {silverAmt > 0 && <span className="price">+ 🪙 {fmt(silverAmt)}</span>}
    </div>
  );
  return (
    <div><PageHead theme="trade" title="מסחר" sub="החלפות דו־צדדיות בטוחות בין שחקנים" />
      <section className="card">
        <SectionTitle icon="🤝">הצעה חדשה</SectionTitle>
        {players.length === 0
          ? <Empty icon="👥" text="אין שחקנים אחרים עדיין — הזמן חברים להירשם למשחק!" />
          : <>
            <div className="row wrap">
              <select value={toUser} onChange={e => { setToUser(e.target.value); setRequestId(''); }}>
                <option value="">בחר שחקן…</option>
                {players.map(p => <option key={p.id} value={p.id}>{p.online ? '🟢' : '⚪'} {p.trainer_name} (דרגה {p.level})</option>)}
              </select>
            </div>
            <div className="trade-builder">
              <div>
                <label>אני נותן</label>
                <select value={offerId} onChange={e => setOfferId(e.target.value)}>
                  <option value="">בלי פוקימון</option>
                  {myPokemon.map((p: any) => <option key={p.id} value={p.id}>{pname(p)} · רמה {p.level} · IV {p.ivPercent}%</option>)}
                </select>
                <label>כסף <input type="number" min={0} value={silver} onChange={e => setכסף(Number(e.target.value))} /></label>
              </div>
              <div className="trade-arrow">⇄</div>
              <div>
                <label>אני מבקש מ{partner ? partner.trainer_name : 'השחקן'}</label>
                <select value={requestId} disabled={!partner} onChange={e => setRequestId(e.target.value)}>
                  <option value="">בלי פוקימון</option>
                  {(partner?.pokemon || []).map((p: any) => <option key={p.id} value={p.id}>{pname(p)} · רמה {p.level} · IV {p.ivPercent}%</option>)}
                </select>
                <label>כסף <input type="number" min={0} value={requestכסף} onChange={e => setRequestכסף(Number(e.target.value))} /></label>
              </div>
            </div>
            {(offer || request || silver > 0 || requestכסף > 0) && (
              <div className="trade-preview">
                {sideCard('אני נותן', offer, silver)}
                <span className="trade-arrow">⇄</span>
                {sideCard('אני מקבל', request, requestכסף)}
              </div>
            )}
            <button className="btn primary big-btn" disabled={!toUser}
              onClick={() => act('/api/trades', {
                toUser, offerPokemon: offerId || null, offerכסף: silver,
                requestPokemon: requestId || null, requestכסף,
              }, '📨 ההצעה נשלחה!')}>
              שלח הצעת מסחר</button>
            <p className="muted">טיפ: פוקימוני החלפה כמו Kadabra ו־Haunter מתפתחים במסחר!</p>
          </>}
      </section>
      <SectionTitle icon="📬">ההצעות שלי</SectionTitle>
      {data.trades.length === 0 && <Empty icon="🔄" text="אין הצעות מסחר עדיין" />}
      {data.trades.map((t: any) => (
        <section key={t.id} className={`card trade-row ${t.status}`}>
          <div className="trade-preview compact">
            {sideCard(t.incoming ? `מ־${t.from_name}` : 'אני נותן', t.offerPokemon, t.offer_silver)}
            <span className="trade-arrow">⇄</span>
            {sideCard(t.incoming ? 'אני נותן' : `מ־${t.to_name}`, t.requestPokemon, t.request_silver)}
          </div>
          <div className="trade-meta">
            <span className={`status-pill ${t.status}`}>
              {t.status === 'pending' ? '⏳ ממתין' : t.status === 'accepted' ? '✅ בוצע' : '❌ נדחה'}
            </span>
            <small className="muted">{timeAgo(t.created_at)}</small>
            {t.status === 'pending' && t.incoming && <div className="row">
              <button className="btn small primary" onClick={() => act(`/api/trades/${t.id}/respond`, { accept: true }, '🎉 המסחר בוצע!')}>אשר מסחר</button>
              <button className="btn small ghost" onClick={() => act(`/api/trades/${t.id}/respond`, { accept: false }, 'ההצעה נדחתה')}>דחה</button>
            </div>}
            {t.status === 'pending' && !t.incoming && <small className="muted">ממתין לאישור של {t.to_name}…</small>}
          </div>
        </section>
      ))}
    </div>
  );
}

// ---------------- PvP ----------------
export function PvpView({ ctx }: any) {
  const { boot, say, setBattle, go } = ctx;
  const [players, setPlayers] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const load = () => {
    api('/api/players').then(r => setPlayers(r.players)).catch(() => {});
    api('/api/history').then(r => setHistory(r.history)).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  const start = async (opponentId?: string) => {
    try { const r = await api('/api/battle/pvp', { body: { opponentId } }); setBattle(r.battle); go('battle'); }
    catch (e: any) { say(e.message); }
  };
  const pvpHistory = history.filter(h => h.kind === 'pvp');
  const wins = boot.user.stats.pvpWins || 0;
  const rating = 1000 + wins * 25 - pvpHistory.filter(h => h.result === 'lost').length * 15;
  const rank = rating >= 1400 ? '💎 יהלום' : rating >= 1250 ? '⭐ זהב' : rating >= 1100 ? '🪙 כסף' : '🥉 ארד';
  return (
    <div><PageHead theme="pvp" title="PvP — קרב שחקנים" sub="הילחם בצוותים האמיתיים של שחקני השרת" />
      <section className="card pvp-hero">
        <div className="pvp-stats">
          <div><b>{rank}</b><small>דרגת PvP</small></div>
          <div><b>{rating}</b><small>דירוג</small></div>
          <div><b>{wins}</b><small>ניצחונות PvP</small></div>
          <div><b>{pvpHistory.length}</b><small>קרבות PvP</small></div>
        </div>
        <p className="muted">קרב אסינכרוני מול הצוות השמור האמיתי של שחקן אחר — בכל שעה, גם כשהוא לא מחובר. פרס ניצחון: 1,000🪙.</p>
        <button className="btn primary big-btn" onClick={() => start()}>🎲 מצא יריב אקראי</button>
      </section>
      <SectionTitle icon="⚔️">אתגר שחקן ספציפי</SectionTitle>
      {players.length === 0 && <Empty icon="👥" text="אין שחקנים אחרים עם צוות עדיין — הזמן חברים!" />}
      <div className="tiles gym-tiles">
        {players.map(p => (
          <section key={p.id} className="card gym-card">
            <div className="row-between"><b>{p.online ? '🟢' : '⚪'} {p.trainer_name}</b><span className="muted">דרגה {p.level}</span></div>
            <div className="fighter-preview">
              {p.team.map((t: any) => (
                <span key={t.id} className="preview-slot" title={`${pname(t)} רמה ${t.level}`}>
                  <img src={t.sprite} alt="" /><small>Lv.{t.level}</small>
                </span>
              ))}
              {p.team.length === 0 && <small className="muted">אין צוות</small>}
            </div>
            <button className="btn" disabled={p.team.length === 0} onClick={() => start(p.id)}>⚔️ אתגר</button>
          </section>
        ))}
      </div>
      <section className="card">
        <SectionTitle icon="📜">היסטוריית קרבות אחרונה</SectionTitle>
        {history.length === 0 && <p className="muted">עוד לא נלחמת. צא לקרב ראשון!</p>}
        {history.slice(0, 15).map(h => (
          <div key={h.id} className="history-row">
            <span>{h.result === 'won' ? '🏆' : h.result === 'caught' ? '🎯' : h.result === 'lost' ? '😵' : '🏃'}</span>
            <span style={{ flex: 1 }}>{h.opponent}</span>
            <span className="chip">{h.kind === 'wild' ? 'שדה' : h.kind === 'gym' ? 'מכון' : h.kind === 'league' ? 'ליגה' : h.kind === 'trainer' ? 'מאמן' : 'PvP'}</span>
            <small className="muted">{timeAgo(h.created_at)}</small>
          </div>
        ))}
      </section>
    </div>
  );
}

// ---------------- Leaderboard ----------------
export function LeaderboardView({ ctx }: any) {
  const [rows, setRows] = useState<any[]>([]);
  const [cat, setCat] = useState('wins');
  useEffect(() => { api('/api/leaderboard').then(r => setRows(r.rows)).catch(() => {}); }, []);
  const sorted = [...rows].sort((a, b) => (b[cat] || 0) - (a[cat] || 0));
  const cats: any = { wins: '🏆 ניצחונות', pvpWins: '🆚 PvP', caught: '📕 פוקידקס', catches: '🎯 תפיסות', shiny: '✨ שייני', badges: '🏅 תגים', level: '⭐ דרגה' };
  const podiumOrder = [sorted[1], sorted[0], sorted[2]].filter(Boolean);
  return (
    <div><PageHead theme="leaderboard" title="לוח המובילים" sub="המאמנים החזקים ביותר בשרת" />
      <div className="chips">{Object.entries(cats).map(([id, label]: any) => (
        <button key={id} className={`chip btn-chip ${cat === id ? 'active' : ''}`} onClick={() => setCat(id)}>{label}</button>
      ))}</div>
      {sorted.length > 0 && (
        <div className="podium">
          {podiumOrder.map(r => {
            const place = sorted.indexOf(r);
            return (
              <div key={r.id} className={`podium-item p${place} ${r.me ? 'me' : ''}`}>
                <span className="podium-medal">{['🥇','🥈','🥉'][place]}</span>
                <span className="avatar big-avatar">{r.trainerName.slice(0, 1)}</span>
                <b>{r.trainerName}{r.me ? ' (אני)' : ''}</b>
                <small>דרגה {r.level}</small>
                <span className="podium-score">{r[cat] || 0}</span>
                <div className="podium-base">{place + 1}</div>
              </div>
            );
          })}
        </div>
      )}
      <section className="card table-wrap">
        <table className="table">
          <thead><tr><th>#</th><th>מאמן</th><th>דרגה</th><th>ניצחונות</th><th>PvP</th><th>פוקידקס</th><th>תפיסות</th><th>שייני</th><th>תגים</th></tr></thead>
          <tbody>{sorted.map((r, i) => (
            <tr key={r.id} className={r.me ? 'me' : ''}>
              <td>{i < 3 ? ['🥇','🥈','🥉'][i] : i + 1}</td>
              <td><span className="avatar mini">{r.trainerName.slice(0, 1)}</span> {r.trainerName}{r.me ? ' (אני)' : ''}</td>
              <td>{r.level}</td><td>{r.wins}</td><td>{r.pvpWins}</td><td>{r.caught}/1025</td>
              <td>{r.catches}</td><td>{r.shiny}</td><td>{r.badges}/8</td>
            </tr>
          ))}</tbody>
        </table>
        {rows.length === 0 && <Empty icon="🏆" text="טוען לוח מובילים…" />}
      </section>
    </div>
  );
}

// ---------------- Forum ----------------
export function ForumView({ ctx }: any) {
  const { say, boot } = ctx;
  const isAdmin = !!boot?.user?.isAdmin;
  const [threads, setThreads] = useState<any[]>([]);
  const [openThread, setOpenThread] = useState<any>(null);
  const [form, setForm] = useState({ title: '', body: '' });
  const [reply, setReply] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<any>(null); // {kind:'thread'|'post', id, title?, body}
  const load = () => api('/api/forum').then(r => setThreads(r.threads)).catch(() => {});
  useEffect(() => { load(); }, []);
  const open = async (id: string) => { try { setOpenThread(await api('/api/forum/' + id)); } catch (e: any) { say(e.message); } };
  const refreshThread = () => openThread && open(openThread.thread.id);
  const visible = threads.filter(t => !search || t.title.includes(search) || (t.preview || '').includes(search));
  const adminAct = async (fn: () => Promise<any>, msg: string) => {
    try { await fn(); say(msg); refreshThread(); load(); } catch (e: any) { say(e.message); }
  };
  const threadAdminBar = (t: any, inList = false) => isAdmin && (
    <div className="row wrap forum-admin-bar" onClick={e => e.stopPropagation()}>
      <span className="chip admin-chip">🛡️ אדמין</span>
      <button className="btn small" onClick={() => adminAct(
        () => api(`/api/admin/forum/threads/${t.id}/pin`, { body: {} }),
        t.pinned ? 'ההצמדה הוסרה' : '📌 האשכול הוצמד לראש הרשימה')}>
        {t.pinned ? '📌 בטל הצמדה' : '📌 הצמד'}</button>
      <button className="btn small" onClick={() => adminAct(
        () => api(`/api/admin/forum/threads/${t.id}/lock`, { body: {} }),
        t.locked ? '🔓 האשכול נפתח לתגובות' : '🔒 האשכול ננעל')}>
        {t.locked ? '🔓 פתח' : '🔒 נעל'}</button>
      {!inList && <button className="btn small" onClick={() =>
        setEditing({ kind: 'thread', id: t.id, title: t.title, body: t.body })}>✏️ ערוך</button>}
      <button className="btn small danger" onClick={() => {
        if (!confirm(`למחוק את האשכול "${t.title}" וכל תגובותיו?`)) return;
        adminAct(async () => {
          await api(`/api/admin/forum/threads/${t.id}`, { method: 'DELETE' });
          setOpenThread(null);
        }, 'האשכול נמחק');
      }}>🗑️ מחק</button>
    </div>
  );
  const saveEdit = async () => {
    try {
      if (editing.kind === 'thread')
        await api(`/api/admin/forum/threads/${editing.id}`, { method: 'PUT', body: { title: editing.title, body: editing.body } });
      else
        await api(`/api/admin/forum/posts/${editing.id}`, { method: 'PUT', body: { body: editing.body } });
      say('✏️ נשמר'); setEditing(null); refreshThread(); load();
    } catch (e: any) { say(e.message); }
  };
  const sendReply = async () => {
    try {
      await api(`/api/forum/${openThread.thread.id}/posts`, { body: { body: reply } });
      setReply(''); refreshThread();
    } catch (e: any) { say(e.message); }
  };
  return (
    <div><PageHead theme="forum" title="פורום המאמנים" sub="דיונים, מדריכים וקהילה" />
      {editing && (
        <Modal title={editing.kind === 'thread' ? '✏️ עריכת אשכול (אדמין)' : '✏️ עריכת תגובה (אדמין)'}
          onClose={() => setEditing(null)} wide>
          {editing.kind === 'thread' && (
            <input dir="auto" lang="he" value={editing.title} style={{ width: '100%', marginBottom: 8 }}
              onChange={e => setEditing({ ...editing, title: e.target.value })} />)}
          <RichEditor value={editing.body} minHeight={160}
            onChange={(body: string) => setEditing({ ...editing, body })} />
          <div className="row wrap">
            <button className="btn primary" onClick={saveEdit}>💾 שמור</button>
            <button className="btn ghost" onClick={() => setEditing(null)}>ביטול</button>
          </div>
        </Modal>
      )}
      {openThread ? (
        <section className="card">
          <button className="link-btn" onClick={() => { setOpenThread(null); load(); }}>← חזרה לאשכולות</button>
          <h3>{openThread.thread.pinned && '📌 '}{openThread.thread.title}
            {openThread.thread.locked && <span className="chip locked-chip">🔒 נעול</span>}</h3>
          {threadAdminBar(openThread.thread)}
          <div className="post main-post">
            <span className="avatar mini">{openThread.thread.username.slice(0, 1)}</span>
            <div style={{ flex: 1 }}><b>{openThread.thread.username}</b> <small className="muted">{timeAgo(openThread.thread.created_at)}
              {Number(openThread.thread.edited_at) > 0 && ' · נערך'}</small>
              <RichBody html={openThread.thread.body} /></div>
          </div>
          {openThread.posts.map((p: any) => (
            <div key={p.id} className="post">
              <span className="avatar mini">{p.username.slice(0, 1)}</span>
              <div style={{ flex: 1 }}><b>{p.username}</b> <small className="muted">{timeAgo(p.created_at)}
                {Number(p.edited_at) > 0 && ' · נערך'}</small>
                <RichBody html={p.body} />
                {isAdmin && (
                  <div className="row wrap forum-admin-bar">
                    <button className="btn small" onClick={() =>
                      setEditing({ kind: 'post', id: p.id, body: p.body })}>✏️ ערוך</button>
                    <button className="btn small danger" onClick={() => {
                      if (!confirm('למחוק את התגובה?')) return;
                      adminAct(() => api(`/api/admin/forum/posts/${p.id}`, { method: 'DELETE' }), 'התגובה נמחקה');
                    }}>🗑️ מחק</button>
                  </div>)}
              </div>
            </div>
          ))}
          {openThread.thread.locked && !isAdmin
            ? <div className="locked-note">🔒 האשכול נעול לתגובות על ידי המנהל.</div>
            : <>
              {openThread.thread.locked && <div className="locked-note">🔒 האשכול נעול — כאדמין אתה עדיין יכול להגיב.</div>}
              <RichEditor value={reply} placeholder="כתוב תגובה מעוצבת…"
                minHeight={90} onChange={setReply} />
              <button className="btn primary" style={{ marginTop: 8 }}
                disabled={!richTextOf(reply) && !/<img/i.test(reply)} onClick={sendReply}>שלח תגובה</button>
            </>}
        </section>
      ) : <>
        <section className="card">
          <SectionTitle icon="✍️">אשכול חדש</SectionTitle>
          <input dir="auto" lang="he" placeholder="כותרת האשכול" value={form.title}
            style={{ width: '100%', marginBottom: 8 }}
            onChange={e => setForm({ ...form, title: e.target.value })} />
          <RichEditor value={form.body} placeholder="מה בא לך לשתף עם הקהילה? אפשר לעצב, לצבוע, להוסיף תמונות וקישורים…"
            minHeight={150} onChange={(body: string) => setForm({ ...form, body })} />
          <button className="btn primary" style={{ marginTop: 8 }}
            disabled={!form.title.trim() || (!richTextOf(form.body) && !/<img/i.test(form.body))}
            onClick={async () => {
              try {
                const r = await api('/api/forum', { body: form });
                setForm({ title: '', body: '' }); say('📣 האשכול פורסם!'); open(r.id);
              } catch (e: any) { say(e.message); }
            }}>פרסם אשכול</button>
        </section>
        <div className="row toolbar">
          <input dir="auto" lang="he" placeholder="🔍 חיפוש בפורום…" value={search}
            onChange={e => setSearch(e.target.value)} />
          <span className="muted">{visible.length} אשכולות</span>
        </div>
        {visible.map(t => (
          <section key={t.id} className={`card thread-row ${t.pinned ? 'pinned' : ''}`} onClick={() => open(t.id)}>
            <span className="avatar mini">{t.username.slice(0, 1)}</span>
            <div style={{ flex: 1 }}>
              <b>{t.pinned && '📌 '}{t.title}</b>
              {t.locked && <span className="chip locked-chip">🔒 נעול</span>}
              <small className="muted" style={{ display: 'block' }}>מאת {t.username} · {timeAgo(t.created_at)}</small>
              <p className="thread-preview">{t.preview}</p>
              {threadAdminBar(t, true)}
            </div>
            <span className="chip">💬 {t.replies}</span>
          </section>
        ))}
        {visible.length === 0 && <Empty icon="💬" text="אין אשכולות עדיין — פתח את הראשון!" />}
      </>}
    </div>
  );
}

// ---------------- Messages ----------------
export function MessagesView({ ctx }: any) {
  const { boot, say, refresh } = ctx;
  const [data, setData] = useState<any>(null);
  const [partner, setPartner] = useState<string>('');
  const [body, setBody] = useState('');
  const boxRef = useRef<HTMLDivElement>(null);
  const load = () => api('/api/messages').then(r => { setData(r); refresh(); }).catch(() => {});
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, []);
  useEffect(() => { boxRef.current?.scrollTo(0, 99999); }, [data?.messages?.length, partner]);
  if (!data) return <p className="muted">טוען הודעות…</p>;
  const convos = new Map<string, any>();
  for (const m of data.messages) {
    const otherId = m.from_user === boot.user.id ? m.to_user : m.from_user;
    const otherName = m.from_user === boot.user.id ? m.to_name : m.from_name;
    if (!convos.has(otherId)) convos.set(otherId, { id: otherId, name: otherName, last: m, count: 0 });
    convos.get(otherId).count++;
  }
  const thread = partner
    ? data.messages.filter((m: any) => m.from_user === partner || m.to_user === partner).slice().reverse()
    : [];
  const partnerName = data.players.find((p: any) => p.id === partner)?.trainer_name
    || convos.get(partner)?.name || '';
  const send = async () => {
    if (!partner || !body.trim()) return;
    try { await api('/api/messages', { body: { toUser: partner, body } }); setBody(''); load(); }
    catch (e: any) { say(e.message); }
  };
  return (
    <div><PageHead theme="messages" title="הודעות פרטיות" sub="שיחות אישיות עם מאמנים אחרים" />
      <div className="messages-layout">
        <aside className="card convo-list">
          <SectionTitle icon="💬">שיחות</SectionTitle>
          {[...convos.values()].map(c => (
            <button key={c.id} className={`convo ${partner === c.id ? 'active' : ''}`} onClick={() => setPartner(c.id)}>
              <span className="avatar mini">{c.name.slice(0, 1)}</span>
              <span style={{ flex: 1, textAlign: 'start' }}><b>{c.name}</b>
                <small className="muted convo-preview">{c.last.body}</small></span>
              <small className="muted">{timeAgo(c.last.created_at)}</small>
            </button>
          ))}
          {convos.size === 0 && <p className="muted">אין שיחות עדיין.</p>}
          <SectionTitle icon="✍️">שיחה חדשה</SectionTitle>
          <select value={partner} onChange={e => setPartner(e.target.value)} style={{ width: '100%' }}>
            <option value="">בחר שחקן…</option>
            {data.players.map((p: any) => <option key={p.id} value={p.id}>{p.trainer_name} (דרגה {p.level})</option>)}
          </select>
          {data.players.length === 0 && <p className="muted">אין שחקנים אחרים עדיין.</p>}
        </aside>
        <section className="card chat-thread">
          {partner ? <>
            <div className="row-between"><b><span className="avatar mini">{partnerName.slice(0, 1)}</span> {partnerName}</b></div>
            <div className="thread-messages" ref={boxRef}>
              {thread.length === 0 && <p className="muted center">תחילת השיחה עם {partnerName} 👋</p>}
              {thread.map((m: any) => (
                <div key={m.id} className={`bubble ${m.from_user === boot.user.id ? 'mine' : 'theirs'}`}>
                  {m.body}<small>{timeAgo(m.created_at)}</small>
                </div>
              ))}
            </div>
            <div className="row">
              <input placeholder="כתוב הודעה…" value={body} style={{ flex: 1 }} onChange={e => setBody(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && !e.nativeEvent.isComposing && send()} />
              <button className="btn primary" disabled={!body.trim()} onClick={send}>שלח</button>
            </div>
          </> : <Empty icon="✉️" text="בחר שיחה מהרשימה או התחל שיחה חדשה" />}
        </section>
      </div>
    </div>
  );
}

// ---------------- Profile ----------------

// ---------------- Notifications (full page) ----------------
export function NotificationsView({ ctx }: any) {
  const { say, refresh, go } = ctx;
  const [data, setData] = useState<any>(null);
  const [page, setPage] = useState(1);
  const load = (p: number) => api(`/api/notifications?per=15&page=${p}`)
    .then(r => { setData(r); setPage(r.page); })
    .catch((e: any) => say(e.message));
  useEffect(() => { load(1); }, []);
  const markAll = async () => {
    try { await api('/api/notifications/read', { body: {} }); say('כל ההתראות סומנו כנקראו'); load(page); refresh(); }
    catch (e: any) { say(e.message); }
  };
  const markOne = async (n: any) => {
    if (n.read) return;
    setData((d: any) => d && ({ ...d, unread: Math.max(0, d.unread - 1),
      notifications: d.notifications.map((x: any) => x.id === n.id ? { ...x, read: 1 } : x) }));
    try { await api('/api/notifications/read', { body: { ids: [n.id] } }); refresh(); } catch { /* optimistic */ }
  };
  return (
    <div className="notif-page">
      <div className="page-hero notif-hero">
        <span className="page-hero-icon"><Icon name="bell" size={30} /></span>
        <div>
          <PageHead theme="notifications" title="התראות" sub="כל מה שקרה בעולם שלך" />
          <p>{data ? `${data.total} התראות${data.unread ? ` · ${data.unread} חדשות שלא נקראו` : ' · הכול נקרא'}` : 'טוען…'}</p>
        </div>
        <span className="spacer" />
        {data?.unread > 0 && <button className="btn" onClick={markAll}>סמן הכול כנקרא</button>}
        <button className="btn ghost" onClick={() => go('profile')}>לפרופיל שלי</button>
      </div>
      <section className="card notif-card">
        {!data && <p className="muted center">טוען התראות…</p>}
        {data && data.notifications.length === 0 && (
          <div className="notif-empty"><Pokeball size={54} /><p>אין התראות עדיין. צא לקרבות שדה, סחר עם שחקנים — והעולם ידבר איתך כאן.</p>
            <button className="btn primary" onClick={() => go('battle')}>לקרבות שדה</button></div>
        )}
        {(data?.notifications || []).map((n: any) => (
          <button key={n.id} className={`notif-item big ${n.read ? '' : 'unread'}`} onClick={() => markOne(n)}>
            <span className="notif-dot" aria-hidden />
            <span className="notif-body">{n.body}
              <small>{timeAgo(n.created_at)} · {fmtDate(n.created_at)}{n.read ? '' : ' · חדש'}</small>
            </span>
          </button>
        ))}
        {data && data.pages > 1 && (
          <div className="pager">
            <button className="btn small" disabled={page <= 1} onClick={() => load(page - 1)}>← הקודם</button>
            <span>עמוד {page} מתוך {data.pages}</span>
            <button className="btn small" disabled={page >= data.pages} onClick={() => load(page + 1)}>הבא →</button>
          </div>
        )}
      </section>
    </div>
  );
}

export function ProfileView({ ctx }: any) {
  const { boot, refresh, say, go } = ctx;
  const u = boot.user;
  const achievements = [
    { icon: '⚔️', label: 'ניצחון ראשון', done: (u.stats.wins || 0) >= 1 },
    { icon: '🏆', label: '10 ניצחונות', done: (u.stats.wins || 0) >= 10 },
    { icon: '🎯', label: 'תפיסה ראשונה', done: (u.stats.catches || 0) >= 1 },
    { icon: '📕', label: '25 מינים בפוקידקס', done: (boot.caughtCount || 0) >= 25 },
    { icon: '🏅', label: 'תג ראשון', done: u.badges.length >= 1 },
    { icon: '👑', label: 'כל 8 התגים', done: u.badges.length >= 8 },
    { icon: '✨', label: 'התפתחות ראשונה', done: (u.stats.evolutions || 0) >= 1 },
    { icon: '🆚', label: 'ניצחון PvP', done: (u.stats.pvpWins || 0) >= 1 },
    { icon: '💛', label: 'חבר של הצוות', done: (u.stats.pets || 0) >= 10 },
    { icon: '🏪', label: 'עסקה ראשונה', done: (u.stats.trades || 0) >= 1 },
  ];
  return (
    <div><PageHead theme="profile" title="הפרופיל שלי" sub="המאמן, ההישגים וההגדרות שלך" />
      <section className="card profile-hero">
        <img className="profile-trainer" src={trainerSrc(boot)} alt="דמות המאמן" />
        <div style={{ flex: 1 }}>
          <h3>{u.trainerName} <small className="muted">@{u.username}</small></h3>
          <p className="muted">דרגה {u.level} · {u.region} · מאמן מאז {fmtDate(u.createdAt)}</p>
          <div className="xp-line"><span>XP {fmt(u.xp)}/{fmt(u.xpNext)}</span>
            <div className="progress gold"><i style={{ width: Math.min(100, u.xp / u.xpNext * 100) + '%' }} /></div></div>
          <div className="stat-pills">
            <span>🪙 {fmt(u.silver)}</span><span>⭐ {u.gold}</span><span>🍬 {u.candies}</span>
            <span>🏅 תגים {u.badges.length}/8</span><span>🏆 ניצחונות {u.stats.wins || 0}</span>
            <span>🎯 תפיסות {u.stats.catches || 0}</span><span>🆚 PvP {u.stats.pvpWins || 0}</span>
            <span>📕 פוקידקס {boot.caughtCount ?? '—'}/1025</span><span>👥 פוקימונים {boot.totalPokemon ?? boot.team.length}</span>
          </div>
        </div>
      </section>
      <section className="card">
        <SectionTitle icon="🏅">הישגים ({achievements.filter(a => a.done).length}/{achievements.length})</SectionTitle>
        <div className="achievements">
          {achievements.map(a => (
            <div key={a.label} className={`achievement ${a.done ? 'done' : ''}`}>
              <span>{a.done ? a.icon : '🔒'}</span><small>{a.label}</small>
            </div>
          ))}
        </div>
      </section>
      <section className="card">
        <SectionTitle icon="👥" action={<button className="link-btn" onClick={() => go('team')}>לצוות ←</button>}>השישייה שלי</SectionTitle>
        <div className="poke-grid">{boot.team.map((p: any) => <PokeCard key={p.id} p={p} onClick={() => go('team')} />)}</div>
      </section>
      <section className="card">
        <SectionTitle icon="🔔" action={
          <button className="btn small ghost" onClick={async () => { await api('/api/notifications/read', { body: {} }); refresh(); say('סומן כנקרא'); }}>
            סמן הכול כנקרא</button>}>
          התראות
        </SectionTitle>
        {(boot.notifications || []).map((n: any) => (
          <div key={n.id} className={`post notif ${n.read ? '' : 'unread'}`}>
            <span className="notif-dot" aria-hidden />
            <div style={{ flex: 1 }}>{n.body}<small className="muted"> · {timeAgo(n.created_at)}</small></div>
          </div>
        ))}
        {(!boot.notifications || boot.notifications.length === 0) && <Empty icon="🔔" text="אין התראות" />}
        <div className="row">
          <button className="btn ghost danger" onClick={async () => { await api('/api/auth/logout', { body: {} }); location.reload(); }}>
            🚪 התנתק</button>
        </div>
      </section>
    </div>
  );
}

// ---------------- Floating chat ----------------
const CHAT_EMOJI = ['❤️', '👍', '😂', '🔥', '😮', '🎉'];
const QUICK_EMOJI = ['😂', '❤️', '🔥', '🎉', '👍', '😮', '⚡', '🏆'];
// Stable per-user color (same user = same color everywhere in chat).
export const nameHue = (name: string) => {
  let h = 0; for (const c of name || '') h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
};
export const nameColor = (name: string) => `hsl(${nameHue(name)} 90% 72%)`;
export function ChatPanel({ ctx, close }: any) {
  const { say, boot, go } = ctx;
  const [data, setData] = useState<any>(null);
  const [body, setBody] = useState('');
  const [tab, setTab] = useState<'chat' | 'friends'>('chat');
  const [expanded, setExpanded] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [newBelow, setNewBelow] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const stickRef = useRef(true);
  const countRef = useRef(0);
  const me = boot.user.trainerName;
  const load = () => api('/api/chat').then(r => {
    const n = r.messages?.length || 0;
    if (!stickRef.current && n > countRef.current) setNewBelow(x => x + (n - countRef.current));
    countRef.current = n;
    setData(r);
  }).catch(() => {});
  useEffect(() => { load(); const t = setInterval(load, 4000); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (stickRef.current && boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
  }, [data?.messages?.length, tab, expanded, minimized]);
  const onScroll = () => {
    const el = boxRef.current; if (!el) return;
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 90;
    if (stickRef.current) setNewBelow(0);
  };
  const jumpDown = () => { stickRef.current = true; setNewBelow(0);
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight; };
  const send = async () => {
    if (!body.trim()) return;
    try { await api('/api/chat', { body: { body } }); setBody(''); stickRef.current = true; load(); }
    catch (e: any) { say(e.message); }
  };
  const react = async (id: string, emoji: string) => {
    setPickerFor(null);
    try { await api(`/api/chat/${id}/react`, { body: { emoji } }); load(); }
    catch (e: any) { say(e.message); }
  };
  const mention = (name: string) => {
    setTab('chat');
    setBody(b => (b.includes('@' + name) ? b : `@${name} ${b}`));
    setTimeout(() => inputRef.current?.focus(), 60);
  };
  const renderBody = (text: string) => String(text).split(/(@[^\s@]+)/g).map((part, i) =>
    part.startsWith('@')
      ? <b key={i} className={part === '@' + me ? 'mention-me' : 'mention'}>{part}</b>
      : <span key={i}>{part}</span>);
  const online = data?.online || [];
  return (
    <div className={`chat-panel ${expanded ? 'expanded' : ''} ${minimized ? 'minimized' : ''}`}>
      <div className="chat-head">
        <div className="chat-title">
          <span className="chat-ball" aria-hidden />
          <div><b>צ׳אט מאמנים</b>
            <small><span className="online-dot" /> {online.length} מחוברים עכשיו</small></div>
          {!!online.length && (
            <span className="chat-head-avatars" aria-hidden>
              {online.slice(0, 4).map((o: any) => (
                <img key={o.trainer_name} src={avatarSrc(boot, o.trainer_avatar)} alt=""
                  style={{ borderColor: nameColor(o.trainer_name) }} />
              ))}
              {online.length > 4 && <em>+{online.length - 4}</em>}
            </span>
          )}
        </div>
        <div className="chat-head-btns">
          <button className="icon-btn" title={expanded ? 'הקטן' : 'הרחב'} onClick={() => setExpanded(!expanded)}>{expanded ? '🗗' : '⛶'}</button>
          <button className="icon-btn" title={minimized ? 'פתח' : 'מזער'} onClick={() => setMinimized(!minimized)}>{minimized ? '▴' : '▾'}</button>
          <button className="icon-btn" title="סגור" onClick={close}>✕</button>
        </div>
      </div>
      {!minimized && <>
        <div className="chat-tabs">
          <button className={tab === 'chat' ? 'active' : ''} onClick={() => setTab('chat')}>💬 צ׳אט</button>
          <button className={tab === 'friends' ? 'active' : ''} onClick={() => setTab('friends')}>
            👥 חברים <em>{online.length}</em></button>
        </div>
        {tab === 'friends' ? (
          <div className="chat-friends">
            {online.map((o: any) => (
              <div key={o.trainer_name} className="friend-row"
                style={{ '--hue': nameHue(o.trainer_name) } as React.CSSProperties}>
                <span className="chat-avatar" style={{ borderColor: nameColor(o.trainer_name) }}>
                  <img src={avatarSrc(boot, o.trainer_avatar)} alt="" /><i className="avatar-online" /></span>
                <div className="friend-meta">
                  <b style={{ color: nameColor(o.trainer_name) }}>{o.trainer_name}</b>
                  {o.isAdmin && <span className="role-tag admin">🛡️ אדמין</span>}
                  <small>דרגה {o.level} · מחובר עכשיו</small>
                </div>
                {o.trainer_name !== me && <>
                  <button className="btn small ghost" onClick={() => mention(o.trainer_name)}>@ אזכר</button>
                  <button className="btn small ghost" onClick={() => { close(); go('messages'); }}>✉️</button>
                </>}
              </div>
            ))}
            {online.length === 0 && <p className="muted center">אין מאמנים מחוברים כרגע</p>}
          </div>
        ) : <>
          <div className="chat-online">
            {online.slice(0, 8).map((o: any) => (
              <button key={o.trainer_name} className="online-chip" title={`${o.trainer_name} · דרגה ${o.level}`}
                onClick={() => o.trainer_name !== me && mention(o.trainer_name)}>
                <img src={avatarSrc(boot, o.trainer_avatar)} alt="" />
                <span style={{ color: nameColor(o.trainer_name) }}>{o.trainer_name}</span>
              </button>
            ))}
            {online.length > 8 && <span className="online-chip more">+{online.length - 8}</span>}
          </div>
          <div className="chat-messages" ref={boxRef} onScroll={onScroll}>
            {(data?.messages || []).map((m: any) => m.kind === 'system'
              ? <div key={m.id} className="chat-system"><span>✨</span> {m.body} <span>✨</span></div>
              : (
                <div key={m.id} style={{ '--hue': nameHue(m.username) } as React.CSSProperties}
                  className={`chat-row ${m.username === me ? 'mine' : ''} ${String(m.body).includes('@' + me) ? 'mentioned' : ''}`}>
                  <span className="chat-avatar" style={{ borderColor: nameColor(m.username) }}>
                    <img src={avatarSrc(boot, m.trainer_avatar)} alt="" />
                    {online.some((o: any) => o.trainer_name === m.username) && <i className="avatar-online" />}
                  </span>
                  <div className="chat-bubble">
                    <div className="chat-meta">
                      <button className="chat-name" style={{ color: nameColor(m.username) }}
                        title="לחץ לאזכור" onClick={() => m.username !== me && mention(m.username)}>
                        {m.username}</button>
                      {m.isAdmin && <span className="role-tag admin">🛡️ אדמין</span>}
                      {!m.isAdmin && Number(m.user_level) >= 10 && <span className="role-tag vip">⭐ VIP</span>}
                      <span className="chat-time">{fmtTime(m.created_at)}</span>
                      <button className="react-btn" title="הגב באימוג׳י"
                        onClick={() => setPickerFor(pickerFor === m.id ? null : m.id)}>😊</button>
                    </div>
                    <div className="chat-text">{renderBody(m.body)}</div>
                    {!!Object.keys(m.reactions || {}).length && (
                      <div className="chat-reactions">
                        {Object.entries(m.reactions).map(([emoji, r]: any) => (
                          <button key={emoji} className={`reaction-chip ${r.mine ? 'mine' : ''}`}
                            onClick={() => react(m.id, emoji)}>{emoji} {r.count}</button>
                        ))}
                      </div>
                    )}
                    {pickerFor === m.id && (
                      <div className="emoji-picker">
                        {CHAT_EMOJI.map(e => (
                          <button key={e} onClick={() => react(m.id, e)}>{e}</button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            {(data?.messages || []).length === 0 && (
              <div className="chat-empty">
                <span className="chat-empty-ball" aria-hidden />
                <b>הזירה שקטה… בינתיים</b>
                <p>כתוב הודעה ראשונה, אתגר מישהו לקרב,<br />או ספר לכולם מה תפסת היום!</p>
              </div>
            )}
          </div>
          {newBelow > 0 && (
            <button className="chat-new-below" onClick={jumpDown}>⬇ {newBelow} הודעות חדשות</button>
          )}
          <div className="chat-quick-emoji">
            {QUICK_EMOJI.map(e => (
              <button key={e} title={`הוסף ${e}`}
                onClick={() => { setBody(b => (b + e).slice(0, 300)); inputRef.current?.focus(); }}>{e}</button>
            ))}
          </div>
          <div className="chat-compose">
            <input ref={inputRef} dir="auto" lang="he" autoComplete="off" placeholder="כתוב הודעה לכולם… (@ לאזכור)"
              value={body} maxLength={300}
              onChange={e => setBody(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && !e.nativeEvent.isComposing && send()} />
            <button className="btn primary" disabled={!body.trim()} onClick={send}>שלח ➤</button>
          </div>
        </>}
      </>}
    </div>
  );
}
