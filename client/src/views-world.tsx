// Shop/bag, gyms/league, trainers, pokedex, farm, town, news, winter,
// move master, power calc, workshop screens.
import React, { useEffect, useState } from 'react';
import {
  api, TYPE_HE, TYPE_COLOR, STAT_HE, pname, speciesName, sprite, artwork, moveHe, fmt, evoText, itemIcon,
  TypeBadges, HpBar, PokeCard, SectionTitle, Empty, Modal, ItemIcon, fmtDate, BadgeIcon, trainerSprite, RichBody, RichEditor, richTextOf, ProfileAvatar, timeAgo, Icon, CurrencyIcon, Pokeball, itemSprite, PageHead, ThemeIcon, confirmDialog, badgeOwned } from './lib';
import { ASSETS } from './assets';
import { Pager } from './views-admin';

// ---------------- Shop / Bag / Premium ----------------
const SHOP_CAT_COLOR: any = {
  ball: '#e63946', heal: '#ff6eb4', stone: '#7b5ea7', tm: '#1b9aaa',
  food: '#f4841c', seed: '#4cbb17', candy: '#e6a700', premium: '#e6a700',
};
export function ShopView({ ctx, tab }: any) {
  const { boot, say, refresh, go } = ctx;
  const [mode, setMode] = useState(tab === 'bag' ? 'bag' : 'buy');
  const [cat, setCat] = useState('all');
  const [qty, setQty] = useState<any>({});
  const [useItem, setUseItem] = useState<any>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [allPokemon, setAllPokemon] = useState<any[] | null>(null);
  const [teachState, setTeachState] = useState<any>(null);
  useEffect(() => { setMode(tab === 'bag' ? 'bag' : 'buy'); setCat('all'); setPage(1); setSearch(''); }, [tab]);
  useEffect(() => { setPage(1); }, [mode, cat, search]);
  const items = Object.entries(boot.items).map(([id, v]: any) => ({ id, ...v })).filter((i: any) => i.active !== false);
  const cats: any = { all: 'הכול', ball: 'כדורי תפיסה', heal: 'ריפוי', stone: 'אבני התפתחות', tm: 'TM · דור IX', food: 'פירות ומזון', seed: 'חווה', candy: 'מיוחד' };
  const catOf = (i: any) => i.category || (i.kind === 'revive' || i.kind === 'cure' ? 'heal' : i.kind === 'egg' ? 'seed' : i.kind);
  const premium = tab === 'premium';
  let visible = premium ? items.filter(i => i.gold > 0) : items.filter(i => !(i.gold > 0 && !(i.price > 0)));
  if (cat !== 'all') visible = visible.filter(i => catOf(i) === cat);
  if (search) visible = visible.filter(i => i.he.includes(search)
    || (i.en || '').toLowerCase().includes(search.toLowerCase())
    || (i.move || '').includes(search.toLowerCase()) || (i.machine || '').toLowerCase().includes(search.toLowerCase()) || i.id.includes(search.toLowerCase()));
  const PER_PAGE = 18;
  const shopPages = Math.max(1, Math.ceil(visible.length / PER_PAGE));
  const shopPage = Math.min(page, shopPages);
  const visiblePage = visible.slice((shopPage - 1) * PER_PAGE, shopPage * PER_PAGE);
  const bagPages = Math.max(1, Math.ceil(boot.inventory.length / PER_PAGE));
  const bagPage = Math.min(page, bagPages);
  const bagPageItems = boot.inventory.slice((bagPage - 1) * PER_PAGE, bagPage * PER_PAGE);
  const owned = (id: string) => boot.inventory.find((i: any) => i.itemId === id)?.qty || 0;
  const sellable = boot.inventory.filter((i: any) => (cat === 'all' || catOf(i) === cat));
  const doBuy = async (i: any) => {
    const q = qty[i.id] || 1;
    const unit = premium ? i.gold : i.price;
    try {
      await api('/api/shop/buy', { body: { itemId: i.id, qty: q } });
      const fresh = await refresh();
      const balance = premium ? fresh?.user?.gold : fresh?.user?.silver;
      say(`נקנה בהצלחה! ${i.he} ×${q} · שולם ${fmt(unit * q)} ${premium ? 'זהב' : 'כסף'}`
        + (balance != null ? ` · יתרה ${fmt(balance)}` : ''),
        'success', { key: 'purchase' });
    } catch (e: any) { say(e.message, 'error'); }
  };
  const doSell = async (i: any) => {
    const q = Math.min(qty[i.id] || 1, owned(i.id));
    const unit = Math.max(1, Math.floor((i.price || 100) / 2));
    try {
      await api('/api/shop/sell', { body: { itemId: i.id, qty: q } });
      const fresh = await refresh();
      say(`נמכר בהצלחה! ${i.he} ×${q} · התקבל ${fmt(unit * q)} כסף`
        + (fresh?.user?.silver != null ? ` · יתרה ${fmt(fresh.user.silver)}` : ''),
        'success', { key: 'purchase' });
    } catch (e: any) { say(e.message, 'error'); }
  };
  const openUse = async (i: any) => {
    setUseItem(i); setTeachState(null);
    if (i.kind === 'tm') {
      try { const r = await api('/api/pokemon'); setAllPokemon([...r.team, ...r.pc]); }
      catch { setAllPokemon(boot.team); }
    }
  };
  const applyItem = async (pokemonId: string, extra: any = {}) => {
    try {
      const r = await api(`/api/pokemon/${pokemonId}/use-item`, { body: { itemId: useItem.itemId, ...extra } });
      say(r.learned ? `🎓 הפוקימון למד ${r.learned}!` : `השתמשת ב${useItem.he}!`);
      setUseItem(null); setTeachState(null); await refresh();
    } catch (e: any) {
      try {
        const raw = await fetch(`/api/pokemon/${pokemonId}/use-item`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
          body: JSON.stringify({ itemId: useItem.itemId, ...extra }),
        });
        const data = await raw.json().catch(() => ({}));
        if (data.needsReplace) { setTeachState({ pokemonId, moves: data.moves, ...extra }); return; }
        if (data.needsConfirm) { setTeachState({ pokemonId, warning: data.warning, ...extra }); return; }
        say(data.error || e.message);
      } catch { say(e.message, 'error'); }
    }
  };
  const usable = (i: any) => ['heal', 'revive', 'candy', 'food', 'cure', 'tm'].includes(i.kind);
  const totalQty = boot.inventory.reduce((s: number, i: any) => s + i.qty, 0);
  const card = (i: any, sell = false) => {
    const q = qty[i.id] || 1;
    const price = premium ? i.gold : i.price;
    const sellPrice = Math.max(1, Math.floor((i.price || 100) / 2));
    const afford = premium ? boot.user.gold >= price * q : boot.user.silver >= price * q;
    const color = premium ? SHOP_CAT_COLOR.premium : (SHOP_CAT_COLOR[catOf(i)] || '#2f7fe0');
    const maxQty = sell ? Math.max(1, owned(i.id)) : 99;
    return (
      <div key={i.id} className={`shop-card ${premium ? 'premium' : ''} ${!sell && !afford ? 'cant-afford' : ''}`}
        style={{ ['--cat' as any]: color }}>
        <div className="shop-card-art">
          <span className="shop-cat-tag">{cats[catOf(i)] || 'פריט'}</span>
          {owned(i.id) > 0 && <span className="shop-owned-tag">בתיק <b dir="ltr">×{owned(i.id)}</b></span>}
          <span className="shop-sprite-halo" aria-hidden />
          <span className="shop-sprite"><ItemIcon item={i} size={82} /></span>
        </div>
        <div className="shop-card-body">
          <div className="shop-name-row">
            <b>{i.he}</b>
            {i.en && <small className="item-en" dir="ltr">{i.en}</small>}
          </div>
          <small className="shop-desc">{i.desc}</small>
          <div className="shop-price-row">
            <span className="shop-price">
              <CurrencyIcon kind={premium && !sell ? 'gold' : 'silver'} size={24} />
              <b dir="ltr">{fmt((sell ? sellPrice : price) * q)}</b>
              <small>{sell ? 'כסף יתקבל' : premium ? 'זהב' : 'כסף'}{q > 1 ? ` · ${fmt(sell ? sellPrice : price)} ליחידה` : ''}</small>
            </span>
          </div>
          <div className="shop-buy-row">
            <div className="qty-stepper" dir="ltr">
              <button aria-label="פחות" disabled={q <= 1}
                onClick={() => setQty({ ...qty, [i.id]: Math.max(1, q - 1) })}>−</button>
              <span>{q}</span>
              <button aria-label="עוד" disabled={q >= maxQty}
                onClick={() => setQty({ ...qty, [i.id]: Math.min(maxQty, q + 1) })}>+</button>
            </div>
            <button className={`shop-buy-btn ${sell ? 'sell' : ''}`} disabled={!sell && !afford}
              onClick={() => sell ? doSell(i) : doBuy(i)}>
              {sell ? 'מכור' : afford ? 'קנה עכשיו' : 'אין מספיק'}
            </button>
          </div>
        </div>
      </div>
    );
  };
  const heroTitle = premium ? 'חנות הפרמיום' : tab === 'bag' ? 'התיק שלי' : 'פוקי־מארט';
  const heroSub = premium ? 'פריטים מיוחדים תמורת זהב, רק למאמנים רציניים'
    : tab === 'bag' ? `${boot.inventory.length} סוגי פריטים · ${totalQty} פריטים בתיק`
    : 'כדורים, שיקויים, TM וכל מה שמאמן צריך לדרך';
  return (
    <div className="shop-page">
      <div className={`shop-hero ${premium ? 'premium' : ''}`}
        style={{ backgroundImage: `linear-gradient(100deg, rgba(10,22,64,.93) 30%, rgba(27,74,138,.78) 62%, rgba(242,100,48,.55)), url(${ASSETS.bgCity})` }}>
        <div className="shop-hero-text">
          <span className="shop-hero-kicker">{premium ? 'אזור VIP' : tab === 'bag' ? 'ציוד המסע שלך' : 'ברוך הבא לחנות'}</span>
          <h2>{heroTitle}</h2>
          <p>{heroSub}</p>
          <div className="shop-wallet">
            <span className="shop-balance"><CurrencyIcon kind="silver" size={24} /><span><b dir="ltr">{fmt(boot.user.silver)}</b><small>כסף</small></span></span>
            <span className="shop-balance gold"><CurrencyIcon kind="gold" size={24} /><span><b dir="ltr">{fmt(boot.user.gold)}</b><small>זהב</small></span></span>
            <span className="shop-balance candy"><CurrencyIcon kind="candy" size={24} /><span><b dir="ltr">{fmt(boot.user.candies)}</b><small>ממתקי אירוע</small></span></span>
          </div>
        </div>
        <div className="shop-hero-art" aria-hidden>
          <img className="shop-hero-poke" src={artwork(premium ? 52 : 52)} alt=""
            onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
          <span className="shop-hero-ball"><ItemIcon id={premium ? 'master-ball' : 'ultra-ball'} size={54} /></span>
          <span className="shop-hero-bubble">{premium ? 'משהו נוצץ?' : tab === 'bag' ? 'מוכן להרפתקה!' : 'מה נארוז היום?'}</span>
        </div>
      </div>

      <div className="shop-controls">
        {!premium && (
          <div className="shop-tabs" role="tablist">
            {[['buy', 'קנייה'], ['sell', 'מכירה'], ['bag', 'התיק שלי']].map(([id, label]: any) => (
              <button key={id} role="tab" aria-selected={mode === id}
                className={mode === id ? 'active' : ''} onClick={() => setMode(id)}>{label}</button>
            ))}
          </div>
        )}
        <div className="shop-controls-row">
          {mode === 'buy' && (
            <label className="shop-search">
              <Icon name="search" size={19} />
              <input placeholder="חיפוש פריט / מהלך (למשל Surf)…" value={search}
                onChange={e => setSearch(e.target.value)} />
              {search && <button aria-label="נקה חיפוש" onClick={() => setSearch('')}>✕</button>}
            </label>
          )}
          {mode !== 'bag' && (
            <div className="shop-cats">
              {Object.entries(cats).filter(([id]) => id === 'all' || items.some(i => catOf(i) === id && (premium ? i.gold > 0 : true)))
                .map(([id, label]: any) => (
                <button key={id} className={`shop-cat-chip ${cat === id ? 'active' : ''}`}
                  style={{ ['--cat' as any]: SHOP_CAT_COLOR[id] || '#2f7fe0' }}
                  onClick={() => setCat(id)}>
                  <i aria-hidden />{label}
                </button>
              ))}
            </div>
          )}
          {mode === 'bag' && !premium && (
            <p className="shop-controls-note">בחר פריט כדי להשתמש בו, ללמד מהלך או לקפוץ למדור המתאים.</p>
          )}
        </div>
      </div>

      {mode === 'bag' && !premium ? (
        <section className="shop-shelf">
          <div className="shop-grid">
            {bagPageItems.map((i: any) => {
              const color = SHOP_CAT_COLOR[catOf(i)] || '#2f7fe0';
              return (
                <div key={i.itemId} className="shop-card" style={{ ['--cat' as any]: color }}>
                  <div className="shop-card-art">
                    <span className="shop-cat-tag">{cats[catOf(i)] || 'פריט'}</span>
                    <span className="shop-owned-tag">בתיק <b dir="ltr">×{i.qty}</b></span>
                    <span className="shop-sprite-halo" aria-hidden />
                    <span className="shop-sprite"><ItemIcon item={i} size={82} /></span>
                  </div>
                  <div className="shop-card-body">
                    <div className="shop-name-row">
                      <b>{i.he}</b>
                      {i.en && <small className="item-en" dir="ltr">{i.en}</small>}
                    </div>
                    <small className="shop-desc">{i.desc}</small>
                    {usable(i)
                      ? <button className="shop-buy-btn wide" onClick={() => openUse(i)}>{i.kind === 'tm' ? 'למד מהלך' : 'השתמש'}</button>
                      : i.kind === 'ball' ? <button className="shop-buy-btn wide ghosty" onClick={() => go('battle')}>לקרב תפיסה</button>
                      : i.kind === 'stone' ? <button className="shop-buy-btn wide ghosty" onClick={() => go('team')}>לצוות</button>
                      : i.kind === 'seed' || i.kind === 'egg' || i.itemId?.endsWith('-berry') ? <button className="shop-buy-btn wide ghosty" onClick={() => go('farm')}>לחווה</button>
                      : <span className="shop-desc">פריט לאיסוף</span>}
                  </div>
                </div>
              );
            })}
          </div>
          {boot.inventory.length === 0 && <Empty icon="bag" text="התיק ריק. קפוץ לקנייה ומלא אותו." />}
          <Pager page={bagPage} pages={bagPages} total={boot.inventory.length} perPage={PER_PAGE} setPage={setPage} />
        </section>
      ) : (
        <section className="shop-shelf">
          <div className="shop-grid">
            {mode === 'sell' && !premium
              ? sellable.map((i: any) => card({ id: i.itemId, ...i }, true))
              : visiblePage.map((i: any) => card(i))}
          </div>
          {mode === 'sell' && sellable.length === 0 && <Empty icon="cart" text="אין פריטים למכירה בקטגוריה הזו." />}
          {mode !== 'sell' && visible.length === 0 && <Empty icon="store" text="אין פריטים בקטגוריה הזו." />}
          {mode === 'buy' && <Pager page={shopPage} pages={shopPages} total={visible.length} perPage={PER_PAGE} setPage={setPage} />}
        </section>
      )}

      {useItem && (
        <Modal title={`${useItem.he} — על מי להשתמש?`} onClose={() => { setUseItem(null); setTeachState(null); }} wide={useItem.kind === 'tm'}>
          {teachState?.warning && (
            <div className="teach-warning">
              <p>⚠️ {teachState.warning}</p>
              <button className="btn primary" onClick={() => applyItem(teachState.pokemonId, { confirmIncompatible: true })}>למד בכל זאת</button>
              <button className="btn ghost" onClick={() => setTeachState(null)}>ביטול</button>
            </div>
          )}
          {teachState?.moves && (
            <div className="teach-warning">
              <p>לפוקימון יש כבר 4 מהלכים. איזה מהלך להחליף ב־<b dir="ltr">{useItem.move}</b>?</p>
              <div className="chips">
                {teachState.moves.map((m: string) => (
                  <button key={m} className="chip btn-chip" dir="ltr"
                    onClick={() => applyItem(teachState.pokemonId, { replaceMove: m, confirmIncompatible: teachState.confirmIncompatible })}>
                    {m}</button>
                ))}
              </div>
              <button className="btn ghost" onClick={() => setTeachState(null)}>ביטול</button>
            </div>
          )}
          {!teachState && (
            <div className="poke-grid small-grid">
              {(useItem.kind === 'tm' && allPokemon ? allPokemon : boot.team).map((p: any) => (
                <PokeCard key={p.id} p={p} onClick={() => applyItem(p.id)}>
                  {useItem.kind === 'tm' && (
                    <small className="muted block">
                      {p.location === 'pc' ? 'ב־PC · ' : 'בצוות · '}
                      {p.moves?.includes(useItem.move) ? '✅ כבר יודע את המהלך' : `מהלכים: ${(p.moves || []).join(', ')}`}
                    </small>
                  )}
                </PokeCard>
              ))}
            </div>
          )}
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
    catch (e: any) { say(e.message, 'error'); }
  };
  const badges = boot.user.badges;
  return (
    <div>
      <PageHead theme="gyms" title="מכונים — מחוז Kanto" sub="שמונה מנהיגים, שמונה תגים, ליגה אחת" />
      <section className="card badge-case">
        <SectionTitle icon="🏅">תיק התגים ({badges.length}/8)</SectionTitle>
        <div className="badge-row">
          {boot.gyms.map((g: any) => (
            <span key={g.id} className={`badge-slot ${badgeOwned(badges, g.id, g.badgeSlug) ? 'owned' : ''}`} title={g.badge}>
              <BadgeIcon slug={g.badgeSlug} owned={badgeOwned(badges, g.id, g.badgeSlug)} size={42} />
              <small>{g.badge.replace('תג ', '')}</small>
            </span>
          ))}
        </div>
      </section>
      <div className="tiles gym-tiles">
        {boot.gyms.map((g: any, i: number) => {
          const owned = badgeOwned(badges, g.id, g.badgeSlug);
          const locked = i > 0 && !badgeOwned(badges, boot.gyms[i - 1].id, boot.gyms[i - 1].badgeSlug) && !owned;
          return (
            <section key={g.id} className={`card gym-card ${owned ? 'owned' : ''} ${locked ? 'locked' : ''}`}
              style={{ borderTopColor: TYPE_COLOR[g.type] }}>
              <div className="row-between">
                <img className="leader-portrait" src={trainerSprite(g.leader)} alt={g.he} loading="lazy"
                  onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
                <BadgeIcon slug={g.badgeSlug} owned={owned} size={36} />
                <TypeBadges types={[g.type]} /></div>
              <b>מכון {g.he}{locked ? ' 🔒' : ''}</b>
              <small className="muted">{g.badge} · פרס 1,500🪙</small>
              <FighterPreview team={g.team} />
              <button className="btn primary" disabled={locked} onClick={() => start('/api/battle/gym', { gymId: g.id })}>
                {locked ? `נצח קודם את ${boot.gyms[i - 1].he}` : owned ? 'קרב חוזר' : 'הילחם על התג'}</button>
            </section>
          );
        })}
      </div>
      <h3>👑 ליגת הפוקימון — Elite Four והאלוף</h3>
      {badges.length < 8 && <p className="muted">🔒 הליגה נעולה עד לאיסוף כל 8 התגים (יש לך {badges.length}/8).</p>}
      <div className="tiles gym-tiles">
        {boot.league.map((l: any) => (
          <section key={l.id} className={`card gym-card league ${badges.length < 8 ? 'locked' : ''}`} style={{ borderTopColor: TYPE_COLOR[l.type] }}>
            <div className="row-between">
              <img className="leader-portrait" src={trainerSprite({lorelei:'lorelei-gen1',bruno:'bruno',agatha:'agatha-gen1',lance:'lance',champion:'red'}[l.id] || 'red')} alt={l.he} loading="lazy"
                onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
              <TypeBadges types={[l.type]} /></div>
            <b>{l.he}</b>
            <small className="muted">פרס 4,000🪙</small>
            <FighterPreview team={l.team} />
            <button className="btn gold-btn" disabled={badges.length < 8} onClick={() => start('/api/battle/league', { memberId: l.id })}>
              {badges.length < 8 ? `🔒 צריך 8 תגים (${badges.length}/8)` : 'הילחם'}</button>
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
    catch (e: any) { say(e.message, 'error'); }
  };
  return (
    <div><PageHead theme="trainers" title="זירת מאמנים" sub="מאמן נודד חדש מחכה לך בכל שעה" />
      <section className="card wandering-card">
        <SectionTitle icon="🧭">מאמן נודד — מתחלף בעוד {minsLeft} דקות</SectionTitle>
        <div className="row-between wrap">
          <div><b className="big-name">{wandering.he}</b>
            <p className="muted">פרס ניצחון 800🪙 · צוות:</p>
            <FighterPreview team={wandering.team} /></div>
          <button className="btn primary big-btn" onClick={() => start(wandering.id)}>⚔️ הילחם</button>
        </div>
      </section>
      <div className="tiles gym-tiles">{boot.trainers.map((t: any) => (
        <section key={t.id} className="card gym-card">
          <img className="leader-portrait" src={trainerSprite({wandering:'acetrainer',youngster:'youngster',lass:'lass',hiker:'hiker',ace:'acetrainer'}[t.id] || 'youngster')} alt={t.he} loading="lazy"
            onError={(e: any) => { e.currentTarget.style.display = 'none'; }} /><b>{t.he}</b>
          <small className="muted">פרס 800🪙</small>
          <FighterPreview team={t.team} />
          <button className="btn" onClick={() => start(t.id)}>הילחם</button>
        </section>))}
      </div>
    </div>
  );
}

// ---------------- Pokedex / Wiki ----------------
const RARITY_HE: any = {
  common: '🟢 נפוץ', uncommon: '🔵 נדיר', rare: '🟣 נדיר מאוד',
  veryRare: '🟠 כמעט אגדי', legendary: '👑 אגדי', special: '🌟 מיוחד',
};
const OBTAIN_HE: any = {
  wild: '🌿 בטבע', egg: '🥚 מביצה', evolution: '🔗 מהתפתחות', nowild: '🚫 לא בטבע',
};
const REGIONS_LIST: any[] = [[1,'Kanto'],[2,'Johto'],[3,'Hoenn'],[4,'Sinnoh'],[5,'Unova'],[6,'Kalos'],[7,'Alola'],[8,'Galar'],[9,'Paldea']];
const formName = (s: any) => {
  if (!s.form) return speciesName(s);
  const parts = s.name.split('-');
  const kind = s.form === 'primal' ? 'Primal' : 'Mega';
  const base = speciesName({ hebrew: s.hebrew, name: parts[0] });
  const suffix = parts.slice(2).map((w: string) => w.toUpperCase()).join(' ');
  // meowstic-male-mega / tatsugiri-curly-mega keep their middle word
  const mid = parts[1] !== s.form ? ' ' + parts[1][0].toUpperCase() + parts[1].slice(1) : '';
  return `${kind} ${base}${mid}${suffix ? ' ' + suffix : ''}`;
};
// Full guide sections for the species page: where to get it, catch odds,
// matchups, TM compatibility and strongest owners — all server-computed.
function GuideSections({ detail }: any) {
  const gd = detail.guide;
  if (!gd) return null;
  const ob = gd.obtain;
  const typeChip = (t: any, suffix: string) => (
    <span key={t.type} className="type" style={{ background: TYPE_COLOR[t.type] }}>
      {TYPE_HE[t.type] || t.type} {suffix}</span>
  );
  return (
    <>
      <section className="guide-obtain">
        <h4>🧭 איפה משיגים?</h4>
        <p className="guide-sentence">{ob.sentence}</p>
        <div className="guide-chips">
          {ob.methods.map((m: string) => <span key={m} className="guide-chip">{OBTAIN_HE[m] || m}</span>)}
          <span className="guide-chip">✨ שייני {gd.shinyPct}%{gd.shinyOneIn ? ` (1 ל־${fmt(gd.shinyOneIn)})` : ''}</span>
          <span className="guide-chip">🎯 EV בניצחון: {Object.entries(gd.ev.yield)
            .map(([k, v]: any) => `+${v} ${STAT_HE[k]}`).join(' · ') || '—'}{gd.ev.derived ? ' (משוער)' : ''}</span>
          <span className="guide-chip">{gd.myDex.caught
            ? `✓ בפוקידקס שלי · ${gd.myDex.owned} בבעלותי · הכי גבוה Lv.${gd.myDex.bestLevel}${gd.myDex.shinies ? ` · ${gd.myDex.shinies} שייני` : ''}`
            : 'טרם נתפס אצלי'}</span>
          <span className="guide-chip">🌍 בשרת: {fmt(gd.serverCount)} פרטים אצל {fmt(gd.serverOwners)} מאמנים</span>
          {ob.minTrainerLevel > 1 && <span className={`guide-chip ${ob.meetsTrainerLevel ? '' : 'warn'}`}>
            {ob.meetsTrainerLevel ? '✓' : '🔒'} נדרשת דרגת מאמן {ob.minTrainerLevel}+</span>}
        </div>
        {ob.zones.length > 0 && (
          <div className="guide-zones">
            {ob.zones.map((z: any) => (
              <div key={z.id} className="guide-zone">
                <b>📍 {z.he} · {z.region}</b>
                <span dir="ltr">{z.chancePct}%</span>
                <small>1 ל־{fmt(z.oneIn)} קרבות{z.locked ? ` · 🔒 צריך ${z.needBadges} תגים` : ''}</small>
              </div>
            ))}
          </div>
        )}
      </section>

      <h4>🎯 סיכויי לכידה לפי כדור, HP וסטטוס</h4>
      <div className="guide-table-wrap">
        <table className="guide-table">
          <thead><tr><th>כדור</th><th>HP מלא</th><th>חצי HP</th><th>HP נמוך</th><th>HP נמוך + שינה/קיפאון</th></tr></thead>
          <tbody>
            {gd.catchTable.map((b: any) => (
              <tr key={b.id}>
                <td><img src={b.sprite} alt="" className="guide-ball" /> {b.he} <small className="muted">{b.en}</small></td>
                <td dir="ltr">{b.fullHp}%</td><td dir="ltr">{b.halfHp}%</td>
                <td dir="ltr">{b.lowHp}%</td><td dir="ltr">{b.lowHpSleep}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h4>🛡️ חולשות, עמידויות וחסינויות</h4>
      <div className="guide-matchups">
        <div><b>חולשות</b><div className="guide-chips">
          {gd.matchups.weak.length ? gd.matchups.weak.map((t: any) => typeChip(t, `×${t.mult}`)) : <span className="muted">אין</span>}
        </div></div>
        <div><b>עמידויות</b><div className="guide-chips">
          {gd.matchups.resist.length ? gd.matchups.resist.map((t: any) => typeChip(t, `×${t.mult}`)) : <span className="muted">אין</span>}
        </div></div>
        <div><b>חסינויות</b><div className="guide-chips">
          {gd.matchups.immune.length ? gd.matchups.immune.map((t: any) => typeChip(t, '×0')) : <span className="muted">אין</span>}
        </div></div>
      </div>
      <p className="muted">🌱 טבע מומלץ: <b>{gd.recommendedNature.he}</b>
        {gd.recommendedNature.up && <> (+{STAT_HE[gd.recommendedNature.up]} / −{STAT_HE[gd.recommendedNature.down]})</>}
        {' — '}{gd.recommendedNature.reason}.</p>

      {gd.tmMoves.length > 0 && (<>
        <h4>💿 מהלכי TM תואמים בחנות</h4>
        <div className="move-table">
          {gd.tmMoves.map((m: any) => (
            <div key={m.itemId} className="move-row">
              <img src={m.sprite} alt="" className="guide-ball" />
              <b>{moveHe(m.move)}</b>
              <span className="type" style={{ background: TYPE_COLOR[m.type] }}>{TYPE_HE[m.type] || m.type}</span>
              <span className="muted">{m.power ? `עוצמה ${m.power}` : 'סטטוס'}{m.accuracy ? ` · דיוק ${m.accuracy}%` : ''} · PP {m.pp}</span>
              <span className="muted">{m.reusable ? 'HM רב־פעמי' : 'TM חד־פעמי'} · {fmt(m.price)} כסף</span>
            </div>
          ))}
        </div>
      </>)}

      <h4>🏆 המאמנים החזקים ביותר עם הפוקימון הזה</h4>
      {gd.topTrainers.length ? (
        <div className="guide-trainers">
          {gd.topTrainers.map((t: any, i: number) => (
            <div key={t.username} className="guide-trainer">
              <b>{i + 1}. {t.trainerName}</b>
              <span className="muted">דרגת מאמן {t.trainerLevel}</span>
              <span>הכי גבוה Lv.{t.bestLevel}</span>
              <span className="muted">{t.count} בבעלותו{t.shinies ? ` · ${t.shinies} שייני ✨` : ''}</span>
            </div>
          ))}
        </div>
      ) : <p className="muted">עדיין אף מאמן בשרת לא תפס אותו — היה הראשון!</p>}
    </>
  );
}

export function PokedexView({ ctx, wiki }: any) {
  const { say, boot } = ctx;
  const [data, setData] = useState<any>(null);
  const [q, setQ] = useState(''); const [type, setType] = useState(''); const [gen, setGen] = useState('');
  const [caught, setCaught] = useState(''); const [sort, setSort] = useState('id'); const [page, setPage] = useState(1);
  const [zone, setZone] = useState(''); const [rarity, setRarity] = useState(''); const [form, setForm] = useState(''); const [obtain, setObtain] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const [showGlobal, setShowGlobal] = useState(false);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    // Debounce typing; keep the previous grid on screen while loading
    // instead of blanking to "טוען פוקידקס…" on every keystroke/filter.
    let alive = true;
    const t = setTimeout(() => {
      const params = new URLSearchParams({ search: q, type, gen, caught, sort, zone, rarity, form, obtain, page: String(page) });
      setLoading(true);
      api('/api/species?' + params)
        .then((d: any) => { if (alive) setData(d); })
        .catch((e: any) => { if (alive) say(e.message, 'error'); })
        .finally(() => { if (alive) setLoading(false); });
    }, q ? 300 : 0);
    return () => { alive = false; clearTimeout(t); };
  }, [q, type, gen, caught, sort, zone, rarity, form, obtain, page]);
  const open = async (id: number) => { try { setDetail(await api('/api/species/' + id)); } catch (e: any) { say(e.message, 'error'); } };
  const activeFilters = [q, type, gen, zone, rarity, form, obtain, caught].filter(Boolean).length;
  const clearFilters = () => {
    setQ(''); setType(''); setGen(''); setZone(''); setRarity(''); setForm(''); setObtain(''); setCaught(''); setPage(1);
  };
  const chip = (active: boolean, label: any, fn: () => void, style?: any) => (
    <button key={String(label)} className={`filter-chip ${active ? 'active' : ''}`} style={style}
      onClick={() => { fn(); setPage(1); }}>{label}</button>
  );
  if (!data) return <p className="muted">טוען פוקידקס…</p>;
  const g = data.global;
  const caughtCount = boot.caughtCount ?? g.caughtCount;
  const maxType = Math.max(1, ...Object.values(g.typeCounts) as number[]);
  return (
    <div className="dex-page">
      <PageHead theme="pokedex" title={wiki ? 'פוקיפדיה' : 'פוקידקס'}
        sub="כל 1,025 המינים, מגות, פרימלים וסטטיסטיקות"
        action={(
          <div className="dex-head-actions">
            <button className={`dex-filter-btn ${filtersOpen ? 'open' : ''}`}
              onClick={() => setFiltersOpen(!filtersOpen)} title="סינון">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
                strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 5h18l-7 8v5l-4 2v-7L3 5z" />
              </svg>
              מסנן
              {activeFilters > 0 && <span className="count-tag">{activeFilters}</span>}
            </button>
            <button className={`dex-global-btn ${showGlobal ? 'open' : ''}`}
              onClick={() => setShowGlobal(!showGlobal)}>
              🌍 גלובל סטטס {showGlobal ? '▲' : '▼'}</button>
          </div>
        )}>
        <div className="dex-head-stats">
          <span className="page-head-chip">נתפסו <b dir="ltr">{caughtCount}/{g.count}</b></span>
          <span className="page-head-chip">✨ {g.megaCount || 0} מגות</span>
          <span className="page-head-chip">🌋 {g.primalCount || 0} פרימלים</span>
        </div>
        <div className="progress dex-progress" title={`נתפסו ${caughtCount} מתוך ${g.count}`}>
          <i style={{ width: (caughtCount / Math.max(1, g.count) * 100) + '%' }} /></div>
      </PageHead>

      {filtersOpen && (
        <section className="card dex-filters">
          <div className="dex-filter-search">
            <input dir="auto" lang="he" placeholder="🔍 חיפוש פוקימון בכתב — שם או מספר…"
              value={q} onChange={e => { setQ(e.target.value); setPage(1); }} />
            {activeFilters > 0 &&
              <button className="btn small ghost" onClick={clearFilters}>🧹 נקה הכול ({activeFilters})</button>}
          </div>
          <div className="dex-filter-group">
            <b>צורות</b>
            <div className="filter-chips">
              {chip(form === '', 'הכול (רגילים)', () => setForm(''))}
              {chip(form === 'mega', `✨ מגות (${g.megaCount || 0})`, () => setForm('mega'))}
              {chip(form === 'primal', `🌋 פרימלים (${g.primalCount || 0})`, () => setForm('primal'))}
              {chip(form === 'all', 'רגילים + צורות מיוחדות', () => setForm('all'))}
            </div>
          </div>
          <div className="dex-filter-group">
            <b>טיפוס</b>
            <div className="filter-chips">
              {chip(type === '', 'כל הטיפוסים', () => setType(''))}
              {Object.keys(TYPE_HE).map(t => chip(type === t, TYPE_HE[t], () => setType(type === t ? '' : t),
                type === t ? { background: TYPE_COLOR[t], borderColor: TYPE_COLOR[t], color: '#fff' }
                  : { borderColor: TYPE_COLOR[t], color: TYPE_COLOR[t] }))}
            </div>
          </div>
          <div className="dex-filter-group">
            <b>מחוז / דור</b>
            <div className="filter-chips">
              {chip(gen === '', 'כל המחוזות', () => setGen(''))}
              {REGIONS_LIST.map(([n, r]: any) =>
                chip(gen === String(n), `${r} · ${n}`, () => setGen(gen === String(n) ? '' : String(n))))}
            </div>
          </div>
          <div className="dex-filter-group">
            <b>נדירות</b>
            <div className="filter-chips">
              {chip(rarity === '', 'כל הנדירויות', () => setRarity(''))}
              {Object.keys(RARITY_HE).map(r =>
                chip(rarity === r, RARITY_HE[r], () => setRarity(rarity === r ? '' : r)))}
            </div>
          </div>
          <div className="dex-filter-group">
            <b>איך משיגים</b>
            <div className="filter-chips">
              {chip(obtain === '', 'כל הדרכים', () => setObtain(''))}
              {Object.keys(OBTAIN_HE).map(o =>
                chip(obtain === o, OBTAIN_HE[o], () => setObtain(obtain === o ? '' : o)))}
            </div>
          </div>
          <div className="dex-filter-row">
            <label>אזור הימצאות
              <select value={zone} onChange={e => { setZone(e.target.value); setPage(1); }}>
                <option value="">כל האזורים</option>
                {(boot.zones || []).map((z: any) => <option key={z.id} value={z.id}>📍 {z.he}</option>)}
              </select></label>
            <label>מצב תפיסה
              <select value={caught} onChange={e => { setCaught(e.target.value); setPage(1); }}>
                <option value="">הכול</option><option value="yes">✓ נתפסו</option>
                <option value="no">טרם נתפסו</option>
              </select></label>
            <label>מיון
              <select value={sort} onChange={e => { setSort(e.target.value); setPage(1); }}>
                <option value="id">לפי מספר</option><option value="bst">לפי עוצמה</option>
                <option value="speed">לפי מהירות</option>
              </select></label>
          </div>
        </section>
      )}

      {showGlobal && (
        <section className="card">
          <SectionTitle icon="🌍">גלובל סטטס — {g.count} מינים במאגר</SectionTitle>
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
        </section>
      )}

      <p className="muted dex-count">{data.total} תוצאות{activeFilters ? ` · ${activeFilters} מסננים פעילים` : ''}{loading ? ' · מעדכן…' : ''}</p>
      <div className="dex-grid2" style={loading ? { opacity: .55, transition: 'opacity .15s' } : undefined}>
        {data.items.map((s: any) => {
          const c = TYPE_COLOR[(s.types || [])[0]] || '#4da3ff';
          return (
            <button key={s.id} className={`dex-card2 ${s.caught ? 'caught' : 'uncaught'} ${s.form ? 'is-form' : ''}`}
              onClick={() => open(s.id)}>
              <span className="dex-card2-art" style={{ background:
                `radial-gradient(90% 90% at 50% 15%, #ffffffd9, transparent 62%), linear-gradient(160deg, ${c}, ${c}99 58%, #10204a)` }}>
                <span className="dex-num2" dir="ltr">#{String(s.baseId || s.id).padStart(4, '0')}</span>
                {s.form && <span className="dex-form-tag">{s.form === 'primal' ? '🌋 Primal' : '✨ Mega'}</span>}
                {!s.form && s.legendary && <span className="dex-form-tag">👑</span>}
                {s.caught && <span className="dex-caught-tag" title="נתפס">✓</span>}
                <img src={s.artwork || s.sprite} alt={formName(s)} loading="lazy" decoding="async"
                  onError={(e: any) => { e.currentTarget.src = s.sprite; }} />
              </span>
              <span className="dex-card2-body">
                <b className="dex-name2">{formName(s)}</b>
                <TypeBadges types={s.types} />
                <small className="dex-meta2">
                  {RARITY_HE[s.rarity] || ''} · {s.region} · BST {s.bst}
                </small>
                <small className="dex-meta2">
                  {(s.zones || []).length
                    ? '📍 ' + s.zones.map((zid: string) => boot.zones.find((z: any) => z.id === zid)?.he).filter(Boolean).join(' · ')
                    : s.form ? 'צורה מיוחדת — לא מופיעה בפרא' : '📍 לא מופיע בפרא'}
                </small>
              </span>
            </button>
          );
        })}
      </div>
      {data.items.length === 0 && <Empty icon="🔍" text="אין תוצאות לסינון הזה — נסה לנקות מסננים" />}
      <div className="row center pager">
        <button className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>← הקודם</button>
        <span>עמוד {data.page}/{Math.max(1, data.pages)} · {data.total} מינים</span>
        <button className="btn" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>הבא →</button>
      </div>
      {detail && (
        <Modal title={`#${detail.species.baseId || detail.species.id} ${formName(detail.species)}`} onClose={() => setDetail(null)} wide>
          <div className="detail-grid">
            <div className="detail-side">
              <img className="detail-img" src={detail.species.artwork || detail.species.sprite} alt=""
                onError={(e: any) => { e.currentTarget.src = detail.species.sprite; }} />
              <TypeBadges types={detail.species.types} />
              <div className="detail-facts">
                <span>{detail.species.genus || '—'}</span>
                {detail.species.form && <span>{detail.species.form === 'primal' ? '🌋 צורת Primal' : '✨ צורת Mega'} של #{detail.species.baseId}</span>}
                <span>{RARITY_HE[detail.species.rarity] || ''}</span>
                <span>🗺️ מחוז {detail.species.region} · דור {detail.species.generation}</span>
                <span>📍 {(detail.species.zones || []).length
                  ? 'נמצא ב: ' + detail.species.zones.map((zid: string) => boot.zones.find((z: any) => z.id === zid)?.he).filter(Boolean).join(' · ')
                  : 'לא מופיע בפרא (אגדי/מיוחד)'}</span>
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
              <h4>📊 סטטים בסיסיים — BST {detail.species.bst} (ממוצע עולמי {g.avgBst}) · דירוג {detail.rank}/{detail.total} · 💎 = מושלם ברמה 100</h4>
              <div className="iv-bars">
                {Object.keys(STAT_HE).map(k => (
                  <div key={k} className="iv-row"><span>{STAT_HE[k]}</span>
                    <div className="progress"><i style={{ width: Math.min(100, detail.species.base[k] / 2) + '%',
                      background: detail.species.base[k] >= g.avg[k] ? 'linear-gradient(90deg,#2fbf71,#3ddc84)' : 'linear-gradient(90deg,#e6a700,#ffb020)' }} /></div>
                    <b>{detail.species.base[k]}</b>
                    <span className="muted">{detail.species.base[k] >= g.avg[k] ? '▲' : '▼'} ממוצע {g.avg[k]}</span>
                    {detail.guide && <span className="guide-perfect" title="מושלם ברמה 100 (IV 31, עם הטבע המומלץ)">💎 {detail.guide.perfect100.withNature[k]}</span>}</div>
                ))}
              </div>
              <h4>🔗 שרשרת התפתחות ודרישות</h4>
              <div className="chain-row">
                {detail.chain.map((s: any) => (
                  <button key={s.id} className={`chain-item ${s.id === (detail.species.baseId || detail.species.id) ? 'current' : ''}`} onClick={() => open(s.id)}>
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
              <GuideSections detail={detail} />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ---------------- Collection Book ----------------
const KIND_HE: any = {
  type: 'לפי טיפוס', starters: 'התחלתיים', legendary: 'אגדיים',
  region: 'מחוז מלא', final: 'התפתחויות', special: 'מיוחד', shiny: 'שייני',
};
export function CollectionBookView({ ctx }: any) {
  const { say, refresh } = ctx;
  const [data, setData] = useState<any>(null);
  const [gen, setGen] = useState(1);
  const [openId, setOpenId] = useState<string>('');
  const [onlyReady, setOnlyReady] = useState(false);
  const [busy, setBusy] = useState('');
  const load = () => api('/api/collections').then(setData).catch((e: any) => say(e.message, 'error'));
  useEffect(() => { load(); }, []);
  if (!data) return <p className="muted">פותח את ספר האוספים…</p>;
  const cols = data.collections;
  const ready = cols.filter((c: any) => c.complete && !c.claimed);
  const claimedCount = cols.filter((c: any) => c.claimed).length;
  const goldEarned = cols.filter((c: any) => c.claimed).reduce((s: number, c: any) => s + c.reward, 0);
  const gens = [...new Set(cols.map((c: any) => c.gen))].sort((a: any, b: any) => (a === 0 ? 99 : a) - (b === 0 ? 99 : b));
  const visible = cols.filter((c: any) =>
    (onlyReady ? (c.complete && !c.claimed) : c.gen === gen));
  const claim = async (c: any) => {
    setBusy(c.id);
    try {
      const r = await api(`/api/collections/${c.id}/claim`, { body: {} });
      say(`📖 אספת ${r.reward} זהב על "${c.title}"!`);
      await load(); await refresh();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy('');
  };
  const sticker = (m: any) => (
    <span key={m.id} className={`sticker ${m.caught ? 'caught' : 'missing'}`}
      title={m.caught ? speciesName(m) : 'טרם נלכד'}>
      <img src={m.artwork || m.sprite} alt={m.caught ? speciesName(m) : ''} loading="lazy"
        onError={(e: any) => { e.currentTarget.src = m.sprite; }} />
      <small>{m.caught ? speciesName(m) : '???'}</small>
      <em dir="ltr">#{String(m.id).padStart(4, '0')}</em>
    </span>
  );
  return (
    <div className="collection-page">
      <PageHead theme="collections" title="ספר האוספים"
        sub="אלבום המדבקות שלך — לכוד פוקימונים, השלם אוספים וזכה בזהב">
        <div className="dex-head-stats">
          <span className="page-head-chip">📖 הושלמו <b dir="ltr">{claimedCount}/{cols.length}</b></span>
          <span className="page-head-chip">⭐ נאספו <b dir="ltr">{fmt(goldEarned)}</b> זהב</span>
          {ready.length > 0 && <span className="page-head-chip ready-chip">🎁 {ready.length} פרסים מחכים לאיסוף!</span>}
        </div>
      </PageHead>

      <div className="collection-tabs" role="tablist">
        {gens.map((g: any) => {
          const inGen = cols.filter((c: any) => c.gen === g);
          const done = inGen.filter((c: any) => c.claimed).length;
          const hasReady = inGen.some((c: any) => c.complete && !c.claimed);
          return (
            <button key={g} role="tab" className={`collection-tab ${!onlyReady && gen === g ? 'active' : ''}`}
              onClick={() => { setGen(g); setOnlyReady(false); setOpenId(''); }}>
              {g === 0 ? '✨ מיוחדים' : REGIONS_LIST.find(([n]: any) => n === g)?.[1] || `דור ${g}`}
              <small dir="ltr">{done}/{inGen.length}</small>
              {hasReady && <i className="ready-dot" title="יש פרס לאיסוף" />}
            </button>
          );
        })}
        {ready.length > 0 && (
          <button className={`collection-tab ready-tab ${onlyReady ? 'active' : ''}`}
            onClick={() => { setOnlyReady(true); setOpenId(''); }}>
            🎁 מוכנים לאיסוף <small dir="ltr">{ready.length}</small>
          </button>
        )}
      </div>

      <div className="collection-grid">
        {visible.map((c: any) => {
          const color = c.type ? TYPE_COLOR[c.type]
            : c.kind === 'legendary' ? '#e6a700' : c.kind === 'shiny' ? '#ff6eb4'
            : c.kind === 'starters' ? '#2fbf71' : '#4da3ff';
          const pct = Math.round(c.caughtCount / Math.max(1, c.total) * 100);
          const open = openId === c.id;
          return (
            <section key={c.id} className={`collection-card ${c.claimed ? 'claimed' : ''} ${c.complete && !c.claimed ? 'ready' : ''} ${open ? 'open' : ''}`}
              style={{ ['--col' as any]: color }}>
              <button className="collection-card-head" onClick={() => setOpenId(open ? '' : c.id)}
                aria-expanded={open}>
                <span className="collection-spine" aria-hidden />
                <span className="collection-title">
                  <b>{c.title}</b>
                  <small>{c.desc}</small>
                </span>
                <span className="collection-kind">{KIND_HE[c.kind] || c.kind}</span>
              </button>
              <div className="collection-progress">
                <div className="progress"><i style={{ width: pct + '%', background: color }} /></div>
                <span dir="ltr">{c.caughtCount}/{c.total}</span>
                <span className="collection-reward"><CurrencyIcon kind="gold" size={18} /> {c.reward} זהב</span>
              </div>
              {c.claimed
                ? <div className="collection-stamp">הושלם ✓</div>
                : c.complete
                  ? <button className="btn collection-claim" disabled={busy === c.id} onClick={() => claim(c)}>
                      🎁 אסוף פרס — {c.reward} זהב</button>
                  : <button className="btn ghost small collection-toggle" onClick={() => setOpenId(open ? '' : c.id)}>
                      {open ? 'סגור את העמוד ▲' : `פתח את העמוד — חסרים ${c.total - c.caughtCount} ▼`}</button>}
              {open && (
                c.species.length
                  ? <div className="sticker-grid">{c.species.map(sticker)}</div>
                  : <p className="muted collection-shiny-note">
                      ✨ לכדת עד כה {data.shinyCount} פוקימונים נוצצים. המשך לצוד בקרבות שדה!
                    </p>
              )}
            </section>
          );
        })}
      </div>
      {visible.length === 0 && <Empty icon="📖" text="אין אוספים כאן עדיין" />}
    </div>
  );
}


// ---------------- Farm ----------------
const BERRY_IDS = ['oran-berry','sitrus-berry','pecha-berry','cheri-berry','rawst-berry','aspear-berry','leppa-berry','lum-berry'];
export function FarmView({ ctx }: any) {
  const { say, refresh, boot } = ctx;
  const [data, setData] = useState<any>(null);
  const [selected, setSelected] = useState('oran-berry');
  const [, setTick] = useState(0);
  const load = () => api('/api/farm').then(setData).catch((e: any) => say(e.message, 'error'));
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
      say(r.hatched ? `🐣 בקע ${pname(r.hatched)} רמה ${r.hatched.level}!`
        : r.itemId ? `קצרת ${r.berries} × ${boot.items[r.itemId]?.he || r.itemId}!` : msg);
      await load(); await refresh();
    } catch (e: any) { say(e.message, 'error'); }
  };
  const owned = (id: string) => boot.inventory.find((i: any) => i.itemId === id)?.qty || 0;
  const seedIdOf = (id: string) => id === 'oran-berry' ? 'berry-seed' : id.replace('-berry', '-seed');
  const plantable = (id: string) => owned(seedIdOf(id)) + owned(id) + (id === 'oran-berry' ? owned('berry') : 0);
  const eggs = owned('egg');
  const oran = owned('oran-berry') + owned('berry');
  const inc = data.incubator;
  const incReady = inc?.crop && Number(inc.ready_at) <= Date.now();
  const incRemain = inc?.crop ? Math.max(0, Number(inc.ready_at) - Date.now()) : 0;
  return (
    <div><PageHead theme="farm" title="חוות פירות היער" sub="שותלים, משקים, קוצרים — וביצים בוקעות במדגרה" />
      <section className="card farm-picker">
        <SectionTitle icon="🫐">בחר פרי לשתילה</SectionTitle>
        <div className="berry-row">
          {BERRY_IDS.map(id => {
            const item = boot.items[id];
            return (
              <button key={id} className={`berry-choice ${selected === id ? 'selected' : ''}`} onClick={() => setSelected(id)}>
                <ItemIcon item={item} id={id} size={44} />
                <b>{item?.he || id}</b>
                <small dir="ltr">{item?.en || ''}</small>
                <span className="qty-tag">לשתילה <span dir="ltr">×{plantable(id)}</span></span>
              </button>
            );
          })}
        </div>
        <p className="muted">שותלים זרעים או פרי אחד, קוצרים שלושה פירות. זרעים לכל הפירות נמכרים בחנות, בקטגוריית חווה. השקיה מקצרת את זמן הגדילה ב־30%.</p>
      </section>
      <section className="farm-scene" style={{ backgroundImage: `linear-gradient(180deg, rgba(255,255,255,.18), rgba(255,255,255,.45)), url("${ASSETS.bgFarm}")` }}>
        <div className="farm-grid">
          {data.plots.map((p: any) => {
            const cropItem = p.crop ? boot.items[p.crop] : null;
            const ready = p.crop && Number(p.ready_at) <= Date.now();
            const total = Math.max(1, Number(p.ready_at) - Number(p.planted_at));
            const remain = p.crop ? Math.max(0, Number(p.ready_at) - Date.now()) : 0;
            const pct = p.crop ? Math.min(100, (1 - remain / total) * 100) : 0;
            const mm = Math.floor(remain / 60000), ss = Math.floor(remain / 1000) % 60;
            const stage = !p.crop ? 0 : ready ? 3 : pct < 35 ? 1 : pct < 75 ? 2 : 3;
            return (
              <div key={p.plot} className={`plot soil ${ready ? 'ready' : ''}`}>
                <div className="soil-rows" aria-hidden><i /><i /><i /></div>
                {stage === 0 && <span className="plot-empty">ערוגה ריקה</span>}
                {stage === 1 && <span className="sprout" aria-label="נבט">🌱</span>}
                {stage === 2 && <span className="sprout big" aria-label="צמח">🌿</span>}
                {stage === 3 && cropItem && <span className={`crop-fruit ${ready ? 'bounce' : ''}`}><ItemIcon item={cropItem} id={p.crop} size={54} /></span>}
                <small>{!p.crop ? `מוכנה ל${boot.items[selected]?.he || ''}`
                  : ready ? `✨ ${cropItem?.he} מוכן לקציר!`
                  : `${cropItem?.he} גדל… עוד ${mm}:${String(ss).padStart(2, '0')}`}</small>
                {p.crop && !ready && <div className="progress"><i style={{ width: pct + '%' }} /></div>}
                {!p.crop && <button className="btn small primary" disabled={!plantable(selected)}
                  onClick={() => act('/api/farm/plant', { plot: p.plot, crop: selected }, `נשתל ${boot.items[selected]?.he}!`)}>
                  שתול {boot.items[selected]?.he}</button>}
                {p.crop && !ready && <button className="btn small" onClick={() => act('/api/farm/water', { plot: p.plot }, '💧 הושקה! הגדילה התקצרה')}>
                  💧 השקה</button>}
                {ready && <button className="btn small primary" onClick={() => act('/api/farm/harvest', { plot: p.plot }, 'נקצר!')}>קצור</button>}
              </div>
            );
          })}
        </div>
        <div className="incubator">
          <span className="item-icon big-sprite"><ItemIcon item={boot.items.egg} id="egg" size={52} /></span>
          <div>
            <b>מדגרת ביצים</b>
            <small className="muted block">{!inc?.crop ? `ביצים בתיק: ${eggs} · בקיעה אחרי 10 דקות`
              : incReady ? '✨ הביצה מוכנה לבקיעה!'
              : `מתחממת… עוד ${Math.floor(incRemain / 60000)}:${String(Math.floor(incRemain / 1000) % 60).padStart(2, '0')}`}</small>
          </div>
          {!inc?.crop && <button className="btn small" disabled={!eggs} onClick={() => act('/api/farm/plant', { crop: 'egg' }, 'הביצה במדגרה!')}>הנח ביצה</button>}
          {incReady && <button className="btn small primary" onClick={() => act('/api/farm/harvest', { crop: 'egg' }, 'בקע!')}>🐣 בקע</button>}
        </div>
        <div className="row wrap">
          <button className="btn" disabled={oran < 3} onClick={() => act('/api/farm/juice', {}, 'לימונדה מוכנה!')}>
            <ItemIcon item={boot.items.lemonade} id="lemonade" size={26} /> מכבש לימונדה (3 פירות אורן) {oran < 3 ? `· יש ${oran}` : ''}</button>
          <span className="muted">פירות מרפאים ומעלים אושר, וגם נשתלים מחדש</span>
        </div>
      </section>
    </div>
  );
}

// ---------------- Town ----------------
const WHEEL_COLORS = ['#f26430', '#2f7fe0', '#ffb020', '#35b26f', '#8b5cf6', '#ef4d7a',
  '#14b8a6', '#f97316', '#3b82f6', '#84cc16', '#ec4899', '#06b6d4'];
export function TownView({ ctx }: any) {
  const { boot, say, refresh } = ctx;
  const [quests, setQuests] = useState<any[]>([]);
  const [cfg, setCfg] = useState<any>({ dailyBase: 500, dailyStep: 100,
    wheel: ['200 כסף', '5 פוקדורים', '1,000 כסף', 'שיקוי־על', '5 זהב', 'כדור מעולה'] });
  const [spinDeg, setSpinDeg] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const load = () => Promise.all([
    api('/api/town/quests').then(r => setQuests(r.quests)).catch(() => {}),
    api('/api/town/config').then(setCfg).catch(() => {}),
  ]);
  useEffect(() => { load(); }, []);
  const act = async (path: string, msg?: (r: any) => string) => {
    try { const r = await api(path, { body: {} }); await refresh(); await load(); say(msg ? msg(r) : 'בוצע!'); return r; }
    catch (e: any) { say(e.message, 'error'); }
  };
  const prizes: string[] = cfg.wheel?.length ? cfg.wheel : ['פרס'];
  const seg = 360 / prizes.length;
  const spin = async () => {
    if (spinning) return;
    setSpinning(true);
    try {
      const r = await api('/api/town/wheel', { body: {} });
      const idx = r.prizeIndex ?? 0;
      setSpinDeg(prev => prev + 1800 + ((360 - (idx * seg + seg / 2)) - (prev % 360) + 360) % 360);
      setTimeout(async () => { await refresh(); load(); say(`🎉 זכית: ${r.prize}`, 'success', { key: 'wheel' }); setSpinning(false); }, 3400);
    } catch (e: any) { say(e.message, 'error'); setSpinning(false); }
  };
  const streak = boot.user.dailyStreak || 0;
  const nextDay = boot.dailyAvailable ? (streak % 7) + 1 : Math.max(1, streak % 7 || 7);
  const wheelBg = `conic-gradient(${prizes.map((_, i) =>
    `${WHEEL_COLORS[i % WHEEL_COLORS.length]} ${i * seg}deg ${(i + 1) * seg}deg`).join(', ')})`;
  return (
    <div>
      <section className="card town-hero">
        <div className="town-hero-text">
          <h2>העירייה</h2>
          <p>פרסים יומיים, גלגל מזל ומשימות — חזור כל יום כדי להגדיל את הרצף!</p>
          <div className="town-hero-chips">
            <span>🔥 רצף {streak} ימים</span>
            <span>🪙 {fmt(boot.user.silver)} כסף</span>
            <span>⭐ {fmt(boot.user.gold)} זהב</span>
          </div>
        </div>
        <div className="town-hero-pokes">
          <img src={artwork(52)} alt="Meowth" onError={(e: any) => e.currentTarget.remove()} />
          <img className="big" src={artwork(113)} alt="Chansey" onError={(e: any) => e.currentTarget.remove()} />
          <img src={artwork(39)} alt="Jigglypuff" onError={(e: any) => e.currentTarget.remove()} />
        </div>
      </section>
      <div className="town-grid">
        <section className="card town-card daily-card">
          <div className="town-card-head"><span className="tile-icon big">🎁</span>
            <div><b>פרס יומי</b><small>שבוע של פרסים — כל יום שווה יותר</small></div></div>
          <div className="daily-week">
            {[1,2,3,4,5,6,7].map(d => {
              const state = d < nextDay || (!boot.dailyAvailable && d <= nextDay) ? 'done'
                : d === nextDay && boot.dailyAvailable ? 'next' : '';
              return (
                <div key={d} className={`daily-day ${state}`}>
                  <small>יום {d}</small>
                  <span className="daily-coin">{state === 'done' ? '✓' : d === 7 ? '👑' : '🪙'}</span>
                  <b dir="ltr">{fmt(Number(cfg.dailyBase) + d * Number(cfg.dailyStep))}</b>
                </div>
              );
            })}
          </div>
          <p className="muted center">רצף נוכחי: {streak} ימים · מחר הפרס גדל ב־{fmt(Number(cfg.dailyStep))} כסף</p>
          <button className="btn primary big-btn town-cta" disabled={!boot.dailyAvailable}
            onClick={() => act('/api/town/daily', r => `🎁 +${fmt(r.reward)} כסף! רצף ${r.streak} ימים`)}>
            {boot.dailyAvailable ? '🎁 אסוף את הפרס של היום' : '✓ נאסף היום — נתראה מחר'}</button>
        </section>
        <section className="card town-card wheel-card">
          <div className="town-card-head"><span className="tile-icon big">🎡</span>
            <div><b>גלגל המזל</b><small>סיבוב אחד חינם בכל יום</small></div></div>
          <div className="wheel-wrap">
            <div className="wheel-pointer">▼</div>
            <div className={`wheel ${spinning ? 'spinning' : ''}`}
              style={{ background: wheelBg, transform: `rotate(${spinDeg}deg)` }}>
              {prizes.map((p, i) => (
                <span key={i} className="wheel-seg"
                  style={{ transform: `rotate(${i * seg + seg / 2}deg) translateY(-110px) rotate(90deg)` }}>
                  {p}</span>
              ))}
            </div>
            <div className="wheel-hub"><span /></div>
          </div>
          <button className="btn primary big-btn town-cta" disabled={!boot.wheelAvailable || spinning} onClick={spin}>
            {spinning ? '🎡 מסתובב…' : boot.wheelAvailable ? '🎡 סובב את הגלגל!' : '✓ סובבת היום — חזור מחר'}</button>
        </section>
      </div>
      <section className="card">
        <SectionTitle icon="📋">משימות יומיות</SectionTitle>
        <div className="quest-grid">
          {quests.map(q => {
            const done = q.progress >= q.goal;
            return (
              <div key={q.id} className={`quest-card ${q.claimed ? 'claimed' : done ? 'ready' : ''}`}>
                <span className="quest-icon">{q.claimed ? '✅' : done ? '🎁' : '🎯'}</span>
                <div className="quest-meta">
                  <b>{q.he}</b>
                  <div className="progress"><i style={{ width: Math.min(100, q.progress / q.goal * 100) + '%' }} /></div>
                  <small dir="ltr">{q.progress} / {q.goal}</small>
                  <small className="quest-reward">פרס: <b dir="ltr">🪙 {fmt(q.reward)}</b></small>
                </div>
                <button className="btn small primary" disabled={q.claimed || !done}
                  onClick={() => act(`/api/town/quests/${q.id}/claim`, r => `🎁 +${fmt(r.reward)} כסף!`)}>
                  {q.claimed ? 'נאסף ✓' : done ? 'אסוף!' : 'בתהליך'}</button>
              </div>
            );
          })}
        </div>
        {quests.length === 0 && <p className="muted">טוען משימות…</p>}
      </section>
    </div>
  );
}

// ---------------- News / Winter / MoveMaster / PowerCalc / Workshop ----------------
export function NewsView({ ctx, initialPostId, onInitialConsumed }: any) {
  const { boot, say, openProfile } = ctx;
  const isAdmin = !!boot?.user?.isAdmin;
  const [news, setNews] = useState<any[] | null>(null);
  const [newsError, setNewsError] = useState('');
  const [openPost, setOpenPost] = useState<any>(null);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState('');
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  // Never swallow a load failure as "אין חדשות עדיין" — that hid a real
  // server error while admin showed 4 existing posts.
  const load = () => api('/api/news')
    .then(r => { setNews(r.news); setNewsError(''); return r.news; })
    .catch((e: any) => { setNews([]); setNewsError(e.message || 'שגיאה בטעינת החדשות'); return []; });
  useEffect(() => { load(); }, []);
  // Opening a post must never depend on the detail request succeeding:
  // the card already carries title/body, so show it immediately and load
  // comments on top. Response shapes are normalized ({post,comments} or
  // {news,comments}) so a shape drift cannot blank the screen.
  const open = async (postOrId: any) => {
    const known = typeof postOrId === 'object' && postOrId ? postOrId : null;
    const id = known ? known.id : postOrId;
    if (id == null) return;
    if (known) setOpenPost({ post: known, comments: [] });
    setCommentsLoading(true); setCommentsError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    try {
      const r = await api('/api/news/' + id);
      const post = r.post || r.news || known || r;
      const comments = r.comments || post?.comments || [];
      setOpenPost({ post: { ...known, ...post }, comments });
    } catch (e: any) {
      if (known) setCommentsError(e.message || 'שגיאה בטעינת התגובות');
      else { setOpenPost(null); say(e.message, 'error'); }
    }
    setCommentsLoading(false);
  };
  useEffect(() => {
    if (initialPostId != null) { open(initialPostId); onInitialConsumed?.(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPostId]);
  const refreshPost = () => openPost && open(openPost.post);
  const sendReply = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api(`/api/news/${openPost.post.id}/comments`, { body: { body: reply } });
      setReply(''); say('💬 התגובה פורסמה', 'success', { key: 'news-comment' });
      await refreshPost(); load();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy(false);
  };
  const deleteComment = async (c: any) => {
    if (!await confirmDialog('למחוק את התגובה?', { confirmText: 'מחק' })) return;
    try {
      await api(`/api/news/comments/${c.id}`, { method: 'DELETE' });
      say('התגובה נמחקה'); await refreshPost(); load();
    } catch (e: any) { say(e.message, 'error'); }
  };
  if (openPost) {
    const n = openPost.post;
    const comments = openPost.comments || [];
    return (
      <div>
        <section className="card news-full">
          <button className="link-btn" onClick={() => { setOpenPost(null); load(); }}>← חזרה לחדשות</button>
          <div className="news-post-head">
            <span className="news-tag">📰 עדכון{n.pinned ? ' · 📌 מוצמד' : ''}</span>
            <time>{fmtDate(n.created_at)}</time>
          </div>
          <h2 className="news-full-title">{n.title}</h2>
          <RichBody html={n.body} className="news-full-body" />
          <div className="news-comments-head">
            <h3>💬 תגובות ({comments.length})</h3>
          </div>
          {commentsLoading && <p className="muted news-no-comments">טוען תגובות…</p>}
          {commentsError && (
            <p className="muted news-no-comments">לא הצלחנו לטעון תגובות: {commentsError}{' '}
              <button className="btn small" onClick={refreshPost}>נסה שוב</button></p>)}
          {!commentsLoading && !commentsError && comments.length === 0 &&
            <p className="muted news-no-comments">עדיין אין תגובות — היה הראשון להגיב!</p>}
          {comments.map((c: any) => (
            <div key={c.id} className="post news-comment">
              <button className="profile-link" title="לפרופיל" onClick={() => c.account && openProfile(c.account)}>
                <ProfileAvatar boot={boot} user={c} size={38} /></button>
              <div style={{ flex: 1, minWidth: 0 }}>
                <button className="profile-link" onClick={() => c.account && openProfile(c.account)}><b>{c.username}</b></button>
                {c.isAdmin && <span className="role-tag admin">אדמין</span>}
                {' '}<small className="muted">{timeAgo(c.created_at)}</small>
                <RichBody html={c.body} />
                {(c.mine || isAdmin) && (
                  <div className="row wrap forum-admin-bar">
                    <button className="btn small danger" onClick={() => deleteComment(c)}>🗑️ מחק תגובה</button>
                  </div>)}
              </div>
            </div>
          ))}
          {n.locked && !isAdmin
            ? <div className="locked-note">🔒 הפוסט נעול לתגובות על ידי המנהל.</div>
            : <>
              {n.locked && <div className="locked-note">🔒 הפוסט נעול — כאדמין אתה עדיין יכול להגיב.</div>}
              <RichEditor value={reply} placeholder="כתוב תגובה מעוצבת…"
                minHeight={90} onChange={setReply} />
              <button className="btn primary" style={{ marginTop: 8 }}
                disabled={busy || (!richTextOf(reply) && !/<img/i.test(reply))} onClick={sendReply}>
                {busy ? 'שולח…' : 'שלח תגובה'}</button>
            </>}
        </section>
      </div>
    );
  }
  return (
    <div>
      <section className="card news-hero">
        <div><PageHead theme="news" title="חדשות העולם" sub="עדכונים, אירועים והכרזות מההנהלה" />
          <p>עדכונים, אירועים וטיפים מצוות המשחק — לחץ על פוסט כדי לקרוא ולהגיב.</p></div>
        <span className="news-hero-icon">🗞️</span>
      </section>
      <div className="news-grid">
        {(news || []).map((n, i) => (
          <article key={n.id} className={`card news-post news-post-clickable ${i === 0 ? 'latest' : ''}`}
            role="button" tabIndex={0} aria-label={`פתח פוסט: ${n.title}`}
            onClick={() => open(n)}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(n); } }}>
            <div className="news-post-head">
              <span className="news-tag">{i === 0 ? '🆕 הכי חדש' : '📰 עדכון'}{n.pinned ? ' · 📌' : ''}</span>
              <time>{fmtDate(n.created_at)}</time>
            </div>
            <h3>{n.title}</h3>
            <p className="news-excerpt">{n.preview || richTextOf(n.body).slice(0, 220)}</p>
            <div className="news-post-foot">
              <span className="news-comments-count">💬 {n.comments || 0} תגובות</span>
              <button type="button" className="news-open-link news-open-btn"
                onClick={e => { e.stopPropagation(); open(n); }}>פתח פוסט ←</button>
            </div>
          </article>
        ))}
      </div>
      {news === null && <Empty icon="news" text="טוען חדשות…" />}
      {newsError && <Empty icon="alert" text={`לא הצלחנו לטעון את החדשות: ${newsError}`}>
        <button className="btn primary" onClick={load}>נסה שוב</button></Empty>}
      {news !== null && !newsError && news.length === 0 && <Empty icon="news" text="אין חדשות עדיין" />}
    </div>
  );
}
export function WinterView({ ctx }: any) {
  const { boot, say, refresh, go } = ctx;
  const stalls = [
    { sprite: artwork(225), label: 'קופסת Delibird', sub: 'דליברד מחלק ממתקי אירוע כל יום', view: 'winter' },
    { sprite: artwork(143), label: 'הדוכן של סנורלקס', sub: 'האכילו אותו בפירות יער מהחווה', view: 'farm' },
    { sprite: artwork(471), label: 'גלייסיאון על הקרח', sub: 'פוקימוני קרח במים ובאזור הפרימיום', view: 'battle' },
    { sprite: artwork(361), label: 'סנורנט ואיש השלג', sub: 'תפיסות חורף נדירות באזורים', view: 'battle' },
    { item: 'winter-cookie', label: 'עוגיות חורף', sub: 'מעדן שמעלה אושר +30 מהתיק', view: 'bag' },
    { item: 'lum-berry', label: 'פרי לאם חורפי', sub: 'גדל לאט בחווה, מרפא כל סטטוס', view: 'farm' },
  ];
  return (
    <div><PageHead theme="winter" title="אירוע חורף 2026" sub="מתנת שלג יומית, עוגיות ג׳ינג׳ר ופוקימוני קרח" />
      <section className="card winter-banner">
        <img className="winter-hero-sprite" src={artwork(225)} alt="Delibird" />
        <div>
          <h3>השלג יורד על העולם!</h3>
          <p>אספו מתנת שלג יומית, צברו ממתקי אירוע 🍬 (יש לך {boot.user.candies}) ופנקו את הצוות בעוגיות חורף.</p>
          <button className="btn primary big-btn" disabled={!boot.winterAvailable} onClick={async () => {
            try { const r = await api('/api/winter/claim', { body: {} }); await refresh(); say(`🎁 +${r.candies} ממתקים ו־${r.cookies} עוגיות חורף!`, 'success', { key: 'winter' }); }
            catch (e: any) { say(e.message, 'error'); }
          }}>{boot.winterAvailable ? '🎁 אסוף מתנת שלג' : '✓ נאסף היום, חזור מחר'}</button>
        </div>
      </section>
      <div className="tiles gym-tiles">
        {stalls.map((s: any) => (
          <section key={s.label} className="card gym-card winter-stall">
            {s.sprite
              ? <img className="winter-stall-sprite" src={s.sprite} alt={s.label} loading="lazy" />
              : <span className="item-icon big-sprite"><ItemIcon item={boot.items[s.item]} id={s.item} size={56} /></span>}
            <b>{s.label}</b>
            <small className="muted">{s.sub}</small>
            <button className="btn" onClick={() => go(s.view)}>לשם ←</button>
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
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('level');
  const [confirmMove, setConfirmMove] = useState<any>(null);
  const [replaceMove, setReplaceMove] = useState('');
  const [busy, setBusy] = useState(false);
  const [justLearned, setJustLearned] = useState('');
  const selected = boot.team.find((p: any) => p.id === pokemonId) || boot.team[0];
  const PRICE = 1000;
  // Banner, library and current slots must agree: detail is tagged with
  // the species it belongs to, refreshed after learning, and bootstrap
  // (money + known moves) is refreshed on entry and after teaching.
  const loadDetail = async (spId: number) => {
    try { const d = await api('/api/species/' + spId); setDetail({ ...d, forSpecies: spId }); return d; }
    catch { setDetail(null); return null; }
  };
  useEffect(() => { refresh(); }, []);
  useEffect(() => {
    setDetail(null); setJustLearned('');
    const sp = boot.team.find((p: any) => p.id === pokemonId) || boot.team[0];
    if (sp) loadDetail(sp.speciesId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pokemonId]);
  if (!selected) return <Empty icon="cap" text="אין פוקימונים בשישייה עדיין" />;
  const detailReady = detail && detail.forSpecies === selected.speciesId;
  const allMoves: any[] = detailReady ? (detail.moves || []) : [];
  const displayMoves: string[] = justLearned && !selected.moves.includes(justLearned)
    ? (selected.moves.length >= 4
        ? selected.moves.map((m: string) => m === replaceMove ? justLearned : m)
        : [...selected.moves, justLearned])
    : selected.moves;
  const moveInfo = (name: string) => allMoves.find(m => m.move === name) || { move: name };
  const mainType = (selected.types || [])[0] || 'normal';
  const accent = TYPE_COLOR[mainType] || '#4da3ff';
  const visible = allMoves
    .filter(m => {
      const known = displayMoves.includes(m.move);
      if (search && !moveHe(m.move).toLowerCase().includes(search.toLowerCase()) && !m.move.includes(search.toLowerCase())) return false;
      if (filter === 'damage' && !m.power) return false;
      if (filter === 'status' && m.power) return false;
      if (filter === 'stab' && !selected.types.includes(m.type)) return false;
      if (filter === 'ready' && (known || m.level > selected.level)) return false;
      if (filter === 'new' && known) return false;
      return true;
    })
    .sort((a, b) => sort === 'power' ? (b.power || 0) - (a.power || 0)
      : sort === 'name' ? moveHe(a.move).localeCompare(moveHe(b.move))
      : a.level - b.level || (b.power || 0) - (a.power || 0));
  const teach = async () => {
    if (!confirmMove || busy) return;
    setBusy(true);
    try {
      await api('/api/move-master/teach', { body: {
        pokemonId: selected.id, move: confirmMove.move,
        replaceMove: selected.moves.length >= 4 ? replaceMove : undefined,
      } });
      setJustLearned(confirmMove.move);
      setConfirmMove(null);
      await Promise.all([refresh(), loadDetail(selected.speciesId)]);
      say(`${pname(selected)} למד את ${moveHe(confirmMove.move)}!`,
        'success', { key: 'move-learned' });
    } catch (e: any) { say(e.message, 'error'); }
    setBusy(false);
  };
  const classHe = (m: any) => !m.power ? 'סטטוס' : m.cls === 'special' ? 'מיוחד' : 'פיזי';
  const moveCard = (m: any) => {
    const known = displayMoves.includes(m.move);
    const c = TYPE_COLOR[m.type] || '#888';
    const stab = selected.types.includes(m.type);
    const locked = m.level > selected.level;
    return (
      <article key={m.move} className={`mm-move ${known ? 'known' : ''} ${justLearned === m.move ? 'just-learned' : ''}`}
        style={{ ['--move' as any]: c }}>
        <div className="mm-move-head">
          <span className="mm-move-type"><Icon name={m.type === 'fire' ? 'flame' : m.type === 'electric' ? 'bolt' : m.type === 'water' ? 'wave' : m.type === 'grass' ? 'grass' : m.type === 'ice' ? 'snow' : m.type === 'ghost' || m.type === 'dark' ? 'moon' : 'sparkle'} size={17} /></span>
          <div>
            <b>{moveHe(m.move)}</b>
            <small>{TYPE_HE[m.type] || m.type || ''} · {classHe(m)}{stab ? ' · STAB' : ''}</small>
          </div>
          <span className="mm-level">Lv.{m.level}</span>
        </div>
        <div className="mm-stats">
          <span><small>עוצמה</small><b>{m.power || '—'}</b>
            <i><em style={{ width: Math.min(100, (m.power || 0) / 1.5) + '%' }} /></i></span>
          <span><small>דיוק</small><b>{m.accuracy ? m.accuracy + '%' : '—'}</b>
            <i><em style={{ width: (m.accuracy || 0) + '%' }} /></i></span>
          <span><small>PP</small><b>{m.pp || '—'}</b>
            <i><em style={{ width: Math.min(100, (m.pp || 0) * 2.5) + '%' }} /></i></span>
        </div>
        {known
          ? <span className="mm-known-tag"><Icon name="check" size={15} /> כבר ידוע</span>
          : <button className="btn mm-teach" disabled={boot.user.silver < PRICE}
              onClick={() => { setConfirmMove(m); setReplaceMove(selected.moves[0] || ''); }}>
              {locked ? 'למד מוקדם' : 'למד מהלך'}
              <span className="mm-price"><CurrencyIcon kind="silver" size={16} /> {fmt(PRICE)}</span>
            </button>}
      </article>
    );
  };
  return (
    <div className="mm-wrap">
      <section className="mm-hero" style={{ background: `linear-gradient(110deg, #10204a 15%, ${accent}cc 75%, ${accent})` }}>
        <div className="mm-hero-text">
          <span className="field-kicker"><Icon name="cap" size={16} /> אקדמיית המהלכים</span>
          <h2>מאסטר המהלכים</h2>
          <p>בחר פוקימון מהשישייה, עיין בכל המהלכים שהוא יכול ללמוד מה־learnset האמיתי שלו, ולמד אותו מהלך חדש תמורת {fmt(PRICE)} כסף.</p>
          <div className="field-hero-chips">
            <span><CurrencyIcon kind="silver" size={16} /> יש לך {fmt(boot.user.silver)} כסף</span>
            <span><Icon name="bolt" size={15} /> {detailReady ? allMoves.length : '…'} מהלכים זמינים ל{pname(selected)}</span>
            <span><Icon name="check" size={15} /> יודע {displayMoves.length}/4</span>
          </div>
        </div>
        <img className="mm-hero-mon" src={selected.artwork || artwork(selected.speciesId)} alt=""
          onError={(e: any) => { e.currentTarget.src = selected.sprite; }} />
        <img className="mm-hero-trainer" src={trainerSprite('sabrina')} alt="" loading="lazy"
          onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
      </section>

      <section className="card mm-team-card">
        <SectionTitle icon="team">בחר פוקימון מהשישייה</SectionTitle>
        <div className="mm-team-row">
          {boot.team.map((p: any) => (
            <button key={p.id} className={`mm-team-pick ${selected.id === p.id ? 'active' : ''}`}
              style={{ ['--move' as any]: TYPE_COLOR[(p.types || [])[0]] || '#4da3ff' }}
              onClick={() => setPokemonId(p.id)}>
              <span className="mm-pick-art"><img src={p.artwork || p.sprite} alt="" loading="lazy"
                onError={(e: any) => { e.currentTarget.src = p.sprite; }} /></span>
              <b>{pname(p)}</b>
              <small>Lv.{p.level} · {p.moves.length}/4 מהלכים</small>
              <TypeBadges types={p.types} />
              {selected.id === p.id && <span className="mm-pick-check"><Icon name="check" size={13} /></span>}
            </button>
          ))}
        </div>
      </section>

      <section className="card mm-current-card">
        <SectionTitle icon="bolt">המהלכים הנוכחיים של {pname(selected)}</SectionTitle>
        <div className="mm-current-grid">
          {[0, 1, 2, 3].map(i => {
            const name = displayMoves[i];
            if (!name) return (
              <div key={i} className="mm-slot empty"><Pokeball size={34} /><b>משבצת פנויה</b><small>למד מהלך חדש למטה</small></div>
            );
            const m = moveInfo(name);
            const c = TYPE_COLOR[m.type] || '#888';
            return (
              <div key={name} className={`mm-slot ${justLearned === name ? 'just-learned' : ''}`} style={{ ['--move' as any]: c }}>
                <span className="mm-slot-num">{i + 1}</span>
                <b>{moveHe(name)}</b>
                <small>{m.type ? `${TYPE_HE[m.type] || m.type} · ${classHe(m)}` : 'מהלך מיוחד'}</small>
                <span className="mm-slot-stats">
                  {m.power ? <span>עוצמה {m.power}</span> : <span>סטטוס</span>}
                  {m.accuracy ? <span>דיוק {m.accuracy}%</span> : null}
                  {m.pp ? <span>PP {m.pp}</span> : null}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="card mm-library">
        <div className="mm-toolbar">
          <div className="mm-search">
            <Icon name="search" size={18} />
            <input placeholder="חיפוש מהלך… (למשל Ember)" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <div className="chips">
            {[['all','הכול'],['ready','מוכן ללימוד'],['damage','התקפה'],['status','סטטוס'],['stab','STAB'],['new','טרם נלמד']].map(([id, label]: any) => (
              <button key={id} className={`chip btn-chip ${filter === id ? 'active' : ''}`} onClick={() => setFilter(id)}>{label}</button>
            ))}
          </div>
          <select value={sort} onChange={e => setSort(e.target.value)} aria-label="מיון מהלכים">
            <option value="level">מיון: רמת לימוד</option>
            <option value="power">מיון: עוצמה</option>
            <option value="name">מיון: שם</option>
          </select>
        </div>
        {!detailReady && <p className="muted center">טוען את ספריית המהלכים…</p>}
        {detailReady && visible.length === 0 && <Empty icon="search" text="אין מהלכים שמתאימים לחיפוש או לסינון הזה" />}
        <div className="mm-grid">{visible.map(moveCard)}</div>
        {boot.user.silver < PRICE && <p className="warn center">אין מספיק כסף ללימוד — צא לקרבות שדה וצבור {fmt(PRICE)} כסף.</p>}
      </section>

      {confirmMove && (
        <Modal title={`ללמד את ${pname(selected)} את ${moveHe(confirmMove.move)}?`} onClose={() => setConfirmMove(null)}>
          <div className="mm-confirm">
            <div className="mm-confirm-head" style={{ ['--move' as any]: TYPE_COLOR[confirmMove.type] || '#888' }}>
              <img src={selected.sprite} alt="" />
              <div>
                <b>{moveHe(confirmMove.move)}</b>
                <small>{TYPE_HE[confirmMove.type] || confirmMove.type} · {classHe(confirmMove)}
                  {confirmMove.power ? ` · עוצמה ${confirmMove.power}` : ''}
                  {confirmMove.accuracy ? ` · דיוק ${confirmMove.accuracy}%` : ''}
                  {confirmMove.pp ? ` · PP ${confirmMove.pp}` : ''} · נלמד ברמה {confirmMove.level}</small>
              </div>
              <span className="mm-price big"><CurrencyIcon kind="silver" size={19} /> {fmt(PRICE)}</span>
            </div>
            {selected.moves.length >= 4 ? (
              <>
                <p>{pname(selected)} כבר יודע 4 מהלכים. בחר איזה מהלך לשכוח כדי לפנות מקום:</p>
                <div className="mm-replace-grid">
                  {selected.moves.map((name: string) => {
                    const m = moveInfo(name);
                    return (
                      <button key={name} className={`mm-replace ${replaceMove === name ? 'active' : ''}`}
                        style={{ ['--move' as any]: TYPE_COLOR[m.type] || '#888' }}
                        onClick={() => setReplaceMove(name)}>
                        <b>{moveHe(name)}</b>
                        <small>{m.type ? TYPE_HE[m.type] || m.type : ''}{m.power ? ` · עוצמה ${m.power}` : ' · סטטוס'}</small>
                        {replaceMove === name && <span className="mm-replace-tag">יישכח</span>}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : <p>יש משבצת פנויה — המהלך יתווסף בלי לשכוח כלום.</p>}
            <div className="row wrap center">
              <button className="btn primary big-btn" disabled={busy || (selected.moves.length >= 4 && !replaceMove)} onClick={teach}>
                {busy ? 'מלמד…' : <>אישור לימוד · {fmt(PRICE)} כסף</>}
              </button>
              <button className="btn ghost" onClick={() => setConfirmMove(null)}>ביטול</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
export function PowerCalcView({ ctx }: any) {
  const [id, setId] = useState<any>(25);
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState(50);
  const [iv, setIv] = useState(31);
  const [detail, setDetail] = useState<any>(null);
  useEffect(() => {
    const key = query.trim() ? query.trim().toLowerCase().replace(/\s+/g, '-') : Math.max(1, Math.min(1025, Number(id) || 1));
    const t = setTimeout(() => api('/api/species/' + key).then(setDetail).catch(() => setDetail(null)), 300);
    return () => clearTimeout(t);
  }, [id, query]);
  const sp = detail?.species;
  const calc = (k: string, ivv: number) => {
    if (!sp) return 0;
    return k === 'hp' ? Math.floor(((2 * sp.base.hp + ivv) * level) / 100) + level + 10
      : Math.floor(((2 * sp.base[k] + ivv) * level) / 100) + 5;
  };
  return (
    <div><PageHead theme="powercalc" title="מחשבון עוצמה" sub="סטטים לפי מין, רמה ו-IV" />
      <section className="card">
        <div className="calc-controls">
          <label>חיפוש מין (שם באנגלית, למשל Pikachu)
            <input placeholder="Pikachu / Charizard / Eevee…" value={query} onChange={e => setQuery(e.target.value)} /></label>
          <label>או מספר מין (1–1025)
            <input type="number" min={1} max={1025} value={id} onChange={e => { setId(Number(e.target.value)); setQuery(''); }} /></label>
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
    { id: 'lemonade', cost: { 'oran-berry': 3 }, silver: 0 },
  ];
  const owned = (id: string) => boot.inventory.find((i: any) => i.itemId === id)?.qty || 0;
  const seedIdOf = (id: string) => id === 'oran-berry' ? 'berry-seed' : id.replace('-berry', '-seed');
  const plantable = (id: string) => owned(seedIdOf(id)) + owned(id) + (id === 'oran-berry' ? owned('berry') : 0);
  return (
    <div><PageHead theme="workshop" title="הסדנה" sub="הפוך פריטים בסיסיים לחזקים יותר">
        <span className="page-head-chip"><CurrencyIcon kind="silver" size={18} /> יש לך {fmt(boot.user.silver)} כסף</span>
      </PageHead>
      <div className="tiles gym-tiles">
        {recipes.map(r => {
          const item = boot.items[r.id];
          const can = boot.user.silver >= r.silver && Object.entries(r.cost).every(([id, q]: any) => owned(id) >= q);
          return (
            <section key={r.id} className="card gym-card">
              <span className="item-icon big-sprite"><ItemIcon item={item} id={r.id} size={52} /></span>
              <b>{item?.he}</b>{item?.en && <small className="item-en" dir="ltr">{item.en}</small>}
              <small className="muted">{item?.desc}</small>
              <div className="recipe-cost">
                {Object.entries(r.cost).map(([id, q]: any) => (
                  <span key={id} className={owned(id) >= q ? 'ok' : 'missing'}>
                    <ItemIcon item={boot.items[id]} id={id} size={24} /> {boot.items[id]?.he} <span dir="ltr">×{q}</span> (יש {owned(id)})</span>
                ))}
                {r.silver > 0 && <span className={boot.user.silver >= r.silver ? 'ok' : 'missing'}>🪙 {r.silver}</span>}
              </div>
              <button className="btn primary" disabled={!can} onClick={async () => {
                try { await api('/api/workshop/craft', { body: { itemId: r.id } }); await refresh(); say(`🔨 ייצרת ${item?.he}!`); }
                catch (e: any) { say(e.message, 'error'); }
              }}>{can ? 'ייצר' : 'חסרים חומרים'}</button>
            </section>
          );
        })}
      </div>
    </div>
  );
}
