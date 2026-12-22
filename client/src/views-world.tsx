// Shop/bag, gyms/league, trainers, pokedex, farm, town, news, winter,
// move master, power calc, workshop screens.
import React, { useEffect, useState } from 'react';
import {
  api, TYPE_HE, TYPE_COLOR, STAT_HE, pname, speciesName, sprite, artwork, moveHe, fmt, evoText, itemIcon,
  TypeBadges, HpBar, PokeCard, SectionTitle, Empty, Modal,
} from './lib';
import { ASSETS } from './assets';

// ---------------- Shop / Bag / Premium ----------------
export function ShopView({ ctx, tab }: any) {
  const { boot, say, refresh, go } = ctx;
  const [mode, setMode] = useState(tab === 'bag' ? 'bag' : 'buy');
  const [cat, setCat] = useState('all');
  const [qty, setQty] = useState<any>({});
  const [useItem, setUseItem] = useState<any>(null);
  useEffect(() => { setMode(tab === 'bag' ? 'bag' : 'buy'); }, [tab]);
  const items = Object.entries(boot.items).map(([id, v]: any) => ({ id, ...v }));
  const cats: any = { all: 'הכול', ball: '🔴 כדורים', heal: '🧪 ריפוי', stone: '💎 אבנים', food: '🍓 מזון', seed: '🌱 חווה', candy: '🍬 מיוחד' };
  const catOf = (i: any) => i.kind === 'revive' || i.kind === 'cure' ? 'heal' : i.kind === 'egg' ? 'seed' : i.kind;
  let visible = tab === 'premium' ? items.filter(i => i.gold) : items.filter(i => !i.gold || i.price > 0);
  if (cat !== 'all') visible = visible.filter(i => catOf(i) === cat);
  const owned = (id: string) => boot.inventory.find((i: any) => i.itemId === id)?.qty || 0;
  const doBuy = async (id: string) => {
    try { await api('/api/shop/buy', { body: { itemId: id, qty: qty[id] || 1 } }); say('נקנה! 🎒'); refresh(); }
    catch (e: any) { say(e.message); }
  };
  const doSell = async (id: string) => {
    try { await api('/api/shop/sell', { body: { itemId: id, qty: qty[id] || 1 } }); say('נמכר! 🥈'); refresh(); }
    catch (e: any) { say(e.message); }
  };
  const applyItem = async (pokemonId: string) => {
    try {
      await api(`/api/pokemon/${pokemonId}/use-item`, { body: { itemId: useItem.itemId } });
      say(`${itemIcon(useItem.itemId)} השתמשת ב${useItem.he}!`);
      setUseItem(null); refresh();
    } catch (e: any) { say(e.message); }
  };
  const usable = (i: any) => ['heal', 'revive', 'candy', 'food'].includes(i.kind);
  return (
    <div>
      <h2>{tab === 'premium' ? '⭐ חנות הפרמיום' : tab === 'bag' ? '🎒 התיק שלי' : '🛒 פוקי־מארט'}</h2>
      <div className="wallet-row">
        <span className="pill money">🥈 {fmt(boot.user.silver)} Silver</span>
        <span className="pill money gold">🥇 {boot.user.gold} זהב</span>
        <span className="pill money candy">🍬 {boot.user.candies} ממתקי אירוע</span>
      </div>
      <div className="tabs">
        {[['buy','🛒 קנייה'],['sell','💰 מכירה'],['bag','🎒 תיק']].map(([id, label]: any) => (
          <button key={id} className={mode === id ? 'active' : ''} onClick={() => setMode(id)}>{label}</button>
        ))}
      </div>
      {mode !== 'bag' && (
        <div className="chips">
          {Object.entries(cats).map(([id, label]: any) => (
            <button key={id} className={`chip btn-chip ${cat === id ? 'active' : ''}`} onClick={() => setCat(id)}>{label}</button>
          ))}
        </div>
      )}
      {mode === 'bag' ? (
        <section className="card">
          <SectionTitle icon="🎒">מה יש בתיק ({boot.inventory.reduce((s: number, i: any) => s + i.qty, 0)} פריטים)</SectionTitle>
          <div className="item-grid">
            {boot.inventory.map((i: any) => (
              <div key={i.itemId} className="item-card">
                <span className="item-icon">{itemIcon(i.itemId)}</span>
                <b>{i.he}</b><span className="qty-tag">×{i.qty}</span>
                <small>{i.desc}</small>
                {usable(i)
                  ? <button className="btn small primary" onClick={() => setUseItem(i)}>השתמש</button>
                  : i.kind === 'ball' ? <button className="btn small" onClick={() => go('battle')}>לקרב תפיסה</button>
                  : i.kind === 'stone' ? <button className="btn small" onClick={() => go('team')}>לצוות</button>
                  : i.kind === 'seed' || i.kind === 'egg' ? <button className="btn small" onClick={() => go('farm')}>לחווה</button>
                  : null}
              </div>
            ))}
          </div>
          {boot.inventory.length === 0 && <Empty icon="🎒" text="התיק ריק." />}
        </section>
      ) : (
        <section className="card">
          <div className="item-grid">
            {(mode === 'sell'
              ? boot.inventory.filter((i: any) => cat === 'all' || catOf(i) === cat).map((i: any) => ({ id: i.itemId, ...i }))
              : visible).map((i: any) => {
              const price = i.gold ? i.gold : i.price;
              const sellPrice = Math.floor((i.price || 100) / 2);
              const afford = i.gold ? boot.user.gold >= price * (qty[i.id] || 1) : boot.user.silver >= price * (qty[i.id] || 1);
              return (
                <div key={i.id} className={`item-card ${tab === 'premium' ? 'premium' : ''}`}>
                  <span className="item-icon">{itemIcon(i.id)}</span>
                  <b>{i.he}</b>
                  {owned(i.id) > 0 && <span className="qty-tag">בתיק ×{owned(i.id)}</span>}
                  <small>{i.desc}</small>
                  <span className="price">{mode === 'sell' ? `🥈 ${sellPrice} ליחידה` : i.gold ? `🥇 ${i.gold}` : `🥈 ${fmt(i.price)}`}</span>
                  <div className="qty-row">
                    <button className="qty-btn" onClick={() => setQty({ ...qty, [i.id]: Math.max(1, (qty[i.id] || 1) - 1) })}>−</button>
                    <span>{qty[i.id] || 1}</span>
                    <button className="qty-btn" onClick={() => setQty({ ...qty, [i.id]: Math.min(99, (qty[i.id] || 1) + 1) })}>+</button>
                    <button className="btn small primary" disabled={mode === 'buy' && !afford}
                      onClick={() => mode === 'sell' ? doSell(i.id) : doBuy(i.id)}>
                      {mode === 'sell' ? 'מכור' : afford ? 'קנה' : 'אין מספיק'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {mode === 'sell' && boot.inventory.length === 0 && <Empty icon="💰" text="אין מה למכור." />}
        </section>
      )}
      {useItem && (
        <Modal title={`${itemIcon(useItem.itemId)} ${useItem.he} — על מי להשתמש?`} onClose={() => setUseItem(null)}>
          <div className="poke-grid small-grid">
            {boot.team.map((p: any) => <PokeCard key={p.id} p={p} onClick={() => applyItem(p.id)} />)}
          </div>
        </Modal>
      )}
    </div>
  );
}

// ---------------- Gyms / League / Trainers ----------------
function FighterPreview({ team }: any) {
  return (
    <div className="fighter-preview">
      {team.map(([sid, lvl]: any, i: number) => (
        <span key={i} className="preview-slot"><img src={sprite(sid)} alt="" /><small>Lv.{lvl}</small></span>
      ))}
    </div>
  );
}
export function GymsView({ ctx }: any) {
  const { boot, say, setBattle, go } = ctx;
  const start = async (path: string, body: any) => {
    try { const r = await api(path, { body }); setBattle(r.battle); go('battle'); }
    catch (e: any) { say(e.message); }
  };
  const badges = boot.user.badges;
  return (
    <div>
      <h2>🏟️ מכונים — מחוז Kanto</h2>
      <section className="card badge-case">
        <SectionTitle icon="🏅">תיק התגים ({badges.length}/8)</SectionTitle>
        <div className="badge-row">
          {boot.gyms.map((g: any) => (
            <span key={g.id} className={`badge-slot ${badges.includes(g.id) ? 'owned' : ''}`} title={g.badge}>
              {badges.includes(g.id) ? '🏅' : '⚪'}<small>{g.badge.replace('תג ', '')}</small>
            </span>
          ))}
        </div>
      </section>
      <div className="tiles gym-tiles">
        {boot.gyms.map((g: any, i: number) => {
          const owned = badges.includes(g.id);
          const locked = i > 0 && !badges.includes(boot.gyms[i - 1].id) && !owned;
          return (
            <section key={g.id} className={`card gym-card ${owned ? 'owned' : ''} ${locked ? 'locked' : ''}`}
              style={{ borderTopColor: TYPE_COLOR[g.type] }}>
              <div className="row-between"><span className="tile-icon">{owned ? '🏅' : locked ? '🔒' : '⚔️'}</span>
                <TypeBadges types={[g.type]} /></div>
              <b>מכון {g.he}</b>
              <small className="muted">{g.badge} · פרס 1,500🥈</small>
              <FighterPreview team={g.team} />
              <button className="btn primary" disabled={locked} onClick={() => start('/api/battle/gym', { gymId: g.id })}>
                {locked ? `נצח קודם את ${boot.gyms[i - 1].he}` : owned ? 'קרב חוזר' : 'הילחם על התג'}</button>
            </section>
          );
        })}
      </div>
      <h3>👑 ליגת הפוקימון — Elite Four והאלוף</h3>
      {badges.length < 8 && <p className="muted">מומלץ לאסוף את כל 8 התגים לפני הליגה (יש לך {badges.length}), אבל אפשר לנסות בכל זאת.</p>}
      <div className="tiles gym-tiles">
        {boot.league.map((l: any) => (
          <section key={l.id} className="card gym-card league" style={{ borderTopColor: TYPE_COLOR[l.type] }}>
            <div className="row-between"><span className="tile-icon">👑</span><TypeBadges types={[l.type]} /></div>
            <b>{l.he}</b>
            <small className="muted">פרס 4,000🥈</small>
            <FighterPreview team={l.team} />
            <button className="btn gold-btn" onClick={() => start('/api/battle/league', { memberId: l.id })}>הילחם</button>
          </section>
        ))}
      </div>
    </div>
  );
}
export function TrainersView({ ctx }: any) {
  const { boot, say, setBattle, go } = ctx;
  const hour = new Date().getHours();
  const wandering = boot.trainers[hour % boot.trainers.length];
  const minsLeft = 60 - new Date().getMinutes();
  const start = async (id: string) => {
    try { const r = await api('/api/battle/trainer', { body: { trainerId: id } }); setBattle(r.battle); go('battle'); }
    catch (e: any) { say(e.message); }
  };
  return (
    <div><h2>🥋 זירת מאמנים</h2>
      <section className="card wandering-card">
        <SectionTitle icon="🧭">מאמן נודד — מתחלף בעוד {minsLeft} דקות</SectionTitle>
        <div className="row-between wrap">
          <div><b className="big-name">{wandering.he}</b>
            <p className="muted">פרס ניצחון 800🥈 · צוות:</p>
            <FighterPreview team={wandering.team} /></div>
          <button className="btn primary big-btn" onClick={() => start(wandering.id)}>⚔️ הילחם</button>
        </div>
      </section>
      <div className="tiles gym-tiles">{boot.trainers.map((t: any) => (
        <section key={t.id} className="card gym-card">
          <span className="tile-icon">🥋</span><b>{t.he}</b>
          <small className="muted">פרס 800🥈</small>
          <FighterPreview team={t.team} />
          <button className="btn" onClick={() => start(t.id)}>הילחם</button>
        </section>))}
      </div>
    </div>
  );
}

// ---------------- Pokedex / Wiki ----------------
export function PokedexView({ ctx, wiki }: any) {
  const { say, boot } = ctx;
  const [data, setData] = useState<any>(null);
  const [q, setQ] = useState(''); const [type, setType] = useState(''); const [gen, setGen] = useState('');
  const [caught, setCaught] = useState(''); const [sort, setSort] = useState('id'); const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<any>(null);
  const [showGlobal, setShowGlobal] = useState(true);
  const load = () => {
    const params = new URLSearchParams({ search: q, type, gen, caught, sort, page: String(page) });
    api('/api/species?' + params).then(setData).catch((e: any) => say(e.message));
  };
  useEffect(load, [q, type, gen, caught, sort, page]);
  const open = async (id: number) => { try { setDetail(await api('/api/species/' + id)); } catch (e: any) { say(e.message); } };
  if (!data) return <p className="muted">טוען פוקידקס…</p>;
  const g = data.global;
  const maxType = Math.max(1, ...Object.values(g.typeCounts) as number[]);
  return (
    <div>
      <h2>{wiki ? '📖 פוקיפדיה' : '📕 פוקידקס'} — נתפסו {g.caughtCount}/{g.count}</h2>
      <div className="progress dex-progress"><i style={{ width: (g.caughtCount / Math.max(1, g.count) * 100) + '%' }} /></div>
      <section className="card">
        <SectionTitle icon="🌍" action={<button className="link-btn" onClick={() => setShowGlobal(!showGlobal)}>{showGlobal ? 'הסתר' : 'הצג'}</button>}>
          גלובל סטטס — {g.count} מינים במאגר
        </SectionTitle>
        {showGlobal && <>
          <div className="global-grid">
            <div className="global-stat"><span>📊</span><b>{g.avgBst}</b><small>עוצמה ממוצעת (BST)</small></div>
            <button className="global-stat clickable" onClick={() => g.strongest && open(g.strongest.id)}>
              {g.strongest && <img src={g.strongest.sprite} alt="" />}<b>{speciesName(g.strongest)} · {g.strongest?.bst}</b><small>💪 החזק ביותר</small></button>
            <button className="global-stat clickable" onClick={() => g.fastest && open(g.fastest.id)}>
              {g.fastest && <img src={g.fastest.sprite} alt="" />}<b>{speciesName(g.fastest)} · {g.fastest?.base.spe}</b><small>⚡ המהיר ביותר</small></button>
            <button className="global-stat clickable" onClick={() => g.tankiest && open(g.tankiest.id)}>
              {g.tankiest && <img src={g.tankiest.sprite} alt="" />}<b>{speciesName(g.tankiest)}</b><small>🛡️ העמיד ביותר</small></button>
          </div>
          <div className="iv-bars">
            {Object.keys(STAT_HE).map(k => (
              <div key={k} className="iv-row"><span>ממוצע {STAT_HE[k]}</span>
                <div className="progress"><i style={{ width: Math.min(100, g.avg[k] / 1.6) + '%' }} /></div>
                <b>{g.avg[k]}</b><span className="muted">מתוך ~160</span></div>
            ))}
          </div>
          <h4>התפלגות טיפוסים</h4>
          <div className="type-dist">
            {Object.entries(g.typeCounts).sort((a: any, b: any) => b[1] - a[1]).map(([t, c]: any) => (
              <button key={t} className="type-dist-row" onClick={() => { setType(t); setPage(1); }}>
                <span className="type" style={{ background: TYPE_COLOR[t] }}>{TYPE_HE[t] || t}</span>
                <span className="progress"><i style={{ width: (c / maxType * 100) + '%', background: TYPE_COLOR[t] }} /></span>
                <b>{c}</b>
              </button>
            ))}
          </div>
          <p className="muted">דורות: {Object.entries(g.genCounts).sort().map(([gen2, c]: any) => `דור ${gen2}: ${c}`).join(' · ')}</p>
        </>}
      </section>
      <div className="row wrap toolbar">
        <input placeholder="🔍 חיפוש שם / מספר…" value={q} onChange={e => { setQ(e.target.value); setPage(1); }} />
        <select value={type} onChange={e => { setType(e.target.value); setPage(1); }}><option value="">כל הטיפוסים</option>
          {Object.keys(TYPE_HE).map(t => <option key={t} value={t}>{TYPE_HE[t]}</option>)}</select>
        <select value={gen} onChange={e => { setGen(e.target.value); setPage(1); }}><option value="">כל הדורות</option>
          {[1,2,3,4,5,6,7,8,9].map(n => <option key={n} value={n}>דור {n}</option>)}</select>
        <select value={caught} onChange={e => { setCaught(e.target.value); setPage(1); }}>
          <option value="">הכול</option><option value="yes">✓ נתפסו</option><option value="no">צלליות / חסרים</option></select>
        <select value={sort} onChange={e => { setSort(e.target.value); setPage(1); }}>
          <option value="id">לפי מספר</option><option value="bst">לפי עוצמה</option><option value="speed">לפי מהירות</option></select>
      </div>
      <div className="poke-grid dex-grid">
        {data.items.map((s: any) => (
          <div key={s.id} className={`poke-card dex-card ${s.caught ? '' : 'silhouette'}`} onClick={() => open(s.id)}>
            <span className="dex-num">#{String(s.id).padStart(4, '0')}</span>
            {s.legendary && <span className="legend-tag">👑</span>}
            <img src={s.sprite} alt={s.name} loading="lazy" />
            <div className="poke-name">{s.caught ? speciesName(s) : '???'}</div>
            <TypeBadges types={s.types} />
            <div className="muted">BST {s.bst}{s.caught ? ' · ✓ נתפס' : ''}</div>
          </div>
        ))}
      </div>
      {data.items.length === 0 && <Empty icon="🔍" text="אין תוצאות לסינון הזה" />}
      <div className="row center pager">
        <button className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>← הקודם</button>
        <span>עמוד {data.page}/{Math.max(1, data.pages)} · {data.total} מינים</span>
        <button className="btn" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>הבא →</button>
      </div>
      {detail && (
        <Modal title={`#${detail.species.id} ${speciesName(detail.species)}`} onClose={() => setDetail(null)} wide>
          <div className="detail-grid">
            <div className="detail-side">
              <img className="detail-img" src={detail.species.artwork || detail.species.sprite} alt="" />
              <TypeBadges types={detail.species.types} />
              <div className="detail-facts">
                <span>{detail.species.genus || '—'}</span>
                <span>דור {detail.species.generation}</span>
                <span>גובה {(detail.species.height / 10).toFixed(1)} מ׳</span>
                <span>משקל {(detail.species.weight / 10).toFixed(1)} ק״ג</span>
                <span>שיעור תפיסה {detail.species.captureRate}/255</span>
                {detail.species.legendary && <span>👑 אגדי</span>}
                {detail.species.mythical && <span>🌟 מיתולוגי</span>}
              </div>
              <p className="flavor">{detail.species.flavor}</p>
              <p className="muted">יכולות: {detail.species.abilities.join(', ') || '—'}</p>
            </div>
            <div className="detail-main">
              <h4>📊 סטטים בסיסיים — BST {detail.species.bst} (ממוצע עולמי {g.avgBst}) · דירוג {detail.rank}/{detail.total}</h4>
              <div className="iv-bars">
                {Object.keys(STAT_HE).map(k => (
                  <div key={k} className="iv-row"><span>{STAT_HE[k]}</span>
                    <div className="progress"><i style={{ width: Math.min(100, detail.species.base[k] / 2) + '%',
                      background: detail.species.base[k] >= g.avg[k] ? 'linear-gradient(90deg,#2fbf71,#3ddc84)' : 'linear-gradient(90deg,#e6a700,#ffb020)' }} /></div>
                    <b>{detail.species.base[k]}</b>
                    <span className="muted">{detail.species.base[k] >= g.avg[k] ? '▲' : '▼'} ממוצע {g.avg[k]}</span></div>
                ))}
              </div>
              <h4>🔗 שרשרת התפתחות ודרישות</h4>
              <div className="chain-row">
                {detail.chain.map((s: any) => (
                  <button key={s.id} className={`chain-item ${s.id === detail.species.id ? 'current' : ''}`} onClick={() => open(s.id)}>
                    <img src={s.sprite} alt="" />{speciesName(s)}
                    {(s.evolutions || []).map((e: any, i: number) => <small key={i}>→ {evoText(e, boot.items)}</small>)}
                  </button>
                ))}
              </div>
              <h4>⚔️ מהלכים לפי רמה</h4>
              <div className="move-table">
                {detail.moves.map((m: any, i: number) => (
                  <div key={i} className="move-row">
                    <span className="poke-lvl">Lv.{m.level}</span>
                    <b>{moveHe(m.move)}</b>
                    {m.type && <span className="type" style={{ background: TYPE_COLOR[m.type] }}>{TYPE_HE[m.type] || m.type}</span>}
                    <span className="muted">{m.power ? `עוצמה ${m.power}` : 'סטטוס'}{m.accuracy ? ` · דיוק ${m.accuracy}%` : ''}{m.pp ? ` · PP ${m.pp}` : ''}</span>
                  </div>
                ))}
                {detail.moves.length === 0 && <p className="muted">המהלכים יופיעו אחרי סנכרון PokeAPI.</p>}
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ---------------- Farm ----------------
export function FarmView({ ctx }: any) {
  const { say, refresh, boot } = ctx;
  const [data, setData] = useState<any>(null);
  const [, setTick] = useState(0);
  const load = () => api('/api/farm').then(setData).catch((e: any) => say(e.message));
  useEffect(() => {
    load();
    const t = setInterval(() => setTick(x => x + 1), 1000);
    const t2 = setInterval(load, 20000);
    return () => { clearInterval(t); clearInterval(t2); };
  }, []);
  if (!data) return <p className="muted">טוען חווה…</p>;
  const act = async (path: string, body: any, msg: string) => {
    try {
      const r = await api(path, { body });
      say(r.hatched ? `🐣 בקע ${pname(r.hatched)} רמה ${r.hatched.level}!` : msg);
      load(); refresh();
    } catch (e: any) { say(e.message); }
  };
  const seeds = boot.inventory.find((i: any) => i.itemId === 'berry-seed')?.qty || 0;
  const eggs = boot.inventory.find((i: any) => i.itemId === 'egg')?.qty || 0;
  const berries = boot.inventory.find((i: any) => i.itemId === 'berry')?.qty || 0;
  return (
    <div><h2>🌾 החווה</h2>
      <div className="wallet-row">
        <span className="pill">🌱 זרעים ×{seeds}</span><span className="pill">🥚 ביצים ×{eggs}</span><span className="pill">🍓 פירות ×{berries}</span>
      </div>
      <section className="farm-scene" style={{ backgroundImage: `linear-gradient(180deg, rgba(255,255,255,.25), rgba(255,255,255,.55)), url("${ASSETS.bgFarm}")` }} onError={undefined}>
        <div className="farm-grid">
          {data.plots.map((p: any) => {
            const ready = p.crop && p.ready_at <= Date.now();
            const total = p.crop === 'egg' ? 600000 : 180000;
            const remain = p.crop ? Math.max(0, p.ready_at - Date.now()) : 0;
            const pct = p.crop ? Math.min(100, (1 - remain / total) * 100) : 0;
            const mm = Math.floor(remain / 60000), ss = Math.floor(remain / 1000) % 60;
            const stage = !p.crop ? '🟫' : ready ? (p.crop === 'egg' ? '🐣' : '🍓')
              : pct < 35 ? (p.crop === 'egg' ? '🥚' : '🌱') : pct < 75 ? (p.crop === 'egg' ? '🥚' : '🌿') : (p.crop === 'egg' ? '🐣' : '🫐');
            return (
              <div key={p.plot} className={`plot ${ready ? 'ready' : ''}`}>
                <span className={`plot-icon ${ready ? 'bounce' : ''}`}>{stage}</span>
                <small>{!p.crop ? 'חלקה ריקה' : ready ? '✨ מוכן לקציר!' : `${p.crop === 'egg' ? 'ביצה מתחממת' : 'גדל'}… ${mm}:${String(ss).padStart(2, '0')}`}</small>
                {p.crop && !ready && <div className="progress"><i style={{ width: pct + '%' }} /></div>}
                {!p.crop && <>
                  <button className="btn small" disabled={!seeds} onClick={() => act('/api/farm/plant', { plot: p.plot, crop: 'berry' }, '🌱 נשתל! מוכן בעוד 3 דקות')}>
                    🌱 שתול זרע{seeds ? '' : ' (אין)'}</button>
                  <button className="btn small ghost" disabled={!eggs} onClick={() => act('/api/farm/plant', { plot: p.plot, crop: 'egg' }, '🥚 הביצה בחממה, בקיעה בעוד 10 דקות')}>
                    🥚 הנח ביצה{eggs ? '' : ' (אין)'}</button>
                </>}
                {ready && <button className="btn small primary" onClick={() => act('/api/farm/harvest', { plot: p.plot }, '🍓 קצרת 3 פירות!')}>
                  {p.crop === 'egg' ? '🐣 בקע!' : '🍓 קצור'}</button>}
              </div>
            );
          })}
        </div>
        <div className="row wrap">
          <button className="btn" disabled={berries < 3} onClick={() => act('/api/farm/juice', {}, '🧃 מיץ מוכן! +40 אושר למי שישתה')}>
            🧃 מכבש מיץ (3 פירות → מיץ) {berries < 3 ? `· יש ${berries}` : ''}</button>
          <span className="muted">פירות מאכילים את הצוות ומעלים אושר · ביצים בוקעות לפוקימון אקראי</span>
        </div>
      </section>
    </div>
  );
}

// ---------------- Town ----------------
const WHEEL_PRIZES = ['200 Silver', '5 פוקדורים', '1000 Silver', 'שיקוי־על', '5 זהב', 'כדור מעולה'];
export function TownView({ ctx }: any) {
  const { boot, say, refresh } = ctx;
  const [quests, setQuests] = useState<any[]>([]);
  const [spinDeg, setSpinDeg] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const load = () => api('/api/town/quests').then(r => setQuests(r.quests)).catch(() => {});
  useEffect(() => { load(); }, []);
  const act = async (path: string, msg?: (r: any) => string) => {
    try { const r = await api(path, { body: {} }); say(msg ? msg(r) : 'בוצע!'); refresh(); load(); return r; }
    catch (e: any) { say(e.message); }
  };
  const spin = async () => {
    if (spinning) return;
    setSpinning(true);
    try {
      const r = await api('/api/town/wheel', { body: {} });
      const idx = r.prizeIndex ?? WHEEL_PRIZES.indexOf(r.prize);
      const seg = 360 / WHEEL_PRIZES.length;
      setSpinDeg(prev => prev + 1440 + (360 - (idx * seg + seg / 2)) - (prev % 360));
      setTimeout(() => { say(`🎉 זכית: ${r.prize}`); refresh(); setSpinning(false); }, 2600);
    } catch (e: any) { say(e.message); setSpinning(false); }
  };
  const streak = boot.user.dailyStreak || 0;
  return (
    <div><h2>🏛️ העירייה</h2>
      <div className="town-grid">
        <section className="card town-card">
          <span className="tile-icon big">🎁</span><b>פרס יומי</b>
          <div className="streak-row">
            {[1,2,3,4,5,6,7].map(d => (
              <span key={d} className={`streak-day ${streak >= d ? 'on' : ''} ${boot.dailyAvailable && streak + 1 === d ? 'next' : ''}`}>
                {streak >= d ? '✓' : d}<small>{500 + d * 100}🥈</small>
              </span>
            ))}
          </div>
          <small className="muted">רצף נוכחי: {streak} ימים · הפרס גדל עם הרצף</small>
          <button className="btn primary big-btn" disabled={!boot.dailyAvailable}
            onClick={() => act('/api/town/daily', r => `🎁 +${fmt(r.reward)} Silver! רצף ${r.streak} ימים`)}>
            {boot.dailyAvailable ? 'אסוף פרס' : '✓ נאסף היום'}</button>
        </section>
        <section className="card town-card">
          <span className="tile-icon big">🎡</span><b>גלגל המזל</b>
          <div className="wheel-wrap">
            <div className="wheel-pointer">▼</div>
            <div className="wheel" style={{ transform: `rotate(${spinDeg}deg)` }}>
              {WHEEL_PRIZES.map((p, i) => (
                <span key={p} className="wheel-seg" style={{ transform: `rotate(${i * 60 + 30}deg)` }}>{p}</span>
              ))}
            </div>
            <div className="wheel-hub">🎡</div>
          </div>
          <small className="muted">סיבוב אחד חינם ביום</small>
          <button className="btn primary big-btn" disabled={!boot.wheelAvailable || spinning} onClick={spin}>
            {spinning ? 'מסתובב…' : boot.wheelAvailable ? 'סובב!' : '✓ סובבת היום'}</button>
        </section>
      </div>
      <section className="card">
        <SectionTitle icon="📋">משימות יומיות</SectionTitle>
        {quests.map(q => (
          <div key={q.id} className={`quest-row ${q.claimed ? 'claimed' : ''}`}>
            <span>{q.claimed ? '✅' : q.progress >= q.goal ? '🎁' : '○'} {q.he}</span>
            <div className="progress"><i style={{ width: (q.progress / q.goal * 100) + '%' }} /></div>
            <span className="muted">{q.progress}/{q.goal} · +{q.reward}🥈</span>
            <button className="btn small primary" disabled={q.claimed || q.progress < q.goal}
              onClick={() => act(`/api/town/quests/${q.id}/claim`, r => `🎁 +${r.reward} Silver!`)}>
              {q.claimed ? 'נאסף' : q.progress >= q.goal ? 'אסוף!' : 'בתהליך'}</button>
          </div>
        ))}
        {quests.length === 0 && <p className="muted">טוען משימות…</p>}
      </section>
    </div>
  );
}

// ---------------- News / Winter / MoveMaster / PowerCalc / Workshop ----------------
export function NewsView({ ctx }: any) {
  const [news, setNews] = useState<any[]>([]);
  useEffect(() => { api('/api/news').then(r => setNews(r.news)).catch(() => {}); }, []);
  return (
    <div><h2>📰 חדשות העולם</h2>
      {news.map((n, i) => (
        <section key={n.id} className={`card news-card ${i === 0 ? 'latest' : ''}`}>
          {i === 0 && <span className="new-tag">חדש</span>}
          <h3>{n.title}</h3><p>{n.body}</p>
          <small className="muted">{new Date(n.created_at).toLocaleDateString('he-IL')}</small>
        </section>
      ))}
      {news.length === 0 && <Empty icon="📰" text="אין חדשות עדיין" />}
    </div>
  );
}
export function WinterView({ ctx }: any) {
  const { boot, say, refresh, go } = ctx;
  const stalls = [
    ['🎄','העץ של השרת','כל תפיסה מקשטת את העץ עוד קצת'],
    ['🧦','הגרב הסודי','מתנת השלג היומית מחכה בגרב'],
    ['🍪','עוגיות ג׳ינג׳ר','+30 אושר לצוות מהתיק'],
    ['😴','הדוכן של סנורלקס','האכילו אותו בפירות מהחווה'],
    ['🎁','קופסת Delibird','ממתקי אירוע נאספים כל יום'],
    ['⛄','איש השלג','צלמו איתו תמונה למזכרת'],
  ];
  return (
    <div><h2>❄️ אירוע חורף 2026</h2>
      <section className="card winter-banner">
        <div className="winter-tree">🎄</div>
        <div>
          <h3>השלג יורד על העולם!</h3>
          <p>אספו מתנת שלג יומית, צברו ממתקי אירוע 🍬 (יש לך {boot.user.candies}) ופנקו את הצוות בעוגיות חורף.</p>
          <button className="btn primary big-btn" disabled={!boot.winterAvailable} onClick={async () => {
            try { const r = await api('/api/winter/claim', { body: {} }); say(`🎁 +${r.candies} ממתקים ו־${r.cookies} עוגיות חורף!`); refresh(); }
            catch (e: any) { say(e.message); }
          }}>{boot.winterAvailable ? '🎁 אסוף מתנת שלג' : '✓ נאסף היום, חזור מחר'}</button>
        </div>
      </section>
      <div className="tiles gym-tiles">
        {stalls.map(([icon, label, sub]: any) => (
          <section key={label} className="card gym-card winter-stall">
            <span className="tile-icon">{icon}</span><b>{label}</b>
            <small className="muted">{sub}</small>
            <button className="btn" onClick={() => go('town')}>למשימות היום</button>
          </section>
        ))}
      </div>
    </div>
  );
}
export function MoveMasterView({ ctx }: any) {
  const { boot, say, refresh } = ctx;
  const [pokemonId, setPokemonId] = useState(boot.team[0]?.id || '');
  const [detail, setDetail] = useState<any>(null);
  const selected = boot.team.find((p: any) => p.id === pokemonId) || boot.team[0];
  useEffect(() => { if (selected) api('/api/species/' + selected.speciesId).then(setDetail).catch(() => {}); }, [pokemonId]);
  return (
    <div><h2>🎓 מאסטר המהלכים</h2>
      <section className="card">
        <p className="muted">לימוד מהלך מה־learnset האמיתי עולה 1,000🥈 (יש לך {fmt(boot.user.silver)}). המהלך החדש מחליף את הישן ביותר אם כבר יש 4.</p>
        <div className="poke-grid small-grid">
          {boot.team.map((p: any) => (
            <PokeCard key={p.id} p={p} selected={selected?.id === p.id} onClick={() => setPokemonId(p.id)} />
          ))}
        </div>
        {selected && <p>מהלכים נוכחיים של {pname(selected)}: <b>{selected.moves.map(moveHe).join(', ')}</b></p>}
        <div className="move-table">
          {(detail?.moves || []).map((m: any, i: number) => {
            const known = selected?.moves.includes(m.move);
            return (
              <div key={i} className="move-row">
                <span className="poke-lvl">Lv.{m.level}</span>
                <b>{moveHe(m.move)}</b>
                {m.type && <span className="type" style={{ background: TYPE_COLOR[m.type] }}>{TYPE_HE[m.type] || m.type}</span>}
                <span className="muted">{m.power ? `עוצמה ${m.power}` : 'סטטוס'}{m.accuracy ? ` · דיוק ${m.accuracy}%` : ''}</span>
                <button className="btn small" disabled={known || boot.user.silver < 1000}
                  onClick={async () => {
                    try { await api('/api/move-master/teach', { body: { pokemonId: selected.id, move: m.move } }); say(`🎓 ${pname(selected)} למד ${moveHe(m.move)}!`); refresh(); }
                    catch (e: any) { say(e.message); }
                  }}>{known ? '✓ ידוע' : 'למד · 1,000🥈'}</button>
              </div>
            );
          })}
        </div>
        {(detail?.moves || []).length === 0 && <p className="muted">טוען מהלכים…</p>}
      </section>
    </div>
  );
}
export function PowerCalcView({ ctx }: any) {
  const [id, setId] = useState(25);
  const [level, setLevel] = useState(50);
  const [iv, setIv] = useState(31);
  const [detail, setDetail] = useState<any>(null);
  useEffect(() => {
    const t = setTimeout(() => api('/api/species/' + Math.max(1, Math.min(1025, id || 1))).then(setDetail).catch(() => setDetail(null)), 250);
    return () => clearTimeout(t);
  }, [id]);
  const sp = detail?.species;
  const calc = (k: string, ivv: number) => {
    if (!sp) return 0;
    return k === 'hp' ? Math.floor(((2 * sp.base.hp + ivv) * level) / 100) + level + 10
      : Math.floor(((2 * sp.base[k] + ivv) * level) / 100) + 5;
  };
  return (
    <div><h2>🧮 מחשבון עוצמה</h2>
      <section className="card">
        <div className="calc-controls">
          <label>מספר מין (1–1025)
            <input type="number" min={1} max={1025} value={id} onChange={e => setId(Number(e.target.value))} /></label>
          <label>רמה: {level}
            <input type="range" min={1} max={100} value={level} onChange={e => setLevel(Number(e.target.value))} /></label>
          <label>IV: {iv}
            <input type="range" min={0} max={31} value={iv} onChange={e => setIv(Number(e.target.value))} /></label>
        </div>
        {sp ? (
          <div className="detail-grid">
            <div className="detail-side">
              <img className="detail-img" src={sp.artwork || sp.sprite} alt="" />
              <h3>#{sp.id} {speciesName(sp)}</h3>
              <TypeBadges types={sp.types} />
              <p className="muted">BST {sp.bst} · דירוג {detail.rank}/{detail.total}</p>
            </div>
            <div className="detail-main">
              <div className="iv-bars">
                {Object.keys(STAT_HE).map(k => (
                  <div key={k} className="iv-row"><span>{STAT_HE[k]}</span>
                    <div className="progress"><i style={{ width: Math.min(100, calc(k, iv) / 3) + '%' }} /></div>
                    <b>{calc(k, iv)}</b>
                    <span className="muted">טווח {calc(k, 0)}–{calc(k, 31)}</span></div>
                ))}
              </div>
              <p className="muted">החישוב לפי נוסחת המשחק (בסיס + IV + רמה), בלי תיקון טבע.</p>
            </div>
          </div>
        ) : <p className="muted">המין לא נמצא במאגר עדיין (הסנכרון רץ ברקע).</p>}
      </section>
    </div>
  );
}
export function WorkshopView({ ctx }: any) {
  const { boot, say, refresh } = ctx;
  const recipes = [
    { id: 'great-ball', cost: { 'poke-ball': 3 }, silver: 200 },
    { id: 'super-potion', cost: { potion: 3 }, silver: 150 },
    { id: 'juice', cost: { berry: 3 }, silver: 0 },
  ];
  const owned = (id: string) => boot.inventory.find((i: any) => i.itemId === id)?.qty || 0;
  return (
    <div><h2>🔨 הסדנה</h2>
      <p className="muted">הפוך פריטים בסיסיים לחזקים יותר. יש לך {fmt(boot.user.silver)}🥈.</p>
      <div className="tiles gym-tiles">
        {recipes.map(r => {
          const item = boot.items[r.id];
          const can = boot.user.silver >= r.silver && Object.entries(r.cost).every(([id, q]: any) => owned(id) >= q);
          return (
            <section key={r.id} className="card gym-card">
              <span className="item-icon">{itemIcon(r.id)}</span>
              <b>{item?.he}</b>
              <small className="muted">{item?.desc}</small>
              <div className="recipe-cost">
                {Object.entries(r.cost).map(([id, q]: any) => (
                  <span key={id} className={owned(id) >= q ? 'ok' : 'missing'}>
                    {itemIcon(id)} {boot.items[id]?.he} ×{q} (יש {owned(id)})</span>
                ))}
                {r.silver > 0 && <span className={boot.user.silver >= r.silver ? 'ok' : 'missing'}>🥈 {r.silver}</span>}
              </div>
              <button className="btn primary" disabled={!can} onClick={async () => {
                try { await api('/api/workshop/craft', { body: { itemId: r.id } }); say(`🔨 ייצרת ${item?.he}!`); refresh(); }
                catch (e: any) { say(e.message); }
              }}>{can ? 'ייצר' : 'חסרים חומרים'}</button>
            </section>
          );
        })}
      </div>
    </div>
  );
}
