// Shop/bag, gyms/league, trainers, pokedex, farm, town, news, winter,
// move master, power calc, workshop screens.
import React, { useEffect, useRef, useState } from 'react';
import {
  api, TYPE_HE, TYPE_COLOR, STAT_HE, pname, speciesName, sprite, artwork, moveHe, fmt, evoText, TypeBadges, HpBar, PokeCard, SectionTitle, Empty, Modal, ItemIcon, fmtDate, BadgeIcon, trainerSprite, RichBody, RichEditor, richTextOf, ProfileAvatar, timeAgo, Icon, CurrencyIcon, Pokeball, itemSprite, PageHead, PageHero, HeroChip, ThemeIcon, confirmDialog, idempotencyKey, badgeOwned, SearchBox, FancySelect, useGameClock, Ltr, itemImage, pokemonImage, PokeImg, MegaStoneConvertModal, GENERIC_MEGA_STONE_ID, RoleTag, isStaffUser } from './lib';
import { ASSETS } from './assets';
import { Pager, NEWS_CAT_HE, GuidePager } from './shared-views';

// ---------------- Shop / Bag / Premium ----------------
const SHOP_CAT_COLOR: any = {
  ball: '#e63946', heal: '#ff6eb4', stone: '#7b5ea7', tm: '#1b9aaa',
  food: '#f4841c', seed: '#4cbb17', candy: '#e6a700', premium: '#e6a700',
  material: '#b08968', held: '#e2bf65', form: '#e6a700',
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
  const [megaConvert, setMegaConvert] = useState(false);
  // Busy guard: one buy/sell in flight at a time, so a double-click
  // cannot fire two purchases (server idempotency is the backstop).
  const [shopBusy, setShopBusy] = useState('');
  const shopBusyRef = useRef('');
  useEffect(() => { setMode(tab === 'bag' ? 'bag' : 'buy'); setCat('all'); setPage(1); setSearch(''); }, [tab]);
  useEffect(() => { setPage(1); }, [mode, cat, search]);
  const items = Object.entries(boot.items).map(([id, v]: any) => ({ id, ...v })).filter((i: any) => i.active !== false && !i.hidden);
  const cats: any = { all: 'הכול', ball: 'כדורי תפיסה', heal: 'ריפוי', stone: 'אבני התפתחות', tm: 'TM · דור IX', food: 'פירות ומזון', seed: 'חווה', material: 'אפריקורנים וחומרים', held: 'פריטי החזקה', form: 'אבני מגה, לוחות וצורות', candy: 'מיוחד' };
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
  // Bag sorted so rare finds surface first: mega/plates/forms, then
  // evolution stones, balls, healing, the rest by name.
  const BAG_ORDER: any = { form: 0, stone: 1, ball: 2, heal: 3, tm: 4, held: 5, material: 6, seed: 7, food: 8, candy: 9 };
  const bagSorted = [...boot.inventory].sort((a: any, b: any) =>
    (BAG_ORDER[catOf(a)] ?? 10) - (BAG_ORDER[catOf(b)] ?? 10)
    || String(a.he).localeCompare(String(b.he), 'he'));
  const bagFiltered = cat === 'all' ? bagSorted : bagSorted.filter((i: any) => catOf(i) === cat);
  const bagPages = Math.max(1, Math.ceil(bagFiltered.length / PER_PAGE));
  const bagPage = Math.min(page, bagPages);
  const bagPageItems = bagFiltered.slice((bagPage - 1) * PER_PAGE, bagPage * PER_PAGE);
  const owned = (id: string) => boot.inventory.find((i: any) => i.itemId === id)?.qty || 0;
  // Gold-priced items (Master Ball) are never sellable for silver.
  const sellable = boot.inventory.filter((i: any) => i.kind !== 'form' && !i.hidden
    && !(Number(i.gold) > 0 && !(Number(i.price) > 0))
    && (cat === 'all' || catOf(i) === cat));
  const sellPages = Math.max(1, Math.ceil(sellable.length / PER_PAGE));
  const sellPage = Math.min(page, sellPages);
  const sellPageItems = sellable.slice((sellPage - 1) * PER_PAGE, sellPage * PER_PAGE);
  const doBuy = async (i: any) => {
    if (shopBusyRef.current) return;
    shopBusyRef.current = i.id; setShopBusy(i.id);
    const q = Math.max(1, Math.min(100, Math.floor(Number(qty[i.id]) || 1)));
    const unit = premium ? i.gold : i.price;
    try {
      const r = await api('/api/shop/buy',
        { body: { itemId: i.id, qty: q, idempotencyKey: idempotencyKey() } });
      const fresh = await refresh();
      const balance = r?.balance ?? (premium ? r?.gold : r?.silver)
        ?? (premium ? fresh?.user?.gold : fresh?.user?.silver);
      say(`נקנה בהצלחה! ${i.he} ×${q} · שולם ${fmt(unit * q)} ${premium ? 'זהב' : 'כסף'}`
        + (balance != null ? ` · יתרה ${fmt(balance)}` : ''),
        'success', { key: 'purchase', image: itemImage(i), imageAlt: i.en || i.he });
    } catch (e: any) {
      if (e.code === 'BAG_FULL') {
        const bag = e.data?.bag;
        const expand = await confirmDialog(
          bag
            ? `התיק שלך בתפוסה ${bag.used}/${bag.capacity} — ניסית לקנות ${bag.requested} × ${i.he}, `
              + `אבל יש מקום לעוד ${bag.free} בלבד. הקנייה לא בוצעה.`
            : e.message,
          { title: 'אין מקום בתיק', confirmText: 'להרחבת התיק', image: itemImage(i) });
        if (expand) setMode('services');
        return;
      }
      say(e.message, 'error');
    } finally { shopBusyRef.current = ''; setShopBusy(''); }
  };
  const doSell = async (i: any) => {
    if (shopBusyRef.current) return;
    shopBusyRef.current = i.id; setShopBusy(i.id);
    const q = Math.max(1, Math.min(Math.floor(Number(qty[i.id]) || 1), owned(i.id)));
    const unit = Math.max(1, Math.floor((i.price || 100) / 2));
    try {
      const r = await api('/api/shop/sell',
        { body: { itemId: i.id, qty: q, idempotencyKey: idempotencyKey() } });
      const fresh = await refresh();
      const balance = r?.silver ?? fresh?.user?.silver;
      say(`נמכר בהצלחה! ${i.he} ×${q} · התקבל ${fmt(r?.gained ?? unit * q)} כסף`
        + (balance != null ? ` · יתרה ${fmt(balance)}` : ''),
        'success', { key: 'purchase', image: itemImage(i), imageAlt: i.en || i.he });
    } catch (e: any) { say(e.message, 'error'); }
    finally { shopBusyRef.current = ''; setShopBusy(''); }
  };
  const openUse = async (i: any) => {
    setUseItem(i); setTeachState(null);
    if (i.kind === 'tm') {
      try { const r = await api('/api/pokemon'); setAllPokemon([...r.team, ...r.pc]); }
      catch { setAllPokemon(boot.team); }
    }
  };
  const applyItem = async (pokemonId: string, extra: any = {}) => {
    const target = [...(allPokemon || []), ...boot.team].find((x: any) => x.id === pokemonId);
    const hpError = (msg: string) => {
      if (!/כמעט מלא|HP מלא/.test(msg || '') || !target) return msg;
      return target.hp >= target.maxHp
        ? `ה־HP של ${pname(target)} כבר מלא: ${target.hp}/${target.maxHp} — הפריט לא נוצל`
        : `ה־HP של ${pname(target)} לא מלא: ${target.hp}/${target.maxHp} (חסרים ${target.maxHp - target.hp}) — הפריט לא נוצל כדי לא לבזבז אותו`;
    };
    try {
      const r = await api(`/api/pokemon/${pokemonId}/use-item`, { body: { itemId: useItem.itemId, ...extra } });
      const after = r.pokemon;
      const hpNote = after && ['heal', 'revive', 'food'].includes(useItem.kind)
        ? ` · ${pname(after)} HP ${after.hp}/${after.maxHp}`
          + (target && after.hp > target.hp ? ` (+${after.hp - target.hp})` : '')
          + (after.hp >= after.maxHp ? ' — מלא' : '')
        : '';
      say(r.learned ? `הפוקימון למד ${r.learned}!` : `השתמשת ב${useItem.he}!${hpNote}`,
        'success', { image: itemImage(useItem), imageAlt: useItem.en || useItem.he });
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
        say(hpError(data.error || e.message), 'error');
      } catch { say(hpError(e.message), 'error'); }
    }
  };
  const usable = (i: any) => ['heal', 'revive', 'candy', 'food', 'cure', 'tm'].includes(i.kind);
  const totalQty = boot.inventory.reduce((s: number, i: any) => s + i.qty, 0);
  const card = (i: any, sell = false) => {
    const maxQty = sell ? Math.max(1, owned(i.id)) : 100;
    const rawQty = qty[i.id];
    const q = Math.max(1, Math.min(maxQty, Math.floor(Number(rawQty) || 1)));
    const setQ = (v: any) => setQty((prev: any) => ({ ...prev, [i.id]: v }));
    const sliderMax = Math.floor(maxQty / 10) * 10;
    const price = premium ? i.gold : i.price;
    const sellPrice = Math.max(1, Math.floor((i.price || 100) / 2));
    const afford = premium ? boot.user.gold >= price * q : boot.user.silver >= price * q;
    const color = premium ? SHOP_CAT_COLOR.premium : (SHOP_CAT_COLOR[catOf(i)] || '#2f7fe0');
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
          {sliderMax > 10 && (
            <div className="shop-qty-slider" dir="ltr">
              <span>10</span>
              <input type="range" min={10} max={sliderMax} step={10}
                value={Math.max(10, Math.min(sliderMax, Math.round(q / 10) * 10))}
                aria-label={`כמות בקפיצות של 10 — ${i.he}`}
                onChange={e => setQ(Number(e.target.value))} />
              <span>{sliderMax}</span>
            </div>
          )}
          <div className="shop-buy-row">
            <div className="qty-stepper" dir="ltr">
              <button aria-label="פחות" disabled={q <= 1}
                onClick={() => setQ(Math.max(1, q - 1))}>−</button>
              <input className="qty-input" type="number" inputMode="numeric"
                min={1} max={maxQty} step={1}
                value={rawQty === '' ? '' : q}
                aria-label={`כמות — ${i.he} (עד ${maxQty})`}
                onChange={e => {
                  const v = e.target.value;
                  if (v === '') { setQ(''); return; }
                  const n = Math.floor(Number(v));
                  if (Number.isFinite(n)) setQ(Math.max(1, Math.min(maxQty, n)));
                }}
                onBlur={() => setQ(q)} />
              <button aria-label="עוד" disabled={q >= maxQty}
                onClick={() => setQ(Math.min(maxQty, q + 1))}>+</button>
            </div>
            <button className={`shop-buy-btn ${sell ? 'sell' : ''}`}
              disabled={!!shopBusy || (!sell && !afford)}
              onClick={() => sell ? doSell(i) : doBuy(i)}>
              {shopBusy === i.id ? (sell ? 'מוכר…' : 'קונה…')
                : sell ? 'מכור' : afford ? 'קנה עכשיו' : 'אין מספיק'}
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
            {boot.services?.bag && (
              <span className="shop-balance bag-cap"><ItemIcon id="great-ball" size={24} /><span>
                <b dir="ltr">{fmt(boot.services.bag.used)}/{fmt(boot.services.bag.capacity)}</b>
                <small>{boot.services.bag.overCapacity
                  ? 'מעל הקיבולת — פרסים לא נחסמים, קנייה חסומה עד פינוי'
                  : 'תפוסת תיק'}</small></span></span>
            )}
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
        {(
          <div className="shop-tabs" role="tablist">
            {(premium ? [['buy', 'פריטי זהב', 'star'], ['services', 'שדרוגים ופרמיום', 'crown'], ['exchange', 'זהב והמרות', 'swap']] : [['buy', 'קנייה', 'cart'], ['sell', 'מכירה', 'swap'], ['bag', 'התיק שלי', 'bag'], ['services', 'שדרוגים ושירותים', 'bolt'], ['exchange', 'זהב והמרות', 'star']]).map(([id, label, icon]: any) => (
              <button key={id} role="tab" aria-selected={mode === id}
                className={mode === id ? 'active' : ''} onClick={() => setMode(id)}>
                <Icon name={icon} size={16} />{label}</button>
            ))}
          </div>
        )}
        <div className="shop-controls-row">
          {mode === 'buy' && (
            <SearchBox className="shop-search-box" value={search} onChange={setSearch}
              placeholder="חיפוש פריט / מהלך (למשל Surf)…" />
          )}
          {(mode === 'buy' || mode === 'sell' || mode === 'bag') && (
            <div className="shop-cats">
              {Object.entries(cats).filter(([id]) => id === 'all'
                || (mode === 'bag' ? boot.inventory.some((i: any) => catOf(i) === id)
                  : items.some(i => catOf(i) === id && (premium ? i.gold > 0 : true))))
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

      {mode === 'services' ? <ServicesPanel ctx={ctx} />
      : mode === 'exchange' ? <ExchangePanel ctx={ctx} />
      : mode === 'bag' && !premium ? (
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
                      : i.itemId === GENERIC_MEGA_STONE_ID ? <button className="shop-buy-btn wide" onClick={() => setMegaConvert(true)}>המר לאבן מגה לבחירתך</button>
                      : i.kind === 'form' ? <button className="shop-buy-btn wide" onClick={() => go('team')}>לצוות · שינוי צורה</button>
                      : i.kind === 'stone' ? <button className="shop-buy-btn wide ghosty" onClick={() => go('team')}>לצוות</button>
                      : i.kind === 'material' ? <button className="shop-buy-btn wide ghosty" onClick={() => go('workshop')}>לסדנה</button>
                      : i.kind === 'held' ? <button className="shop-buy-btn wide ghosty" onClick={() => go('trade')}>למסחר</button>
                      : i.kind === 'seed' || i.kind === 'egg' || i.itemId?.endsWith('-berry') ? <button className="shop-buy-btn wide ghosty" onClick={() => go('farm')}>לחווה</button>
                      : <span className="shop-desc">פריט לאיסוף</span>}
                  </div>
                </div>
              );
            })}
          </div>
          {boot.inventory.length === 0 && <Empty icon="bag" text="התיק ריק. קפוץ לקנייה ומלא אותו." />}
          {boot.inventory.length > 0 && bagFiltered.length === 0 && <Empty icon="bag" text="אין פריטים בקטגוריה הזו בתיק." />}
          <GuidePager page={bagPage} pages={bagPages} total={bagFiltered.length} perPage={PER_PAGE} setPage={setPage} color="#2f7fe0" />
        </section>
      ) : (
        <section className="shop-shelf">
          <div className="shop-grid">
            {mode === 'sell' && !premium
              ? sellPageItems.map((i: any) => card({ id: i.itemId, ...i }, true))
              : visiblePage.map((i: any) => card(i))}
          </div>
          {mode === 'sell' && sellable.length === 0 && <Empty icon="cart" text="אין פריטים למכירה בקטגוריה הזו." />}
          {mode !== 'sell' && visible.length === 0 && <Empty icon="store"
            text={search.trim() ? `אין פריטים שמתאימים לחיפוש "${search.trim()}"${cat !== 'all' ? ' בקטגוריה הזו' : ''}. נסה שם אחר או נקה את החיפוש.` : 'אין פריטים בקטגוריה הזו.'} />}
          {mode === 'buy' && <GuidePager page={shopPage} pages={shopPages} total={visible.length} perPage={PER_PAGE} setPage={setPage} color="#f26430" />}
          {mode === 'sell' && !premium && <GuidePager page={sellPage} pages={sellPages} total={sellable.length} perPage={PER_PAGE} setPage={setPage} color="#35b26f" />}
        </section>
      )}

      {megaConvert && (
        <MegaStoneConvertModal say={say} refresh={refresh} onClose={() => setMegaConvert(false)} />
      )}
      {useItem && (
        <Modal title={`${useItem.he} — על מי להשתמש?`} onClose={() => { setUseItem(null); setTeachState(null); }} wide={useItem.kind === 'tm'}>
          {teachState?.warning && (
            <div className="teach-warning">
              <p><Icon name="alert" size={16} /> {teachState.warning}</p>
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
                      {p.moves?.includes(useItem.move) ? 'כבר יודע את המהלך ✓' : `מהלכים: ${(p.moves || []).join(', ')}`}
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

// ---------------- Shop services / boosts / premium / exchange ----------------
const BOOST_META: any = {
  xp: ['בוסט XP', 'exp-share', 'XP כפול מקרבות ותפיסות ל־24 שעות'],
  money: ['בוסט כסף', 'nugget', 'פרס כסף כפול מניצחונות ל־24 שעות'],
  luck: ['בוסט מזל ונדירות', 'lucky-egg', 'סיכוי כפול למינים נדירים במפגשי שדה ל־24 שעות'],
  friendship: ['בוסט חברות', 'soothe-bell', 'חברות כפולה מטיפול וליטוף ל־24 שעות'],
};
export function ServicesPanel({ ctx }: any) {
  const { boot, say, refresh } = ctx;
  const svc = boot.services;
  const [busy, setBusy] = useState('');
  if (!svc) return <Empty icon="cart" text="השירותים נטענים…" />;
  const cfg = svc.config;
  const buy = async (kind: string, label: string, icon?: string) => {
    setBusy(kind);
    try {
      const r = await api('/api/shop/service', { body: { kind } });
      await refresh();
      say(r?.expiresAt ? `${label} הופעל/הוארך — פעיל עד ${fmtDate(r.expiresAt)}` : `${label} הופעל בהצלחה!`, 'success',
        { image: icon ? itemImage(boot.items?.[icon], icon) : itemSprite('gold-bottle-cap') });
    } catch (e: any) { say(e.message, 'error'); }
    setBusy('');
  };
  const claimDaily = async () => {
    try {
      const r = await api('/api/shop/premium-daily', { body: {} });
      await refresh(); say(`בונוס פרמיום: +${fmt(r.silver)} כסף ו־+${r.gold} זהב`, 'success');
    } catch (e: any) { say(e.message, 'error'); }
  };
  const cap = (label: string, c: any, kind: string, price: number, slots: number, icon: string, color: string) => {
    const pct = Math.min(100, c.used / Math.max(1, c.capacity) * 100);
    return (
    <section className="card service-card r3-living" style={{ ['--cat' as any]: color }}>
      <div className="service-head">
        <span className="r3-disc"><ItemIcon id={icon} size={42} /></span>
        <span className="r3-card-title"><b>{label}</b>
          <small>הרחבה מוסיפה {slots} מקומות</small></span>
        <span className="r3-pct" dir="ltr">{Math.round(pct)}%</span>
      </div>
      <div className="progress r3-bar"><i style={{ width: pct + '%' }} /></div>
      <small className="muted">בשימוש <Ltr>{c.used}/{c.capacity}</Ltr> · פנוי <Ltr>{Math.max(0, c.capacity - c.used)}</Ltr>
        {c.overCapacity ? ' · מעל הקיבולת: פרסים/דרופים לא נחסמים ולא אובדים, קנייה חסומה עד פינוי מקום' : ''}</small>
      <button className="btn primary r3-cta" disabled={!!busy || boot.user.silver < price} onClick={() => buy(kind, label, icon)}>
        <Icon name="sparkle" size={15} /> הרחב · {fmt(price)} כסף</button>
    </section>
    );
  };
  const boostActive = (kind: string) => (svc.boosts || []).find((b: any) => b.kind === kind);
  const boostPriceOf = (kind: string) => cfg[`boost${kind[0].toUpperCase() + kind.slice(1)}Price`];
  return (
    <div className="services-wrap">
      <section className="card premium-card r3-premium">
        <span className="r3-premium-ghost" aria-hidden>
          <img src={artwork(52)} alt="" loading="lazy" onError={(e: any) => { e.currentTarget.style.display = 'none'; }} /></span>
        <span className="guide-hero-sparkles" aria-hidden><i /><i /><i /><i /><i /></span>
        <div className="r3-premium-main">
          <span className="r3-disc big gold"><ItemIcon id="star-piece" size={52} /></span>
          <div className="r3-premium-text">
            <span className="r3-kicker"><Icon name="crown" size={14} /> אזור VIP</span>
            <h3>פרמיום פנימי — בזהב בלבד, בלי כסף אמיתי</h3>
            <p>אזור הפרימיום בשדה, בונוס יומי של {fmt(cfg.premiumDailySilver)} כסף ו־{cfg.premiumDailyGold} זהב,
              ומסגרת זהב מלכותית לפרופיל.</p>
            <div className="r3-hero-chips">
              {svc.isPremium
                ? <HeroChip icon="check" hot>הפרמיום פעיל עד {fmtDate(svc.premiumUntil)}</HeroChip>
                : <HeroChip icon="moon">הפרמיום לא פעיל כרגע</HeroChip>}
              <HeroChip img={itemSprite('nugget')}>יתרה {fmt(boot.user.silver)} כסף</HeroChip>
              <HeroChip img={itemSprite('star-piece')}>יתרה {fmt(boot.user.gold)} זהב</HeroChip>
            </div>
          </div>
          <div className="r3-premium-actions">
            <button className="btn gold-btn" disabled={!!busy || boot.user.gold < cfg.premium7Gold}
              onClick={() => buy('premium7', 'פרמיום 7 ימים')}><Icon name="star" size={15} /> 7 ימים · {cfg.premium7Gold} זהב</button>
            <button className="btn gold-btn" disabled={!!busy || boot.user.gold < cfg.premium30Gold}
              onClick={() => buy('premium30', 'פרמיום 30 יום')}><Icon name="crown" size={15} /> 30 יום · {cfg.premium30Gold} זהב</button>
            {svc.premiumDailyAvailable && (
              <button className="btn primary" onClick={claimDaily}><Icon name="gift" size={15} /> אסוף בונוס יומי</button>)}
          </div>
        </div>
      </section>
      <h3 className="r3-section-head"><span className="r3-disc sm"><Icon name="bag" size={19} /></span> הרחבות
        <small>PC, תיק ומקומות שוק</small></h3>
      <div className="tiles service-tiles">
        {cap('הרחבת PC', svc.pc, 'pc', cfg.pcExpansionPrice, cfg.pcExpansionSlots, 'exp-share', '#2f7fe0')}
        {cap('הרחבת תיק', svc.bag, 'bag', cfg.bagExpansionPrice, cfg.bagExpansionSlots, 'great-ball', '#f26430')}
        {cap('מקומות שוק', svc.market, 'market', cfg.marketExpansionPrice, cfg.marketExpansionSlots, 'nugget', '#e6a700')}
      </div>
      <h3 className="r3-section-head"><span className="r3-disc sm"><Icon name="bolt" size={19} /></span> בוסטים ל־24 שעות
        <small>מכפיל ×{cfg.boostMultiplier} · מתחדש בהארכה</small></h3>
      <div className="tiles service-tiles">
        {Object.entries(BOOST_META).map(([kind, [label, icon, desc]]: any) => {
          const active = boostActive(kind);
          const price = boostPriceOf(kind);
          const color = ({ xp: '#2f7fe0', money: '#e6a700', luck: '#35b26f', friendship: '#ef4d7a' } as any)[kind] || '#ffb020';
          return (
            <section key={kind} className={`card service-card r3-living ${active ? 'boost-on' : ''}`}
              style={{ ['--cat' as any]: color }}>
              {active && <span className="r3-ribbon">פעיל</span>}
              <div className="service-head">
                <span className="r3-disc"><ItemIcon id={icon} size={42} /></span>
                <span className="r3-card-title"><b>{label}</b>
                  <small>{active ? `פעיל עד ${fmtDate(active.expiresAt)}` : 'ל־24 שעות'}</small></span>
              </div>
              <small className="muted r3-card-desc">{desc}</small>
              <button className="btn primary r3-cta" disabled={!!busy || boot.user.silver < price}
                onClick={() => buy(kind, label, icon)}>
                <Icon name="bolt" size={15} /> {active ? 'הארך ב־24 שעות' : 'הפעל'} · {fmt(price)} כסף</button>
            </section>
          );
        })}
      </div>
    </div>
  );
}
export function ExchangePanel({ ctx }: any) {
  const { boot, say, refresh } = ctx;
  const cfg = boot.services?.config || {};
  const rate = cfg.exchangeSilverPerGold || 1000;
  const [amount, setAmount] = useState(1);
  const [busy, setBusy] = useState(false);
  const doExchange = async (direction: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await api('/api/shop/exchange',
        { body: { direction, amount, idempotencyKey: idempotencyKey() } });
      await refresh();
      say(direction === 'silver-to-gold'
        ? `הומרו ${fmt(amount * rate)} כסף ל־${amount} זהב · יתרה ${fmt(r.gold)} זהב`
        : `הומרו ${amount} זהב ל־${fmt(amount * rate)} כסף · יתרה ${fmt(r.silver)} כסף`, 'success',
        { image: itemSprite(direction === 'silver-to-gold' ? 'star-piece' : 'nugget') });
    } catch (e: any) { say(e.message, 'error'); }
    setBusy(false);
  };
  const setAmt = (n: number) => setAmount(Math.max(1, Math.min(10000, n || 1)));
  return (
    <section className="card exchange-card r3-exchange">
      <div className="r3-exchange-head">
        <span className="r3-disc"><Icon name="swap" size={24} /></span>
        <span className="r3-card-title"><b>המרת מטבעות</b>
          <small>שער ההמרה הנוכחי נקבע על ידי המנהל</small></span>
        <span className="r3-rate-chip"><CurrencyIcon kind="gold" size={20} /> 1 זהב
          <Icon name="swap" size={14} /> <CurrencyIcon kind="silver" size={20} /> {fmt(rate)} כסף</span>
      </div>
      <div className="r3-exchange-stage">
        <div className="r3-coin-card silver">
          <span className="r3-disc big"><CurrencyIcon kind="silver" size={46} /></span>
          <b dir="ltr">{fmt(boot.user.silver)}</b><small>כסף בתיק</small>
          <span className="r3-coin-eq">= {fmt(amount * rate)} כסף</span>
        </div>
        <span className="r3-exchange-mid" aria-hidden><Icon name="swap" size={26} /></span>
        <div className="r3-coin-card gold">
          <span className="r3-disc big gold"><CurrencyIcon kind="gold" size={46} /></span>
          <b dir="ltr">{fmt(boot.user.gold)}</b><small>זהב בתיק</small>
          <span className="r3-coin-eq">= {amount} זהב</span>
        </div>
      </div>
      <div className="r3-exchange-controls">
        <span className="r3-amount-label">כמות זהב</span>
        <div className="qty-stepper r3-amount" dir="ltr">
          <button aria-label="פחות" disabled={amount <= 1} onClick={() => setAmt(amount - 1)}>−</button>
          <input type="number" min={1} max={10000} value={amount} aria-label="כמות זהב"
            onChange={e => setAmt(Number(e.target.value))} />
          <button aria-label="עוד" disabled={amount >= 10000} onClick={() => setAmt(amount + 1)}>+</button>
        </div>
        <span className="r3-quick-amounts">
          {[1, 5, 10, 50].map(n => (
            <button key={n} className={`chip btn-chip ${amount === n ? 'active' : ''}`}
              onClick={() => setAmt(n)} dir="ltr">×{n}</button>))}
        </span>
      </div>
      <div className="r3-exchange-actions">
        <button className="btn gold-btn" disabled={busy || boot.user.silver < amount * rate}
          onClick={() => doExchange('silver-to-gold')}>
          <CurrencyIcon kind="gold" size={18} /> קנה {amount} זהב · {fmt(amount * rate)} כסף</button>
        <button className="btn primary" disabled={busy || boot.user.gold < amount}
          onClick={() => doExchange('gold-to-silver')}>
          <CurrencyIcon kind="silver" size={18} /> מכור {amount} זהב · {fmt(amount * rate)} כסף</button>
      </div>
    </section>
  );
}

// ---------------- Regions / flight terminal ----------------
export function RegionsView({ ctx }: any) {
  const { boot, say, refresh, go } = ctx;
  const [busy, setBusy] = useState('');
  const clock = useGameClock(boot.clock);
  const price = boot.services?.config?.flightPrice ?? 200;
  const regions = boot.regions || [];
  const fly = async (r: any) => {
    setBusy(r.id);
    try {
      const res = await api('/api/travel/fly', { body: { region: r.id } });
      await refresh();
      say(`נחתת ב${r.id} (${r.he})! שולם ${fmt(res.price)} כסף · יתרה ${fmt(res.silver)}`, 'success',
        { image: artwork(r.starter || 95), imageAlt: r.id });
    } catch (e: any) { say(e.message, 'error'); }
    setBusy('');
  };
  const totalBadges = regions.reduce((n: number, r: any) => n + (r.badges || 0), 0);
  return (
    <div className="r3-page">
      <PageHero theme="regions" color="#2f7fe0" kicker="מסוף הטיסות"
        title="9 מחוזות, הרפתקה אחת"
        sub={`טיסה בין מחוזות עולה ${fmt(price)} כסף · המפגשים בשדה והמכונים משתנים לפי המחוז`}>
        <HeroChip icon="compass" hot>אתה כרגע ב־<b dir="ltr">{boot.user.region}</b></HeroChip>
        <HeroChip icon="badge">תגים <b dir="ltr">{totalBadges}/72</b></HeroChip>
        <HeroChip img={itemSprite('nugget')}>יתרה {fmt(boot.user.silver)} כסף</HeroChip>
        <HeroChip icon={clock.isNight ? 'moon' : 'sun'}>שעון המשחק <b dir="ltr">{clock.label}</b> · {clock.isNight ? 'לילה' : 'יום'}</HeroChip>
      </PageHero>
      <section className={`card clock-card r3-clock ${clock.isNight ? 'night' : 'day'}`}>
        <span className="clock-face" aria-hidden><Icon name={clock.isNight ? 'moon' : 'sun'} size={30} /></span>
        <div>
          <b>שעון המשחק: <Ltr>{clock.label}</Ltr> · {clock.isNight ? 'לילה' : 'יום'}</b>
          <small className="muted block">יום משחק שלם = שעתיים אמיתיות. בלילה Dusk Ball ×3 ומיני רוח/אופל נפוצים יותר;
            ביום עשב/מעופף. גם התפתחויות חברות יום/לילה הולכות לפי השעון הזה.</small>
          <div className="progress r3-bar clock-bar" aria-hidden>
            <i style={{ width: Math.min(100, (((clock.hour ?? 0) * 60 + (clock.minute ?? 0)) / (24 * 60)) * 100) + '%' }} /></div>
        </div>
        <span className="r3-here-chip"><Icon name="compass" size={15} /> אתה כרגע ב־<b dir="ltr">{boot.user.region}</b></span>
      </section>
      <div className="tiles region-tiles">
        {regions.map((r: any) => (
          <section key={r.id} className={`card region-card r3-living ${r.current ? 'current' : ''}`}
            style={{ borderTopColor: r.color, ['--region' as any]: r.color }}>
            <div className="region-art">
              <img src={artwork(r.starter)} alt="" loading="lazy"
                onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
              <span className="region-gen">דור {r.gen}</span>
              {r.current && <span className="region-here">אתה כאן</span>}
            </div>
            <b className="region-name"><span dir="ltr">{r.id}</span> · {r.he}</b>
            <small className="muted">{r.landmark} — {r.desc}</small>
            <div className="region-badges">
              <span className="chip"><Icon name="badge" size={14} /> תגים <Ltr>{r.badges}/8</Ltr></span>
              <span className="badge-dots" aria-hidden>
                {Array.from({ length: 8 }).map((_, i) => (
                  <i key={i} className={i < r.badges ? 'on' : ''} style={i < r.badges ? { background: r.color } : undefined} />
                ))}
              </span>
            </div>
            <div className="progress r3-bar region-progress" aria-hidden>
              <i style={{ width: (r.badges / 8 * 100) + '%', background: `linear-gradient(90deg, ${r.color}, #ffd97a)` }} /></div>
            {r.current
              ? <button className="btn ghost r3-cta" onClick={() => go('gyms')}><Icon name="badge" size={15} /> למכוני {r.id}</button>
              : <button className="btn primary r3-cta" disabled={!!busy || boot.user.silver < price} onClick={() => fly(r)}>
                  <Icon name="compass" size={15} /> {busy === r.id ? 'טס…' : <>טוס ל־{r.id} · {fmt(price)} כסף</>}</button>}
          </section>
        ))}
      </div>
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
  const { boot, say, setBattle, go, refresh } = ctx;
  const [region, setRegion] = useState(boot.user.region || 'Kanto');
  useEffect(() => { setRegion(boot.user.region || 'Kanto'); }, [boot.user.region]);
  const start = async (path: string, body: any) => {
    try { const r = await api(path, { body }); setBattle(r.battle); go('battle', { preserveScroll: true }); }
    catch (e: any) { say(e.message, 'error'); }
  };
  const badges = boot.user.badges;
  const regions = boot.regions || [];
  const regionInfo = regions.find((r: any) => r.id === region) || {};
  const gyms = (boot.gyms || []).filter((g: any) => g.region === region);
  const league = (boot.leagues || {})[region] || [];
  const regionBadges = gyms.filter((g: any) => badgeOwned(badges, g.id)).length;
  const here = region === (boot.user.region || 'Kanto');
  const price = boot.services?.config?.flightPrice ?? 200;
  const flyHere = async () => {
    try {
      const r = await api('/api/travel/fly', { body: { region } });
      await refresh(); say(`נחתת ב${region}! שולם ${fmt(r.price)} כסף`, 'success',
        { image: artwork(regionInfo.starter || 95), imageAlt: region });
    } catch (e: any) { say(e.message, 'error'); }
  };
  const nextGym = gyms.find((g: any, i: number) => here && !badgeOwned(badges, g.id)
    && (i === 0 || badgeOwned(badges, gyms[i - 1].id)));
  return (
    <div className="r3-page">
      <PageHero theme="gyms" color="#b08968" kicker="דרך האלופים"
        title={`מכונים וליגה — ${region}`}
        sub="72 מכונים בתשעה מחוזות · שמונה תגים בכל מחוז פותחים את הליגה שלו"
        art={artwork(regionInfo.starter || 95)}>
        <HeroChip icon="badge" hot>תגי {region} <b dir="ltr">{regionBadges}/8</b></HeroChip>
        <HeroChip icon="trophy">סך הכול <b dir="ltr">{badges.length}/72</b> תגים</HeroChip>
        {nextGym
          ? <HeroChip icon="sword">הבא בתור: מכון {nextGym.he}</HeroChip>
          : regionBadges >= 8
            ? <HeroChip icon="crown">הליגה פתוחה — בהצלחה!</HeroChip>
            : <HeroChip icon="compass">אתה כרגע ב־{boot.user.region}</HeroChip>}
      </PageHero>
      <div className="region-picker" role="tablist" aria-label="בחירת מחוז">
        {regions.map((r: any) => (
          <button key={r.id} role="tab" aria-selected={region === r.id}
            className={`region-chip ${region === r.id ? 'active' : ''} ${r.current ? 'here' : ''}`}
            style={{ ['--region' as any]: r.color }} onClick={() => setRegion(r.id)}>
            <img src={sprite(r.starter)} alt="" loading="lazy"
              onError={(e: any) => { if (!e.currentTarget.dataset.fbk) { e.currentTarget.dataset.fbk = '1'; e.currentTarget.src = artwork(r.starter); } else e.currentTarget.style.display = 'none'; }} />
            <span dir="ltr">{r.id}</span>
            <small>{r.badges}/8{r.current ? ' · כאן' : ''}</small>
          </button>
        ))}
      </div>
      {!here && (
        <section className="card travel-banner">
          <b>המכונים האלה ב{region} ({regionInfo.he}) — אתה כרגע ב{boot.user.region}.</b>
          <span className="row wrap">
            <button className="btn primary" disabled={boot.user.silver < price} onClick={flyHere}>
              <Icon name="compass" size={15} /> טוס ל־{region} · {fmt(price)} כסף</button>
            <button className="btn ghost" onClick={() => go('regions')}>למסוף הטיסות</button>
          </span>
        </section>
      )}
      <section className="card badge-case r3-badge-case">
        <div className="r3-badge-case-head">
          <SectionTitle icon="badge">תיק התגים של {region}</SectionTitle>
          <span className="r3-badge-count" dir="ltr">{regionBadges}/8</span>
          <div className="progress r3-bar badge-case-bar" aria-hidden>
            <i style={{ width: (regionBadges / 8 * 100) + '%' }} /></div>
          <small className="muted">סך הכול {badges.length}/72 בכל המחוזות</small>
        </div>
        <div className="badge-row">
          {gyms.map((g: any) => (
            <span key={g.id} className={`badge-slot ${badgeOwned(badges, g.id) ? 'owned' : ''}`}
              title={`${g.badge} · ${g.badgeEn}`}>
              <BadgeIcon slug={g.badgeSlug} seed={g.id} owned={badgeOwned(badges, g.id)} size={42} color={TYPE_COLOR[g.type]} />
              <small>{g.badge.replace('תג ', '')}</small>
            </span>
          ))}
        </div>
      </section>
      <div className="tiles gym-tiles">
        {gyms.map((g: any, i: number) => {
          const owned = badgeOwned(badges, g.id);
          const locked = !here || (i > 0 && !badgeOwned(badges, gyms[i - 1].id) && !owned);
          return (
            <section key={g.id} className={`card gym-card r3-living r3-gym ${owned ? 'owned' : ''} ${locked ? 'locked' : ''} ${nextGym?.id === g.id ? 'next-up' : ''}`}
              style={{ borderTopColor: TYPE_COLOR[g.type], ['--cat' as any]: TYPE_COLOR[g.type] }}>
              {nextGym?.id === g.id && <span className="r3-ribbon">הבא בתור</span>}
              {owned && <span className="r3-ribbon done">התג שלך</span>}
              <div className="row-between">
                <img className="leader-portrait" src={trainerSprite(g.leader)} alt={g.he} loading="lazy"
                  onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
                <BadgeIcon slug={g.badgeSlug} seed={g.id} owned={owned} size={36} color={TYPE_COLOR[g.type]} />
                <TypeBadges types={[g.type]} /></div>
              <b className="gym-name">מכון {g.he} · <span dir="ltr">{g.en}</span>
                {locked && <span className="r3-lock-tag"><Icon name="lock" size={12} /> נעול</span>}
                {owned && <span className="r3-done-tag"><Icon name="check" size={12} /> ניצחת</span>}</b>
              <small className="muted gym-sub">{g.badge} · <span dir="ltr">{g.badgeEn}</span> ·
                <CurrencyIcon kind="silver" size={15} /> פרס 1,500 כסף</small>
              <FighterPreview team={g.team} />
              <button className="btn primary r3-cta" disabled={locked} onClick={() => start('/api/battle/gym', { gymId: g.id })}>
                {!here ? `טוס ל${region} כדי להילחם` : locked ? `נצח קודם את ${gyms[i - 1].he}` : owned ? 'קרב חוזר' : 'הילחם על התג'}</button>
            </section>
          );
        })}
      </div>
      <h3 className="r3-section-head"><span className="r3-disc sm gold"><Icon name="crown" size={19} /></span>
        ליגת {region} — Elite Four והאלוף
        <small><CurrencyIcon kind="silver" size={15} /> פרס 4,000 כסף לקרב</small></h3>
      {regionBadges < 8 && (
        <section className="card r3-league-lock">
          <span className="r3-disc"><Icon name="lock" size={22} /></span>
          <div><b>הליגה נעולה עד לאיסוף כל 8 תגי {region}</b>
            <div className="progress r3-bar" aria-hidden><i style={{ width: (regionBadges / 8 * 100) + '%' }} /></div>
            <small className="muted">יש לך {regionBadges}/8 — עוד {8 - regionBadges} תגים והשער נפתח</small></div>
          <span className="r3-pct" dir="ltr">{regionBadges}/8</span>
        </section>)}
      <div className="tiles gym-tiles">
        {league.map((l: any) => {
          const won = (boot.user.stats?.[`league_${l.id}`] || 0) > 0;
          const locked = !here || regionBadges < 8;
          return (
            <section key={l.id} className={`card gym-card league r3-living r3-gym ${l.champion ? 'champion' : ''} ${locked ? 'locked' : ''} ${won ? 'owned' : ''}`}
              style={{ borderTopColor: TYPE_COLOR[l.type], ['--cat' as any]: TYPE_COLOR[l.type] }}>
              {l.champion && <span className="r3-ribbon gold-ribbon">האלוף</span>}
              {won && !l.champion && <span className="r3-ribbon done">ניצחת</span>}
              <div className="row-between">
                <img className="leader-portrait" src={trainerSprite(l.leader)} alt={l.he} loading="lazy"
                  onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
                <TypeBadges types={[l.type]} /></div>
              <b>{l.champion && <Icon name="crown" size={16} />} {l.he} · <span dir="ltr">{l.en}</span>
                {won && <span className="r3-done-tag"><Icon name="check" size={12} /> ניצחת</span>}</b>
              <small className="muted">{l.champion ? 'אלוף המחוז · ' : ''}
                <CurrencyIcon kind="silver" size={15} /> פרס 4,000 כסף{won ? ' · ניצחת בעבר' : ''}</small>
              <FighterPreview team={l.team} />
              <button className="btn gold-btn r3-cta" disabled={locked} onClick={() => start('/api/battle/league', { memberId: l.id })}>
                {!here ? `טוס ל${region} כדי להילחם` : regionBadges < 8
                  ? <><Icon name="lock" size={14} /> צריך 8 תגים ({regionBadges}/8)</>
                  : <><Icon name="sword" size={15} /> הילחם</>}</button>
            </section>
          );
        })}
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
    try { const r = await api('/api/battle/trainer', { body: { trainerId: id } }); setBattle(r.battle); go('battle', { preserveScroll: true }); }
    catch (e: any) { say(e.message, 'error'); }
  };
  const spriteOf = (t: any) => trainerSprite({ wandering: 'acetrainer', youngster: 'youngster', lass: 'lass', hiker: 'hiker', ace: 'acetrainer' }[t.id] || 'youngster');
  const teamLv = (t: any) => Math.max(...(t.team || []).map(([, l]: any) => l || 0), 0);
  return (
    <div className="r3-page">
      <PageHero theme="trainers" color="#7b5ea7" kicker="זירת מאמנים"
        title="מי מחכה לך בזירה?"
        sub="מאמן נודד חדש מחכה לך בכל שעה — וכל השאר תמיד מוכנים לקרב חוזר">
        <HeroChip icon="compass" hot>הנודד מתחלף בעוד {minsLeft} דקות</HeroChip>
        <HeroChip img={itemSprite('nugget')}>פרס ניצחון 800 כסף</HeroChip>
        <HeroChip icon="team">{boot.trainers.length} מאמנים בזירה</HeroChip>
      </PageHero>
      <section className="card wandering-card r3-wandering">
        <span className="r3-ribbon">המאמן הנודד</span>
        <img className="r3-wandering-art" src={spriteOf(wandering)} alt={wandering.he} loading="lazy"
          onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
        <div className="r3-wandering-main">
          <span className="r3-kicker dark"><Icon name="compass" size={14} /> מתחלף בעוד {minsLeft} דקות</span>
          <b className="big-name">{wandering.he}</b>
          <div className="r3-hero-chips dark-chips">
            <span className="r3-chip light"><CurrencyIcon kind="silver" size={17} /> פרס ניצחון 800 כסף</span>
            <span className="r3-chip light"><Icon name="bolt" size={14} /> רמה מקסימלית {teamLv(wandering)}</span>
            <span className="r3-chip light"><Icon name="team" size={14} /> צוות של {(wandering.team || []).length}</span>
          </div>
          <div className="progress r3-bar wandering-bar" aria-hidden
            title={`מתחלף בעוד ${minsLeft} דקות`}>
            <i style={{ width: ((60 - minsLeft) / 60 * 100) + '%' }} /></div>
          <FighterPreview team={wandering.team} />
        </div>
        <button className="btn primary big-btn r3-wandering-cta" onClick={() => start(wandering.id)}>
          <Icon name="sword" size={18} /> הילחם עכשיו</button>
      </section>
      <h3 className="r3-section-head"><span className="r3-disc sm"><Icon name="team" size={19} /></span> כל המאמנים
        <small>קרב חוזר בכל זמן</small></h3>
      <div className="tiles gym-tiles">{boot.trainers.map((t: any, i: number) => (
        <section key={t.id} className={`card gym-card r3-living r3-trainer ${t.id === wandering.id ? 'is-wandering' : ''}`}
          style={{ ['--cat' as any]: ['#7b5ea7', '#2f7fe0', '#ef4d7a', '#b08968', '#f26430'][i % 5] }}>
          {t.id === wandering.id && <span className="r3-ribbon">נודד עכשיו</span>}
          <span className="r3-trainer-stage">
            <img className="leader-portrait" src={spriteOf(t)} alt={t.he} loading="lazy"
              onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
          </span>
          <b>{t.he}</b>
          <span className="r3-trainer-meta">
            <span><CurrencyIcon kind="silver" size={15} /> 800</span>
            <span><Icon name="bolt" size={13} /> עד Lv.{teamLv(t)}</span>
            <span><Icon name="team" size={13} /> {(t.team || []).length} בצוות</span>
          </span>
          <FighterPreview team={t.team} />
          <button className="btn primary r3-cta" onClick={() => start(t.id)}>
            <Icon name="sword" size={15} /> הילחם</button>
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
      <p className="muted">🌱 מצב מומלץ: <b dir="ltr">{gd.recommendedNature.en || gd.recommendedNature.he}</b>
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

export function PokedexView({ ctx, wiki, initialSpeciesId, onInitialConsumed }: any) {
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
  // Deep link (e.g. clicking a Pokemon on the summoning page): open its
  // entry straight away, then clear so revisiting the page is normal.
  useEffect(() => {
    if (initialSpeciesId > 0) { open(initialSpeciesId); onInitialConsumed?.(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSpeciesId]);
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
            <SearchBox value={q} placeholder="חיפוש פוקימון — שם או מספר…"
              onChange={(v: string) => { setQ(v); setPage(1); }} />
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
            <FancySelect label="אזור" icon="target" value={zone}
              onChange={(v: string) => { setZone(v); setPage(1); }}
              options={[{ value: '', label: 'כל האזורים' },
                ...(boot.zones || []).map((z: any) => ({ value: z.id, label: z.he }))]} />
            <FancySelect label="תפיסה" icon="check" value={caught}
              onChange={(v: string) => { setCaught(v); setPage(1); }}
              options={[{ value: '', label: 'הכול' }, { value: 'yes', label: '✓ נתפסו' },
                { value: 'no', label: 'טרם נתפסו' }]} />
            <FancySelect label="מיון" icon="bolt" value={sort}
              onChange={(v: string) => { setSort(v); setPage(1); }}
              options={[{ value: 'id', label: 'לפי מספר' }, { value: 'bst', label: 'לפי עוצמה' },
                { value: 'speed', label: 'לפי מהירות' }]} />
          </div>
        </section>
      )}

      {showGlobal && (
        <section className="card">
          <SectionTitle icon="🌍">גלובל סטטס — {g.count} מינים במאגר</SectionTitle>
          <div className="global-grid">
            <div className="global-stat"><span>📊</span><b>{g.avgBst}</b><small>עוצמה ממוצעת (BST)</small></div>
            <button className="global-stat clickable" onClick={() => g.strongest && open(g.strongest.id)}>
              {g.strongest && <PokeImg p={g.strongest} alt="" />}<b>{speciesName(g.strongest)} · {g.strongest?.bst}</b><small>💪 החזק ביותר</small></button>
            <button className="global-stat clickable" onClick={() => g.fastest && open(g.fastest.id)}>
              {g.fastest && <PokeImg p={g.fastest} alt="" />}<b>{speciesName(g.fastest)} · {g.fastest?.base.spe}</b><small>⚡ המהיר ביותר</small></button>
            <button className="global-stat clickable" onClick={() => g.tankiest && open(g.tankiest.id)}>
              {g.tankiest && <PokeImg p={g.tankiest} alt="" />}<b>{speciesName(g.tankiest)}</b><small>🛡️ העמיד ביותר</small></button>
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
                <PokeImg p={s} alt={formName(s)} loading="lazy" />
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
      <div className="guide-pager" style={{ ['--pager' as any]: '#f7d02c' }}>
        <span className="guide-pager-count">עמוד {data.page}/{Math.max(1, data.pages)} · <b>{fmt(data.total)}</b> מינים</span>
        <span className="guide-pager-btns">
          <button disabled={page <= 1} onClick={() => setPage(1)} title="עמוד ראשון">⏮</button>
          <button disabled={page <= 1} onClick={() => setPage(page - 1)}>› הקודם</button>
          {[...new Set([1, 2, page - 1, page, page + 1, data.pages - 1, data.pages]
            .filter((n: number) => n >= 1 && n <= data.pages))].sort((a: number, b: number) => a - b)
            .map((n: number, i: number, arr: number[]) => (
              <span key={n} className="guide-pager-numwrap">
                {i > 0 && arr[i - 1] < n - 1 && <span className="guide-pager-dots">…</span>}
                <button className={n === page ? 'active' : ''} onClick={() => setPage(n)}>{n}</button>
              </span>))}
          <button disabled={page >= data.pages} onClick={() => setPage(page + 1)}>הבא ‹</button>
          <button disabled={page >= data.pages} onClick={() => setPage(data.pages)} title="עמוד אחרון">⏭</button>
        </span>
      </div>
      {detail && (
        <Modal title={`#${detail.species.baseId || detail.species.id} ${formName(detail.species)}`} onClose={() => setDetail(null)} wide>
          <div className="detail-grid">
            <div className="detail-side">
              <PokeImg p={detail.species} className="detail-img" alt="" />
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
                    {detail.guide && <span className="guide-perfect" title="מושלם ברמה 100 (IV 31, עם המצב המומלץ)">💎 {detail.guide.perfect100.withNature[k]}</span>}</div>
                ))}
              </div>
              <h4>🔗 שרשרת התפתחות ודרישות</h4>
              <div className="chain-row">
                {detail.chain.map((s: any, i: number) => (
                  <React.Fragment key={s.id}>
                    {i > 0 && <span className="chain-arrow" aria-hidden>←</span>}
                    <button className={`chain-item ${s.id === (detail.species.baseId || detail.species.id) ? 'current' : ''}`} onClick={() => open(s.id)}>
                      <PokeImg p={s} alt="" />{speciesName(s)}
                      {(s.evolutions || []).filter((e: any, j: number, a: any[]) => a.findIndex(x => x.to === e.to) === j).map((e: any, j: number) => <small key={j}>{evoText(e, boot.items)}</small>)}
                    </button>
                  </React.Fragment>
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
  const [page, setPage] = useState(1);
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
  const PER_PAGE = 12;
  const pages = Math.max(1, Math.ceil(visible.length / PER_PAGE));
  const safePage = Math.min(page, pages);
  const pageItems = visible.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);
  const totalCaught = cols.reduce((n: number, c: any) => n + (c.caughtCount || 0), 0);
  const totalSlots = cols.reduce((n: number, c: any) => n + (c.total || 0), 0);
  const claim = async (c: any) => {
    setBusy(c.id);
    try {
      const r = await api(`/api/collections/${c.id}/claim`, { body: {} });
      say(`אספת +${r.reward} זהב על "${c.title}"!`, 'success');
      await load(); await refresh();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy('');
  };
  const sticker = (m: any) => (
    <span key={m.id} className={`sticker ${m.caught ? 'caught' : 'missing'}`}
      title={m.caught ? speciesName(m) : 'טרם נלכד'}>
      <PokeImg p={m} alt={m.caught ? speciesName(m) : ''} loading="lazy" />
      <small>{m.caught ? speciesName(m) : '???'}</small>
      <em dir="ltr">#{String(m.id).padStart(4, '0')}</em>
    </span>
  );
  return (
    <div className="collection-page r3-page">
      <PageHero theme="collections" color="#e6a700" kicker="אלבום המדבקות"
        title="ספר האוספים"
        sub="לכוד פוקימונים, השלם אוספים וזכה בזהב — כל עמוד הוא גביע קטן">
        <HeroChip icon="book" hot>הושלמו <b dir="ltr">{claimedCount}/{cols.length}</b> אוספים</HeroChip>
        <HeroChip img={itemSprite('star-piece')}>נאספו <b dir="ltr">{fmt(goldEarned)}</b> זהב</HeroChip>
        <HeroChip icon="target">מדבקות <b dir="ltr">{fmt(totalCaught)}/{fmt(totalSlots)}</b></HeroChip>
        {ready.length > 0 && <HeroChip icon="gift" hot>{ready.length} פרסים מחכים לאיסוף!</HeroChip>}
      </PageHero>
      <section className="card r3-collections-progress">
        <span className="r3-disc"><Icon name="trophy" size={23} /></span>
        <div className="r3-collections-progress-main">
          <b>התקדמות האלבום כולו</b>
          <div className="progress r3-bar" aria-hidden>
            <i style={{ width: Math.min(100, totalSlots ? totalCaught / totalSlots * 100 : 0) + '%' }} /></div>
          <small className="muted">{fmt(totalCaught)} מדבקות מתוך {fmt(totalSlots)} בכל האוספים</small>
        </div>
        <span className="r3-pct big" dir="ltr">{totalSlots ? Math.round(totalCaught / totalSlots * 100) : 0}%</span>
      </section>

      <div className="collection-tabs" role="tablist">
        {gens.map((g: any) => {
          const inGen = cols.filter((c: any) => c.gen === g);
          const done = inGen.filter((c: any) => c.claimed).length;
          const hasReady = inGen.some((c: any) => c.complete && !c.claimed);
          return (
            <button key={g} role="tab" className={`collection-tab ${!onlyReady && gen === g ? 'active' : ''}`}
              onClick={() => { setGen(g); setOnlyReady(false); setOpenId(''); setPage(1); }}>
              {g === 0 ? <><Icon name="sparkle" size={14} /> מיוחדים</>
                : REGIONS_LIST.find(([n]: any) => n === g)?.[1] || `דור ${g}`}
              <small dir="ltr">{done}/{inGen.length}</small>
              <span className="collection-tab-bar" aria-hidden>
                <i style={{ width: (inGen.length ? done / inGen.length * 100 : 0) + '%' }} /></span>
              {hasReady && <i className="ready-dot" title="יש פרס לאיסוף" />}
            </button>
          );
        })}
        {ready.length > 0 && (
          <button className={`collection-tab ready-tab ${onlyReady ? 'active' : ''}`}
            onClick={() => { setOnlyReady(true); setOpenId(''); setPage(1); }}>
            <Icon name="gift" size={14} /> מוכנים לאיסוף <small dir="ltr">{ready.length}</small>
          </button>
        )}
      </div>

      <div className="collection-grid">
        {pageItems.map((c: any) => {
          const color = c.type ? TYPE_COLOR[c.type]
            : c.kind === 'legendary' ? '#e6a700' : c.kind === 'shiny' ? '#ff6eb4'
            : c.kind === 'starters' ? '#2fbf71' : '#4da3ff';
          const pct = Math.round(c.caughtCount / Math.max(1, c.total) * 100);
          const open = openId === c.id;
          return (
            <section key={c.id} className={`collection-card r3-living ${c.claimed ? 'claimed' : ''} ${c.complete && !c.claimed ? 'ready' : ''} ${open ? 'open' : ''}`}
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
                <div className="progress r3-bar"><i style={{ width: pct + '%', background: `linear-gradient(90deg, ${color}, #ffd97a)` }} /></div>
                <span className="r3-pct" dir="ltr">{pct}%</span>
                <span dir="ltr">{c.caughtCount}/{c.total}</span>
                <span className="collection-reward"><CurrencyIcon kind="gold" size={18} /> {c.reward} זהב</span>
              </div>
              {c.claimed
                ? <div className="collection-stamp"><Icon name="check" size={15} /> הושלם</div>
                : c.complete
                  ? <button className="btn collection-claim r3-cta" disabled={busy === c.id} onClick={() => claim(c)}>
                      <Icon name="gift" size={16} /> אסוף פרס — {c.reward} זהב</button>
                  : <button className="btn ghost small collection-toggle r3-cta" onClick={() => setOpenId(open ? '' : c.id)}>
                      <Icon name="book" size={14} /> {open ? 'סגור את העמוד' : `פתח את העמוד — חסרים ${c.total - c.caughtCount}`}</button>}
              {open && (
                c.species.length
                  ? <div className="sticker-grid">{c.species.map(sticker)}</div>
                  : <p className="muted collection-shiny-note">
                      <Icon name="sparkle" size={15} /> לכדת עד כה {data.shinyCount} פוקימונים נוצצים. המשך לצוד בקרבות שדה!
                    </p>
              )}
            </section>
          );
        })}
      </div>
      {visible.length === 0 && <Empty icon="book" text="אין אוספים כאן עדיין" />}
      <GuidePager page={safePage} pages={pages} total={visible.length} perPage={PER_PAGE}
        setPage={setPage} color="#e6a700" />
    </div>
  );
}


// ---------------- Farm ----------------
const BERRY_IDS = ['oran-berry','sitrus-berry','pecha-berry','cheri-berry','rawst-berry','aspear-berry','leppa-berry','lum-berry'];
const APRICORN_IDS = ['red-apricorn','blue-apricorn','yellow-apricorn','green-apricorn','pink-apricorn','white-apricorn','black-apricorn'];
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
      say(r.hatched ? `בקע ${pname(r.hatched)} רמה ${r.hatched.level}!`
        : r.soldSilver ? `נקצר ונמכר: ${r.berries} × ${boot.items[r.itemId]?.he || r.itemId} תמורת +${fmt(r.soldSilver)} כסף!`
        : r.itemId && r.berries ? `קצרת ${r.berries} × ${boot.items[r.itemId]?.he || r.itemId}!`
        : r.silver ? `נמכר תמורת +${fmt(r.silver)} כסף!` : msg,
        'success', { image: r.hatched ? pokemonImage(r.hatched)
          : r.itemId ? itemImage(boot.items[r.itemId], r.itemId) : undefined });
      if (r.farm) setData(r.farm); else await load();
      await refresh();
      return r;
    } catch (e: any) { say(e.message, 'error'); }
  };
  const owned = (id: string) => boot.inventory.find((i: any) => i.itemId === id)?.qty || 0;
  const seedIdOf = (id: string) => id === 'oran-berry' ? 'berry-seed' : id.replace('-berry', '-seed');
  const plantable = (id: string) => APRICORN_IDS.includes(id) ? owned(id)
    : owned(seedIdOf(id)) + owned(id) + (id === 'oran-berry' ? owned('berry') : 0);
  const eggs = owned('egg');
  const oran = owned('oran-berry') + owned('berry');
  const inc = data.incubator;
  const incReady = inc?.crop && Number(inc.ready_at) <= Date.now();
  const incRemain = inc?.crop ? Math.max(0, Number(inc.ready_at) - Date.now()) : 0;
  const readyPlots = data.plots.filter((p: any) => p.crop && Number(p.ready_at) <= Date.now()).length;
  const growingPlots = data.plots.filter((p: any) => p.crop && Number(p.ready_at) > Date.now()).length;
  return (
    <div className="r3-page">
      <PageHero theme="farm" color="#4cbb17" kicker="חוות פירות היער"
        title="שותלים, משקים, קוצרים"
        sub="פירות יער ואפריקורנים גדלים בערוגות — וביצים בוקעות במדגרה">
        <HeroChip icon="sprout" hot>ערוגות <bdi dir="ltr">{data.plotCount}/{data.maxPlots}</bdi></HeroChip>
        {readyPlots > 0 && <HeroChip icon="gift" hot>{readyPlots} מוכנים לקציר!</HeroChip>}
        {growingPlots > 0 && <HeroChip icon="drop">{growingPlots} גדלים עכשיו</HeroChip>}
        <HeroChip img={itemSprite('lucky-egg')}>ביצים בתיק {eggs}</HeroChip>
        {data.helper?.active && <HeroChip icon="team">עוזר פעיל עד {new Date(data.helper.until).toLocaleDateString('he-IL')}</HeroChip>}
      </PageHero>
      {!!data.helperActions?.length && (
        <section className="card farm-helper-banner">
          {data.helperActions.map((a: string, i: number) => <span key={i}>{a}</span>)}
        </section>
      )}
      <section className="card farm-picker r3-farm-picker">
        <SectionTitle icon="sprout">בחר פרי לשתילה</SectionTitle>
        <div className="berry-row">
          {BERRY_IDS.map(id => {
            const item = boot.items[id];
            return (
              <button key={id} className={`berry-choice ${selected === id ? 'selected' : ''}`} onClick={() => setSelected(id)}>
                <ItemIcon item={item} id={id} size={44} />
                <b>{item?.he || id}</b>
                <small dir="ltr">{item?.en || ''}</small>
                <span className={`qty-tag ${plantable(id) ? '' : 'none'}`}>לשתילה <span dir="ltr">×{plantable(id)}</span></span>
                {selected === id && <span className="r3-pick-check"><Icon name="check" size={12} /></span>}
              </button>
            );
          })}
        </div>
        <p className="muted r3-farm-note"><Icon name="info" size={15} /> שותלים זרעים או פרי אחד, קוצרים שלושה פירות. זרעים לכל הפירות נמכרים בחנות, בקטגוריית חווה. השקיה מקצרת את זמן הגדילה ב־30%.</p>
        <SectionTitle icon="sprout">עצי אפריקורן לסדנה</SectionTitle>
        <div className="berry-row">
          {APRICORN_IDS.map(id => {
            const item = boot.items[id];
            return (
              <button key={id} className={`berry-choice apricorn-choice ${selected === id ? 'selected' : ''}`} onClick={() => setSelected(id)}>
                <ItemIcon item={item} id={id} size={44} />
                <b>{item?.he || id}</b>
                <small dir="ltr">{item?.en || ''}</small>
                <span className={`qty-tag ${plantable(id) ? '' : 'none'}`}>לשתילה <span dir="ltr">×{plantable(id)}</span></span>
                {selected === id && <span className="r3-pick-check"><Icon name="check" size={12} /></span>}
              </button>
            );
          })}
        </div>
        <p className="muted r3-farm-note"><Icon name="info" size={15} /> שותלים אפריקורן אחד, העץ מניב {data.apricornYield} אחרי כ־{data.apricornGrowMinutes} דקות. אפריקורנים הם חומר הגלם לכדורים המיוחדים בסדנה, וגם נופלים מקרבות פרא ונקנים בחנות.</p>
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
                {stage === 1 && <span className="sprout r3-sprout" aria-label="נבט"><Icon name="sprout" size={34} /></span>}
                {stage === 2 && <span className="sprout big r3-sprout" aria-label="צמח"><Icon name="grass" size={46} /></span>}
                {stage === 3 && cropItem && <span className={`crop-fruit ${ready ? 'bounce' : ''}`}><ItemIcon item={cropItem} id={p.crop} size={54} /></span>}
                <small>{!p.crop ? `מוכנה ל${boot.items[selected]?.he || ''}`
                  : ready ? `${cropItem?.he} מוכן לקציר!`
                  : `${cropItem?.he} גדל… עוד ${mm}:${String(ss).padStart(2, '0')}`}</small>
                {p.crop && !ready && <div className="progress r3-bar plot-bar"><i style={{ width: pct + '%' }} /></div>}
                {!p.crop && <button className="btn small primary" disabled={!plantable(selected)}
                  onClick={() => act('/api/farm/plant', { plot: p.plot, crop: selected }, `נשתל ${boot.items[selected]?.he}!`)}>
                  <Icon name="sprout" size={14} /> שתול {boot.items[selected]?.he}</button>}
                {p.crop && !ready && <button className="btn small r3-water-btn" onClick={() => act('/api/farm/water', { plot: p.plot }, 'הושקה! הגדילה התקצרה')}>
                  <Icon name="drop" size={14} /> השקה</button>}
                {ready && <span className="row wrap tight">
                  <button className="btn small primary" onClick={() => act('/api/farm/harvest', { plot: p.plot }, 'נקצר!')}><Icon name="gift" size={14} /> קצור</button>
                  <button className="btn small" onClick={() => act('/api/farm/harvest', { plot: p.plot, sell: true }, 'נקצר ונמכר!')}>קצור ומכור</button>
                </span>}
              </div>
            );
          })}
        </div>
        <div className="incubator">
          <span className="item-icon big-sprite"><ItemIcon item={boot.items.egg} id="egg" size={52} /></span>
          <div>
            <b>מדגרת ביצים</b>
            <small className="muted block">{!inc?.crop ? `ביצים בתיק: ${eggs} · בקיעה אחרי 10 דקות`
              : incReady ? 'הביצה מוכנה לבקיעה!'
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
      <section className="card farm-manage">
        <SectionTitle icon="sprout">עוזר חווה ושדרוגים</SectionTitle>
        <div className="farm-manage-grid">
          <div className="farm-manage-cell r3-living" style={{ ['--cat' as any]: '#4cbb17' }}>
            <span className="r3-disc"><Icon name="team" size={23} /></span>
            <b>עוזר חווה</b>
            <small>{data.helper?.active
              ? `פעיל עד ${new Date(data.helper.until).toLocaleString('he-IL')} — משקה וקוצר אוטומטית, +${data.helper.yieldBonusPct}% תפוקה`
              : `משקה וקוצר אוטומטית ומוסיף +${data.helper?.yieldBonusPct}% תפוקה ל־${data.helper?.days} ימים`}</small>
            <span className="row wrap">
              {data.helper?.silver > 0 && <button className="btn small primary"
                disabled={boot.user.silver < data.helper.silver}
                onClick={() => act('/api/farm/helper', { currency: 'silver' }, 'העוזר נשכר!')}>
                שכור · {fmt(data.helper.silver)} כסף</button>}
              {data.helper?.gold > 0 && <button className="btn small"
                disabled={boot.user.gold < data.helper.gold}
                onClick={() => act('/api/farm/helper', { currency: 'gold' }, 'העוזר נשכר!')}>
                שכור · {fmt(data.helper.gold)} זהב</button>}
            </span>
          </div>
          <div className="farm-manage-cell r3-living" style={{ ['--cat' as any]: '#b08968' }}>
            <span className="r3-disc"><Icon name="sprout" size={23} /></span>
            <b>ערוגה נוספת</b>
            <small>עכשיו {data.plotCount} מתוך {data.maxPlots} ערוגות</small>
            <div className="progress r3-bar" aria-hidden><i style={{ width: (data.plotCount / Math.max(1, data.maxPlots) * 100) + '%' }} /></div>
            <button className="btn small" disabled={data.plotCount >= data.maxPlots || boot.user.silver < data.upgrades.plotPrice}
              onClick={() => act('/api/farm/upgrade', { kind: 'plot' }, 'נוספה ערוגה!')}>
              {data.plotCount >= data.maxPlots ? 'מקסימום ערוגות' : `הוסף · ${fmt(data.upgrades.plotPrice)} כסף`}</button>
          </div>
          <div className="farm-manage-cell r3-living" style={{ ['--cat' as any]: '#2f7fe0' }}>
            <span className="r3-disc"><Icon name="bolt" size={23} /></span>
            <b>גדילה מהירה</b>
            <small>{data.upgrades.fastGrowth ? 'פעילה — הגידולים גדלים מהר יותר' : `זמן גדילה ×${data.upgrades.fastGrowthMult}`}</small>
            <button className="btn small" disabled={data.upgrades.fastGrowth || boot.user.silver < data.upgrades.fastGrowthPrice}
              onClick={() => act('/api/farm/upgrade', { kind: 'fast' }, 'הגדילה הואצה!')}>
              {data.upgrades.fastGrowth ? 'נרכש ✓' : `שדרג · ${fmt(data.upgrades.fastGrowthPrice)} כסף`}</button>
          </div>
          <div className="farm-manage-cell r3-living" style={{ ['--cat' as any]: '#e6a700' }}>
            <span className="r3-disc"><ItemIcon id="oran-berry" size={36} /></span>
            <b>תפוקה כפולה</b>
            <small>{data.upgrades.doubleYield ? 'פעילה — כל קציר כפול' : 'כל קציר מניב כפול'}</small>
            <button className="btn small" disabled={data.upgrades.doubleYield || boot.user.silver < data.upgrades.doubleYieldPrice}
              onClick={() => act('/api/farm/upgrade', { kind: 'double' }, 'התפוקה הוכפלה!')}>
              {data.upgrades.doubleYield ? 'נרכש ✓' : `שדרג · ${fmt(data.upgrades.doubleYieldPrice)} כסף`}</button>
          </div>
        </div>
        {!!data.sellable?.length && <>
          <SectionTitle icon="cart">מכירת יבול ישירה</SectionTitle>
          <div className="farm-sell-row">
            {data.sellable.map((row: any) => (
              <span key={row.itemId} className="farm-sell-chip">
                <ItemIcon item={boot.items[row.itemId]} id={row.itemId} size={26} />
                {row.he} ×{row.qty} · {fmt(row.sellPrice)} כסף ליחידה
                <button className="btn small" onClick={() => act('/api/farm/sell', { itemId: row.itemId, qty: 1 }, 'נמכר!')}>מכור 1</button>
                <button className="btn small primary" onClick={() => act('/api/farm/sell', { itemId: row.itemId, qty: row.qty }, 'כל היבול נמכר!')}>מכור הכול</button>
              </span>
            ))}
          </div>
        </>}
      </section>
    </div>
  );
}

// ---------------- Town ----------------
const WHEEL_COLORS = ['#f26430', '#2f7fe0', '#ffb020', '#35b26f', '#8b5cf6', '#ef4d7a',
  '#14b8a6', '#f97316', '#3b82f6', '#84cc16', '#ec4899', '#06b6d4'];
const QUEST_COLORS = ['#ffb020', '#2f7fe0', '#35b26f', '#ef4d7a', '#8b5cf6', '#f26430'];
export function TownView({ ctx }: any) {
  const { boot, say, refresh } = ctx;
  const [quests, setQuests] = useState<any[]>([]);
  const [cfg, setCfg] = useState<any>({ dailyBase: 500, dailyStep: 100,
    wheel: [
      { label: '200 כסף', kind: 'silver', amount: 200, itemId: '' },
      { label: '5 פוקדורים', kind: 'item', amount: 5, itemId: 'poke-ball' },
      { label: '1,000 כסף', kind: 'silver', amount: 1000, itemId: '' },
      { label: 'שיקוי־על', kind: 'item', amount: 1, itemId: 'super-potion' },
      { label: '5 זהב', kind: 'gold', amount: 5, itemId: '' },
      { label: 'כדור מעולה', kind: 'item', amount: 1, itemId: 'great-ball' },
    ] });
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
  const prizes: any[] = cfg.wheel?.length ? cfg.wheel : [{ label: 'פרס', kind: 'silver', amount: 0, itemId: '' }];
  // Fresh availability from /api/town/config wins over the bootstrap
  // snapshot, so a just-registered trainer never sees "already spun".
  const wheelAvailable = cfg.wheelAvailable ?? boot.wheelAvailable;
  const prizeIcon = (pr: any, size = 40) => pr.kind === 'item'
    ? <ItemIcon item={boot.items?.[pr.itemId]} id={pr.itemId} size={size} />
    : <CurrencyIcon kind={pr.kind === 'gold' ? 'gold' : pr.kind === 'candies' ? 'candy' : 'silver'} size={size} />;
  const seg = 360 / prizes.length;
  const spin = async () => {
    if (spinning) return;
    setSpinning(true);
    try {
      const r = await api('/api/town/wheel', { body: {} });
      const idx = r.prizeIndex ?? 0;
      setSpinDeg(prev => prev + 1800 + ((360 - (idx * seg + seg / 2)) - (prev % 360) + 360) % 360);
      setTimeout(async () => { await refresh(); load();
        say(r.prizeKind === 'item' ? `זכית בגלגל המזל: ${r.prize}`
            : `זכית בגלגל המזל: +${fmt(r.prizeAmount || 0)} ${r.prizeKind === 'gold' ? 'זהב' : r.prizeKind === 'candies' ? 'ממתקים' : 'כסף'}!`,
          'success', { key: 'wheel',
            image: r.prizeKind === 'item' && r.prizeItemId
              ? itemImage(boot.items?.[r.prizeItemId], r.prizeItemId)
              : itemSprite(r.prizeKind === 'gold' ? 'star-piece' : r.prizeKind === 'candies' ? 'rare-candy' : 'nugget'),
            imageAlt: r.prize });
        setSpinning(false); }, 3400);
    } catch (e: any) { say(e.message, 'error'); setSpinning(false); }
  };
  const streak = boot.user.dailyStreak || 0;
  const nextDay = boot.dailyAvailable ? (streak % 7) + 1 : Math.max(1, streak % 7 || 7);
  const wheelBg = `conic-gradient(${prizes.map((_, i) =>
    `${WHEEL_COLORS[i % WHEEL_COLORS.length]} ${i * seg}deg ${(i + 1) * seg}deg`).join(', ')})`;
  const readyQuests = quests.filter(q => !q.claimed && q.progress >= q.goal).length;
  const claimedQuests = quests.filter(q => q.claimed).length;
  // Daily path fill: how far along the 7-day track the trainer stands.
  const pathPct = Math.round(((boot.dailyAvailable ? nextDay - 1 : nextDay) / 7) * 100);
  return (
    <div className="town-page">
      <section className="guide-hero town-hero2" style={{ ['--tab' as any]: '#ffb020' }}>
        <span className="guide-hero-sparkles" aria-hidden><i /><i /><i /><i /><i /></span>
        <span className="guide-hero-art">
          <img src={artwork(113)} alt="Chansey" onError={(e: any) => e.currentTarget.remove()} /></span>
        <div className="guide-hero-text town-hero-text2">
          <h3>העירייה
            <span className="guide-hero-count"><Icon name="flame" size={15} /> רצף {streak} ימים</span>
          </h3>
          <p>פרסים יומיים, גלגל מזל ומשימות גביע — חזור כל יום כדי להגדיל את הרצף ולהעשיר את הארנק. מסלול הפרס הוא מחזור של 7 ימים שחוזר על עצמו, הרצף עצמו ממשיך לגדול.</p>
          <div className="town-hero-chips2">
            <span><CurrencyIcon kind="silver" size={19} /> <b dir="ltr">{fmt(boot.user.silver)}</b> כסף</span>
            <span><CurrencyIcon kind="gold" size={19} /> <b dir="ltr">{fmt(boot.user.gold)}</b> זהב</span>
            <span className={boot.dailyAvailable ? 'hot' : ''}><Icon name="gift" size={16} />
              {boot.dailyAvailable ? 'הפרס היומי מחכה לך' : 'הפרס היומי נאסף'}</span>
            <span className={wheelAvailable ? 'hot' : ''}><Icon name="sparkle" size={16} />
              {wheelAvailable ? 'סיבוב גלגל חינם זמין' : 'הגלגל סובב היום'}</span>
            {readyQuests > 0 && <span className="hot"><Icon name="trophy" size={16} />
              {readyQuests} משימות מוכנות לאיסוף</span>}
          </div>
        </div>
        <div className="town-hero-pokes2" aria-hidden>
          <img src={artwork(39)} alt="" onError={(e: any) => e.currentTarget.remove()} />
          <img className="coin c1" src={itemSprite('nugget')} alt="" onError={(e: any) => e.currentTarget.remove()} />
          <img className="coin c2" src={itemSprite('star-piece')} alt="" onError={(e: any) => e.currentTarget.remove()} />
        </div>
      </section>

      <div className="town-grid2">
        <section className="card town-stage wheel-stage">
          <div className="town-stage-head">
            <span className="town-disc gold"><img src={itemSprite('star-piece')} alt="" /></span>
            <div><b>גלגל המזל</b><small>סיבוב אחד חינם בכל יום — הפרס נקבע ברגע הסיבוב</small></div>
            <span className={`town-status ${wheelAvailable ? 'on' : ''}`}>
              {spinning ? 'מסתובב…' : wheelAvailable ? 'זמין עכשיו' : 'חזור מחר'}</span>
          </div>
          <div className={`wheel-stage-wrap ${spinning ? 'is-spinning' : ''}`}>
            <span className="wheel-glow" aria-hidden />
            <span className="wheel-bulbs" aria-hidden>
              {Array.from({ length: 16 }).map((_, i) => (
                <i key={i} style={{ transform: `rotate(${i * 22.5}deg) translateY(-184px)`,
                  animationDelay: `${(i % 2) * 0.45}s` }} />))}
            </span>
            <div className="wheel-pointer2" aria-hidden />
            <div className={`wheel wheel2 ${spinning ? 'spinning' : ''}`}
              style={{ background: wheelBg, transform: `rotate(${spinDeg}deg)` }}>
              {prizes.map((p, i) => (
                <span key={i} className="wheel-seg" title={p.label} aria-label={p.label}
                  style={{ transform: `rotate(${i * seg + seg / 2}deg) translateY(-118px) rotate(${-(i * seg + seg / 2) - spinDeg}deg)` }}>
                  <span className="wheel-seg-disc">{prizeIcon(p, 42)}</span>
                </span>
              ))}
            </div>
            <div className="wheel-hub2"><Pokeball size={54} spinning={spinning} /></div>
          </div>
          <div className="wheel-legend">
            {prizes.map((p, i) => (
              <span key={i}><i style={{ background: WHEEL_COLORS[i % WHEEL_COLORS.length] }} />
                {prizeIcon(p, 20)}{p.label}</span>))}
          </div>
          <button className="btn primary big-btn town-cta wheel-cta" disabled={!wheelAvailable || spinning} onClick={spin}>
            {spinning
              ? <><Icon name="sparkle" size={19} /> הגלגל מסתובב…</>
              : wheelAvailable
                ? <><Icon name="sparkle" size={19} /> סובב את הגלגל!</>
                : <><Icon name="check" size={19} /> סובבת היום — חזור מחר</>}
          </button>
        </section>

        <section className="card town-stage daily-stage">
          <div className="town-stage-head">
            <span className="town-disc"><img src={itemSprite('lucky-egg')} alt="" /></span>
            <div><b>פרס יומי</b><small>מסלול של 7 ימים — כל יום שווה יותר מהקודם</small></div>
            <span className={`town-status ${boot.dailyAvailable ? 'on' : ''}`}>
              יום {nextDay} מתוך 7</span>
          </div>
          <div className="daily-path" role="list" aria-label="מסלול הפרס היומי">
            <span className="daily-path-line" aria-hidden>
              <i style={{ width: pathPct + '%' }} /></span>
            {[1, 2, 3, 4, 5, 6, 7].map(d => {
              const state = d < nextDay || (!boot.dailyAvailable && d <= nextDay) ? 'done'
                : d === nextDay && boot.dailyAvailable ? 'next' : '';
              return (
                <div key={d} role="listitem" className={`daily-node ${state} ${d === 7 ? 'crown-day' : ''}`}
                  style={{ ['--i' as any]: d }}>
                  {state === 'next' && <span className="daily-today-tag">היום</span>}
                  <span className="daily-node-disc">
                    <img src={itemSprite(d === 7 ? 'kings-rock' : d >= 5 ? 'star-piece' : 'nugget')} alt=""
                      onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
                    {state === 'done' && <span className="daily-check"><Icon name="check" size={13} /></span>}
                  </span>
                  <small>יום {d}</small>
                  <b dir="ltr">{fmt(Number(cfg.dailyBase) + d * Number(cfg.dailyStep))}</b>
                </div>
              );
            })}
          </div>
          <div className="daily-note">
            <span><Icon name="flame" size={16} /> רצף נוכחי: <b>{streak} ימים</b> · יום {nextDay} במחזור {Math.floor(Math.max(0, streak - (boot.dailyAvailable ? 0 : 1)) / 7) + 1} של 7</span>
            <span><CurrencyIcon kind="silver" size={17} /> מחר הפרס גדל ב־<b dir="ltr">{fmt(Number(cfg.dailyStep))}</b> כסף</span>
            <span><Icon name="crown" size={16} /> יום 7 הוא יום הכתר — הפרס הגדול של השבוע</span>
          </div>
          <button className="btn primary big-btn town-cta daily-cta" disabled={!boot.dailyAvailable}
            onClick={() => act('/api/town/daily', r => `פרס יומי נאסף: +${fmt(r.reward)} כסף! רצף ${r.streak} ימים`)}>
            {boot.dailyAvailable
              ? <><Icon name="gift" size={19} /> אסוף את הפרס של היום</>
              : <><Icon name="check" size={19} /> נאסף היום — נתראה מחר</>}
          </button>
        </section>
      </div>

      <section className="card town-quests">
        <div className="town-stage-head quests-head">
          <span className="town-disc gold"><img src={itemSprite('gold-bottle-cap')} alt="" /></span>
          <div><b>משימות יומיות</b>
            <small>השלם משימות, מלא את מד הגביע ואסוף את הפרס לפני חצות</small></div>
          {quests.length > 0 && (
            <span className="town-status on">{claimedQuests}/{quests.length} נאספו</span>)}
        </div>
        <div className="quest-grid2">
          {quests.map((q, i) => {
            const done = q.progress >= q.goal;
            const pct = Math.min(100, Math.round(q.progress / Math.max(1, q.goal) * 100));
            return (
              <div key={q.id} className={`quest-trophy ${q.claimed ? 'claimed' : done ? 'ready' : ''}`}
                style={{ ['--cat' as any]: QUEST_COLORS[i % QUEST_COLORS.length], ['--i' as any]: i }}>
                {done && !q.claimed && <span className="quest-ribbon">מוכן לאיסוף</span>}
                {q.claimed && <span className="quest-ribbon done-ribbon">נאסף</span>}
                <div className="quest-trophy-top">
                  <span className="quest-disc">
                    <Icon name={q.claimed ? 'check' : done ? 'gift' : 'trophy'} size={26} /></span>
                  <b>{q.he}</b>
                </div>
                <div className="quest-progress">
                  <div className="progress quest-bar"><i style={{ width: pct + '%' }} /></div>
                  <span className="quest-pct" dir="ltr">{pct}%</span>
                </div>
                <div className="quest-meta2">
                  <span dir="ltr">{q.progress} / {q.goal}</span>
                  <span className="quest-reward2">פרס
                    <CurrencyIcon kind="silver" size={17} /><b dir="ltr">{fmt(q.reward)}</b></span>
                </div>
                <button className="btn primary quest-claim" disabled={q.claimed || !done}
                  onClick={() => act(`/api/town/quests/${q.id}/claim`, r => `משימה הושלמה: +${fmt(r.reward)} כסף!`)}>
                  {q.claimed
                    ? <><Icon name="check" size={16} /> נאסף</>
                    : done
                      ? <><Icon name="gift" size={16} /> אסוף פרס</>
                      : <>בתהליך · עוד {Math.max(0, q.goal - q.progress)}</>}
                </button>
              </div>
            );
          })}
        </div>
        {quests.length === 0 && <p className="muted center">טוען משימות…</p>}
      </section>
    </div>
  );
}

// ---------------- News / Winter / MoveMaster / PowerCalc / Workshop ----------------
// Category identity for news: color, artwork and a real item sprite each.
// NEWS_CAT_HE labels carry a leading emoji — strip it, sprites do the talking.
const NEWS_CAT_META: any = {
  all: { color: '#7b5ea7', art: 151, item: 'poke-ball', sub: 'כל העדכונים' },
  news: { color: '#2f7fe0', art: 279, item: 'town-map', sub: 'הכרזות מההנהלה' },
  changelog: { color: '#f26430', art: 479, item: 'metal-coat', sub: 'מה חדש במשחק' },
  daily: { color: '#35b26f', art: 133, item: 'lucky-egg', sub: 'טיפים ועדכון יומי' },
};
const NEWS_ART = [151, 25, 133, 448, 94, 39, 143, 6];
const newsCatLabel = (cat: string) =>
  String(NEWS_CAT_HE[cat] || NEWS_CAT_HE.news || cat).replace(/^[^\u0590-\u05FF]+/, '');
const newsCatMeta = (cat: string) => NEWS_CAT_META[cat] || NEWS_CAT_META.news;
const NEWS_PER_PAGE = 9;
const COMMENTS_PER_PAGE = 10;

export function NewsView({ ctx, initialPostId, onInitialConsumed }: any) {
  const { boot, say, openProfile } = ctx;
  const isAdmin = isStaffUser(boot?.user); // staff moderation
  const [news, setNews] = useState<any[] | null>(null);
  const [newsError, setNewsError] = useState('');
  const [openPost, setOpenPost] = useState<any>(null);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState('');
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [category, setCategory] = useState('all');
  const [page, setPage] = useState(1);
  const [commentsPage, setCommentsPage] = useState(1);
  // Never swallow a load failure as "אין חדשות עדיין" — that hid a real
  // server error while admin showed 4 existing posts.
  const load = (cat = category) => api('/api/news' + (cat !== 'all' ? '?category=' + cat : ''))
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
    setCommentsPage(1);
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
      setReply(''); say('התגובה פורסמה', 'success', { key: 'news-comment' });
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
    const meta = newsCatMeta(n.category);
    const commentPages = Math.max(1, Math.ceil(comments.length / COMMENTS_PER_PAGE));
    const safeCommentsPage = Math.min(commentsPage, commentPages);
    const shownComments = comments.slice(
      (safeCommentsPage - 1) * COMMENTS_PER_PAGE, safeCommentsPage * COMMENTS_PER_PAGE);
    return (
      <div className="news-page">
        <button className="news-back" onClick={() => { setOpenPost(null); load(); }}>
          <Icon name="news" size={16} /> חזרה לכל החדשות</button>
        <article className="card news-full2" style={{ ['--cat' as any]: meta.color }}>
          <header className="news-full-banner">
            <span className="news-full-ghost" aria-hidden>
              <img src={artwork(meta.art)} alt="" onError={(e: any) => e.currentTarget.remove()} /></span>
            <span className="guide-hero-sparkles" aria-hidden><i /><i /><i /><i /><i /></span>
            <div className="news-full-banner-text">
              <div className="news-full-tags">
                <span className="news-cat-tag">
                  <img src={itemSprite(meta.item)} alt="" />{newsCatLabel(n.category)}</span>
                {n.pinned ? <span className="news-pin-tag"><Icon name="star" size={13} /> מוצמד</span> : null}
                {n.locked ? <span className="news-pin-tag"><Icon name="lock" size={13} /> נעול לתגובות</span> : null}
                <time>{fmtDate(n.created_at)}</time>
              </div>
              <h2>{n.title}</h2>
              <p className="news-full-meta">
                <span><Icon name="chat" size={15} /> {comments.length} תגובות</span>
                <span><Icon name="news" size={15} /> חדשות העולם</span>
              </p>
            </div>
            <span className="news-full-art" aria-hidden>
              <img src={artwork(meta.art)} alt="" onError={(e: any) => e.currentTarget.remove()} /></span>
          </header>
          <RichBody html={n.body} className="news-full-body2" />
          <div className="news-comments-head2">
            <span className="town-disc"><Icon name="chat" size={22} /></span>
            <div><b>תגובות המאמנים</b><small>שיחה פתוחה — בלי ספוילרים, עם כבוד</small></div>
            <span className="town-status on">{comments.length} תגובות</span>
          </div>
          {commentsLoading && <p className="muted news-no-comments">טוען תגובות…</p>}
          {commentsError && (
            <p className="muted news-no-comments">לא הצלחנו לטעון תגובות: {commentsError}{' '}
              <button className="btn small" onClick={refreshPost}>נסה שוב</button></p>)}
          {!commentsLoading && !commentsError && comments.length === 0 &&
            <div className="news-empty-comments">
              <img src={artwork(39)} alt="" onError={(e: any) => e.currentTarget.remove()} />
              <p>עדיין אין תגובות — היה הראשון להגיב!</p>
            </div>}
          <div className="news-comments-list">
            {shownComments.map((c: any) => (
              <div key={c.id} className={`news-comment2 ${c.isAdmin ? 'from-admin' : ''}`}>
                <button className="profile-link news-comment-avatar" title="לפרופיל"
                  onClick={() => c.account && openProfile(c.account)}>
                  <ProfileAvatar boot={boot} user={c} size={44} /></button>
                <div className="news-comment-bubble">
                  <div className="news-comment-top">
                    <button className="profile-link" onClick={() => c.account && openProfile(c.account)}>
                      <b>{c.username}</b></button>
                    <RoleTag role={c.role} isAdmin={c.isAdmin} />
                    <small className="muted">{timeAgo(c.created_at)}</small>
                    {(c.mine || isAdmin) && (
                      <button className="btn small danger news-comment-del" onClick={() => deleteComment(c)}>
                        מחק</button>)}
                  </div>
                  <RichBody html={c.body} />
                </div>
              </div>
            ))}
          </div>
          {comments.length > COMMENTS_PER_PAGE && (
            <Pager page={safeCommentsPage} pages={commentPages} total={comments.length}
              perPage={COMMENTS_PER_PAGE} setPage={setCommentsPage} />)}
          {n.locked && !isAdmin
            ? <div className="locked-note2"><Icon name="lock" size={18} />
                הפוסט נעול לתגובות על ידי המנהל.</div>
            : <div className="news-composer">
              {n.locked && <div className="locked-note2"><Icon name="lock" size={18} />
                הפוסט נעול — כאיש צוות אתה עדיין יכול להגיב.</div>}
              <div className="news-composer-head">
                <Icon name="chat" size={17} /><b>כתוב תגובה</b>
                <small>אפשר לעצב, להדגיש ולהוסיף תמונה</small>
              </div>
              <RichEditor value={reply} placeholder="כתוב תגובה מעוצבת…"
                minHeight={90} onChange={setReply} />
              <div className="news-composer-foot">
                <button className="btn primary news-send"
                  disabled={busy || (!richTextOf(reply) && !/<img/i.test(reply))} onClick={sendReply}>
                  {busy ? 'שולח…' : <><Icon name="chat" size={16} /> שלח תגובה</>}</button>
              </div>
            </div>}
        </article>
      </div>
    );
  }
  const allNews = news || [];
  const pages = Math.max(1, Math.ceil(allNews.length / NEWS_PER_PAGE));
  const safePage = Math.min(page, pages);
  const shownNews = allNews.slice((safePage - 1) * NEWS_PER_PAGE, safePage * NEWS_PER_PAGE);
  const totalComments = allNews.reduce((s, n) => s + (Number(n.comments) || 0), 0);
  const pinnedCount = allNews.filter(n => n.pinned).length;
  return (
    <div className="news-page">
      <section className="guide-hero news-hero2" style={{ ['--tab' as any]: '#2f7fe0' }}>
        <span className="guide-hero-ghost" aria-hidden>
          <img src={artwork(279)} alt="" onError={(e: any) => e.currentTarget.remove()} /></span>
        <span className="guide-hero-sparkles" aria-hidden><i /><i /><i /><i /><i /></span>
        <span className="guide-hero-art">
          <img src={itemSprite('town-map')} alt="" onError={(e: any) => e.currentTarget.remove()} /></span>
        <div className="guide-hero-text">
          <h3>חדשות העולם
            {news !== null && <span className="guide-hero-count">{allNews.length} פוסטים</span>}
          </h3>
          <p>עדכונים, אירועים וטיפים מצוות המשחק — לחץ על פוסט כדי לקרוא ולהגיב.</p>
          <div className="town-hero-chips2">
            <span><Icon name="chat" size={16} /> <b dir="ltr">{fmt(totalComments)}</b> תגובות</span>
            {pinnedCount > 0 && <span className="hot"><Icon name="star" size={16} />
              {pinnedCount} פוסטים מוצמדים</span>}
            {allNews[0] && <span><Icon name="news" size={16} />
              העדכון האחרון: {fmtDate(allNews[0].created_at)}</span>}
          </div>
        </div>
      </section>
      <div className="guide-nav news-nav">
        {[['all', 'הכול'], ['news', newsCatLabel('news')],
          ['changelog', newsCatLabel('changelog')], ['daily', newsCatLabel('daily')]]
          .map(([id, label]: any, i: number) => {
            const meta = newsCatMeta(id);
            return (
              <button key={id} className={`guide-nav-card ${category === id ? 'active' : ''}`}
                style={{ ['--tab' as any]: meta.color, ['--i' as any]: i }}
                onClick={() => { setCategory(id); setPage(1); load(id); }}>
                <span className="guide-nav-art"><img src={itemSprite(meta.item)} alt="" loading="lazy"
                  onError={(e: any) => { e.currentTarget.style.display = 'none'; }} /></span>
                <span className="guide-nav-text"><b>{label}</b><small>{meta.sub}</small></span>
                {category === id && news !== null &&
                  <span className="guide-nav-count">{allNews.length}</span>}
              </button>
            );
          })}
      </div>
      <div className="news-grid2">
        {shownNews.map((n, i) => {
          const meta = newsCatMeta(n.category);
          const isLatest = safePage === 1 && i === 0 && category === 'all';
          return (
            <article key={n.id}
              className={`news-card2 ${isLatest ? 'latest' : ''} ${n.pinned ? 'pinned' : ''}`}
              style={{ ['--cat' as any]: meta.color, ['--i' as any]: i }}
              role="button" tabIndex={0} aria-label={`פתח פוסט: ${n.title}`}
              onClick={() => open(n)}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(n); } }}>
              <div className="news-card-banner">
                <img className="news-card-art" src={artwork(NEWS_ART[(Number(n.id) || i) % NEWS_ART.length])}
                  alt="" loading="lazy" onError={(e: any) => e.currentTarget.remove()} />
                <span className="news-cat-tag">
                  <img src={itemSprite(meta.item)} alt="" />{newsCatLabel(n.category)}</span>
                {isLatest && <span className="news-ribbon">הכי חדש</span>}
                {!isLatest && n.pinned ? <span className="news-ribbon pin">מוצמד</span> : null}
              </div>
              <div className="news-card-body">
                <div className="news-card-meta">
                  <time>{fmtDate(n.created_at)}</time>
                  <span><Icon name="chat" size={14} /> {n.comments || 0} תגובות</span>
                  {n.locked ? <span><Icon name="lock" size={13} /> נעול</span> : null}
                </div>
                <h3>{n.title}</h3>
                <p className="news-excerpt2">{n.preview || richTextOf(n.body).slice(0, 220)}</p>
                <div className="news-card-foot">
                  <button type="button" className="btn primary news-open2"
                    onClick={e => { e.stopPropagation(); open(n); }}>
                    קרא והגב <span aria-hidden>←</span></button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {news !== null && !newsError && allNews.length > NEWS_PER_PAGE && (
        <Pager page={safePage} pages={pages} total={allNews.length}
          perPage={NEWS_PER_PAGE} setPage={setPage} />)}
      {news === null && <Empty icon="news" text="טוען חדשות…" />}
      {newsError && <Empty icon="alert" text={`לא הצלחנו לטעון את החדשות: ${newsError}`}>
        <button className="btn primary" onClick={() => load()}>נסה שוב</button></Empty>}
      {news !== null && !newsError && allNews.length === 0 &&
        <Empty icon="news" text={category === 'all' ? 'אין חדשות עדיין' : `אין פוסטים בקטגוריה ${newsCatLabel(category)} עדיין`} />}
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
            try { const r = await api('/api/winter/claim', { body: {} }); await refresh(); say(`+${r.candies} ממתקים ו־${r.cookies} עוגיות חורף!`, 'success',
            { key: 'winter', image: itemImage(boot.items?.['winter-cookie'], 'winter-cookie') }); }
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
  const [mine, setMine] = useState<any>(null);
  const [pokemonId, setPokemonId] = useState(boot.team[0]?.id || '');
  const [data, setData] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('level');
  const [confirmMove, setConfirmMove] = useState<any>(null);
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [search, filter, sort, pokemonId]);
  const [replaceMove, setReplaceMove] = useState('');
  const [busy, setBusy] = useState(false);
  const loadMine = () => api('/api/pokemon').then(setMine).catch(() => {});
  const loadData = async (id: string) => {
    if (!id) { setData(null); return; }
    try { setData(await api('/api/move-master?pokemonId=' + id)); }
    catch (e: any) { say(e.message, 'error'); setData(null); }
  };
  useEffect(() => { refresh(); loadMine(); }, []);
  useEffect(() => { setData(null); loadData(pokemonId); }, [pokemonId]);
  const allMine = mine ? [...mine.team, ...mine.pc] : boot.team;
  const selected = data?.pokemon || allMine.find((p: any) => p.id === pokemonId) || allMine[0];
  if (!selected) return <Empty icon="cap" text="אין פוקימונים עדיין" />;
  const prices = data?.prices || { teach: 1000, relearn: 500, forget: 200, reorder: 0 };
  const current: any[] = data?.current || selected.moves.map((m: string) => ({ move: m }));
  const library: any[] = data?.library || [];
  const displayMoves: string[] = selected.moves;
  const moveInfo = (name: string) =>
    current.find(m => m.move === name) || library.find(m => m.move === name) || { move: name };
  const mainType = (selected.types || [])[0] || 'normal';
  const accent = TYPE_COLOR[mainType] || '#4da3ff';
  const visible = library
    .filter(m => {
      if (search && !moveHe(m.move).toLowerCase().includes(search.toLowerCase()) && !m.move.includes(search.toLowerCase())) return false;
      if (filter === 'damage' && !m.power) return false;
      if (filter === 'status' && m.power) return false;
      if (filter === 'stab' && (!m.power || !selected.types.includes(m.type))) return false;
      if (filter === 'ready' && (m.known || m.level > selected.level)) return false;
      if (filter === 'relearn' && !m.relearnable) return false;
      if (filter === 'new' && m.known) return false;
      return true;
    })
    .sort((a, b) => sort === 'power' ? (b.power || 0) - (a.power || 0)
      : sort === 'name' ? moveHe(a.move).localeCompare(moveHe(b.move))
      : a.level - b.level || (b.power || 0) - (a.power || 0));
  const MM_PER_PAGE = 18;
  const mmPages = Math.max(1, Math.ceil(visible.length / MM_PER_PAGE));
  const mmPage = Math.min(page, mmPages);
  const visiblePage = visible.slice((mmPage - 1) * MM_PER_PAGE, mmPage * MM_PER_PAGE);
  const after = async (msg: string) => {
    await Promise.all([refresh(), loadMine(), loadData(selected.id)]);
    say(msg, 'success', { key: 'move-master', image: pokemonImage(selected), imageAlt: pname(selected) });
  };
  const teach = async () => {
    if (!confirmMove || busy) return;
    setBusy(true);
    try {
      const r = await api('/api/move-master/teach', { body: {
        pokemonId: selected.id, move: confirmMove.move,
        replaceMove: selected.moves.length >= 4 ? replaceMove : undefined,
      } });
      setConfirmMove(null);
      await after(`${pname(selected)} ${r.relearn ? 'נזכר ב' : 'למד את '}${moveHe(confirmMove.move)}! (${fmt(r.price)} כסף)`);
    } catch (e: any) { say(e.message, 'error'); }
    setBusy(false);
  };
  const forget = async (name: string) => {
    if (busy) return;
    if (!await confirmDialog(`להשכיח את ${moveHe(name)} מ${pname(selected)} תמורת ${fmt(prices.forget)} כסף? אפשר להזכיר אותו אחר כך במאסטר.`,
      { confirmText: 'השכח מהלך' })) return;
    setBusy(true);
    try {
      await api('/api/move-master/forget', { body: { pokemonId: selected.id, move: name } });
      await after(`${pname(selected)} שכח את ${moveHe(name)}`);
    } catch (e: any) { say(e.message, 'error'); }
    setBusy(false);
  };
  const moveSlot = async (index: number, dir: number) => {
    const order = [...displayMoves];
    const j = index + dir;
    if (j < 0 || j >= order.length || busy) return;
    [order[index], order[j]] = [order[j], order[index]];
    setBusy(true);
    try {
      await api('/api/move-master/reorder', { body: { pokemonId: selected.id, order } });
      await after('סדר המהלכים עודכן');
    } catch (e: any) { say(e.message, 'error'); }
    setBusy(false);
  };
  const classHe = (m: any) => !m.power ? 'סטטוס' : m.cls === 'special' ? 'מיוחד' : 'פיזי';
  const moveCard = (m: any) => {
    const c = TYPE_COLOR[m.type] || '#888';
    const stab = !!m.power && selected.types.includes(m.type);
    const locked = m.level > selected.level;
    return (
      <article key={m.move} className={`mm-move ${m.known ? 'known' : ''} ${m.relearnable ? 'relearnable' : ''}`}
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
        {m.known
          ? <span className="mm-known-tag"><Icon name="check" size={15} /> כבר ידוע</span>
          : <button className="btn mm-teach" disabled={boot.user.silver < m.price || busy}
              onClick={() => { setConfirmMove(m); setReplaceMove(selected.moves[0] || ''); }}>
              {m.relearnable ? 'הזכר מהלך' : locked ? 'למד מוקדם' : 'למד מהלך'}
              <span className="mm-price"><CurrencyIcon kind="silver" size={16} /> {fmt(m.price)}</span>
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
          <p>למד מהלכים חדשים, הזכר מהלכים שנשכחו, השכח וסדר את הסט של {pname(selected)}.
            לימוד {fmt(prices.teach)} כסף · הזכרה {fmt(prices.relearn)} · השכחה {fmt(prices.forget)}
            {prices.reorder ? ` · סידור ${fmt(prices.reorder)}` : ' · סידור חינם'}.</p>
          <div className="field-hero-chips">
            <span><CurrencyIcon kind="silver" size={16} /> יש לך {fmt(boot.user.silver)} כסף</span>
            <span><Icon name="bolt" size={15} /> {data ? library.length : '…'} מהלכים ב־learnset</span>
            <span><Icon name="check" size={15} /> יודע {displayMoves.length}/4</span>
            <span><Icon name="sparkle" size={15} /> {data?.relearnable?.length || 0} להזכרה</span>
          </div>
        </div>
        <PokeImg p={selected} className="mm-hero-mon" alt="" />
        <img className="mm-hero-trainer" src={trainerSprite('sabrina')} alt="" loading="lazy"
          onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
      </section>

      <section className="card mm-team-card">
        <SectionTitle icon="team">בחר פוקימון (צוות ו־PC)</SectionTitle>
        <div className="mm-team-row">
          {allMine.map((p: any) => (
            <button key={p.id} className={`mm-team-pick ${selected.id === p.id ? 'active' : ''}`}
              style={{ ['--move' as any]: TYPE_COLOR[(p.types || [])[0]] || '#4da3ff' }}
              onClick={() => setPokemonId(p.id)}>
              <span className="mm-pick-art"><PokeImg p={p} alt="" loading="lazy" /></span>
              <b>{pname(p)}</b>
              <small>Lv.{p.level} · {p.moves.length}/4 מהלכים · {p.location === 'team' ? 'צוות' : 'PC'}</small>
              <TypeBadges types={p.types} />
              {selected.id === p.id && <span className="mm-pick-check"><Icon name="check" size={13} /></span>}
            </button>
          ))}
        </div>
      </section>

      <section className="card mm-current-card">
        <SectionTitle icon="bolt">המהלכים הנוכחיים של {pname(selected)}</SectionTitle>
        <p className="muted">סדר בחצים (הראשון הוא המהלך המוביל), או השכח מהלך כדי לפנות מקום. אי אפשר לשכוח את המהלך האחרון.</p>
        <div className="mm-current-grid">
          {[0, 1, 2, 3].map(i => {
            const name = displayMoves[i];
            if (!name) return (
              <div key={i} className="mm-slot empty"><Pokeball size={34} /><b>משבצת פנויה</b><small>למד מהלך חדש למטה</small></div>
            );
            const m = moveInfo(name);
            const c = TYPE_COLOR[m.type] || '#888';
            return (
              <div key={name} className="mm-slot" style={{ ['--move' as any]: c }}>
                <span className="mm-slot-num">{i + 1}</span>
                <b>{moveHe(name)}</b>
                <small>{m.type ? `${TYPE_HE[m.type] || m.type} · ${classHe(m)}` : 'מהלך מיוחד'}</small>
                <span className="mm-slot-stats">
                  {m.power ? <span>עוצמה {m.power}</span> : <span>סטטוס</span>}
                  {m.accuracy ? <span>דיוק {m.accuracy}%</span> : null}
                  {m.pp ? <span>PP {m.pp}</span> : null}
                </span>
                <span className="mm-slot-actions">
                  <button className="btn small ghost" disabled={i === 0 || busy} title="הזז קדימה"
                    onClick={() => moveSlot(i, -1)}>↑</button>
                  <button className="btn small ghost" disabled={i >= displayMoves.length - 1 || busy} title="הזז אחורה"
                    onClick={() => moveSlot(i, 1)}>↓</button>
                  <button className="btn small ghost danger" disabled={displayMoves.length <= 1 || busy}
                    title={`השכח תמורת ${fmt(prices.forget)} כסף`} onClick={() => forget(name)}>
                    השכח · {fmt(prices.forget)}</button>
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="card mm-library">
        <div className="mm-toolbar">
          <SearchBox className="mm-search" value={search} onChange={setSearch}
            placeholder="חיפוש מהלך… (למשל Ember)" />
          <div className="chips">
            {[['all','הכול'],['relearn','להזכרה'],['ready','מוכן ללימוד'],['damage','התקפה'],['status','סטטוס'],['stab','STAB'],['new','טרם נלמד']].map(([id, label]: any) => (
              <button key={id} className={`chip btn-chip ${filter === id ? 'active' : ''}`} onClick={() => setFilter(id)}>{label}</button>
            ))}
          </div>
          <FancySelect label="מיון" icon="sword" value={sort} onChange={setSort} options={[
            { value: 'level', label: 'רמת לימוד' }, { value: 'power', label: 'עוצמה' },
            { value: 'name', label: 'שם' }]} />
        </div>
        {!data && <p className="muted center">טוען את ספריית המהלכים…</p>}
        {data && visible.length === 0 && <Empty icon="search" text="אין מהלכים שמתאימים לחיפוש או לסינון הזה" />}
        <div className="mm-grid">{visiblePage.map(moveCard)}</div>
        {data && visible.length > 0 && (
          <GuidePager page={mmPage} pages={mmPages} total={visible.length} perPage={MM_PER_PAGE}
            setPage={setPage} color={accent} />)}
      </section>

      {confirmMove && (
        <Modal title={`${confirmMove.relearnable ? 'להזכיר' : 'ללמד'} את ${pname(selected)} את ${moveHe(confirmMove.move)}?`}
          onClose={() => setConfirmMove(null)}>
          <div className="mm-confirm">
            <div className="mm-confirm-head" style={{ ['--move' as any]: TYPE_COLOR[confirmMove.type] || '#888' }}>
              <PokeImg p={selected} alt="" />
              <div>
                <b>{moveHe(confirmMove.move)}</b>
                <small>{TYPE_HE[confirmMove.type] || confirmMove.type} · {classHe(confirmMove)}
                  {confirmMove.power ? ` · עוצמה ${confirmMove.power}` : ''}
                  {confirmMove.accuracy ? ` · דיוק ${confirmMove.accuracy}%` : ''}
                  {confirmMove.pp ? ` · PP ${confirmMove.pp}` : ''} · נלמד ברמה {confirmMove.level}</small>
              </div>
              <span className="mm-price big"><CurrencyIcon kind="silver" size={19} /> {fmt(confirmMove.price)}</span>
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
                {busy ? 'מלמד…' : <>אישור · {fmt(confirmMove.price)} כסף</>}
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
  const STAT_COLOR: any = { hp: '#ff6b6b', atk: '#f26430', def: '#ffb020', spa: '#b06ee8', spd: '#4da3ff', spe: '#3ddc84' };
  const total = sp ? Object.keys(STAT_HE).reduce((n, k) => n + calc(k, iv), 0) : 0;
  return (
    <div className="r3-page">
      <PageHero theme="powercalc" color="#57b6ff" kicker="מעבדת הסטטים"
        title="מחשבון עוצמה"
        sub="סטטים לפי מין, רמה ו-IV — הזז את המחוונים וראה את המספרים חיים"
        art={sp ? (sp.artwork || sp.sprite) : undefined}>
        <HeroChip icon="bolt" hot>רמה <b dir="ltr">{level}</b></HeroChip>
        <HeroChip icon="target">IV <b dir="ltr">{iv}/31</b></HeroChip>
        {sp && <HeroChip icon="trophy">סך סטטים <b dir="ltr">{fmt(total)}</b></HeroChip>}
        {sp && <HeroChip icon="star">BST <b dir="ltr">{sp.bst}</b> · דירוג <b dir="ltr">{detail.rank}/{detail.total}</b></HeroChip>}
      </PageHero>
      <section className="card r3-calc">
        <div className="calc-controls r3-calc-controls">
          <label><span><Icon name="search" size={15} /> חיפוש מין (שם באנגלית, למשל Pikachu)</span>
            <input placeholder="Pikachu / Charizard / Eevee…" value={query} onChange={e => setQuery(e.target.value)} /></label>
          <label><span><Icon name="target" size={15} /> או מספר מין (1–1025)</span>
            <input type="number" min={1} max={1025} value={id} onChange={e => { setId(Number(e.target.value)); setQuery(''); }} /></label>
          <label className="r3-range"><span>רמה <b dir="ltr">{level}</b></span>
            <input type="range" min={1} max={100} value={level} onChange={e => setLevel(Number(e.target.value))} />
            <span className="r3-range-presets">{[5, 50, 100].map(n => (
              <button key={n} type="button" className={`chip btn-chip ${level === n ? 'active' : ''}`}
                onClick={() => setLevel(n)} dir="ltr">Lv.{n}</button>))}</span></label>
          <label className="r3-range"><span>IV <b dir="ltr">{iv}/31</b></span>
            <input type="range" min={0} max={31} value={iv} onChange={e => setIv(Number(e.target.value))} />
            <span className="r3-range-presets">{[0, 15, 31].map(n => (
              <button key={n} type="button" className={`chip btn-chip ${iv === n ? 'active' : ''}`}
                onClick={() => setIv(n)} dir="ltr">IV {n}</button>))}</span></label>
        </div>
        {sp ? (
          <div className="detail-grid r3-calc-grid">
            <div className="detail-side r3-calc-stage"
              style={{ ['--cat' as any]: TYPE_COLOR[(sp.types || [])[0]] || '#57b6ff' }}>
              <span className="r3-calc-ring" aria-hidden />
              <PokeImg p={sp} className="detail-img" alt="" />
              <h3><span dir="ltr">#{sp.id}</span> {speciesName(sp)}</h3>
              <TypeBadges types={sp.types} />
              <div className="r3-calc-kpis">
                <span><small>BST</small><b dir="ltr">{sp.bst}</b></span>
                <span><small>דירוג</small><b dir="ltr">{detail.rank}/{detail.total}</b></span>
                <span><small>סך ברמה {level}</small><b dir="ltr">{fmt(total)}</b></span>
              </div>
            </div>
            <div className="detail-main">
              <div className="iv-bars r3-calc-bars">
                {Object.keys(STAT_HE).map(k => (
                  <div key={k} className="iv-row r3-calc-row" style={{ ['--cat' as any]: STAT_COLOR[k] }}>
                    <span>{STAT_HE[k]}</span>
                    <div className="progress r3-bar"><i style={{ width: Math.min(100, calc(k, iv) / 3) + '%',
                      background: `linear-gradient(90deg, ${STAT_COLOR[k]}, ${STAT_COLOR[k]}cc)` }} /></div>
                    <b dir="ltr">{calc(k, iv)}</b>
                    <span className="muted">טווח <bdi dir="ltr">{calc(k, 0)}–{calc(k, 31)}</bdi>
                      {' '}· בסיס <bdi dir="ltr">{sp.base[k]}</bdi></span></div>
                ))}
              </div>
              <p className="muted r3-farm-note"><Icon name="info" size={15} /> החישוב לפי נוסחת המשחק (בסיס + IV + רמה), בלי תיקון מצב ובלי EV.</p>
            </div>
          </div>
        ) : <Empty icon="calc" text="המין לא נמצא במאגר עדיין (הסנכרון רץ ברקע)." />}
      </section>
    </div>
  );
}
export function WorkshopView({ ctx }: any) {
  const { boot, say, refresh, go } = ctx;
  const [data, setData] = useState<any>(null);
  const [qty, setQty] = useState<any>({});
  const [, setTick] = useState(0);
  const load = () => api('/api/workshop').then(setData)
    .catch((e: any) => say(e.message, 'error'));
  useEffect(() => {
    load();
    const t = setInterval(() => setTick(x => x + 1), 1000);
    const t2 = setInterval(load, 15000);
    return () => { clearInterval(t); clearInterval(t2); };
  }, []);
  if (!data) return <p className="muted">טוען סדנה…</p>;
  const owned = (id: string) => (data.inventory || boot.inventory)
    .find((i: any) => i.itemId === id)?.qty || 0;
  const act = async (path: string, body: any, msg: string) => {
    try {
      const r = await api(path, { body });
      if (r.workshop) setData(r.workshop); else await load();
      await refresh();
      say(r.collected
        ? `אספת ${r.collected.map((c: any) => `${c.he} ×${c.qty}`).join(', ')} לתיק!`
        : r.readyAt ? `הייצור התחיל — מוכן בעוד ${Math.max(1, Math.ceil((r.readyAt - Date.now()) / 60000))} דקות`
        : msg, 'success',
        { image: r.collected?.[0] ? itemImage(boot.items[r.collected[0].itemId], r.collected[0].itemId) : undefined });
      return r;
    } catch (e: any) { say(e.message, 'error'); }
  };
  const fmtMinutes = (m: number) => m <= 0 ? 'מיידי'
    : m < 1 ? `${Math.round(m * 60)} שניות`
    : m === 1 ? 'דקה' : `${Math.round(m * 10) / 10} דקות`;
  const readyJobs = data.jobs.filter((j: any) => j.readyAt <= Date.now());
  return (
    <div className="r3-page">
      <PageHero theme="workshop" color="#e2bf65" kicker="הסדנה של קורט"
        title="אפריקורנים הופכים לכדורים מיוחדים"
        sub="בחר מתכון, שים בתור הייצור, ואסוף כשהכדור מוכן — הייצור לוקח זמן">
        <HeroChip img={itemSprite('nugget')} hot>יש לך {fmt(boot.user.silver)} כסף</HeroChip>
        <HeroChip icon="hammer">רמת סדנה <b dir="ltr">{data.level}/3</b></HeroChip>
        <HeroChip icon="list">תור ייצור <bdi dir="ltr">{data.jobs.length}/{data.queueMax}</bdi></HeroChip>
        {readyJobs.length > 0 && <HeroChip icon="gift" hot>{readyJobs.length} מוכנים לאיסוף!</HeroChip>}
      </PageHero>
      <section className="card r3-workshop-level">
        <span className="r3-disc"><Icon name="hammer" size={23} /></span>
        <div className="r3-workshop-level-main">
          <b>רמת הסדנה {data.level} מתוך 3</b>
          <div className="progress r3-bar" aria-hidden><i style={{ width: (data.level / 3 * 100) + '%' }} /></div>
          <small className="muted">{data.level < 3
            ? `שדרוג לרמה ${data.level + 1} מקצר את זמן הייצור ב־20%`
            : 'הסדנה ברמה המקסימלית — הייצור הכי מהיר'}</small>
        </div>
        <span className="r3-level-pips" aria-hidden>{[1, 2, 3].map(n => (
          <i key={n} className={n <= data.level ? 'on' : ''} />))}</span>
      </section>
      {!data.enabled && <section className="card"><Empty icon="hammer" text="הסדנה מושבתת כרגע על ידי המנהל" /></section>}
      <section className="card workshop-materials r3-workshop-materials">
        <SectionTitle icon="sprout">מלאי אפריקורנים</SectionTitle>
        <div className="berry-row">
          {data.apricorns.map((a: any) => (
            <span key={a.id} className="berry-choice static">
              <ItemIcon item={boot.items[a.id]} id={a.id} size={44} />
              <b>{a.he}</b>
              <span className="qty-tag">בתיק <span dir="ltr">×{owned(a.id)}</span></span>
            </span>
          ))}
        </div>
        <p className="muted r3-farm-note"><Icon name="info" size={15} /> אפריקורנים גדלים בעצי החווה, נופלים מקרבות פרא ונקנים בחנות.
          <button className="btn small ghost" onClick={() => go('farm')}><Icon name="sprout" size={13} /> לחווה</button>
          <button className="btn small ghost" onClick={() => go('shop')}><Icon name="cart" size={13} /> לחנות</button></p>
        {data.level < 3
          ? <button className="btn" disabled={boot.user.silver < data.upgradePrice}
              onClick={() => act('/api/workshop/upgrade', {}, `הסדנה שודרגה לרמה ${data.level + 1} — הייצור מהיר יותר!`)}>
              שדרג סדנה לרמה {data.level + 1} (זמן ייצור −20%) · {fmt(data.upgradePrice)} כסף</button>
          : <span className="chip"><Icon name="crown" size={14} /> הסדנה ברמה המקסימלית — הייצור הכי מהיר</span>}
      </section>

      <section className="card workshop-queue r3-workshop-queue">
        <SectionTitle icon="hammer">תור הייצור ({data.jobs.length}/{data.queueMax})</SectionTitle>
        {data.jobs.length === 0 && <Empty icon="hammer" text="אין ייצור פעיל — בחר מתכון למטה והתחל לייצר." />}
        {data.jobs.map((j: any) => {
          const remain = Math.max(0, j.readyAt - Date.now());
          const total = Math.max(1, j.readyAt - j.startedAt);
          const pct = Math.min(100, (1 - remain / total) * 100);
          const mm = Math.floor(remain / 60000), ss = Math.floor(remain / 1000) % 60;
          return (
            <div key={j.id} className={`workshop-job r3-job ${remain <= 0 ? 'ready' : ''}`}>
              <ItemIcon item={boot.items[j.outputItem]} id={j.outputItem} size={44} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <b>{j.item?.he || j.outputItem} ×{j.qty}</b>
                <small className="muted block">{remain <= 0 ? 'מוכן לאיסוף!'
                  : `בייצור… עוד ${mm}:${String(ss).padStart(2, '0')}`}</small>
                <div className="progress r3-bar"><i style={{ width: pct + '%' }} /></div>
              </div>
              <button className="btn small primary" disabled={remain > 0}
                onClick={() => act('/api/workshop/collect', { jobId: j.id }, 'נאסף!')}>
                {remain <= 0 ? 'אסוף' : 'ממתין…'}</button>
            </div>
          );
        })}
        {readyJobs.length > 1 && (
          <button className="btn primary r3-collect-all" onClick={() => act('/api/workshop/collect', {}, 'הכול נאסף!')}>
            <Icon name="gift" size={15} /> אסוף את כל המוכנים ({readyJobs.length})</button>
        )}
      </section>

      <h3 className="r3-section-head"><span className="r3-disc sm"><Icon name="book" size={19} /></span> מתכוני כדורים
        <small>{data.recipes.length} מתכונים · זמן ההכנה תלוי ברמת הסדנה</small></h3>
      <div className="tiles gym-tiles r3-recipes">
        {data.recipes.map((r: any) => {
          const item = boot.items[r.id] || r.item;
          const q = qty[r.id] || 1;
          const can = r.enabled && boot.user.silver >= r.silver * q
            && Object.entries(r.cost).every(([id, need]: any) => owned(id) >= need * q)
            && data.jobs.length < data.queueMax;
          return (
            <section key={r.id} className={`card gym-card recipe-card r3-living r3-recipe ${r.enabled ? '' : 'disabled-recipe'} ${can ? 'can-craft' : ''}`}>
              {can && <span className="r3-ribbon done">אפשר לייצר</span>}
              <span className="r3-recipe-stage">
                <span className="item-icon big-sprite"><ItemIcon item={item} id={r.id} size={58} /></span>
              </span>
              <b>{item?.he || r.id}</b>{item?.en && <small className="item-en" dir="ltr">{item.en}</small>}
              <small className="muted r3-card-desc">{item?.desc}</small>
              <span className="recipe-time"><Icon name="target" size={14} /> זמן הכנה: {fmtMinutes(r.minutes * q)}</span>
              <div className="recipe-cost">
                {Object.entries(r.cost).map(([id, need]: any) => (
                  <span key={id} className={owned(id) >= need * q ? 'ok' : 'missing'}>
                    <ItemIcon item={boot.items[id]} id={id} size={24} /> {boot.items[id]?.he || id} <span dir="ltr">×{need * q}</span> (יש {owned(id)})</span>
                ))}
                {r.silver > 0 && <span className={boot.user.silver >= r.silver * q ? 'ok' : 'missing'}><CurrencyIcon kind="silver" size={17} /> {fmt(r.silver * q)} כסף</span>}
              </div>
              <span className="qty-stepper r3-recipe-qty" dir="ltr">
                <button aria-label="פחות" disabled={q <= 1}
                  onClick={() => setQty({ ...qty, [r.id]: Math.max(1, q - 1) })}>−</button>
                <span>×{q}</span>
                <button aria-label="עוד" disabled={q >= 10}
                  onClick={() => setQty({ ...qty, [r.id]: Math.min(10, q + 1) })}>+</button>
              </span>
              <button className="btn primary r3-cta" disabled={!can}
                onClick={() => act('/api/workshop/craft', { itemId: r.id, qty: q }, 'הייצור התחיל!')}>
                {!r.enabled ? 'מושבת' : data.jobs.length >= data.queueMax ? 'התור מלא'
                  : can ? `ייצר ×${q}` : 'חסרים חומרים'}</button>
            </section>
          );
        })}
      </div>
    </div>
  );
}
