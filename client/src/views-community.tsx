// Market, trade, PvP, leaderboard, forum, messages, profile, chat.
import React, { useEffect, useRef, useState } from 'react';
import {
  api, TYPE_HE, pname, speciesName, fmt, timeAgo, itemIcon,
  TypeBadges, HpBar, GradeBadge, PokeCard, SectionTitle, Empty, Modal,
  trainerSrc, avatarSrc, fmtDate, fmtTime, ItemIcon, RichEditor, RichBody, richTextOf, Icon, Pokeball, PageHead, ThemeIcon, CurrencyIcon,
  itemSprite, artwork, sprite, BadgeIcon, badgeOwned, confirmDialog, SearchBox, FancySelect, bootCharacters, characterSrc, PROFILE_BGS, profileBgStyle, profilePicSrc, ProfileAvatar } from './lib';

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
    api('/api/market').then(setData).catch((e: any) => say(e.message, 'error'));
    api('/api/pokemon').then(setMine).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  if (!data) return <p className="muted">טוען שוק…</p>;
  const act = async (path: string, body: any, msg: string) => {
    try { await api(path, { body }); await load(); await refresh(); say(msg, undefined, { key: 'market-trade' }); } catch (e: any) { say(e.message, 'error'); }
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
        <SearchBox value={search} onChange={setSearch} placeholder="חיפוש פוקימון / מוכר…" />
        <FancySelect label="מיון" icon="target" value={sort} onChange={setSort} options={[
          { value: 'new', label: 'החדשות ביותר' }, { value: 'cheap', label: 'הזולות ביותר' },
          { value: 'iv', label: 'IV גבוה' }, { value: 'level', label: 'רמה גבוהה' }]} />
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
              <div className="muted">רמה {l.pokemon.level} · מצב <bdi dir="ltr">{l.pokemon.natureEn || l.pokemon.natureHe}</bdi></div>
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
    api('/api/trades').then(setData).catch((e: any) => say(e.message, 'error'));
    api('/api/players').then(r => setPlayers(r.players)).catch(() => {});
    api('/api/pokemon').then(setMine).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  if (!data) return <p className="muted">טוען מסחר…</p>;
  const act = async (path: string, body: any, msg: string) => {
    try { await api(path, { body }); await load(); await refresh(); say(msg, undefined, { key: 'market-trade' }); } catch (e: any) { say(e.message, 'error'); }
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
    catch (e: any) { say(e.message, 'error'); }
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
  const { boot, openProfile } = ctx;
  const [rows, setRows] = useState<any[]>([]);
  const [cat, setCat] = useState('wins');
  useEffect(() => { api('/api/leaderboard').then(r => setRows(r.rows)).catch(() => {}); }, []);
  const sorted = [...rows].sort((a, b) => (b[cat] || 0) - (a[cat] || 0));
  const cats: any = { wins: 'ניצחונות', pvpWins: 'PvP', caught: 'פוקידקס', catches: 'תפיסות', shiny: 'שייני', badges: 'תגים', level: 'דרגה' };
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
                <button className="podium-profile" title="לפרופיל" onClick={() => openProfile(r.username)}>
                  <ProfileAvatar boot={boot} user={r} size={64} />
                  <b>{r.trainerName}{r.me ? ' (אני)' : ''}</b>
                </button>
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
              <td>{i + 1}</td>
              <td><button className="profile-link" title="לפרופיל" onClick={() => openProfile(r.username)}>
                <ProfileAvatar boot={boot} user={r} size={34} /> {r.trainerName}{r.me ? ' (אני)' : ''}
                {r.status && <small className="muted"> · {r.status}</small>}</button></td>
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
  const { say, boot, openProfile } = ctx;
  const isAdmin = !!boot?.user?.isAdmin;
  const [threads, setThreads] = useState<any[]>([]);
  const [openThread, setOpenThread] = useState<any>(null);
  const [form, setForm] = useState({ title: '', body: '' });
  const [reply, setReply] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<any>(null); // {kind:'thread'|'post', id, title?, body}
  const load = () => api('/api/forum').then(r => setThreads(r.threads)).catch(() => {});
  useEffect(() => { load(); }, []);
  const open = async (id: string) => { try { setOpenThread(await api('/api/forum/' + id)); } catch (e: any) { say(e.message, 'error'); } };
  const refreshThread = () => openThread && open(openThread.thread.id);
  const visible = threads.filter(t => !search || t.title.includes(search) || (t.preview || '').includes(search));
  const adminAct = async (fn: () => Promise<any>, msg: string) => {
    try { await fn(); say(msg); refreshThread(); load(); } catch (e: any) { say(e.message, 'error'); }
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
      <button className="btn small danger" onClick={async () => {
        if (!await confirmDialog(`למחוק את האשכול "${t.title}" וכל תגובותיו?`, { confirmText: 'מחק' })) return;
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
    } catch (e: any) { say(e.message, 'error'); }
  };
  const sendReply = async () => {
    try {
      await api(`/api/forum/${openThread.thread.id}/posts`, { body: { body: reply } });
      setReply(''); refreshThread();
    } catch (e: any) { say(e.message, 'error'); }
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
            <button className="profile-link" title="לפרופיל" onClick={() => openProfile(openThread.thread.account)}>
              <ProfileAvatar boot={boot} user={openThread.thread} size={38} /></button>
            <div style={{ flex: 1 }}><button className="profile-link" onClick={() => openProfile(openThread.thread.account)}><b>{openThread.thread.username}</b></button> <small className="muted">{timeAgo(openThread.thread.created_at)}
              {Number(openThread.thread.edited_at) > 0 && ' · נערך'}</small>
              <RichBody html={openThread.thread.body} /></div>
          </div>
          {openThread.posts.map((p: any) => (
            <div key={p.id} className="post">
              <button className="profile-link" title="לפרופיל" onClick={() => openProfile(p.account)}>
                <ProfileAvatar boot={boot} user={p} size={38} /></button>
              <div style={{ flex: 1 }}><button className="profile-link" onClick={() => openProfile(p.account)}><b>{p.username}</b></button> <small className="muted">{timeAgo(p.created_at)}
                {Number(p.edited_at) > 0 && ' · נערך'}</small>
                <RichBody html={p.body} />
                {isAdmin && (
                  <div className="row wrap forum-admin-bar">
                    <button className="btn small" onClick={() =>
                      setEditing({ kind: 'post', id: p.id, body: p.body })}>✏️ ערוך</button>
                    <button className="btn small danger" onClick={async () => {
                      if (!await confirmDialog('למחוק את התגובה?', { confirmText: 'מחק' })) return;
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
              } catch (e: any) { say(e.message, 'error'); }
            }}>פרסם אשכול</button>
        </section>
        <div className="row toolbar">
          <input dir="auto" lang="he" placeholder="🔍 חיפוש בפורום…" value={search}
            onChange={e => setSearch(e.target.value)} />
          <span className="muted">{visible.length} אשכולות</span>
        </div>
        {visible.map(t => (
          <section key={t.id} className={`card thread-row ${t.pinned ? 'pinned' : ''}`} onClick={() => open(t.id)}>
            <button className="profile-link" title="לפרופיל" onClick={e => { e.stopPropagation(); openProfile(t.account); }}>
              <ProfileAvatar boot={boot} user={t} size={42} /></button>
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
    catch (e: any) { say(e.message, 'error'); }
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
    .catch((e: any) => say(e.message, 'error'));
  useEffect(() => { load(1); }, []);
  const markAll = async () => {
    try { await api('/api/notifications/read', { body: {} }); say('כל ההתראות סומנו כנקראו'); load(page); refresh(); }
    catch (e: any) { say(e.message, 'error'); }
  };
  const markOne = async (n: any) => {
    if (n.read) return;
    setData((d: any) => d && ({ ...d, unread: Math.max(0, d.unread - 1),
      notifications: d.notifications.map((x: any) => x.id === n.id ? { ...x, read: 1 } : x) }));
    try { await api('/api/notifications/read', { body: { ids: [n.id] } }); refresh(); } catch { /* optimistic */ }
  };
  return (
    <div className="notif-page">
      <PageHead theme="notifications" title="התראות" sub="כל מה שקרה בעולם שלך"
        action={(
          <div className="dex-head-actions">
            {data?.unread > 0 && <button className="dex-filter-btn" onClick={markAll}>סמן הכול כנקרא</button>}
            <button className="dex-global-btn" onClick={() => go('profile')}>לפרופיל שלי</button>
          </div>
        )}>
        <span className="page-head-chip">
          {data ? `${data.total} התראות${data.unread ? ` · ${data.unread} חדשות שלא נקראו` : ' · הכול נקרא'}` : 'טוען…'}</span>
      </PageHead>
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


const ACHIEVEMENTS = (u: any, caughtCount: any) => [
  { img: itemSprite('kings-rock'), label: 'ניצחון ראשון', done: (u.stats?.wins || 0) >= 1 },
  { img: itemSprite('gold-bottle-cap'), label: '10 ניצחונות', done: (u.stats?.wins || 0) >= 10 },
  { img: itemSprite('poke-ball'), label: 'תפיסה ראשונה', done: (u.stats?.catches || 0) >= 1 },
  { img: itemSprite('town-map'), label: '25 מינים בפוקידקס', done: (caughtCount || 0) >= 25 },
  { badge: 'boulder-badge', label: 'תג ראשון', done: (u.badges || []).length >= 1 },
  { badge: 'earth-badge', label: 'כל 8 התגים', done: (u.badges || []).length >= 8 },
  { img: itemSprite('shiny-stone'), label: 'התפתחות ראשונה', done: (u.stats?.evolutions || 0) >= 1 },
  { img: artwork(448), label: 'ניצחון PvP', done: (u.stats?.pvpWins || 0) >= 1 },
  { img: itemSprite('soothe-bell'), label: 'חבר של הצוות', done: (u.stats?.pets || 0) >= 10 },
  { img: itemSprite('nugget'), label: 'עסקה ראשונה', done: (u.stats?.trades || 0) >= 1 },
];
const GYM_BADGES = ['boulder-badge','cascade-badge','thunder-badge','rainbow-badge','soul-badge','marsh-badge','volcano-badge','earth-badge'];

function ProfileHero({ ctx, data }: any) {
  const u = data.self && ctx.boot?.user
    ? { ...data.user, level: ctx.boot.user.level, xp: ctx.boot.user.xp,
        xpNext: ctx.boot.user.xpNext, silver: ctx.boot.user.silver,
        gold: ctx.boot.user.gold, candies: ctx.boot.user.candies,
        badges: ctx.boot.user.badges }
    : data.user;
  return (
    <section className={`card profile-hero-v2 frame-${u.profileFrame || 'classic'}`} style={profileBgStyle(u.profileBg)}>
      <div className="profile-hero-shade" />
      <div className="profile-hero-main">
        <ProfileAvatar boot={ctx.boot} user={u} size={118} />
        <div className="profile-hero-text">
          <h3>{u.trainerName} {u.isAdmin && <span className="role-tag admin">אדמין</span>}
            <small>@{u.username}</small></h3>
          {u.status && <p className="profile-status">“{u.status}”</p>}
          <p className="profile-meta">
            <span className={data.online ? 'online-dot' : 'offline-dot'} />
            {data.online ? 'מחובר עכשיו' : `נראה לאחרונה ${timeAgo(u.lastSeen)}`}
            {' · '}דרגה {u.level} · {u.region} · מאמן מאז {fmtDate(u.createdAt)}
          </p>
          {u.bio && <p className="profile-bio">{u.bio}</p>}
          <div className="xp-line light"><span>XP {u.xp >= u.xpNext
              ? `${fmt(u.xpNext)} · MAX` : `${fmt(u.xp)}/${fmt(u.xpNext)}`}</span>
            <div className="progress gold"><i style={{ width: Math.min(100, u.xp / u.xpNext * 100) + '%' }} /></div></div>
          <div className="profile-follow-counts">
            <span><b>{data.followers.length}</b> עוקבים</span>
            <span><b>{data.following.length}</b> נעקבים</span>
            {u.featuredSpecies > 0 && (
              <span className="featured-chip"><img src={sprite(u.featuredSpecies)} alt="" /> פוקימון מוביל</span>)}
          </div>
        </div>
        {u.featuredSpecies > 0 && (
          <img className="profile-featured" src={artwork(u.featuredSpecies)} alt=""
            onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />)}
      </div>
    </section>
  );
}

function ProfileStats({ ctx, data }: any) {
  const bootUser = data.self ? ctx?.boot?.user : null;
  const u = bootUser
    ? { ...data.user, level: bootUser.level, silver: bootUser.silver,
        gold: bootUser.gold, candies: bootUser.candies, badges: bootUser.badges }
    : data.user;
  const caughtCount = data.self ? (ctx?.boot?.caughtCount ?? data.caughtCount) : data.caughtCount;
  if (data.statsHidden) return (
    <section className="card center"><img className="lock-art" src={itemSprite('master-ball')} alt="" />
      <p><b>הסטטיסטיקות פרטיות</b></p><p className="muted">המאמן בחר להסתיר את הנתונים שלו.</p></section>);
  const pills: any[] = [
    ...(data.self ? [
      [<CurrencyIcon kind="silver" size={20} />, fmt(u.silver), 'כסף'],
      [<CurrencyIcon kind="gold" size={20} />, u.gold, 'זהב'],
      [<CurrencyIcon kind="candy" size={20} />, u.candies, 'ממתקים'],
    ] : []),
    [<img className="stat-sprite" src={itemSprite('badge-case')} alt="" onError={(e: any) => { e.currentTarget.src = itemSprite('kings-rock'); }} />, `${u.badges.length}/8`, 'תגים'],
    [<img className="stat-sprite" src={itemSprite('gold-bottle-cap')} alt="" />, u.stats?.wins || 0, 'ניצחונות'],
    [<img className="stat-sprite" src={itemSprite('poke-ball')} alt="" />, u.stats?.catches || 0, 'תפיסות'],
    [<img className="stat-sprite" src={artwork(448)} alt="" />, u.stats?.pvpWins || 0, 'PvP'],
    [<img className="stat-sprite" src={itemSprite('town-map')} alt="" />, `${caughtCount ?? '—'}/1025`, 'פוקידקס'],
    [<img className="stat-sprite" src={itemSprite('shiny-stone')} alt="" />, data.shinyCount ?? 0, 'שייני'],
    [<img className="stat-sprite" src={itemSprite('great-ball')} alt="" />, data.totalPokemon ?? '—', 'פוקימונים'],
    [<img className="stat-sprite" src={itemSprite('exp-share')} alt="" />, data.fieldBattles?.total ?? '—', 'קרבות שדה'],
    [<img className="stat-sprite" src={itemSprite('macho-brace')} alt="" />,
      data.fieldBattles ? `${data.fieldBattles.wins}/${data.fieldBattles.caught}` : '—', 'ניצחונות/תפיסות בשדה'],
  ];
  const achievements = ACHIEVEMENTS(u, caughtCount);
  return (<>
    <section className="card">
      <div className="stat-pills profile-stats">
        {pills.map(([icon, val, label]: any, i: number) => (
          <span key={i}>{icon}<b>{val}</b><small>{label}</small></span>))}
      </div>
      <div className="badge-wall" title="תגי מכון">
        {GYM_BADGES.map(b => {
          const gym = (ctx?.boot?.gyms || []).find((g: any) => g.badgeSlug === b);
          const owned = badgeOwned(u.badges, b, gym?.id);
          return (
            <span key={b} className={`badge-wall-item ${owned ? 'owned' : ''}`}
              title={gym ? `${gym.badge}${owned ? ' · נרכש ✓' : ''}` : b}>
              <BadgeIcon slug={b} owned={owned} size={44} />
              {owned && <small>✓</small>}
            </span>);
        })}
      </div>
    </section>
    <section className="card">
      <SectionTitle icon="trophy">הישגים ({achievements.filter(a => a.done).length}/{achievements.length})</SectionTitle>
      <div className="achievements">
        {achievements.map(a => (
          <div key={a.label} className={`achievement ${a.done ? 'done' : ''}`}>
            {a.badge
              ? <BadgeIcon slug={a.badge} owned={a.done} size={46} />
              : <img className="achievement-img" src={a.img} alt="" loading="lazy"
                  onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />}
            <small>{a.label}</small>
            {!a.done && <span className="achievement-lock"><Icon name="lock" size={15} /></span>}
          </div>
        ))}
      </div>
    </section>
  </>);
}

function FollowLists({ ctx, data }: any) {
  const row = (r: any) => (
    <button key={r.id} className="follow-row" onClick={() => ctx.openProfile(r.username)}>
      <ProfileAvatar boot={ctx.boot} user={r} size={42} />
      <span><b>{r.trainerName}</b><small>@{r.username} · דרגה {r.level}{r.online ? ' · מחובר' : ''}</small></span>
    </button>
  );
  if (!data.followers.length && !data.following.length) return null;
  return (
    <section className="card follow-lists">
      <div><SectionTitle icon="team">עוקבים ({data.followers.length})</SectionTitle>
        {data.followers.map(row)}{!data.followers.length && <p className="muted">אין עוקבים עדיין</p>}</div>
      <div><SectionTitle icon="compass">נעקבים ({data.following.length})</SectionTitle>
        {data.following.map(row)}{!data.following.length && <p className="muted">לא עוקב אחרי אף אחד עדיין</p>}</div>
    </section>
  );
}

function TeamSection({ ctx, data, title }: any) {
  if (data.teamHidden) return (
    <section className="card center"><img className="lock-art" src={itemSprite('master-ball')} alt="" />
      <p><b>השישייה חסומה</b></p><p className="muted">המאמן בחר להסתיר את הצוות שלו מעיניים זרות.</p></section>);
  return (
    <section className="card">
      <SectionTitle icon="team">{title}</SectionTitle>
      <div className="poke-grid">{data.team.map((p: any) => <PokeCard key={p.id} p={p} />)}</div>
      {!data.team.length && <p className="muted center">אין פוקימונים בשישייה</p>}
    </section>
  );
}

export function PublicProfileView({ ctx, username }: any) {
  const { say, go, refresh } = ctx;
  const [data, setData] = useState<any>(null);
  const [gift, setGift] = useState({ currency: 'silver', amount: 100, message: '' });
  const load = () => api(`/api/profile/${encodeURIComponent(username)}`)
    .then(setData).catch((e: any) => say(e.message, 'error'));
  useEffect(() => { setData(null); load(); }, [username]);
  if (!data) return <p className="muted center">טוען פרופיל…</p>;
  const u = data.user;
  const act = async (fn: () => Promise<any>, msg?: string) => {
    try { const r = await fn(); if (r?.user) setData(r); await refresh(); if (msg) say(msg); }
    catch (e: any) { say(e.message, 'error'); }
  };
  const share = async () => {
    const url = `${location.origin}${location.pathname}?profile=${u.username}`;
    try { await navigator.clipboard.writeText(url); say('הקישור לפרופיל הועתק'); }
    catch { say(url); }
  };
  return (
    <div>
      <PageHead theme="profile" title={`הפרופיל של ${u.trainerName}`} sub="מאמן בעולם שלנו"
        action={<button className="dex-global-btn" onClick={share}>שתף פרופיל</button>} />
      <ProfileHero ctx={ctx} data={data} />
      {!data.self && (
        <section className="card profile-actions">
          <div className="row wrap">
            <button className={`btn ${data.isFollowing ? 'ghost' : 'primary'}`}
              onClick={() => act(() => api(`/api/profile/${u.id}/follow`, { body: {} }),
                data.isFollowing ? 'הפסקת לעקוב' : `עכשיו אתה עוקב אחרי ${u.trainerName}`)}>
              {data.isFollowing ? 'עוקב ✓ — בטל מעקב' : 'עקוב אחריו'}</button>
            <button className="btn" onClick={() => go('messages')}>הודעה פרטית</button>
            <button className="btn" onClick={() => go('pvp')}>אתגר PvP</button>
            <button className="btn" onClick={() => go('trade')}>הצע מסחר</button>
          </div>
          <div className="gift-box">
            <b><img className="stat-sprite" src={itemSprite('lucky-egg')} alt="" /> שלח מתנה</b>
            <div className="row wrap">
              <select value={gift.currency} onChange={e => setGift({ ...gift, currency: e.target.value })}>
                <option value="silver">כסף (Silver)</option><option value="gold">זהב (Gold)</option>
              </select>
              <input type="number" min={1} value={gift.amount} style={{ width: 110 }}
                onChange={e => setGift({ ...gift, amount: Number(e.target.value) })} />
              <input dir="auto" lang="he" placeholder="הודעה קצרה (לא חובה)" value={gift.message}
                maxLength={140} style={{ flex: 1, minWidth: 160 }}
                onChange={e => setGift({ ...gift, message: e.target.value })} />
              <button className="btn primary" onClick={() => act(async () => {
                await api(`/api/profile/${u.id}/gift`, { body: gift }); await load();
              }, `המתנה נשלחה ל${u.trainerName}`)}>שלח מתנה</button>
            </div>
            <small className="muted">היתרה שלך: {fmt(ctx.boot.user.silver)} כסף · {ctx.boot.user.gold} זהב</small>
          </div>
        </section>
      )}
      <ProfileStats ctx={ctx} data={data} />
      <TeamSection ctx={ctx} data={data} title={`השישייה של ${u.trainerName}`} />
      <FollowLists ctx={ctx} data={data} />
    </div>
  );
}

export function ProfileView({ ctx }: any) {
  const { boot, refresh, say, go } = ctx;
  const [data, setData] = useState<any>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<any>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const load = () => api(`/api/profile/${encodeURIComponent(boot.user.username)}`)
    .then((d: any) => { setData(d); }).catch((e: any) => say(e.message, 'error'));
  useEffect(() => { load(); refresh(); }, []);
  const u = data?.user || boot.user;
  const startEdit = () => {
    setForm({
      displayName: u.trainerName, status: u.status || '', bio: u.bio || '',
      bg: u.profileBg || 'sky', frame: u.profileFrame || 'classic',
      picture: u.profilePic || '', privacyTeam: !!u.privacyTeam,
      privacyStats: !!u.privacyStats, featuredSpecies: u.featuredSpecies || 0,
    });
    setEditing(true);
  };
  const save = async () => {
    try {
      const d = await api('/api/profile', { method: 'PUT', body: form });
      setData(d); setEditing(false); await refresh(); say('הפרופיל עודכן');
    } catch (e: any) { say(e.message, 'error'); }
  };
  const buyFrame = async (f: any) => {
    try {
      await api('/api/profile/frame/buy', { body: { frameId: f.id } });
      setForm((x: any) => ({ ...x, frame: f.id }));
      await load(); await refresh(); say(`מסגרת ${f.label} נרכשה ונבחרה`);
    } catch (e: any) { say(e.message, 'error'); }
  };
  const upload = (file: File) => {
    if (!file.type.startsWith('image/')) { say('אפשר להעלות רק תמונות'); return; }
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 400;
      canvas.getContext('2d')?.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 400, 400);
      let dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      if (dataUrl.length > 380_000) dataUrl = canvas.toDataURL('image/jpeg', 0.6);
      URL.revokeObjectURL(img.src);
      setForm((x: any) => ({ ...x, picture: dataUrl }));
    };
    img.src = URL.createObjectURL(file);
  };
  const share = async () => {
    const url = `${location.origin}${location.pathname}?profile=${boot.user.username}`;
    try { await navigator.clipboard.writeText(url); say('הקישור לפרופיל הועתק'); } catch { say(url); }
  };
  if (!data) return <p className="muted center">טוען פרופיל…</p>;
  const owned: string[] = data.user.ownedFrames || [];
  return (
    <div><PageHead theme="profile" title="הפרופיל שלי" sub="המאמן, ההישגים וההגדרות שלך"
      action={<div className="dex-head-actions">
        <button className="dex-global-btn" onClick={share}>שתף פרופיל</button>
        <button className="dex-filter-btn" onClick={() => editing ? setEditing(false) : startEdit()}>
          {editing ? 'סגור עריכה' : 'ערוך פרופיל'}</button>
      </div>} />
      <ProfileHero ctx={ctx} data={data} />
      {editing && form && (
        <section className="card profile-editor">
          <SectionTitle icon="gear">עריכת פרופיל</SectionTitle>
          <div className="profile-edit-grid">
            <label>כינוי תצוגה
              <input dir="auto" lang="he" maxLength={30} value={form.displayName}
                onChange={e => setForm({ ...form, displayName: e.target.value })} /></label>
            <label>סטטוס קצר
              <input dir="auto" lang="he" maxLength={80} placeholder="למשל: צד שייני בדשא"
                value={form.status} onChange={e => setForm({ ...form, status: e.target.value })} /></label>
          </div>
          <label className="profile-bio-label">ביו
            <textarea dir="auto" lang="he" maxLength={400} rows={3} placeholder="ספר קצת על עצמך כמאמן…"
              value={form.bio} onChange={e => setForm({ ...form, bio: e.target.value })} /></label>

          <h4>תמונת פרופיל</h4>
          <div className="picker-row">
            {bootCharacters(boot).map((c: any) => (
              <button key={c.id} title={c.label}
                className={`picker-item ${!form.picture && boot.user.avatar === c.id ? 'selected' : ''}`}
                onClick={async () => {
                  try { await api('/api/profile/avatar', { body: { characterId: c.id } });
                    setForm({ ...form, picture: '' }); await load(); await refresh(); say('הדמות עודכנה'); }
                  catch (e: any) { say(e.message, 'error'); }
                }}>
                <img src={characterSrc(c)} alt={c.label} /><small>{c.label}</small>
              </button>
            ))}
            {boot.team.map((p: any) => (
              <button key={p.id} title={pname(p)}
                className={`picker-item ${form.picture === `pokemon:${p.speciesId}` ? 'selected' : ''}`}
                onClick={() => setForm({ ...form, picture: `pokemon:${p.speciesId}` })}>
                <img src={artwork(p.speciesId)} alt="" /><small>{pname(p)}</small>
              </button>
            ))}
            <button className={`picker-item upload ${form.picture.startsWith('data:') ? 'selected' : ''}`}
              onClick={() => fileRef.current?.click()}>
              {form.picture.startsWith('data:')
                ? <img src={form.picture} alt="" />
                : <img src={itemSprite('town-map')} alt="" />}
              <small>העלה תמונה</small>
            </button>
            <input ref={fileRef} type="file" accept="image/*" hidden
              onChange={e => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} />
          </div>

          <h4>רקע לקונטיינר</h4>
          <div className="picker-row">
            {Object.entries(PROFILE_BGS).map(([id, [label]]: any) => (
              <button key={id} title={label}
                className={`picker-item bg-picker ${form.bg === id ? 'selected' : ''}`}
                style={profileBgStyle(id)} onClick={() => setForm({ ...form, bg: id })}>
                <small>{label}</small>
              </button>
            ))}
          </div>

          <h4>מסגרת לקונטיינר</h4>
          <div className="picker-row">
            {(data.frames || []).map((f: any) => {
              const has = owned.includes(f.id);
              return (
                <button key={f.id} title={f.label}
                  className={`picker-item frame-picker frame-${f.id} ${form.frame === f.id ? 'selected' : ''}`}
                  onClick={() => has ? setForm({ ...form, frame: f.id }) : buyFrame(f)}>
                  <ProfileAvatar boot={boot} user={{ ...u, profilePic: form.picture }} size={54} frame={f.id} />
                  <small>{f.label}</small>
                  <small className="frame-price">{has
                    ? (form.frame === f.id ? 'נבחרה' : 'בבעלותך')
                    : <><CurrencyIcon kind="gold" size={14} /> {f.gold}</>}</small>
                </button>
              );
            })}
          </div>
          <small className="muted">מסגרות זהב הן התחלה — בעתיד תהיה חנות מסגרות מלאה.</small>

          <div className="profile-edit-grid">
            <label>פוקימון מוביל
              <select value={form.featuredSpecies}
                onChange={e => setForm({ ...form, featuredSpecies: Number(e.target.value) })}>
                <option value={0}>ללא</option>
                {boot.team.map((p: any) => (
                  <option key={p.id} value={p.speciesId}>{pname(p)} · Lv.{p.level}</option>))}
              </select></label>
            <div className="privacy-toggles">
              <label><input type="checkbox" checked={form.privacyTeam}
                onChange={e => setForm({ ...form, privacyTeam: e.target.checked })} />
                הסתר את השישייה שלי מאחרים</label>
              <label><input type="checkbox" checked={form.privacyStats}
                onChange={e => setForm({ ...form, privacyStats: e.target.checked })} />
                הסתר סטטיסטיקות והישגים מאחרים</label>
            </div>
          </div>
          <div className="row wrap">
            <button className="btn primary" onClick={save}>שמור פרופיל</button>
            <button className="btn ghost" onClick={() => setEditing(false)}>ביטול</button>
          </div>
        </section>
      )}
      <ProfileStats ctx={ctx} data={data} />
      <TeamSection ctx={ctx} data={data} title="השישייה שלי" />
      <FollowLists ctx={ctx} data={data} />
      <section className="card">
        <SectionTitle icon="bell" action={
          <button className="btn small ghost" onClick={async () => { await api('/api/notifications/read', { body: {} }); await refresh(); say('סומן כנקרא'); }}>
            סמן הכול כנקרא</button>}>
          התראות
        </SectionTitle>
        {(boot.notifications || []).map((n: any) => (
          <div key={n.id} className={`post notif ${n.read ? '' : 'unread'}`}>
            <span className="notif-dot" aria-hidden />
            <div style={{ flex: 1 }}>{n.body}<small className="muted"> · {timeAgo(n.created_at)}</small></div>
          </div>
        ))}
        {(!boot.notifications || boot.notifications.length === 0) && <Empty icon="bell" text="אין התראות" />}
        <div className="row">
          <button className="btn ghost danger" onClick={async () => { await api('/api/auth/logout', { body: {} }); location.reload(); }}>
            התנתק</button>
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
// One chronological stream for user + system messages alike: sort by
// created_at (numeric — BIGINT may arrive as a string), tie-break by id so
// same-millisecond rows (e.g. a system announcement next to a user message)
// keep a stable place across polls instead of jumping top/bottom, and drop
// duplicate ids so a message never renders twice.
export const orderedChatMessages = (list: any) => {
  const seen = new Set<string>();
  const ts = (m: any) => { const n = Number(m?.created_at); return Number.isFinite(n) && n > 0 ? n : 0; };
  return (Array.isArray(list) ? list : [])
    .filter((m: any) => {
      if (!m) return false;
      const id = String(m.id ?? '');
      if (!id) return true;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .slice()
    .sort((a: any, b: any) => ts(a) - ts(b) || String(a.id ?? '').localeCompare(String(b.id ?? '')));
};
export function ChatPanel({ ctx, close }: any) {
  const { say, boot, go, openProfile } = ctx;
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
    r.messages = orderedChatMessages(r.messages);
    const n = r.messages.length;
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
    catch (e: any) { say(e.message, 'error'); }
  };
  const react = async (id: string, emoji: string) => {
    setPickerFor(null);
    try { await api(`/api/chat/${id}/react`, { body: { emoji } }); load(); }
    catch (e: any) { say(e.message, 'error'); }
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
  const messages = orderedChatMessages(data?.messages);
  return (
    // Inline surface (styles.css is edited in parallel): fully opaque dark
    // background + stronger border/ring/shadow so the floating panel clearly
    // separates from the page content behind it, in the chat's dark language.
    <div className={`chat-panel ${expanded ? 'expanded' : ''} ${minimized ? 'minimized' : ''}`}
      style={{
        background: 'radial-gradient(560px 300px at 85% -60px, rgba(242,100,48,.35), transparent 65%), '
          + 'radial-gradient(520px 340px at 0% 110%, rgba(47,127,224,.38), transparent 65%), '
          + 'linear-gradient(180deg, #141d42 0%, #0c1330 46%, #0a0f28 100%)',
        border: '1.5px solid rgba(255,190,90,.7)',
        boxShadow: '0 40px 90px rgba(4,8,32,.75), 0 0 0 5px rgba(10,16,48,.55), '
          + '0 0 0 6.5px rgba(255,190,90,.35), inset 0 1px 0 rgba(255,255,255,.22)',
        backdropFilter: 'blur(18px) saturate(1.2)',
        WebkitBackdropFilter: 'blur(18px) saturate(1.2)',
      }}>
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
                <button className="chat-avatar" title="לפרופיל" style={{ borderColor: nameColor(o.trainer_name) }}
                  onClick={() => openProfile(o.username)}>
                  <img src={profilePicSrc(boot, o)} alt="" /><i className="avatar-online" /></button>
                <div className="friend-meta">
                  <button className="chat-name" style={{ color: nameColor(o.trainer_name) }}
                    onClick={() => openProfile(o.username)}>{o.trainer_name}</button>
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
            {messages.map((m: any) => m.kind === 'system'
              ? <div key={m.id} className="chat-system"><span>✨</span> {m.body} <span>✨</span></div>
              : (
                <div key={m.id} style={{ '--hue': nameHue(m.username) } as React.CSSProperties}
                  className={`chat-row ${m.username === me ? 'mine' : ''} ${String(m.body).includes('@' + me) ? 'mentioned' : ''}`}>
                  <button className="chat-avatar" title="לפרופיל" style={{ borderColor: nameColor(m.username) }}
                    onClick={() => openProfile(m.account)}>
                    <img src={profilePicSrc(boot, m)} alt="" />
                    {online.some((o: any) => o.trainer_name === m.username) && <i className="avatar-online" />}
                  </button>
                  <div className="chat-bubble">
                    <div className="chat-meta">
                      <button className="chat-name" style={{ color: nameColor(m.username) }}
                        title="לפרופיל" onClick={() => openProfile(m.account)}>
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
            {messages.length === 0 && (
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
