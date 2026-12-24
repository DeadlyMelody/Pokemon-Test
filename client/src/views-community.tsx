// Market, trade, PvP, leaderboard, forum, messages, profile, chat.
import React, { useEffect, useRef, useState } from 'react';
import { NOTIF_KIND_HE } from './views-round2';
import {
  api, TYPE_HE, pname, speciesName, fmt, timeAgo, itemIcon,
  TypeBadges, HpBar, GradeBadge, PokeCard, SectionTitle, Empty, Modal,
  trainerSrc, avatarSrc, fmtDate, fmtTime, ItemIcon, RichEditor, RichBody, richTextOf, Icon, Pokeball, PageHead, ThemeIcon, CurrencyIcon,
  itemSprite, artwork, sprite, BadgeIcon, badgeOwned, confirmDialog, SearchBox, FancySelect, bootCharacters, characterSrc, PROFILE_BGS, profileBgStyle, profilePicSrc, ProfileAvatar, GenderBadge } from './lib';

// ---------------- Market + personal stalls (round 4) ----------------
const RARITY_HE_R4: any = { common: 'נפוץ', uncommon: 'לא נפוץ', rare: 'נדיר', veryRare: 'נדיר מאוד', legendary: 'אגדי', shiny: 'שייני ✨' };
const BANNER_ICON: any = { gold: '🏆', grass: '🌿', water: '🌊', fire: '🔥', electric: '⚡', psychic: '🔮', dragon: '🐉', fairy: '🧚' };
export function MarketView({ ctx }: any) {
  const { boot, say, refresh } = ctx;
  const [data, setData] = useState<any>(null);
  const [mine, setMine] = useState<any>(null);
  const [price, setPrice] = useState(1000);
  const [currency, setCurrency] = useState('silver');
  const [qty, setQty] = useState(1);
  const [sellId, setSellId] = useState('');
  const [sellItem, setSellItem] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('new');
  const [typeFilter, setTypeFilter] = useState('all');
  const [currencyFilter, setCurrencyFilter] = useState('all');
  const [onlyMine, setOnlyMine] = useState(false);
  const [stallFilter, setStallFilter] = useState<any>(null); // sellerId
  const [stallForm, setStallForm] = useState<any>(null);
  const load = () => {
    api('/api/market').then((r: any) => { setData(r); setStallForm((f: any) => f || {
      name: r.myStall?.name || '', desc: r.myStall?.desc || '', banner: r.myStall?.banner || 'gold' }); })
      .catch((e: any) => say(e.message, 'error'));
    api('/api/pokemon').then(setMine).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  if (!data) return <p className="muted">טוען שוק…</p>;
  const act = async (path: string, body: any, msg: string, method?: string) => {
    try {
      const r = await api(path, { body, method }); await load(); await refresh();
      say(r?.evolved ? `✨ ${r.evolved.from} התפתח ל־${r.evolved.to} בעקבות הרכישה!` : msg,
        undefined, { key: 'market-trade' });
      return r;
    } catch (e: any) { say(e.message, 'error'); }
  };
  const myPokemon = mine ? [...mine.team, ...mine.pc] : boot.team;
  let listings = data.listings.filter((l: any) =>
    (!onlyMine || l.mine)
    && (!stallFilter || l.sellerId === stallFilter)
    && (typeFilter === 'all' || (typeFilter === 'pokemon' ? !!l.pokemon : !!l.itemId))
    && (currencyFilter === 'all' || l.currency === currencyFilter)
    && (!search || (l.pokemon && (pname(l.pokemon).toLowerCase().includes(search.toLowerCase())
        || l.pokemon.name.includes(search.toLowerCase())))
      || (l.item && l.item.he.includes(search)) || l.seller.includes(search)
      || (l.stall?.name || '').includes(search)));
  const priceKey = (l: any) => (l.currency === 'gold' ? 100000000 : 0) + l.price;
  if (sort === 'price-asc') listings = [...listings].sort((a: any, b: any) => priceKey(a) - priceKey(b));
  if (sort === 'price-desc') listings = [...listings].sort((a: any, b: any) => priceKey(b) - priceKey(a));
  if (sort === 'iv') listings = [...listings].sort((a: any, b: any) => (b.pokemon?.ivPercent || 0) - (a.pokemon?.ivPercent || 0));
  if (sort === 'level') listings = [...listings].sort((a: any, b: any) => (b.pokemon?.level || 0) - (a.pokemon?.level || 0));
  const rarityRank: any = { shiny: 5, legendary: 4, veryRare: 3, rare: 2, uncommon: 1, common: 0 };
  if (sort === 'rarity') listings = [...listings].sort((a: any, b: any) =>
    (rarityRank[b.rarity] ?? -1) - (rarityRank[a.rarity] ?? -1));
  const curIcon = (c: string) => c === 'gold' ? '⭐' : '🪙';
  const balanceOf = (c: string) => c === 'gold' ? boot.user.gold : boot.user.silver;
  const stall = data.myStall;
  return (
    <div>
      <PageHead theme="market" title="השוק" sub="בסטות אישיות של שחקנים — קנה ומכור בכסף או בזהב" />
      <section className={`card stall-hero banner-${stall?.banner || 'gold'}`}>
        <div className="stall-hero-head">
          <span className="stall-banner-icon">{BANNER_ICON[stall?.banner] || '🏪'}</span>
          <div style={{ flex: 1 }}>
            <h3>{stall?.name}</h3>
            <p className="muted">{stall?.desc || 'הבסטה האישית שלך בשוק — תן לה שם, תיאור ובאנר!'}</p>
            <small className="muted">מודעות פעילות: {data.capacity?.used}/{data.capacity?.capacity}
              {' '}· עמלת שוק {data.feePct}% מהמכירה · היתרה שלך {fmt(boot.user.silver)}🪙 {fmt(boot.user.gold)}⭐</small>
          </div>
        </div>
        {stallForm && (
          <div className="row wrap stall-edit">
            <input placeholder="שם הבסטה" value={stallForm.name} maxLength={40}
              onChange={e => setStallForm({ ...stallForm, name: e.target.value })} />
            <input placeholder="תיאור קצר" value={stallForm.desc} maxLength={200} style={{ flex: 1, minWidth: 180 }}
              onChange={e => setStallForm({ ...stallForm, desc: e.target.value })} />
            <select value={stallForm.banner} onChange={e => setStallForm({ ...stallForm, banner: e.target.value })}>
              {(data.banners || []).map((b: any) => <option key={b.id} value={b.id}>{b.icon} {b.he}</option>)}
            </select>
            <button className="btn small" onClick={() => act('/api/market/stall', stallForm, '🏪 הבסטה עודכנה!', 'PUT')}>
              שמור בסטה</button>
          </div>
        )}
      </section>
      {(data.stalls || []).length > 0 && (
        <div className="stall-strip">
          <button className={`chip btn-chip ${!stallFilter ? 'active' : ''}`} onClick={() => setStallFilter(null)}>
            🏪 כל הבסטות</button>
          {data.stalls.map((s: any) => (
            <button key={s.userId} className={`chip btn-chip ${stallFilter === s.userId ? 'active' : ''}`}
              onClick={() => setStallFilter(stallFilter === s.userId ? null : s.userId)}>
              {BANNER_ICON[s.banner] || '🏪'} {s.name} · {s.listingsCount} מודעות{s.online ? ' 🟢' : ''}
            </button>
          ))}
        </div>
      )}
      <section className="card stall-card">
        <SectionTitle icon="🧺">פרסם מודעה בבסטה שלי</SectionTitle>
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
          {!!sellItem && <label>כמות <input type="number" min={1} value={qty} style={{ width: 70 }}
            onChange={e => setQty(Math.max(1, Number(e.target.value)))} /></label>}
          <label>מחיר <input type="number" value={price} min={1} onChange={e => setPrice(Number(e.target.value))} style={{ width: 110 }} /></label>
          <select value={currency} onChange={e => setCurrency(e.target.value)}>
            <option value="silver">🪙 כסף</option>
            <option value="gold" disabled={!data.goldEnabled}>⭐ זהב{data.goldEnabled ? '' : ' (כבוי)'}</option>
          </select>
          <button className="btn primary" disabled={!sellId && !sellItem}
            onClick={() => act('/api/market/list',
              sellId ? { pokemonId: sellId, price, currency } : { itemId: sellItem, price, currency, qty },
              '📣 המודעה פורסמה בבסטה!')}>
            פרסם מודעה</button>
        </div>
        <p className="muted">עמלת שוק {data.feePct}% תנוכה מהתמורה במכירה. מקומות מודעות מתרחבים בחנות (שדרוגי שוק).
          הפוקימון עובר למודעה עד למכירה או ביטול.</p>
        {data.sales.length > 0 && (
          <div className="sales-row">
            <b>💰 מכירות אחרונות שלי:</b>
            {data.sales.slice(0, 6).map((s: any) => (
              <span key={s.id} className="chip">+{fmt(s.price - (s.fee || 0))}{curIcon(s.currency)}
                {s.fee ? ` (עמלה ${s.fee})` : ''}{s.buyer ? ` מ־${s.buyer}` : ''} · {timeAgo(s.sold_at)}</span>
            ))}
          </div>
        )}
      </section>
      <div className="row wrap toolbar">
        <SearchBox value={search} onChange={setSearch} placeholder="חיפוש פוקימון / פריט / בסטה…" />
        <FancySelect label="סוג" icon="target" value={typeFilter} onChange={setTypeFilter} options={[
          { value: 'all', label: 'הכול' }, { value: 'pokemon', label: 'פוקימונים' }, { value: 'item', label: 'פריטים' }]} />
        <FancySelect label="מטבע" icon="target" value={currencyFilter} onChange={setCurrencyFilter} options={[
          { value: 'all', label: 'כל המטבעות' }, { value: 'silver', label: '🪙 כסף' }, { value: 'gold', label: '⭐ זהב' }]} />
        <FancySelect label="מיון" icon="target" value={sort} onChange={setSort} options={[
          { value: 'new', label: 'החדשות ביותר' }, { value: 'price-asc', label: 'מחיר: מהזול' },
          { value: 'price-desc', label: 'מחיר: מהיקר' }, { value: 'rarity', label: 'נדירות' },
          { value: 'level', label: 'רמה גבוהה' }, { value: 'iv', label: 'IV גבוה' }]} />
        <label className="check-label"><input type="checkbox" checked={onlyMine} onChange={e => setOnlyMine(e.target.checked)} /> רק המודעות שלי</label>
        <span className="muted">{listings.length} מודעות</span>
      </div>
      <div className="poke-grid">
        {listings.map((l: any) => (
          <div key={l.id} className={`poke-card market-card ${l.pokemon?.shiny ? 'shiny' : ''}`}>
            {l.mine && <span className="lead-tag">שלי</span>}
            {l.pokemon ? <>
              <img src={l.pokemon.sprite} alt="" />
              <div className="poke-name">{pname(l.pokemon)} <GenderBadge gender={l.pokemon.gender} /> {l.pokemon.shiny ? '✨' : ''}</div>
              <div className="muted">רמה {l.pokemon.level} · {RARITY_HE_R4[l.rarity] || ''} · מצב <bdi dir="ltr">{l.pokemon.natureEn || l.pokemon.natureHe}</bdi></div>
              <GradeBadge grade={l.pokemon.ivGrade} pct={l.pokemon.ivPercent} />
              <TypeBadges types={l.pokemon.types} />
              <HpBar hp={l.pokemon.hp} max={l.pokemon.maxHp} />
            </> : <>
              <span className="item-icon huge"><ItemIcon item={l.item || boot.items[l.itemId]} id={l.itemId} size={64} /></span>
              <div className="poke-name">{l.item?.he}{l.qty > 1 ? ` ×${l.qty}` : ''}</div>
              <small className="muted">{l.item?.desc}</small>
            </>}
            <div className="price big-price">{curIcon(l.currency)} {fmt(l.price)}</div>
            <small className="muted">{BANNER_ICON[l.stall?.banner] || '🏪'} {l.stall?.name} · {l.seller} · {timeAgo(l.createdAt)}</small>
            {l.mine
              ? <button className="btn small ghost" onClick={() => act('/api/market/cancel', { listingId: l.id }, 'המודעה בוטלה והוחזרה אליך')}>בטל מודעה</button>
              : <button className="btn small primary" disabled={balanceOf(l.currency) < l.price}
                  onClick={() => act('/api/market/buy', { listingId: l.id }, '🎉 נקנה!')}>
                  {balanceOf(l.currency) < l.price ? `אין מספיק ${l.currency === 'gold' ? 'זהב' : 'כסף'}` : 'קנה עכשיו'}</button>}
          </div>
        ))}
      </div>
      {listings.length === 0 && (
        <Empty icon="store" text="השוק ריק כרגע — היה הראשון לפרסם מודעה בבסטה שלך, או צא לתפוס פוקימון למכירה.">
          <span className="row wrap center">
            <button className="btn primary" onClick={() =>
              document.querySelector('.stall-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
              פרסם מודעה ראשונה</button>
            <button className="btn" onClick={() => ctx.go('battle')}>צא לקרבות שדה</button>
          </span>
        </Empty>)}
    </div>
  );
}

// ---------------- Trade (multi-component) + money transfer ----------------
function ItemPicker({ label, inventory, value, onChange }: any) {
  const [sel, setSel] = useState('');
  const [qty, setQty] = useState(1);
  const add = () => {
    if (!sel) return;
    const existing = value.find((i: any) => i.itemId === sel);
    onChange(existing
      ? value.map((i: any) => i.itemId === sel ? { ...i, qty: i.qty + qty } : i)
      : [...value, { itemId: sel, qty }]);
    setSel(''); setQty(1);
  };
  return (
    <div className="trade-items">
      <small className="muted">{label}</small>
      <div className="row wrap">
        <select value={sel} onChange={e => setSel(e.target.value)}>
          <option value="">הוסף פריט…</option>
          {inventory.map((i: any) => (
            <option key={i.itemId || i.id} value={i.itemId || i.id}>{i.he}{i.qty ? ` ×${i.qty}` : ''}</option>))}
        </select>
        <input type="number" min={1} value={qty} style={{ width: 64 }}
          onChange={e => setQty(Math.max(1, Number(e.target.value)))} />
        <button className="btn small" disabled={!sel} onClick={add}>➕</button>
      </div>
      <div className="row wrap">
        {value.map((i: any) => {
          const def = inventory.find((x: any) => (x.itemId || x.id) === i.itemId);
          return (
            <span key={i.itemId} className="chip">{def?.he || i.itemId} ×{i.qty}
              <button className="chip-x" onClick={() => onChange(value.filter((x: any) => x.itemId !== i.itemId))}>✕</button>
            </span>);
        })}
      </div>
    </div>
  );
}
export function TradeView({ ctx }: any) {
  const { boot, say, refresh } = ctx;
  const [data, setData] = useState<any>(null);
  const [players, setPlayers] = useState<any[]>([]);
  const [mine, setMine] = useState<any>(null);
  const [toUser, setToUser] = useState('');
  const [offerId, setOfferId] = useState('');
  const [requestId, setRequestId] = useState('');
  const [offerSilver, setOfferSilver] = useState(0);
  const [requestSilver, setRequestSilver] = useState(0);
  const [offerGold, setOfferGold] = useState(0);
  const [requestGold, setRequestGold] = useState(0);
  const [offerItems, setOfferItems] = useState<any[]>([]);
  const [requestItems, setRequestItems] = useState<any[]>([]);
  const [transfer, setTransfer] = useState<any>(null);
  const [tForm, setTForm] = useState({ toUser: '', currency: 'silver', amount: 1000, message: '' });
  const load = () => {
    api('/api/trades').then(setData).catch((e: any) => say(e.message, 'error'));
    api('/api/players').then(r => setPlayers(r.players)).catch(() => {});
    api('/api/pokemon').then(setMine).catch(() => {});
    api('/api/transfer').then(setTransfer).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  if (!data) return <p className="muted">טוען מסחר…</p>;
  const act = async (path: string, body: any, msg: string) => {
    try {
      const r = await api(path, { body }); await load(); await refresh();
      say(r?.evolved?.length
        ? `✨ ${r.evolved.map((e: any) => `${e.from} התפתח ל־${e.to}`).join(' · ')} בעקבות ההחלפה!`
        : msg, undefined, { key: 'market-trade' });
      return r;
    } catch (e: any) { say(e.message, 'error'); }
  };
  const partner = players.find(p => p.id === toUser);
  const myPokemon = mine ? [...mine.team, ...mine.pc] : boot.team;
  const offer = myPokemon.find((p: any) => p.id === offerId);
  const request = partner?.pokemon.find((p: any) => p.id === requestId);
  const sideCard = (title: string, p: any, silverAmt: number, goldAmt = 0, items: any[] = []) => (
    <div className="trade-side">
      <b>{title}</b>
      {p ? <>
        <img src={p.sprite} alt="" />
        <span>{pname(p)} <GenderBadge gender={p.gender} /> {p.shiny ? '✨' : ''}</span>
        <small className="muted">רמה {p.level} · IV {p.ivPercent}%</small>
        <TypeBadges types={p.types} />
      </> : <span className="muted">בלי פוקימון</span>}
      {silverAmt > 0 && <span className="price">+ 🪙 {fmt(silverAmt)}</span>}
      {goldAmt > 0 && <span className="price">+ ⭐ {fmt(goldAmt)}</span>}
      {items.map((i: any, k: number) => (
        <span key={k} className="chip">🎒 {i.item?.he || i.itemId} ×{i.qty}</span>))}
    </div>
  );
  const taxPct = transfer?.taxPct ?? data.transfer?.taxPct ?? 5;
  const tAmount = Math.max(0, Math.floor(Number(tForm.amount) || 0));
  const tTax = Math.ceil(tAmount * taxPct / 100);
  const sendTransfer = async () => {
    const r = await act('/api/transfer', tForm, '');
    if (r?.ok) say(`💸 נשלחו ${fmt(r.amount)} ${r.currency === 'gold' ? 'זהב' : 'כסף'} ל־${r.toName} — מס ${fmt(r.tax)}, התקבלו ${fmt(r.net)}`);
  };
  return (
    <div><PageHead theme="trade" title="מסחר" sub="החלפות מרובות רכיבים: פוקימון + כסף + זהב + פריטים, באישור שני הצדדים" />
      <section className="card">
        <SectionTitle icon="🤝">הצעה חדשה</SectionTitle>
        {players.length === 0
          ? <Empty icon="👥" text="אין שחקנים אחרים עדיין — הזמן חברים להירשם למשחק!" />
          : <>
            <div className="row wrap">
              <select value={toUser} onChange={e => { setToUser(e.target.value); setRequestId(''); setRequestItems([]); }}>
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
                <label>🪙 כסף <input type="number" min={0} value={offerSilver} onChange={e => setOfferSilver(Number(e.target.value))} /></label>
                <label>⭐ זהב <input type="number" min={0} value={offerGold} onChange={e => setOfferGold(Number(e.target.value))} /></label>
                <ItemPicker label="פריטים מהתיק שלי" inventory={boot.inventory} value={offerItems} onChange={setOfferItems} />
              </div>
              <div className="trade-arrow">⇄</div>
              <div>
                <label>אני מבקש מ{partner ? partner.trainer_name : 'השחקן'}</label>
                <select value={requestId} disabled={!partner} onChange={e => setRequestId(e.target.value)}>
                  <option value="">בלי פוקימון</option>
                  {(partner?.pokemon || []).map((p: any) => <option key={p.id} value={p.id}>{pname(p)} · רמה {p.level} · IV {p.ivPercent}%</option>)}
                </select>
                <label>🪙 כסף <input type="number" min={0} value={requestSilver} onChange={e => setRequestSilver(Number(e.target.value))} /></label>
                <label>⭐ זהב <input type="number" min={0} value={requestGold} onChange={e => setRequestGold(Number(e.target.value))} /></label>
                <ItemPicker label="פריטים שאני מבקש (לפי שם)" inventory={Object.values(boot.items || {})}
                  value={requestItems} onChange={setRequestItems} />
              </div>
            </div>
            {(offer || request || offerSilver > 0 || requestSilver > 0 || offerGold > 0 || requestGold > 0
              || offerItems.length > 0 || requestItems.length > 0) && (
              <div className="trade-preview">
                {sideCard('אני נותן', offer, offerSilver, offerGold,
                  offerItems.map(i => ({ ...i, item: boot.items?.[i.itemId] })))}
                <span className="trade-arrow">⇄</span>
                {sideCard('אני מקבל', request, requestSilver, requestGold,
                  requestItems.map(i => ({ ...i, item: boot.items?.[i.itemId] })))}
              </div>
            )}
            <button className="btn primary big-btn" disabled={!toUser}
              onClick={() => act('/api/trades', {
                toUser, offerPokemon: offerId || null, offerSilver, offerGold, offerItems,
                requestPokemon: requestId || null, requestSilver, requestGold, requestItems,
              }, '📨 ההצעה נשלחה!')}>
              שלח הצעת מסחר</button>
            <p className="muted">איך זה עובד: הנמען מאשר, ואז אתה מאשר סופית — ורק אז הכול עובר (עם בדיקת מלאי/יתרות/מקום ב־PC).
              פוקימוני החלפה כמו Kadabra ו־Haunter מתפתחים במסחר; חלקם צריכים פריט החזקה בתיק המקבל.</p>
          </>}
      </section>
      <section className="card">
        <SectionTitle icon="💸">שליחת כסף / זהב לשחקן</SectionTitle>
        <p className="muted">מס שליחה {taxPct}% · מינימום {fmt(transfer?.minSilver ?? 100)} כסף / {transfer?.minGold ?? 1} זהב.
          היתרה שלך: {fmt(boot.user.silver)}🪙 · {fmt(boot.user.gold)}⭐</p>
        <div className="row wrap">
          <select value={tForm.toUser} onChange={e => setTForm({ ...tForm, toUser: e.target.value })}>
            <option value="">בחר שחקן…</option>
            {(transfer?.players || players).map((p: any) => (
              <option key={p.id} value={p.id}>{p.online ? '🟢' : '⚪'} {p.trainer_name} (דרגה {p.level})</option>))}
          </select>
          <select value={tForm.currency} onChange={e => setTForm({ ...tForm, currency: e.target.value })}>
            <option value="silver">🪙 כסף</option><option value="gold">⭐ זהב</option>
          </select>
          <input type="number" min={0} value={tForm.amount} style={{ width: 120 }}
            onChange={e => setTForm({ ...tForm, amount: Number(e.target.value) })} />
          <input placeholder="הודעה (לא חובה)" value={tForm.message} maxLength={140}
            onChange={e => setTForm({ ...tForm, message: e.target.value })} />
          <button className="btn primary" disabled={!tForm.toUser || tAmount < 1} onClick={sendTransfer}>
            שלח</button>
        </div>
        {tAmount > 0 && <p className="muted">יישלחו {fmt(tAmount)} · מס {fmt(tTax)} · המקבל יקבל <b>{fmt(tAmount - tTax)}</b></p>}
        {(transfer?.history || []).length > 0 && (
          <div className="transfer-history">
            <b>היסטוריית שליחות:</b>
            {transfer.history.slice(0, 8).map((h: any) => (
              <div key={h.id} className="history-row">
                <span>{h.outgoing ? '⬆️' : '⬇️'}</span>
                <span style={{ flex: 1 }}>{h.outgoing ? `ל־${h.to_name}` : `מ־${h.from_name}`}: {fmt(h.amount)} {h.currency === 'gold' ? '⭐' : '🪙'}
                  {h.tax ? ` (מס ${fmt(h.tax)}, נטו ${fmt(h.net)})` : ''}{h.message ? ` · "${h.message}"` : ''}</span>
                <small className="muted">{timeAgo(h.created_at)}</small>
              </div>
            ))}
          </div>
        )}
      </section>
      <SectionTitle icon="📬">ההצעות שלי</SectionTitle>
      {data.trades.length === 0 && <Empty icon="🔄" text="אין הצעות מסחר עדיין" />}
      {data.trades.map((t: any) => (
        <section key={t.id} className={`card trade-row ${t.status}`}>
          <div className="trade-preview compact">
            {sideCard(t.incoming ? `מ־${t.from_name}` : 'אני נותן', t.offerPokemon,
              t.offer_silver, t.offer_gold, t.offerItems || [])}
            <span className="trade-arrow">⇄</span>
            {sideCard(t.incoming ? 'אני נותן' : `מ־${t.to_name}`, t.requestPokemon,
              t.request_silver, t.request_gold, t.requestItems || [])}
          </div>
          <div className="trade-meta">
            <span className={`status-pill ${t.status}`}>
              {t.status === 'pending' ? '⏳ ממתין לאישור הנמען'
                : t.status === 'confirming' ? '✋ אושר — ממתין לאישור סופי של המציע'
                : t.status === 'accepted' ? '✅ בוצע'
                : t.status === 'cancelled' ? '🚫 בוטל' : '❌ נדחה'}
            </span>
            <small className="muted">{timeAgo(t.created_at)}</small>
            {t.status === 'pending' && t.incoming && <div className="row">
              <button className="btn small primary" onClick={() => act(`/api/trades/${t.id}/respond`, { action: 'accept' }, '✅ אישרת — עכשיו המציע מאשר סופית')}>אשר הצעה</button>
              <button className="btn small ghost" onClick={() => act(`/api/trades/${t.id}/respond`, { action: 'decline' }, 'ההצעה נדחתה')}>דחה</button>
            </div>}
            {t.status === 'confirming' && !t.incoming && <div className="row">
              <button className="btn small primary" onClick={() => act(`/api/trades/${t.id}/respond`, { action: 'confirm' }, '🎉 המסחר בוצע!')}>אשר סופית ובצע</button>
              <button className="btn small ghost" onClick={() => act(`/api/trades/${t.id}/respond`, { action: 'cancel' }, 'ההצעה בוטלה')}>בטל</button>
            </div>}
            {t.status === 'pending' && !t.incoming && <div className="row">
              <small className="muted">ממתין לאישור של {t.to_name}…</small>
              <button className="btn small ghost" onClick={() => act(`/api/trades/${t.id}/respond`, { action: 'cancel' }, 'ההצעה בוטלה')}>בטל הצעה</button>
            </div>}
            {t.status === 'confirming' && t.incoming && <small className="muted">אישרת ✓ — ממתין לאישור הסופי של {t.from_name}…</small>}
          </div>
        </section>
      ))}
    </div>
  );
}

// ---------------- PvP: live (synchronous) + async ----------------
function LiveFighterCard({ f, side, active }: any) {
  if (!f) return null;
  return (
    <div className={`live-fighter ${side} ${f.hp <= 0 ? 'fainted' : ''}`} dir="rtl">
      <div className="live-fighter-head">
        <b>{pname(f)} <GenderBadge gender={f.gender} />{f.shiny ? ' ✨' : ''}</b>
        <span className="chip">Lv.{f.level}</span>
      </div>
      <img src={f.sprite} alt="" className={side === 'foe' ? '' : 'flip-x'} />
      <TypeBadges types={f.types} />
      <HpBar hp={f.hp} max={f.maxHp} big />
      <small className="muted">{f.hp}/{f.maxHp} HP{f.status ? ` · ${f.status}` : ''}</small>
      {!!(f.statusTags || []).length && <small className="muted">{f.statusTags.join(' · ')}</small>}
    </div>
  );
}
function LiveBattle({ ctx, battle, onUpdate, onExit }: any) {
  const { say, refresh } = ctx;
  const [busy, setBusy] = useState(false);
  const [itemSel, setItemSel] = useState('');
  const [itemTarget, setItemTarget] = useState('');
  const [, setTick] = useState(Date.now());
  const logRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = setInterval(async () => {
      setTick(Date.now());
      try { const r = await api(`/api/pvp/live/${battle.id}`); onUpdate(r.battle); } catch { /* keep polling */ }
    }, 1500);
    return () => clearInterval(t);
  }, [battle.id]);
  useEffect(() => { logRef.current?.scrollTo(0, 99999); }, [battle.log?.length]);
  const act = async (body: any) => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await api(`/api/pvp/live/${battle.id}/action`, { body });
      onUpdate(r.battle);
      if (r.battle.status === 'finished') refresh();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy(false);
  };
  const me = battle.me; const foe = battle.opponent;
  const myActive = me?.team?.[me.active]; const foeActive = foe?.team?.[foe.active];
  const remain = Math.max(0, Math.ceil((battle.deadline - Date.now()) / 1000));
  const finished = battle.status === 'finished';
  const waiting = !finished && me?.chosen && !foe?.chosen && battle.phase === 'choose';
  const usableItems = (battle.inventory || []).filter((i: any) =>
    ['heal', 'revive', 'cure', 'food'].includes(i.kind));
  return (
    <section className="card live-battle">
      <div className="row-between wrap">
        <b>⚔️ קרב PvP חי מול {foe?.name}</b>
        <span className="chip">{battle.rulesHe}</span>
        <span className="chip">תור {battle.turn}</span>
        {!finished && <span className={`chip timer-chip ${remain <= 10 ? 'urgent' : ''}`}>⏱️ {remain} שנ׳ לבחירה</span>}
      </div>
      <div className="live-arena" dir="ltr">
        <LiveFighterCard f={myActive} side="me" />
        <div className="live-vs" dir="rtl">
          <b>VS</b>
          <small className="muted">{me?.name} ({me?.aliveCount} נשארו)</small>
          <small className="muted">{foe?.name} ({foe?.aliveCount} נשארו)</small>
          <div className="live-team-dots">
            {(me?.team || []).map((f: any, i: number) => (
              <img key={i} src={f.sprite} alt="" title={`${pname(f)} ${f.hp}/${f.maxHp}`}
                className={f.hp <= 0 ? 'dot-fainted' : i === me.active ? 'dot-active' : ''} />))}
          </div>
          <div className="live-team-dots">
            {(foe?.team || []).map((f: any, i: number) => (
              <img key={i} src={f.sprite} alt="" title={`${pname(f)} ${f.hp}/${f.maxHp}`}
                className={f.hp <= 0 ? 'dot-fainted' : i === foe.active ? 'dot-active' : ''} />))}
          </div>
        </div>
        <LiveFighterCard f={foeActive} side="foe" />
      </div>
      {finished ? (
        <div className="live-result">
          <h3>{battle.iWon ? '🏆 ניצחת!' : '😵 הפסדת'}</h3>
          <p className="muted">{battle.iWon
            ? `פרס: ${fmt(battle.rewards.winSilver)}🪙${battle.rewards.winGold ? ` ו־${battle.rewards.winGold}⭐` : ''}`
            : `פרס ניחומים: ${fmt(battle.rewards.loseSilver)}🪙`}
            {' '}· ה־HP של הצוות האמיתי לא נפגע (קרב מנורמל).</p>
          <button className="btn primary" onClick={onExit}>חזרה ללובי PvP</button>
        </div>
      ) : battle.phase === 'switch' ? (
        <div>
          <p><b>{me?.needsSwitch ? 'הפוקימון שלך התעלף — בחר חלופה:' : `ממתין ש־${foe?.name} יחליף פוקימון…`}</b></p>
          {me?.needsSwitch && (
            <div className="row wrap">
              {me.team.map((f: any, i: number) => i !== me.active && f.hp > 0 && (
                <button key={i} className="btn" disabled={busy || me.chosen}
                  onClick={() => act({ type: 'switch', index: i })}>
                  <img src={f.sprite} alt="" style={{ width: 34, verticalAlign: 'middle' }} />
                  {' '}{pname(f)} Lv.{f.level} · {f.hp}/{f.maxHp}
                </button>))}
            </div>)}
        </div>
      ) : (
        <div>
          {waiting && <p className="muted">✅ בחרת פעולה — ממתין ל־{foe?.name}… (אפשר לשנות בחירה עד ששניכם בוחרים)</p>}
          {foe?.chosen && !me?.chosen && <p className="muted">⚡ {foe?.name} כבר בחר — תורך!</p>}
          <div className="live-moves">
            {(battle.moveDetails || []).map((m: any) => (
              <button key={m.name} className="btn live-move" disabled={busy || m.currentPp <= 0}
                onClick={() => act({ type: 'move', move: m.name })}>
                <b dir="ltr">{m.name}</b>
                <small>{TYPE_HE[m.type] || m.type}{m.power ? ` · עוצמה ${m.power}` : ' · סטטוס'}
                  {m.eff > 1 ? ' · סופר אפקטיבי!' : m.eff === 0 ? ' · אין השפעה' : m.eff < 1 ? ' · חלש' : ''}
                  {' '}· PP {m.currentPp}/{m.maxPp}</small>
              </button>
            ))}
          </div>
          <div className="row wrap" style={{ marginTop: 10 }}>
            <span className="muted">החלפה:</span>
            {me.team.map((f: any, i: number) => i !== me.active && (
              <button key={i} className="btn small" disabled={busy || f.hp <= 0}
                onClick={() => act({ type: 'switch', index: i })}>
                <img src={f.sprite} alt="" style={{ width: 26, verticalAlign: 'middle' }} />
                {' '}{pname(f)}{f.hp <= 0 ? ' 😵' : ` ${f.hp}/${f.maxHp}`}
              </button>))}
          </div>
          {!battle.rules.noItems && (
            <div className="row wrap" style={{ marginTop: 8 }}>
              <span className="muted">פריט:</span>
              <select value={itemSel} onChange={e => setItemSel(e.target.value)}>
                <option value="">בחר פריט…</option>
                {usableItems.map((i: any) => <option key={i.itemId} value={i.itemId}>{i.he} ×{i.qty}</option>)}
              </select>
              <select value={itemTarget} onChange={e => setItemTarget(e.target.value)}>
                <option value="">על הפעיל</option>
                {me.team.map((f: any, i: number) => (
                  <option key={i} value={i}>{pname(f)} ({f.hp}/{f.maxHp})</option>))}
              </select>
              <button className="btn small" disabled={busy || !itemSel}
                onClick={() => act({ type: 'item', itemId: itemSel,
                  targetIndex: itemTarget === '' ? undefined : Number(itemTarget) })}>
                השתמש</button>
            </div>
          )}
          <button className="btn small ghost danger" style={{ marginTop: 10 }} disabled={busy}
            onClick={async () => {
              if (await confirmDialog('להיכנע בקרב? היריב ינצח מיד.', { confirmText: 'היכנע', danger: true }))
                act({ type: 'surrender' });
            }}>🏳️ כניעה</button>
        </div>
      )}
      <div className="live-log" ref={logRef}>
        {(battle.log || []).map((line: string, i: number) => <div key={i}>{line}</div>)}
      </div>
    </section>
  );
}
export function PvpView({ ctx }: any) {
  const { boot, say, setBattle, go, refresh } = ctx;
  const [players, setPlayers] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [live, setLive] = useState<any>(null);
  const [battle, setLiveBattle] = useState<any>(null);
  const [rules, setRules] = useState<any>({ levelMode: '50', teamSize: 3, noLegendary: true, noItems: false });
  const loadLive = () => api('/api/pvp/live').then((r: any) => {
    setLive(r);
    if (r.activeBattle) setLiveBattle((b: any) => b?.status === 'finished' ? b : r.activeBattle);
  }).catch(() => {});
  const load = () => {
    api('/api/players').then(r => setPlayers(r.players)).catch(() => {});
    api('/api/history').then(r => setHistory(r.history)).catch(() => {});
    loadLive();
  };
  useEffect(() => {
    load();
    const t = setInterval(loadLive, 4000); // invites arrive while in lobby
    return () => clearInterval(t);
  }, []);
  const startAsync = async (opponentId?: string) => {
    try { const r = await api('/api/battle/pvp', { body: { opponentId } }); setBattle(r.battle); go('battle'); }
    catch (e: any) { say(e.message, 'error'); }
  };
  const invite = async (toUser: string) => {
    try {
      const r = await api('/api/pvp/invite', { body: { toUser, rules } });
      say(`⚔️ ההזמנה נשלחה! (${r.rulesHe})`); loadLive();
    } catch (e: any) { say(e.message, 'error'); }
  };
  const respondInvite = async (id: string, accept: boolean) => {
    try {
      const r = await api(`/api/pvp/invites/${id}/respond`, { body: { accept } });
      if (r.battle) { setLiveBattle(r.battle); say('⚔️ הקרב החי התחיל!'); }
      else say(accept ? 'ההזמנה אושרה' : 'ההזמנה נדחתה/בוטלה');
      loadLive();
    } catch (e: any) { say(e.message, 'error'); }
  };
  const pvpHistory = history.filter(h => h.kind === 'pvp');
  const wins = boot.user.stats.pvpWins || 0;
  const rating = 1000 + wins * 25 - pvpHistory.filter(h => h.result === 'lost').length * 15;
  const rank = rating >= 1400 ? '💎 יהלום' : rating >= 1250 ? '⭐ זהב' : rating >= 1100 ? '🪙 כסף' : '🥉 ארד';
  const deviceIcon = (d: string) => d === 'mobile' ? '📱' : d === 'desktop' ? '🖥️' : '';
  return (
    <div><PageHead theme="pvp" title="PvP — קרב שחקנים" sub="קרב חי סינכרוני מול מחוברים, או אסינכרוני מול צוות שמור" />
      {battle && (
        <LiveBattle ctx={ctx} battle={battle} onUpdate={setLiveBattle}
          onExit={() => { setLiveBattle(null); load(); refresh(); }} />
      )}
      {!battle && <>
      <section className="card pvp-hero">
        <div className="pvp-stats">
          <div><b>{rank}</b><small>דרגת PvP</small></div>
          <div><b>{rating}</b><small>דירוג</small></div>
          <div><b>{live?.myStats?.liveWins ?? 0}</b><small>ניצחונות חיים</small></div>
          <div><b>{wins}</b><small>ניצחונות PvP</small></div>
          <div><b>{live?.myStats?.losses ?? 0}</b><small>הפסדים חיים</small></div>
        </div>
        <p className="muted">קרב חי: שני השחקנים בוחרים פעולה בכל תור, השרת פותר כששניכם בחרתם
          (טיימאאוט {live?.config?.turnTimeoutSec ?? 60} שניות לתור). פרס ניצחון {fmt(live?.config?.winSilver ?? 1000)}🪙
          {live?.config?.winGold ? ` + ${live.config.winGold}⭐` : ''}, ניחומים {fmt(live?.config?.loseSilver ?? 100)}🪙.
          ה־HP האמיתי של הצוות לא נפגע.</p>
        {live && !live.enabled && <p className="locked-note">🔒 PvP חי כבוי כרגע על ידי ההנהלה.</p>}
        <div className="row wrap pvp-rules">
          <label>רמה
            <select value={rules.levelMode} onChange={e => setRules({ ...rules, levelMode: e.target.value })}>
              <option value="50">מנורמלת 50</option>
              <option value="100">מנורמלת 100</option>
              <option value="free">חופשית</option>
            </select></label>
          <label>גודל צוות
            <select value={rules.teamSize} onChange={e => setRules({ ...rules, teamSize: Number(e.target.value) })}>
              <option value={3}>3v3</option><option value={6}>6v6</option>
            </select></label>
          <label className="check-label"><input type="checkbox" checked={rules.noLegendary}
            disabled={live?.config?.allowLegendary === false}
            onChange={e => setRules({ ...rules, noLegendary: e.target.checked })} /> בלי אגדיים</label>
          <label className="check-label"><input type="checkbox" checked={rules.noItems}
            disabled={live?.config?.allowItems === false}
            onChange={e => setRules({ ...rules, noItems: e.target.checked })} /> בלי פריטים</label>
        </div>
      </section>
      {(live?.invites || []).length > 0 && (
        <section className="card">
          <SectionTitle icon="📨">הזמנות PvP</SectionTitle>
          {live.invites.map((inv: any) => (
            <div key={inv.id} className="history-row">
              <span>⚔️</span>
              <span style={{ flex: 1 }}>
                {inv.incoming ? <><b>{inv.fromName}</b> מאתגר אותך!</> : <>הזמנת את <b>{inv.toName}</b> — ממתין לתשובה…</>}
                <small className="muted" style={{ display: 'block' }}>{inv.rulesHe} · פג בעוד {Math.max(0, Math.ceil((inv.expiresAt - Date.now()) / 1000))} שנ׳</small>
              </span>
              {inv.incoming ? <>
                <button className="btn small primary" onClick={() => respondInvite(inv.id, true)}>קבל אתגר</button>
                <button className="btn small ghost" onClick={() => respondInvite(inv.id, false)}>דחה</button>
              </> : <button className="btn small ghost" onClick={() => respondInvite(inv.id, false)}>בטל הזמנה</button>}
            </div>
          ))}
        </section>
      )}
      <SectionTitle icon="🟢">מחוברים עכשיו — אתגר לקרב חי</SectionTitle>
      {(live?.players || []).length === 0 && (
        <Empty icon="vs" text="אין שחקנים מחוברים אחרים כרגע לקרב חי — אבל אפשר לאתגר צוות שמור של שחקן אמיתי מיד.">
          <button className="btn primary" onClick={() => startAsync()}>🎲 מצא יריב אסינכרוני עכשיו</button>
        </Empty>)}
      <div className="tiles gym-tiles">
        {(live?.players || []).map((p: any) => (
          <section key={p.id} className="card gym-card">
            <div className="row-between"><b>🟢 {p.trainerName} {deviceIcon(p.device)}</b><span className="muted">דרגה {p.level}</span></div>
            {p.title && <small className="muted">🏆 {p.title}</small>}
            <small className="muted" style={{ display: 'block' }}>צוות: {p.teamCount} פוקימונים{p.inBattle ? ' · בקרב חי כרגע' : ''}</small>
            <button className="btn primary" disabled={!live?.enabled || p.teamCount === 0 || p.inBattle}
              onClick={() => invite(p.id)}>⚔️ שלח הזמנת קרב חי</button>
          </section>
        ))}
      </div>
      <section className="card">
        <SectionTitle icon="🤖">PvP אסינכרוני (מול צוות שמור)</SectionTitle>
        <p className="muted">קרב מול הצוות השמור האמיתי של שחקן אחר — בכל שעה, גם כשהוא לא מחובר. פרס ניצחון: 1,000🪙.</p>
        <button className="btn big-btn" onClick={() => startAsync()}>🎲 מצא יריב אקראי</button>
        <div className="tiles gym-tiles" style={{ marginTop: 12 }}>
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
              <button className="btn" disabled={p.team.length === 0} onClick={() => startAsync(p.id)}>⚔️ אתגר אסינכרוני</button>
            </section>
          ))}
        </div>
      </section>
      </>}
      <section className="card">
        <SectionTitle icon="📜">היסטוריית PvP</SectionTitle>
        {(live?.history || pvpHistory).length === 0 && <p className="muted">עוד לא נלחמת ב־PvP.</p>}
        {(live?.history || pvpHistory).slice(0, 15).map((h: any) => (
          <div key={h.id} className="history-row">
            <span>{h.result === 'won' ? '🏆' : '😵'}</span>
            <span style={{ flex: 1 }}>{h.opponent}</span>
            <small className="muted">{timeAgo(h.created_at)}</small>
          </div>
        ))}
      </section>
    </div>
  );
}

// ---------------- Leaderboards (6 boards + PvP, round 4) ----------------
export function LeaderboardView({ ctx }: any) {
  const { boot, openProfile } = ctx;
  const [data, setData] = useState<any>(null);
  const [cat, setCat] = useState('wins');
  useEffect(() => { api('/api/leaderboard').then(setData).catch(() => {}); }, []);
  const rows = data?.rows || [];
  const boards = data?.boards || [
    { id: 'wins', he: 'קרבות וניצחונות', icon: '⚔️', key: 'wins' },
    { id: 'catches', he: 'תפיסות', icon: '🎯', key: 'catches' },
    { id: 'dex', he: 'פוקידקס', icon: '📖', key: 'dex' },
    { id: 'wealth', he: 'עושר', icon: '🪙', key: 'wealth' },
    { id: 'badges', he: 'תגים ומכונים', icon: '🏅', key: 'badges' },
    { id: 'shiny', he: 'שייני', icon: '✨', key: 'shiny' },
    { id: 'pvpWins', he: 'PvP', icon: '🆚', key: 'pvpWins' },
  ];
  const board = boards.find((b: any) => b.id === cat) || boards[0];
  const sorted = [...rows].sort((a, b) => (b[board.key] || 0) - (a[board.key] || 0)
    || b.level - a.level);
  const podiumOrder = [sorted[1], sorted[0], sorted[2]].filter(Boolean);
  const myRank = data?.myRanks?.[cat];
  const me = rows.find((r: any) => r.me);
  const scoreOf = (r: any) => fmt(r?.[board.key] || 0);
  return (
    <div><PageHead theme="leaderboard" title="לוחות המובילים" sub="6 לוחות: קרבות, תפיסות, פוקידקס, עושר, תגים, שייני — וגם PvP" />
      <div className="chips">{boards.map((b: any) => (
        <button key={b.id} className={`chip btn-chip ${cat === b.id ? 'active' : ''}`}
          onClick={() => setCat(b.id)}>{b.icon} {b.he}
          {data?.myRanks?.[b.id] ? <em> · #{data.myRanks[b.id]}</em> : ''}</button>
      ))}</div>
      {me && (
        <section className="card my-rank-card">
          <b>המיקום שלי ב{board.he}: #{myRank}</b>
          <span className="muted"> · {scoreOf(me)} {board.id === 'wealth' ? '🪙 שווי (כסף + זהב בשער ההמרה)' : ''}
            {' '}· דרגה {me.level} · {me.battles} קרבות · {me.wins} ניצחונות</span>
        </section>
      )}
      {sorted.length > 0 && (
        <div className="podium">
          {podiumOrder.map(r => {
            const place = sorted.indexOf(r);
            return (
              <div key={r.id} className={`podium-item p${place} ${r.me ? 'me' : ''}`}>
                <button className="podium-profile" title="לפרופיל" onClick={() => openProfile(r.username)}>
                  <ProfileAvatar boot={boot} user={r} size={64} />
                  <b>{place === 0 ? '👑 ' : ''}{r.trainerName}{r.me ? ' (אני)' : ''}</b>
                </button>
                <small>דרגה {r.level}{r.title ? ` · 🏆 ${r.title}` : ''}</small>
                <span className="podium-score">{scoreOf(r)}</span>
                <div className="podium-base">{place + 1}</div>
              </div>
            );
          })}
        </div>
      )}
      <section className="card table-wrap">
        <table className="table">
          <thead><tr><th>#</th><th>מאמן</th><th>דרגה</th><th>קרבות</th><th>ניצחונות</th>
            <th>תפיסות</th><th>פוקידקס</th><th>עושר</th><th>תגים</th><th>שייני</th><th>PvP</th></tr></thead>
          <tbody>{sorted.map((r, i) => (
            <tr key={r.id} className={r.me ? 'me' : ''}>
              <td>{i + 1}{i < 3 ? [' 🥇', ' 🥈', ' 🥉'][i] : ''}</td>
              <td><button className="profile-link" title="לפרופיל" onClick={() => openProfile(r.username)}>
                <ProfileAvatar boot={boot} user={r} size={34} /> {r.online ? '🟢 ' : ''}{r.trainerName}{r.me ? ' (אני)' : ''}
                {r.device === 'mobile' ? ' 📱' : r.device === 'desktop' ? ' 🖥️' : ''}
                {r.status && <small className="muted"> · {r.status}</small>}</button></td>
              <td>{r.level}</td><td>{fmt(r.battles || 0)}</td><td>{fmt(r.wins || 0)}</td>
              <td>{fmt(r.catches || 0)}</td><td>{r.dex}/1025</td>
              <td>{fmt(r.wealth || 0)}🪙</td><td>{r.badges}/72</td>
              <td>{r.shiny}</td><td>{r.pvpWins}</td>
            </tr>
          ))}</tbody>
        </table>
        {rows.length === 0 && <Empty icon="🏆" text="טוען לוחות מובילים…" />}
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
  const [form, setForm] = useState({ title: '', body: '', category: 'general' });
  const [categories, setCategories] = useState<any[]>([]);
  const [category, setCategory] = useState('all');
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [reply, setReply] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<any>(null); // {kind:'thread'|'post', id, title?, body}
  const load = (cat = category, q = search) => api(
    '/api/forum?category=' + encodeURIComponent(cat) + (q ? '&q=' + encodeURIComponent(q) : ''))
    .then(r => { setThreads(r.threads); setCategories(r.categories || []); setUnreadTotal(r.unreadTotal || 0); })
    .catch(() => {});
  useEffect(() => { load(); }, []);
  const open = async (id: string) => { try { setOpenThread(await api('/api/forum/' + id)); } catch (e: any) { say(e.message, 'error'); } };
  const refreshThread = () => openThread && open(openThread.thread.id);
  const visible = threads;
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
            <span className="chip">{openThread.thread.categoryIcon} {openThread.thread.categoryHe}</span>
            <span className="chip">👁️ {openThread.thread.views || 0} צפיות</span>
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
        <div className="chips forum-cats">
          <button className={`chip btn-chip ${category === 'all' ? 'active' : ''}`}
            onClick={() => { setCategory('all'); load('all'); }}>
            📚 כל הקטגוריות{unreadTotal ? ` · ${unreadTotal} לא נקראו` : ''}</button>
          {categories.map((c: any) => (
            <button key={c.id} className={`chip btn-chip ${category === c.id ? 'active' : ''} ${c.enabled ? '' : 'disabled-cat'}`}
              onClick={() => { setCategory(c.id); load(c.id); setForm(f => ({ ...f, category: c.id })); }}>
              {c.icon} {c.he} ({c.threads}){c.unread ? ` · 🔴 ${c.unread}` : ''}{c.enabled ? '' : ' 🔒'}
            </button>
          ))}
        </div>
        <section className="card">
          <SectionTitle icon="✍️">אשכול חדש</SectionTitle>
          <div className="row wrap" style={{ marginBottom: 8 }}>
            <label>קטגוריה
              <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
                {categories.filter((c: any) => c.enabled || isAdmin).map((c: any) => (
                  <option key={c.id} value={c.id}>{c.icon} {c.he}</option>))}
              </select></label>
          </div>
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
                setForm({ title: '', body: '', category: form.category }); say('📣 האשכול פורסם!'); open(r.id);
              } catch (e: any) { say(e.message, 'error'); }
            }}>פרסם אשכול</button>
        </section>
        <div className="row toolbar">
          <input dir="auto" lang="he" placeholder="🔍 חיפוש בפורום…" value={search}
            onChange={e => { setSearch(e.target.value); load(category, e.target.value); }} />
          <span className="muted">{visible.length} אשכולות</span>
        </div>
        {visible.map(t => (
          <section key={t.id} className={`card thread-row ${t.pinned ? 'pinned' : ''}`} onClick={() => open(t.id)}>
            <button className="profile-link" title="לפרופיל" onClick={e => { e.stopPropagation(); openProfile(t.account); }}>
              <ProfileAvatar boot={boot} user={t} size={42} /></button>
            <div style={{ flex: 1 }}>
              <b>{t.pinned && '📌 '}{t.title}</b>
              {t.unread && <span className="chip unread-chip">🔴 לא נקרא</span>}
              <span className="chip">{t.categoryIcon} {t.categoryHe}</span>
              {t.locked && <span className="chip locked-chip">🔒 נעול</span>}
              <small className="muted" style={{ display: 'block' }}>מאת {t.username} · {timeAgo(t.created_at)}</small>
              <p className="thread-preview">{t.preview}</p>
              {threadAdminBar(t, true)}
            </div>
            <span className="chip">💬 {t.replies}</span>
            <span className="chip">👁️ {t.views || 0}</span>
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
  const savePrivacy = async (v: string) => {
    try {
      await api('/api/settings', { method: 'PUT', body: { settings: { messageFrom: v } } });
      setData((d: any) => ({ ...d, messageFrom: v }));
      say(v === 'all' ? 'כולם יכולים לכתוב לך' : v === 'friends'
        ? 'רק חברים (מי שאתה עוקב אחריהם) יכולים לכתוב לך' : 'אף אחד לא יכול לכתוב לך הודעות חדשות');
      refresh();
    } catch (e: any) { say(e.message, 'error'); }
  };
  return (
    <div><PageHead theme="messages" title="הודעות פרטיות" sub="שיחות אישיות עם מאמנים אחרים" />
      <section className="card row wrap" style={{ marginBottom: 12 }}>
        <b>✉️ מי יכול לכתוב לי?</b>
        <select value={data.messageFrom || 'all'} onChange={e => savePrivacy(e.target.value)}>
          <option value="all">כולם</option>
          <option value="friends">רק חברים (מי שאני עוקב אחריהם)</option>
          <option value="none">אף אחד</option>
        </select>
        <small className="muted">חסימות מההגדרות ממשיכות לחול תמיד. אדמין יכול לכתוב תמיד.</small>
      </section>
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
            {data.players.map((p: any) => <option key={p.id} value={p.id}>{p.online ? '🟢' : '⚪'} {p.trainer_name} (דרגה {p.level}){p.device === 'mobile' ? ' 📱' : p.device === 'desktop' ? ' 🖥️' : ''}</option>)}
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
  const [kind, setKind] = useState('all');
  const load = (p: number, k = kind) => api(
    `/api/notifications?per=15&page=${p}` + (k !== 'all' ? '&kind=' + k : ''))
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
      <div className="chips" style={{ marginBottom: 12 }}>
        <button className={`chip btn-chip ${kind === 'all' ? 'active' : ''}`}
          onClick={() => { setKind('all'); load(1, 'all'); }}>הכול</button>
        {Object.entries(NOTIF_KIND_HE).map(([id, label]: any) => (
          <button key={id} className={`chip btn-chip ${kind === id ? 'active' : ''}`}
            onClick={() => { setKind(id); load(1, id); }}>
            {label}{data?.kindCounts?.[id]?.unread ? ` (${data.kindCounts[id].unread})` : ''}</button>))}
      </div>
      <section className="card notif-card">
        {!data && <p className="muted center">טוען התראות…</p>}
        {data && data.notifications.length === 0 && (
          <div className="notif-empty"><Pokeball size={54} /><p>{kind === 'all'
            ? 'אין התראות עדיין. צא לקרבות שדה, סחר עם שחקנים — והעולם ידבר איתך כאן.'
            : `אין התראות מסוג ${NOTIF_KIND_HE[kind]}.`}</p>
            <button className="btn primary" onClick={() => go('battle')}>לקרבות שדה</button></div>
        )}
        {(data?.notifications || []).map((n: any) => (
          <button key={n.id} className={`notif-item big ${n.read ? '' : 'unread'}`} onClick={() => markOne(n)}>
            <span className="notif-dot" aria-hidden />
            <span className="notif-body">{n.body}
              <small>{NOTIF_KIND_HE[n.kind] || NOTIF_KIND_HE.system} · {timeAgo(n.created_at)} · {fmtDate(n.created_at)}{n.read ? '' : ' · חדש'}</small>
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
            {u.title && <span className="title-tag">🏆 {u.title}</span>}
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
      <TrainerCard ctx={ctx} />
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


// Trainer card for sharing (round 5): visual card + copy text + PNG
// download (drawn on canvas, no external images so it never taints).
function TrainerCard({ ctx }: any) {
  const { boot, say } = ctx;
  const u = boot.user;
  const url = `${location.origin}${location.pathname}?profile=${u.username}`;
  const text = [
    `🏆 כרטיס המאמן של ${u.trainerName} (@${u.username})`,
    `דרגה ${u.level} · מחוז ${u.region} · תגים ${u.badges.length}/72`
      + (u.title ? ` · תואר: ${u.title}` : ''),
    `פוקידקס ${boot.caughtCount ?? 0}/1025 · ${u.stats?.wins || 0} ניצחונות`
      + (boot.guild ? ` · קבוצה: ${boot.guild.name}` : ''),
    `בואו לאתגר אותי ב־Pokémon Battle: ${url}`,
  ].join('\n');
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); say('כרטיס המאמן הועתק — הדבק בכל מקום'); }
    catch { say(url); }
  };
  const share = async () => {
    if ((navigator as any).share) {
      try { await (navigator as any).share({ title: `כרטיס המאמן של ${u.trainerName}`, text, url }); return; }
      catch { /* user cancelled / unsupported payload */ }
    }
    copy();
  };
  const download = () => {
    const c = document.createElement('canvas'); c.width = 900; c.height = 520;
    const g = c.getContext('2d'); if (!g) return;
    const grad = g.createLinearGradient(0, 0, 900, 520);
    grad.addColorStop(0, '#10204a'); grad.addColorStop(.65, '#1d4e89'); grad.addColorStop(1, '#d63a2a');
    g.fillStyle = grad; g.fillRect(0, 0, 900, 520);
    g.strokeStyle = '#f7d02c'; g.lineWidth = 10; g.strokeRect(18, 18, 864, 484);
    // pokeball motif
    g.beginPath(); g.arc(760, 130, 78, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill();
    g.beginPath(); g.arc(760, 130, 78, Math.PI, 0); g.fillStyle = '#e3350d'; g.fill();
    g.fillStyle = '#10204a'; g.fillRect(682, 122, 156, 16);
    g.beginPath(); g.arc(760, 130, 24, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill();
    g.lineWidth = 7; g.strokeStyle = '#10204a'; g.stroke();
    g.textAlign = 'right'; g.fillStyle = '#f7d02c';
    g.font = '900 34px system-ui, sans-serif';
    g.fillText('Pokémon Battle · כרטיס מאמן', 840, 84);
    g.fillStyle = '#fff'; g.font = '900 64px system-ui, sans-serif';
    g.fillText(u.trainerName, 840, 190);
    g.font = '700 34px system-ui, sans-serif'; g.fillStyle = '#cfe6ff';
    g.fillText(`@${u.username} · דרגה ${u.level} · ${u.region}`, 840, 248);
    g.fillStyle = '#fff'; g.font = '800 38px system-ui, sans-serif';
    g.fillText(`תגים ${u.badges.length}/72   ·   פוקידקס ${boot.caughtCount ?? 0}/1025`, 840, 330);
    g.fillText(`${u.stats?.wins || 0} ניצחונות${u.title ? `   ·   🏆 ${u.title}` : ''}`, 840, 392);
    g.font = '600 27px system-ui, sans-serif'; g.fillStyle = '#ffe9a8';
    g.fillText((boot.team || []).map((p: any) => pname(p)).join(' · ') || '', 840, 452);
    const a = document.createElement('a');
    a.download = `trainer-card-${u.username}.png`;
    a.href = c.toDataURL('image/png'); a.click();
    say('כרטיס המאמן ירד כתמונה 🎴');
  };
  return (
    <section className="card trainer-card-share">
      <SectionTitle icon="profile">כרטיס מאמן לשיתוף</SectionTitle>
      <div className="trainer-card-visual">
        <div className="trainer-card-main">
          <small>Pokémon Battle · כרטיס מאמן</small>
          <h3>{u.trainerName} <span>@{u.username}</span></h3>
          <p>דרגה {u.level} · {u.region} · תגים {u.badges.length}/72
            {u.title ? ` · 🏆 ${u.title}` : ''}</p>
          <p>פוקידקס {boot.caughtCount ?? 0}/1025 · {u.stats?.wins || 0} ניצחונות
            {boot.guild ? ` · 🛡️ ${boot.guild.name}` : ''}</p>
          <div className="trainer-card-team">
            {(boot.team || []).map((p: any) => (
              <span key={p.id} title={`${pname(p)} · רמה ${p.level}`}>
                <img src={p.sprite || sprite(p.speciesId, !!p.shiny)} alt={pname(p)} />
                <small>{pname(p)}</small>
              </span>))}
          </div>
        </div>
        <Pokeball size={86} />
      </div>
      <div className="row tight">
        <button className="btn primary" onClick={share}>שתף כרטיס</button>
        <button className="btn" onClick={copy}>העתק טקסט</button>
        <button className="btn" onClick={download}>הורד כתמונה PNG</button>
      </div>
    </section>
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
            {(() => {
              const following = data?.friends?.following || [];
              const followers = data?.friends?.followers || [];
              const row = (o: any, tag: string) => (
                <div key={tag + o.id} className="friend-row"
                  style={{ '--hue': nameHue(o.trainer_name) } as React.CSSProperties}>
                  <button className="chat-avatar" title="לפרופיל" style={{ borderColor: nameColor(o.trainer_name) }}
                    onClick={() => openProfile(o.username)}>
                    <img src={profilePicSrc(boot, o)} alt="" />{o.online && <i className="avatar-online" />}</button>
                  <div className="friend-meta">
                    <button className="chat-name" style={{ color: nameColor(o.trainer_name) }}
                      onClick={() => openProfile(o.username)}>{o.trainer_name}</button>
                    {o.isAdmin && <span className="role-tag admin">🛡️ אדמין</span>}
                    {o.title && <span className="title-tag">🏆 {o.title}</span>}
                    <small>דרגה {o.level} · {o.online ? 'מחובר עכשיו' : 'לא מחובר'}
                      {o.device === 'mobile' ? ' · 📱 טלפון' : o.device === 'desktop' ? ' · 🖥️ מחשב' : ''}
                      {o.mutual ? ' · חברים הדדיים' : ''}</small>
                  </div>
                  {o.trainer_name !== me && <>
                    <button className="btn small ghost" onClick={() => mention(o.trainer_name)}>@ אזכר</button>
                    <button className="btn small ghost" onClick={() => { close(); go('messages'); }}>✉️</button>
                  </>}
                </div>
              );
              return (<>
                <div className="chat-friends-head">👀 אני עוקב אחרי ({following.length})</div>
                {following.map((o: any) => row(o, 'following'))}
                {following.length === 0 && <p className="muted center">עוד לא עוקב אחרי אף אחד — עקוב מפרופיל של מאמן</p>}
                <div className="chat-friends-head">⭐ עוקבים אחריי ({followers.length})</div>
                {followers.map((o: any) => row(o, 'followers'))}
                {followers.length === 0 && <p className="muted center">אין עוקבים עדיין</p>}
                <div className="chat-friends-head">🟢 מחוברים עכשיו ({online.length})</div>
              </>);
            })()}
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
                  <small>דרגה {o.level} · מחובר עכשיו{o.device === 'mobile' ? ' · 📱' : o.device === 'desktop' ? ' · 🖥️' : ''}{o.title ? ` · 🏆 ${o.title}` : ''}</small>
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
            {messages.map((m: any) => m.kind === 'tip'
              ? <div key={m.id} className="chat-tip"><span>🎓</span> <b>הפרופסור:</b> {m.body}</div>
              : m.kind === 'system'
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
                      {m.user_title && <span className="title-tag">🏆 {m.user_title}</span>}
                      {m.device === 'mobile' && <span className="device-tag" title="מהטלפון">📱</span>}
                      {m.device === 'desktop' && <span className="device-tag" title="מהמחשב">🖥️</span>}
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
