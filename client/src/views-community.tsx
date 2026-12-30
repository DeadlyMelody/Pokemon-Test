// Market, trade, PvP, leaderboard, forum, messages, profile, chat.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NOTIF_KIND_HE, GuidePager } from './shared-views';
import { isNearBottom, lastMessageId, unseenMessages, messageIdSet, chatScrollAction } from './chat-scroll';
import {
  api, TYPE_HE, pname, fmt, timeAgo,
  TypeBadges, HpBar, GradeBadge, PokeCard, Empty, Modal, legendTier, LegendCrown, LegendTag, RarityTag,
  avatarSrc, fmtDate, fmtTime, ItemIcon, RichEditor, RichBody, richTextOf, Icon, Pokeball, PokeNerdsLogo, CurrencyIcon,
  itemSprite, artwork, sprite, PlayerBattleSprite, PokeImg, BadgeIcon, badgeOwned, confirmDialog, idempotencyKey, SearchBox, FancySelect, bootCharacters, characterSrc, PROFILE_BGS, profileBgStyle, profilePicSrc, ProfileAvatar, DressedTrainer, saveCosmeticSnapshot, GenderBadge, PageHero, HeroChip, TYPE_COLOR, itemImage, pokemonImage, cleanBattleLog, isStatusMove, moveHe, STATUS_HE, RoleTag, ROLE_HE, roleOfUser, isStaffUser } from './lib';


// ---------------- redesign round 4: community helpers ----------------
// Banner (stall / guild) identity: real artwork + theme color, never emoji.
export const BANNER_META: any = {
  gold: [itemSprite('gold-bottle-cap'), '#ffb020', 'זהב'],
  grass: [artwork(3), '#7ac74c', 'עשב'],
  water: [artwork(9), '#6390f0', 'מים'],
  fire: [artwork(6), '#ee8130', 'אש'],
  electric: [artwork(25), '#e6a700', 'חשמל'],
  psychic: [artwork(65), '#f95587', 'על־חושי'],
  dragon: [artwork(149), '#6f35fc', 'דרקון'],
  fairy: [artwork(700), '#d685ad', 'פיה'],
};
export const bannerMeta = (b: string) => BANNER_META[b] || BANNER_META.gold;
export function BannerDisc({ banner, size = 62 }: any) {
  const [src, color] = bannerMeta(banner);
  return (
    <span className="r3-disc r4-banner-disc" style={{ width: size, height: size, ['--cat' as any]: color }}>
      <img src={src} alt="" loading="lazy" style={{ width: size * .78, height: size * .78 }}
        onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
    </span>
  );
}
// Strip emoji from server-provided labels (board/category/kind names) so the
// UI speaks in sprites + icons only.
export const stripEmoji = (v: any) => String(v || '')
  .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '').replace(/\s+/g, ' ').trim();
// Designed price: real coin sprite + amount + currency name.
export function PriceTag({ currency, amount, big, plus }: any) {
  return (
    <span className={`r4-price ${currency === 'gold' ? 'gold' : 'silver'} ${big ? 'big' : ''}`}>
      <CurrencyIcon kind={currency === 'gold' ? 'gold' : 'silver'} size={big ? 26 : 19} />
      <b dir="ltr">{plus ? '+' : ''}{fmt(amount)}</b>
      <small>{currency === 'gold' ? 'זהב' : 'כסף'}</small>
    </span>
  );
}
export function OnlineDot({ on }: any) {
  return <i className={`r4-online-dot ${on ? 'on' : 'off'}`} title={on ? 'מחובר עכשיו' : 'לא מחובר'} aria-hidden />;
}
export function DeviceChip({ device }: any) {
  if (device !== 'mobile' && device !== 'desktop') return null;
  return <span className="r4-device-chip">{device === 'mobile' ? 'טלפון' : 'מחשב'}</span>;
}
// Section header in the round-3 language: icon disc + title + sub.
export function Head({ icon, color = '#ffb020', sub, action, children }: any) {
  return (
    <div className="r3-section-head r4-head">
      <span className="r3-disc sm" style={{ ['--cat' as any]: color }}><Icon name={icon} size={21} /></span>
      <span className="r4-head-text">{children}{sub && <small>{sub}</small>}</span>
      {action && <span className="r4-head-action">{action}</span>}
    </div>
  );
}
// Client pagination for long community lists (designed GuidePager).
export function usePaged(list: any[], perPage: number, resetKey: string) {
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [resetKey]);
  const pages = Math.max(1, Math.ceil(list.length / perPage));
  const safe = Math.min(page, pages);
  return { page: safe, pages, setPage, perPage,
    slice: list.slice((safe - 1) * perPage, safe * perPage) };
}

// ---------------- Market + personal stalls (round 4) ----------------
const RARITY_HE_R4: any = { common: 'נפוץ', uncommon: 'לא נפוץ', rare: 'נדיר', veryRare: 'נדיר מאוד', legendary: 'אגדי', shiny: 'שייני' };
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
  const [marketBusy, setMarketBusy] = useState('');
  const act = async (path: string, body: any, msg: string, method?: string, image?: string) => {
    // One market action per listing at a time; buys carry an
    // idempotency key so a double-click/retry cannot buy twice.
    const busyKey = body?.listingId || path;
    if (marketBusy) return;
    setMarketBusy(busyKey);
    try {
      const payload = path === '/api/market/buy'
        ? { ...body, idempotencyKey: idempotencyKey() } : body;
      const r = await api(path, { body: payload, method }); await load(); await refresh();
      say(r?.evolved ? `${r.evolved.from} התפתח ל־${r.evolved.to} בעקבות הרכישה!` : msg,
        undefined, { key: 'market-trade',
          image: r?.evolved?.toId ? artwork(r.evolved.toId) : image });
      return r;
    } catch (e: any) { say(e.message, 'error'); }
    finally { setMarketBusy(''); }
  };
  const myPokemon = mine ? [...mine.team, ...mine.pc] : boot.team;
  let listings = (data?.listings || []).filter((l: any) =>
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
  const balanceOf = (c: string) => c === 'gold' ? boot.user.gold : boot.user.silver;
  const paged = usePaged(listings, 12,
    [search, sort, typeFilter, currencyFilter, onlyMine, stallFilter].join('|'));
  const stall = data?.myStall;
  if (!data) return <p className="muted">טוען שוק…</p>;
  const [stallArt, stallColor] = bannerMeta(stall?.banner);
  return (
    <div className="r3-page r4-page">
      <PageHero theme="market" kicker="קהילה · מסחר בין שחקנים" title="השוק"
        sub="בסטות אישיות של שחקנים — קנה ומכור פוקימונים ופריטים בכסף או בזהב, עם עמלת שוק שקופה.">
        <HeroChip img={itemSprite('nugget')} hot>{listings.length} מודעות פעילות</HeroChip>
        <HeroChip img={itemSprite('star-piece')}>עמלת שוק {data.feePct}%</HeroChip>
        <HeroChip icon="store">{(data.stalls || []).length} בסטות פתוחות</HeroChip>
      </PageHero>
      <section className="r4-stall-hero" style={{ ['--cat' as any]: stallColor }}>
        <span className="r4-stall-ghost" aria-hidden><img src={stallArt} alt="" loading="lazy"
          onError={(e: any) => { e.currentTarget.style.display = 'none'; }} /></span>
        <div className="r4-stall-main">
          <BannerDisc banner={stall?.banner} size={86} />
          <div className="r4-stall-text">
            <span className="r3-kicker dark">הבסטה שלי</span>
            <h3>{stall?.name}</h3>
            <p>{stall?.desc || 'הבסטה האישית שלך בשוק — תן לה שם, תיאור ובאנר!'}</p>
            <div className="r4-stall-chips">
              <span className="r3-chip light"><Icon name="list" size={14} /> מודעות {data.capacity?.used}/{data.capacity?.capacity}</span>
              <span className="r3-chip light"><CurrencyIcon kind="silver" size={16} /> {fmt(boot.user.silver)} כסף</span>
              <span className="r3-chip light"><CurrencyIcon kind="gold" size={16} /> {fmt(boot.user.gold)} זהב</span>
            </div>
            <div className="r3-bar r4-cap-bar" style={{ ['--cat' as any]: stallColor }}>
              <i style={{ width: Math.min(100, (data.capacity?.used || 0) / Math.max(1, data.capacity?.capacity || 1) * 100) + '%' }} />
            </div>
          </div>
        </div>
        {stallForm && (
          <div className="row wrap stall-edit r4-stall-edit">
            <input placeholder="שם הבסטה" value={stallForm.name} maxLength={40}
              onChange={e => setStallForm({ ...stallForm, name: e.target.value })} />
            <input placeholder="תיאור קצר" value={stallForm.desc} maxLength={200} style={{ flex: 1, minWidth: 180 }}
              onChange={e => setStallForm({ ...stallForm, desc: e.target.value })} />
            <div className="r4-banner-pick" role="radiogroup" aria-label="באנר הבסטה">
              {(data.banners || []).map((b: any) => (
                <button key={b.id} type="button" role="radio" aria-checked={stallForm.banner === b.id}
                  className={stallForm.banner === b.id ? 'active' : ''} title={bannerMeta(b.id)[2]}
                  onClick={() => setStallForm({ ...stallForm, banner: b.id })}>
                  <BannerDisc banner={b.id} size={40} />
                </button>
              ))}
            </div>
            <button className="btn small primary" onClick={() => act('/api/market/stall', stallForm, 'הבסטה עודכנה!', 'PUT')}>
              שמור בסטה</button>
          </div>
        )}
      </section>
      {(data.stalls || []).length > 0 && (
        <div className="r4-stall-strip">
          <button className={`r4-stall-chip ${!stallFilter ? 'active' : ''}`} onClick={() => setStallFilter(null)}>
            <span className="r3-disc sm" style={{ ['--cat' as any]: '#ffb020' }}><Icon name="store" size={19} /></span>
            <span><b>כל הבסטות</b><small>{data.listings.length} מודעות</small></span>
          </button>
          {data.stalls.map((st: any) => (
            <button key={st.userId} className={`r4-stall-chip ${stallFilter === st.userId ? 'active' : ''}`}
              style={{ ['--cat' as any]: bannerMeta(st.banner)[1] }}
              onClick={() => setStallFilter(stallFilter === st.userId ? null : st.userId)}>
              <BannerDisc banner={st.banner} size={44} />
              <span><b>{st.name} {st.online && <OnlineDot on />}</b>
                <small>{st.listingsCount} מודעות{st.online ? ' · מחובר' : ''}</small></span>
            </button>
          ))}
        </div>
      )}
      <section className="card stall-card r4-panel">
        <Head icon="cart" color="#f26430" sub={`עמלת שוק ${data.feePct}% תנוכה מהתמורה · מקומות מודעות מתרחבים בחנות`}>
          פרסם מודעה בבסטה שלי</Head>
        <div className="row wrap r4-sell-form">
          <select value={sellId} onChange={e => { setSellId(e.target.value); setSellItem(''); }}>
            <option value="">בחר פוקימון למכירה…</option>
            {myPokemon.map((p: any) => (
              <option key={p.id} value={p.id}>{pname(p)} · רמה {p.level} · IV {p.ivPercent}% ({p.ivGrade}){p.shiny ? ' · שייני' : ''} · {p.location === 'team' ? 'צוות' : 'PC'}</option>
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
            <option value="silver">כסף</option>
            <option value="gold" disabled={!data.goldEnabled}>זהב{data.goldEnabled ? '' : ' (כבוי)'}</option>
          </select>
          <button className="btn primary" disabled={!sellId && !sellItem}
            onClick={() => act('/api/market/list',
              sellId ? { pokemonId: sellId, price, currency } : { itemId: sellItem, price, currency, qty },
              'המודעה פורסמה בבסטה!', undefined,
              sellId ? pokemonImage(myPokemon.find((p: any) => p.id === sellId))
                : itemImage(boot.items?.[sellItem], sellItem))}>
            <Icon name="sparkle" size={16} /> פרסם מודעה</button>
        </div>
        <p className="muted">הפוקימון עובר למודעה עד למכירה או ביטול.</p>
        {data.sales.length > 0 && (
          <div className="sales-row r4-sales">
            <b><Icon name="trophy" size={16} /> מכירות אחרונות שלי:</b>
            {data.sales.slice(0, 6).map((sl: any) => (
              <span key={sl.id} className="chip r4-sale-chip">
                <PriceTag currency={sl.currency} amount={sl.price - (sl.fee || 0)} plus />
                {sl.fee ? <small>(עמלה {fmt(sl.fee)})</small> : ''}{sl.buyer ? ` מ־${sl.buyer}` : ''} · {timeAgo(sl.sold_at)}</span>
            ))}
          </div>
        )}
      </section>
      <div className="row wrap toolbar r4-toolbar">
        <SearchBox value={search} onChange={setSearch} placeholder="חיפוש פוקימון / פריט / בסטה…" />
        <FancySelect label="סוג" icon="target" value={typeFilter} onChange={setTypeFilter} options={[
          { value: 'all', label: 'הכול' }, { value: 'pokemon', label: 'פוקימונים' }, { value: 'item', label: 'פריטים' }]} />
        <FancySelect label="מטבע" icon="star" value={currencyFilter} onChange={setCurrencyFilter} options={[
          { value: 'all', label: 'כל המטבעות' }, { value: 'silver', label: 'כסף' }, { value: 'gold', label: 'זהב' }]} />
        <FancySelect label="מיון" icon="list" value={sort} onChange={setSort} options={[
          { value: 'new', label: 'החדשות ביותר' }, { value: 'price-asc', label: 'מחיר: מהזול' },
          { value: 'price-desc', label: 'מחיר: מהיקר' }, { value: 'rarity', label: 'נדירות' },
          { value: 'level', label: 'רמה גבוהה' }, { value: 'iv', label: 'IV גבוה' }]} />
        <label className="check-label"><input type="checkbox" checked={onlyMine} onChange={e => setOnlyMine(e.target.checked)} /> רק המודעות שלי</label>
        <span className="r3-pct">{listings.length} מודעות</span>
      </div>
      <div className="poke-grid r4-listing-grid">
        {paged.slice.map((l: any, idx: number) => {
          const cat = l.pokemon ? (TYPE_COLOR[(l.pokemon.types || [])[0]] || '#f7d02c') : '#f7d02c';
          return (
          <article key={l.id} className={`r3-living r4-listing ${l.pokemon?.shiny ? 'shiny' : ''} ${legendTier(l.pokemon) ? `legend-frame tier-${legendTier(l.pokemon)}` : ''} ${l.mine ? 'mine' : ''}`}
            style={{ ['--cat' as any]: cat, animationDelay: `${Math.min(idx, 11) * 45}ms` }}>
            {l.mine && <span className="r3-ribbon">המודעה שלי</span>}
            {l.pokemon?.shiny && !l.mine && <span className="r3-ribbon gold-ribbon">שייני</span>}
            {l.pokemon ? <>
              <div className="r4-listing-stage">
                <span className="r4-stage-ring" aria-hidden />
                {l.pokemon.shiny && <span className="poke-sparkles" aria-hidden><i /><i /><i /><i /></span>}
                <LegendCrown p={l.pokemon} />
                <span className="r4-lvl-tag">Lv.{l.pokemon.level}</span>
                <PokeImg p={l.pokemon} alt="" loading="lazy" />
              </div>
              <div className="r4-listing-name">{pname(l.pokemon)} <GenderBadge gender={l.pokemon.gender} />
                <LegendTag p={l.pokemon} />
                {l.pokemon.shiny && <span className="shiny-tag"><Icon name="sparkle" size={12} /> שייני</span>}</div>
              <div className="r4-listing-meta">
                <TypeBadges types={l.pokemon.types} />
                <GradeBadge grade={l.pokemon.ivGrade} pct={l.pokemon.ivPercent} />
              </div>
              <small className="muted r4-listing-sub">{RARITY_HE_R4[l.rarity] || ''} · מצב <bdi dir="ltr">{l.pokemon.natureEn || l.pokemon.natureHe}</bdi></small>
              <HpBar hp={l.pokemon.hp} max={l.pokemon.maxHp} />
            </> : <>
              <div className="r4-listing-stage item-stage">
                <span className="r4-stage-ring" aria-hidden />
                {l.qty > 1 && <span className="r4-lvl-tag">×{l.qty}</span>}
                <ItemIcon item={l.item || boot.items[l.itemId]} id={l.itemId} size={92} />
              </div>
              <div className="r4-listing-name">{l.item?.he}{l.qty > 1 ? ` ×${l.qty}` : ''}</div>
              <small className="muted r4-listing-sub r4-item-desc">{l.item?.desc}</small>
            </>}
            <div className="r4-listing-foot">
              <PriceTag currency={l.currency} amount={l.price} big />
              <small className="r4-seller">
                <BannerDisc banner={l.stall?.banner} size={26} />
                <span>{l.stall?.name} · {l.seller} · {timeAgo(l.createdAt)}</span>
              </small>
              {l.mine
                ? <button className="btn small ghost r3-cta" disabled={!!marketBusy}
                    onClick={() => act('/api/market/cancel', { listingId: l.id }, 'המודעה בוטלה והוחזרה אליך', undefined,
                      l.pokemon ? pokemonImage(l.pokemon) : itemImage(l.item, l.itemId))}>
                    {marketBusy === l.id ? 'מבטל…' : 'בטל מודעה'}</button>
                : <button className="btn small primary r3-cta"
                    disabled={!!marketBusy || balanceOf(l.currency) < l.price}
                    onClick={() => act('/api/market/buy', { listingId: l.id },
                      l.pokemon ? `נקנה! ${pname(l.pokemon)} רמה ${l.pokemon.level} עבר אליך`
                        : `נקנה! ${l.item?.he || ''}${l.qty > 1 ? ` ×${l.qty}` : ''} נוסף לתיק`,
                      undefined,
                      l.pokemon ? pokemonImage(l.pokemon) : itemImage(l.item, l.itemId))}>
                    <Icon name="cart" size={15} />
                    {marketBusy === l.id ? 'קונה…'
                      : balanceOf(l.currency) < l.price ? `אין מספיק ${l.currency === 'gold' ? 'זהב' : 'כסף'}` : 'קנה עכשיו'}</button>}
            </div>
          </article>
          );
        })}
      </div>
      <GuidePager page={paged.page} pages={paged.pages} total={listings.length}
        perPage={paged.perPage} setPage={paged.setPage} color="#e6a700" />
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
        <button className="btn small" disabled={!sel} onClick={add} aria-label="הוסף פריט">
          <Icon name="sparkle" size={15} /></button>
      </div>
      <div className="row wrap">
        {value.map((i: any) => {
          const def = inventory.find((x: any) => (x.itemId || x.id) === i.itemId);
          return (
            <span key={i.itemId} className="chip r4-item-chip">
              <ItemIcon item={def} id={i.itemId} size={20} /> {def?.he || i.itemId} ×{i.qty}
              <button className="chip-x" aria-label="הסר" onClick={() => onChange(value.filter((x: any) => x.itemId !== i.itemId))}>✕</button>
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
  const paged = usePaged(data?.trades || [], 6, String((data?.trades || []).length));
  if (!data) return <p className="muted">טוען מסחר…</p>;
  const act = async (path: string, body: any, msg: string, image?: string) => {
    try {
      const r = await api(path, { body }); await load(); await refresh();
      say(r?.evolved?.length
        ? `${r.evolved.map((e: any) => `${e.from} התפתח ל־${e.to}`).join(' · ')} בעקבות ההחלפה!`
        : msg, undefined, { key: 'market-trade',
          image: r?.evolved?.[0]?.toId ? artwork(r.evolved[0].toId) : image });
      return r;
    } catch (e: any) { say(e.message, 'error'); }
  };
  const partner = players.find(p => p.id === toUser);
  const myPokemon = mine ? [...mine.team, ...mine.pc] : boot.team;
  const offer = myPokemon.find((p: any) => p.id === offerId);
  const request = partner?.pokemon.find((p: any) => p.id === requestId);
  const sideCard = (title: string, p: any, silverAmt: number, goldAmt = 0, items: any[] = [], tone = 'give') => (
    <div className={`trade-side r4-trade-side ${tone} ${legendTier(p) ? `legend-frame tier-${legendTier(p)}` : ''}`}
      style={{ ['--cat' as any]: p ? (TYPE_COLOR[(p.types || [])[0]] || '#b06ee8') : '#b06ee8' }}>
      <span className="r4-trade-side-title">{title}</span>
      {p ? <>
        <div className="r4-trade-stage">
          <span className="r4-stage-ring" aria-hidden />
          {p.shiny && <span className="poke-sparkles" aria-hidden><i /><i /><i /><i /></span>}
          <LegendCrown p={p} />
          <span className="r4-lvl-tag">Lv.{p.level}</span>
          <PokeImg p={p} alt="" loading="lazy" />
        </div>
        <b className="r4-trade-name">{pname(p)} <GenderBadge gender={p.gender} />
          <LegendTag p={p} />
          {p.shiny && <span className="shiny-tag"><Icon name="sparkle" size={12} /> שייני</span>}</b>
        <span className="r4-listing-meta">
          <TypeBadges types={p.types} />
          {p.ivPercent != null && <GradeBadge grade={p.ivGrade} pct={p.ivPercent} />}
        </span>
      </> : (
        <div className="r4-trade-stage empty">
          <Pokeball size={62} />
          <small className="muted">בלי פוקימון</small>
        </div>
      )}
      <div className="r4-trade-extras">
        {silverAmt > 0 && <PriceTag currency="silver" amount={silverAmt} plus />}
        {goldAmt > 0 && <PriceTag currency="gold" amount={goldAmt} plus />}
        {items.map((i: any, k: number) => (
          <span key={k} className="chip r4-item-chip">
            <ItemIcon item={i.item} id={i.itemId} size={20} /> {i.item?.he || i.itemId} ×{i.qty}</span>))}
        {silverAmt <= 0 && goldAmt <= 0 && items.length === 0 &&
          <small className="muted">בלי תוספות</small>}
      </div>
    </div>
  );
  const swapBadge = (
    <span className="r4-swap-badge" aria-hidden><Icon name="swap" size={26} /></span>
  );
  const taxPct = transfer?.taxPct ?? data.transfer?.taxPct ?? 5;
  const tAmount = Math.max(0, Math.floor(Number(tForm.amount) || 0));
  const tTax = Math.ceil(tAmount * taxPct / 100);
  const sendTransfer = async () => {
    const r = await act('/api/transfer', tForm, '');
    if (r?.ok) say(`נשלחו ${fmt(r.amount)} ${r.currency === 'gold' ? 'זהב' : 'כסף'} ל־${r.toName} — מס ${fmt(r.tax)}, התקבלו ${fmt(r.net)}`);
  };
  const statusMeta: any = {
    pending: ['ממתין לאישור הנמען', 'pending'],
    confirming: ['אושר — ממתין לאישור סופי של המציע', 'confirming'],
    accepted: ['בוצע', 'accepted'], cancelled: ['בוטל', 'cancelled'], declined: ['נדחה', 'declined'],
  };
  return (
    <div className="r3-page r4-page">
      <PageHero theme="trade" kicker="קהילה · החלפות בין מאמנים" title="מסחר"
        sub="החלפות מרובות רכיבים: פוקימון + כסף + זהב + פריטים, באישור שני הצדדים לפני שהכול עובר.">
        <HeroChip img={itemSprite('kings-rock')} hot>{data.trades.length} הצעות שלי</HeroChip>
        <HeroChip icon="team">{players.length} שחקנים למסחר</HeroChip>
        <HeroChip img={itemSprite('nugget')}>מס שליחת כסף {taxPct}%</HeroChip>
      </PageHero>
      <section className="card r4-panel">
        <Head icon="swap" color="#b06ee8" sub="בחר שחקן, הרכב את שני הצדדים, ושלח הצעה">הצעה חדשה</Head>
        {players.length === 0
          ? <Empty icon="team" text="אין שחקנים אחרים עדיין — הזמן חברים להירשם למשחק!" />
          : <>
            <div className="row wrap">
              <select value={toUser} onChange={e => { setToUser(e.target.value); setRequestId(''); setRequestItems([]); }}>
                <option value="">בחר שחקן…</option>
                {players.map(p => <option key={p.id} value={p.id}>{p.online ? 'מחובר · ' : ''}{p.trainer_name} (דרגה {p.level})</option>)}
              </select>
              {partner && <span className="r3-chip light"><OnlineDot on={partner.online} />
                {partner.trainer_name} · דרגה {partner.level}{partner.online ? ' · מחובר עכשיו' : ''}</span>}
            </div>
            <div className="trade-builder r4-trade-builder">
              <div className="r4-builder-side give">
                <label className="r4-builder-label"><Icon name="gift" size={16} /> אני נותן</label>
                <select value={offerId} onChange={e => setOfferId(e.target.value)}>
                  <option value="">בלי פוקימון</option>
                  {myPokemon.map((p: any) => <option key={p.id} value={p.id}>{pname(p)} · רמה {p.level} · IV {p.ivPercent}%</option>)}
                </select>
                <label className="r4-money-label"><CurrencyIcon kind="silver" size={19} /> כסף
                  <input type="number" min={0} value={offerSilver} onChange={e => setOfferSilver(Number(e.target.value))} /></label>
                <label className="r4-money-label"><CurrencyIcon kind="gold" size={19} /> זהב
                  <input type="number" min={0} value={offerGold} onChange={e => setOfferGold(Number(e.target.value))} /></label>
                <ItemPicker label="פריטים מהתיק שלי" inventory={boot.inventory} value={offerItems} onChange={setOfferItems} />
              </div>
              {swapBadge}
              <div className="r4-builder-side get">
                <label className="r4-builder-label"><Icon name="heart" size={16} /> אני מבקש מ{partner ? partner.trainer_name : 'השחקן'}</label>
                <select value={requestId} disabled={!partner} onChange={e => setRequestId(e.target.value)}>
                  <option value="">{partner?.teamHidden ? 'הצוות מוסתר — בלי פוקימון' : 'בלי פוקימון'}</option>
                  {(partner?.pokemon || []).map((p: any) => <option key={p.id} value={p.id}>{pname(p)} · רמה {p.level} · IV {p.ivPercent}%</option>)}
                </select>
                <label className="r4-money-label"><CurrencyIcon kind="silver" size={19} /> כסף
                  <input type="number" min={0} value={requestSilver} onChange={e => setRequestSilver(Number(e.target.value))} /></label>
                <label className="r4-money-label"><CurrencyIcon kind="gold" size={19} /> זהב
                  <input type="number" min={0} value={requestGold} onChange={e => setRequestGold(Number(e.target.value))} /></label>
                <ItemPicker label="פריטים שאני מבקש (לפי שם)" inventory={Object.values(boot.items || {})}
                  value={requestItems} onChange={setRequestItems} />
              </div>
            </div>
            {(offer || request || offerSilver > 0 || requestSilver > 0 || offerGold > 0 || requestGold > 0
              || offerItems.length > 0 || requestItems.length > 0) && (
              <div className="r4-trade-stage-wrap">
                <span className="r3-kicker dark">תצוגת ההחלפה</span>
                <div className="trade-preview r4-trade-preview">
                  {sideCard('אני נותן', offer, offerSilver, offerGold,
                    offerItems.map(i => ({ ...i, item: boot.items?.[i.itemId] })), 'give')}
                  {swapBadge}
                  {sideCard('אני מקבל', request, requestSilver, requestGold,
                    requestItems.map(i => ({ ...i, item: boot.items?.[i.itemId] })), 'get')}
                </div>
              </div>
            )}
            <button className="btn primary big-btn r4-send-trade" disabled={!toUser}
              onClick={() => act('/api/trades', {
                toUser, offerPokemon: offerId || null, offerSilver, offerGold, offerItems,
                requestPokemon: requestId || null, requestSilver, requestGold, requestItems,
              }, 'ההצעה נשלחה!',
              request ? pokemonImage(request)
                : requestItems[0] ? itemImage(boot.items?.[requestItems[0].itemId], requestItems[0].itemId)
                : offer ? pokemonImage(offer) : undefined)}>
              <Icon name="mail" size={18} /> שלח הצעת מסחר</button>
            <p className="muted">איך זה עובד: הנמען מאשר, ואז אתה מאשר סופית — ורק אז הכול עובר (עם בדיקת מלאי/יתרות/מקום ב־PC).
              פוקימוני החלפה כמו Kadabra ו־Haunter מתפתחים במסחר; חלקם צריכים פריט החזקה בתיק המקבל.</p>
          </>}
      </section>
      <section className="card r4-panel">
        <Head icon="gift" color="#ffb020"
          sub={`מס שליחה ${taxPct}% · מינימום ${fmt(transfer?.minSilver ?? 100)} כסף / ${transfer?.minGold ?? 1} זהב`}>
          שליחת כסף / זהב לשחקן</Head>
        <div className="r4-balance-row">
          <span className="r3-chip light"><CurrencyIcon kind="silver" size={17} /> היתרה שלי {fmt(boot.user.silver)} כסף</span>
          <span className="r3-chip light"><CurrencyIcon kind="gold" size={17} /> {fmt(boot.user.gold)} זהב</span>
        </div>
        <div className="row wrap">
          <select value={tForm.toUser} onChange={e => setTForm({ ...tForm, toUser: e.target.value })}>
            <option value="">בחר שחקן…</option>
            {(transfer?.players || players).map((p: any) => (
              <option key={p.id} value={p.id}>{p.online ? 'מחובר · ' : ''}{p.trainer_name} (דרגה {p.level})</option>))}
          </select>
          <select value={tForm.currency} onChange={e => setTForm({ ...tForm, currency: e.target.value })}>
            <option value="silver">כסף</option><option value="gold">זהב</option>
          </select>
          <input type="number" min={0} value={tForm.amount} style={{ width: 120 }}
            onChange={e => setTForm({ ...tForm, amount: Number(e.target.value) })} />
          <input placeholder="הודעה (לא חובה)" value={tForm.message} maxLength={140}
            onChange={e => setTForm({ ...tForm, message: e.target.value })} />
          <button className="btn primary" disabled={!tForm.toUser || tAmount < 1} onClick={sendTransfer}>
            <Icon name="mail" size={16} /> שלח</button>
        </div>
        {tAmount > 0 && (
          <div className="r4-transfer-math">
            <span>יישלחו <PriceTag currency={tForm.currency} amount={tAmount} /></span>
            <span className="r4-math-op">−</span>
            <span>מס <PriceTag currency={tForm.currency} amount={tTax} /></span>
            <span className="r4-math-op">=</span>
            <span className="r4-math-net">המקבל יקבל <PriceTag currency={tForm.currency} amount={tAmount - tTax} /></span>
          </div>
        )}
        {(transfer?.history || []).length > 0 && (
          <div className="transfer-history">
            <Head icon="list" color="#2f7fe0">היסטוריית שליחות</Head>
            {transfer.history.slice(0, 8).map((h: any) => (
              <div key={h.id} className="history-row r4-history-row">
                <span className={`r4-dir-badge ${h.outgoing ? 'out' : 'in'}`}>
                  <Icon name={h.outgoing ? 'gift' : 'heart'} size={16} /></span>
                <span style={{ flex: 1 }}>{h.outgoing ? `ל־${h.to_name}` : `מ־${h.from_name}`}:{' '}
                  <PriceTag currency={h.currency} amount={h.amount} />
                  {h.tax ? <small className="muted"> (מס {fmt(h.tax)}, נטו {fmt(h.net)})</small> : ''}
                  {h.message ? ` · "${h.message}"` : ''}</span>
                <small className="muted">{timeAgo(h.created_at)}</small>
              </div>
            ))}
          </div>
        )}
      </section>
      <Head icon="mail" color="#b06ee8" sub="הצעות ששלחת וקיבלת — אישור כפול לפני ביצוע">ההצעות שלי</Head>
      {data.trades.length === 0 && <Empty icon="swap" text="אין הצעות מסחר עדיין — הרכב הצעה ראשונה למעלה" />}
      {paged.slice.map((t: any) => (
        <section key={t.id} className={`card trade-row r4-trade-row ${t.status}`}>
          <div className="trade-preview compact r4-trade-preview">
            {sideCard(t.incoming ? `מ־${t.from_name}` : 'אני נותן', t.offerPokemon,
              t.offer_silver, t.offer_gold, t.offerItems || [], 'give')}
            {swapBadge}
            {sideCard(t.incoming ? 'אני נותן' : `מ־${t.to_name}`, t.requestPokemon,
              t.request_silver, t.request_gold, t.requestItems || [], 'get')}
          </div>
          <div className="trade-meta r4-trade-meta">
            <span className={`status-pill r4-status ${statusMeta[t.status]?.[1] || t.status}`}>
              <Icon name={t.status === 'accepted' ? 'check' : t.status === 'confirming' ? 'heart'
                : t.status === 'pending' ? 'bell' : 'alert'} size={13} />
              {statusMeta[t.status]?.[0] || t.status}
            </span>
            <small className="muted">{timeAgo(t.created_at)}</small>
            {t.status === 'pending' && t.incoming && <div className="row r4-trade-actions">
              <button className="btn small primary" onClick={() => act(`/api/trades/${t.id}/respond`, { action: 'accept' }, 'אישרת — עכשיו המציע מאשר סופית')}>אשר הצעה</button>
              <button className="btn small ghost" onClick={() => act(`/api/trades/${t.id}/respond`, { action: 'decline' }, 'ההצעה נדחתה')}>דחה</button>
            </div>}
            {t.status === 'confirming' && !t.incoming && <div className="row r4-trade-actions">
              <button className="btn small primary" onClick={() => act(`/api/trades/${t.id}/respond`, { action: 'confirm' }, 'המסחר בוצע!',
                      t.requestPokemon ? pokemonImage(t.requestPokemon)
                        : t.requestItems?.[0] ? itemImage(boot.items?.[t.requestItems[0].itemId], t.requestItems[0].itemId)
                        : undefined)}>אשר סופית ובצע</button>
              <button className="btn small ghost" onClick={() => act(`/api/trades/${t.id}/respond`, { action: 'cancel' }, 'ההצעה בוטלה')}>בטל</button>
            </div>}
            {t.status === 'pending' && !t.incoming && <div className="row r4-trade-actions">
              <small className="muted">ממתין לאישור של {t.to_name}…</small>
              <button className="btn small ghost" onClick={() => act(`/api/trades/${t.id}/respond`, { action: 'cancel' }, 'ההצעה בוטלה')}>בטל הצעה</button>
            </div>}
            {t.status === 'confirming' && t.incoming && <small className="muted">אישרת — ממתין לאישור הסופי של {t.from_name}…</small>}
          </div>
        </section>
      ))}
      <GuidePager page={paged.page} pages={paged.pages} total={data.trades.length}
        perPage={paged.perPage} setPage={paged.setPage} color="#b06ee8" />
    </div>
  );
}

// ---------------- PvP: live (synchronous) + async ----------------
function LiveFighterCard({ f, side, active }: any) {
  if (!f) return null;
  const cat = TYPE_COLOR[(f.types || [])[0]] || '#e64980';
  return (
    <div className={`live-fighter r4-fighter ${side} ${f.hp <= 0 ? 'fainted' : ''}`} dir="rtl"
      style={{ ['--cat' as any]: cat }}>
      <div className="live-fighter-head">
        <b>{pname(f)} <GenderBadge gender={f.gender} />
          {f.shiny && <span className="shiny-tag"><Icon name="sparkle" size={12} /> שייני</span>}</b>
        <span className="r4-lvl-tag static">Lv.{f.level}</span>
      </div>
      <div className="r4-fighter-stage">
        <span className="r4-stage-ring" aria-hidden />
        {side === 'foe'
          ? <PokeImg p={f} alt="" loading="lazy" />
          : <PlayerBattleSprite p={f} className="back-sprite" alt="" loading="lazy" />}
        {f.hp <= 0 && <span className="poke-fainted-tag">מעולף</span>}
      </div>
      <div className="row wrap tight"><TypeBadges types={f.types} /><RarityTag p={f} /></div>
      <HpBar hp={f.hp} max={f.maxHp} big />
      <small className="muted">{f.hp}/{f.maxHp} HP{f.status ? ` · ${STATUS_HE[f.status] || cleanBattleLog(f.status)}` : ''}</small>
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
  const logStickRef = useRef(true);
  useEffect(() => { logStickRef.current = true; }, [battle.id]);
  useEffect(() => {
    if (logStickRef.current) logRef.current?.scrollTo(0, 99999);
  }, [battle.log?.length, battle.log?.[battle.log.length - 1]]);
  const act = async (body: any) => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await api(`/api/pvp/live/${battle.id}/action`, { body });
      onUpdate(r.battle);
      if (r.battle.status === 'finished') refresh();
    } catch (e: any) {
      const target = battle.me?.team?.[body.targetIndex ?? battle.me?.active];
      say(/כמעט מלא|HP מלא/.test(e.message || '') && target
        ? (target.hp >= target.maxHp
          ? `ה־HP של ${pname(target)} כבר מלא: ${target.hp}/${target.maxHp} — הפריט לא נוצל`
          : `ה־HP של ${pname(target)} לא מלא: ${target.hp}/${target.maxHp} (חסרים ${target.maxHp - target.hp}) — הפריט לא נוצל כדי לא לבזבז אותו`)
        : e.message, 'error');
    }
    setBusy(false);
  };
  const me = battle.me; const foe = battle.opponent;
  const myActive = me?.team?.[me.active]; const foeActive = foe?.team?.[foe.active];
  const remain = Math.max(0, Math.ceil((battle.deadline - Date.now()) / 1000));
  const finished = battle.status === 'finished';
  const waiting = !finished && me?.chosen && !foe?.chosen && battle.phase === 'choose';
  const usableItems = (battle.inventory || []).filter((i: any) =>
    ['heal', 'revive', 'cure', 'food'].includes(i.kind));
  const teamDots = (side: any) => (
    <div className="live-team-dots">
      {(side?.team || []).map((f: any, i: number) => (
        <span key={i} className={`r4-team-dot ${f.hp <= 0 ? 'dot-fainted' : i === side.active ? 'dot-active' : ''}`}
          title={`${pname(f)} ${f.hp}/${f.maxHp}`}>
          <img src={f.sprite} alt="" /></span>))}
    </div>
  );
  return (
    <section className="card live-battle r4-live-battle">
      <div className="row-between wrap r4-live-head">
        <b><Icon name="vs" size={20} /> קרב PvP חי מול {foe?.name}</b>
        <span className="chip">{battle.rulesHe}</span>
        <span className="chip">תור {battle.turn}</span>
        {!finished && battle.deadline > 0 && <span className={`chip timer-chip ${remain <= 10 ? 'urgent' : ''}`}>
          <Icon name="bolt" size={13} /> {remain} שנ׳ לבחירה</span>}
        {!finished && (battle.timeoutsToForfeit ?? 2) > 0 && (me?.timeoutStreak || 0) > 0 &&
          <span className="chip timer-chip urgent">
            ⏰ אזהרת תפוגה {me.timeoutStreak}/{battle.timeoutsToForfeit ?? 2} — תפוגה נוספת ברצף תפסיד את הקרב</span>}
      </div>
      <div className="live-arena r4-live-arena" dir="ltr">
        <LiveFighterCard f={myActive} side="me" />
        <div className="live-vs r4-live-vs" dir="rtl">
          <span className="r4-vs-badge">VS</span>
          <small><b>{me?.name}</b> · {me?.aliveCount} נשארו</small>
          {teamDots(me)}
          <small><b>{foe?.name}</b> · {foe?.aliveCount} נשארו</small>
          {teamDots(foe)}
        </div>
        <LiveFighterCard f={foeActive} side="foe" />
      </div>
      {finished ? (
        <div className={`live-result r4-live-result ${battle.iWon ? 'won' : 'lost'}`}>
          <span className="r3-disc big gold">
            {battle.iWon
              ? <img src={itemSprite('gold-bottle-cap')} alt="" style={{ width: 58, height: 58 }} />
              : <Icon name="heart" size={36} />}
          </span>
          <h3>{battle.iWon ? 'ניצחת!' : 'הפסדת'}</h3>
          <p className="muted">{battle.iWon ? 'פרס הניצחון:' : 'פרס ניחומים:'}{' '}
            <PriceTag currency="silver" amount={battle.iWon ? battle.rewards.winSilver : battle.rewards.loseSilver} plus />
            {battle.iWon && battle.rewards.winGold
              ? <> <PriceTag currency="gold" amount={battle.rewards.winGold} plus /></> : ''}
            {' '}· ה־HP של הצוות האמיתי לא נפגע (קרב מנורמל).</p>
          <button className="btn primary" onClick={onExit}>חזרה ללובי PvP</button>
        </div>
      ) : battle.phase === 'switch' ? (
        <div>
          <p><b>{me?.needsSwitch ? 'הפוקימון שלך התעלף — בחר חלופה:' : `ממתין ש־${foe?.name} יחליף פוקימון…`}</b></p>
          {me?.needsSwitch && (
            <div className="row wrap">
              {me.team.map((f: any, i: number) => i !== me.active && f.hp > 0 && (
                <button key={i} className="btn r4-switch-btn" disabled={busy || me.chosen}
                  onClick={() => act({ type: 'switch', index: i })}>
                  <img src={f.sprite} alt="" />
                  <span>{pname(f)} Lv.{f.level} · {f.hp}/{f.maxHp}</span>
                </button>))}
            </div>)}
        </div>
      ) : (
        <div>
          {waiting && <p className="r4-wait-note"><Icon name="check" size={15} /> בחרת פעולה — ממתין ל־{foe?.name}… (אפשר לשנות בחירה עד ששניכם בוחרים)</p>}
          {foe?.chosen && !me?.chosen && <p className="r4-wait-note hot"><Icon name="bolt" size={15} /> {foe?.name} כבר בחר — תורך!</p>}
          <div className="live-moves r4-live-moves">
            {(battle.moveDetails || []).map((m: any) => (
              <button key={m.name} className="btn live-move r4-live-move" disabled={busy || m.currentPp <= 0}
                style={{ ['--cat' as any]: TYPE_COLOR[m.type] || '#e64980' }}
                onClick={() => act({ type: 'move', move: m.name })}>
                <b dir="ltr">{moveHe(m.name)}</b>
                <small><span className="type" style={{ background: TYPE_COLOR[m.type] || '#888' }}>{TYPE_HE[m.type] || m.type}</span>
                  {m.power ? ` עוצמה ${m.power}` : ' סטטוס'}
                  {!isStatusMove(m) && m.eff > 1 ? ' · סופר אפקטיבי!' : !isStatusMove(m) && m.eff === 0 ? ' · אין השפעה' : !isStatusMove(m) && m.eff < 1 ? ' · חלש' : ''}
                  {' '}· PP {m.currentPp}/{m.maxPp}</small>
                <span className="r4-pp-bar"><i style={{ width: Math.max(0, Math.min(100, m.currentPp / Math.max(1, m.maxPp) * 100)) + '%' }} /></span>
              </button>
            ))}
          </div>
          <div className="row wrap r4-live-row">
            <span className="muted"><Icon name="swap" size={15} /> החלפה:</span>
            {me.team.map((f: any, i: number) => i !== me.active && (
              <button key={i} className="btn small r4-switch-btn" disabled={busy || f.hp <= 0}
                onClick={() => act({ type: 'switch', index: i })}>
                <img src={f.sprite} alt="" />
                <span>{pname(f)}{f.hp <= 0 ? ' · מעולף' : ` ${f.hp}/${f.maxHp}`}</span>
              </button>))}
          </div>
          {!battle.rules.noItems && (
            <div className="row wrap r4-live-row">
              <span className="muted"><Icon name="bag" size={15} /> פריט:</span>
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
            }}><Icon name="alert" size={14} /> כניעה</button>
        </div>
      )}
      <div className="live-log r4-live-log" ref={logRef}
        onScroll={e => { const el = e.currentTarget;
          logStickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; }}>
        {(battle.log || []).map((line: string, i: number) => (
          <div key={i}>{cleanBattleLog(line,
            [myActive?.name, foeActive?.name, ...(me?.team || []).map((f: any) => f.name),
             ...(foe?.team || []).map((f: any) => f.name)].filter(Boolean))}</div>))}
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
    try { const r = await api('/api/battle/pvp', { body: { opponentId } }); setBattle(r.battle); go('battle', { preserveScroll: true }); }
    catch (e: any) { say(e.message, 'error'); }
  };
  const invite = async (toUser: string) => {
    try {
      const r = await api('/api/pvp/invite', { body: { toUser, rules } });
      say(`ההזמנה נשלחה! (${r.rulesHe})`); loadLive();
    } catch (e: any) { say(e.message, 'error'); }
  };
  const respondInvite = async (id: string, accept: boolean) => {
    try {
      const r = await api(`/api/pvp/invites/${id}/respond`, { body: { accept } });
      if (r.battle) { setLiveBattle(r.battle); say('הקרב החי התחיל!'); }
      else say(accept ? 'ההזמנה אושרה' : 'ההזמנה נדחתה/בוטלה');
      loadLive();
    } catch (e: any) { say(e.message, 'error'); }
  };
  const pvpHistory = history.filter(h => h.kind === 'pvp');
  const wins = boot.user.stats.pvpWins || 0;
  const rating = 1000 + wins * 25 - pvpHistory.filter(h => h.result === 'lost').length * 15;
  const rank = rating >= 1400 ? ['יהלום', artwork(483), '#57b6ff']
    : rating >= 1250 ? ['זהב', itemSprite('gold-bottle-cap'), '#ffb020']
    : rating >= 1100 ? ['כסף', itemSprite('silver-bottle-cap'), '#b7b7ce']
    : ['ארד', itemSprite('kings-rock'), '#b08968'];
  const histList = live?.history || pvpHistory;
  const histPaged = usePaged(histList, 10, String(histList.length));
  const playersPaged = usePaged(players, 8, String(players.length));
  const kpis: any[] = [
    [rank[1], rank[0], 'דרגת PvP', rank[2]],
    [itemSprite('exp-share'), rating, 'דירוג', '#57b6ff'],
    [artwork(448), live?.myStats?.liveWins ?? 0, 'ניצחונות חיים', '#e64980'],
    [itemSprite('gold-bottle-cap'), wins, 'ניצחונות PvP', '#ffb020'],
    [artwork(94), live?.myStats?.losses ?? 0, 'הפסדים חיים', '#735797'],
  ];
  return (
    <div className="r3-page r4-page">
      <PageHero theme="pvp" kicker="קהילה · זירת המאמנים" title="PvP — קרב שחקנים"
        sub="קרב חי סינכרוני מול מחוברים, או אסינכרוני מול צוות שמור של שחקן אמיתי.">
        <HeroChip img={rank[1]} hot>דרגת {rank[0]} · דירוג {rating}</HeroChip>
        <HeroChip icon="team">{(live?.players || []).length} מחוברים עכשיו</HeroChip>
        <HeroChip img={itemSprite('nugget')}>פרס ניצחון חי {fmt(live?.config?.winSilver ?? 1000)} כסף
          {live?.config?.winGold ? ` + ${live.config.winGold} זהב` : ''}</HeroChip>
      </PageHero>
      {battle && (
        <LiveBattle ctx={ctx} battle={battle} onUpdate={setLiveBattle}
          onExit={() => { setLiveBattle(null); load(); refresh(); }} />
      )}
      {!battle && <>
      <section className="card pvp-hero r4-panel">
        <div className="r4-kpi-grid">
          {kpis.map(([img, val, label, color]: any, i: number) => (
            <div key={i} className="r4-kpi" style={{ ['--cat' as any]: color }}>
              <span className="r3-disc sm"><img src={img} alt="" loading="lazy"
                style={{ width: 34, height: 34 }}
                onError={(e: any) => { e.currentTarget.style.display = 'none'; }} /></span>
              <b>{val}</b><small>{label}</small>
            </div>
          ))}
        </div>
        <p className="muted">קרב חי: שני השחקנים בוחרים פעולה בכל תור, השרת פותר כששניכם בחרתם
          (טיימאאוט {live?.config?.turnTimeoutSec ?? 60} שניות לתור). פרס ניצחון{' '}
          <PriceTag currency="silver" amount={live?.config?.winSilver ?? 1000} />
          {live?.config?.winGold ? <> + <PriceTag currency="gold" amount={live.config.winGold} /></> : ''},
          ניחומים <PriceTag currency="silver" amount={live?.config?.loseSilver ?? 100} />.
          ה־HP האמיתי של הצוות לא נפגע.</p>
        {live && !live.enabled && <p className="locked-note"><Icon name="lock" size={15} /> PvP חי כבוי כרגע על ידי ההנהלה.</p>}
        <div className="r4-rules">
          <span className="r4-rules-title"><Icon name="list" size={16} /> חוקי ההזמנה שלי</span>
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
        <section className="card r4-panel r4-invites">
          <Head icon="mail" color="#e64980" sub="אתגרים שמחכים לתשובה">הזמנות PvP</Head>
          {live.invites.map((inv: any) => (
            <div key={inv.id} className="history-row r4-history-row r4-invite-row">
              <span className="r3-disc sm" style={{ ['--cat' as any]: '#e64980' }}>
                <img src={artwork(448)} alt="" style={{ width: 36, height: 36 }} /></span>
              <span style={{ flex: 1 }}>
                {inv.incoming ? <><b>{inv.fromName}</b> מאתגר אותך!</> : <>הזמנת את <b>{inv.toName}</b> — ממתין לתשובה…</>}
                <small className="muted" style={{ display: 'block' }}>{inv.rulesHe} · פג בעוד {Math.max(0, Math.ceil((inv.expiresAt - Date.now()) / 1000))} שנ׳</small>
              </span>
              {inv.incoming ? <>
                <button className="btn small primary" onClick={() => respondInvite(inv.id, true)}>
                  <Icon name="sword" size={14} /> קבל אתגר</button>
                <button className="btn small ghost" onClick={() => respondInvite(inv.id, false)}>דחה</button>
              </> : <button className="btn small ghost" onClick={() => respondInvite(inv.id, false)}>בטל הזמנה</button>}
            </div>
          ))}
        </section>
      )}
      <Head icon="bolt" color="#35b26f" sub="שלח הזמנה — הקרב מתחיל ברגע שהיריב מאשר">
        מחוברים עכשיו — אתגר לקרב חי</Head>
      {(live?.players || []).length === 0 && (
        <Empty icon="vs" text="אין שחקנים מחוברים אחרים כרגע לקרב חי — אבל אפשר לאתגר צוות שמור של שחקן אמיתי מיד.">
          <button className="btn primary" onClick={() => startAsync()}>
            <Icon name="target" size={16} /> מצא יריב אסינכרוני עכשיו</button>
        </Empty>)}
      <div className="tiles gym-tiles r4-player-tiles">
        {(live?.players || []).map((p: any, idx: number) => (
          <section key={p.id} className="r3-living r4-player-card"
            style={{ ['--cat' as any]: '#e64980', animationDelay: `${Math.min(idx, 8) * 45}ms` }}>
            <div className="r4-player-head">
              <span className="r3-disc" style={{ ['--cat' as any]: '#e64980' }}>
                <img src={artwork(448)} alt="" style={{ width: 48, height: 48 }} /></span>
              <span className="r3-card-title">
                <b><OnlineDot on /> {p.trainerName} <DeviceChip device={p.device} /></b>
                <small>דרגה {p.level}{p.title ? ` · ${p.title}` : ''}</small>
              </span>
              <span className="r3-pct">{p.teamCount} בצוות</span>
            </div>
            {p.inBattle && <small className="r4-in-battle"><Icon name="sword" size={13} /> בקרב חי כרגע</small>}
            <button className="btn primary r3-cta" disabled={!live?.enabled || p.teamCount === 0 || p.inBattle}
              onClick={() => invite(p.id)}><Icon name="sword" size={16} /> שלח הזמנת קרב חי</button>
          </section>
        ))}
      </div>
      <section className="card r4-panel">
        <Head icon="target" color="#7b5ea7"
          sub="קרב מול הצוות השמור האמיתי של שחקן אחר — בכל שעה, גם כשהוא לא מחובר">
          PvP אסינכרוני (מול צוות שמור)</Head>
        <div className="r4-async-top">
          <span className="r3-chip light"><CurrencyIcon kind="silver" size={17} /> פרס ניצחון 1,000 כסף</span>
          <button className="btn primary big-btn" onClick={() => startAsync()}>
            <Icon name="compass" size={18} /> מצא יריב אקראי</button>
        </div>
        <div className="tiles gym-tiles r4-player-tiles" style={{ marginTop: 12 }}>
          {playersPaged.slice.map((p: any, idx: number) => (
            <section key={p.id} className="r3-living r4-player-card"
              style={{ ['--cat' as any]: '#7b5ea7', animationDelay: `${Math.min(idx, 7) * 45}ms` }}>
              <div className="r4-player-head">
                <span className="r3-card-title">
                  <b><OnlineDot on={p.online} /> {p.trainer_name}</b>
                  <small>דרגה {p.level}{p.online ? ' · מחובר עכשיו' : ''}</small>
                </span>
                <span className="r3-pct">{p.teamHidden ? 'צוות מוסתר' : `${p.team.length} בצוות`}</span>
              </div>
              <div className="fighter-preview r4-fighter-preview">
                {p.team.map((t: any) => (
                  <span key={t.id} className="preview-slot" title={`${pname(t)} רמה ${t.level}`}>
                    <img src={t.sprite} alt="" /><small>Lv.{t.level}</small>
                  </span>
                ))}
                {p.team.length === 0 && <small className="muted">{p.teamHidden ? 'השחקן הסתיר את הצוות שלו' : 'אין צוות'}</small>}
              </div>
              <button className="btn r3-cta" disabled={p.team.length === 0 && !p.teamHidden} onClick={() => startAsync(p.id)}>
                <Icon name="sword" size={15} /> אתגר אסינכרוני</button>
            </section>
          ))}
        </div>
        <GuidePager page={playersPaged.page} pages={playersPaged.pages} total={players.length}
          perPage={playersPaged.perPage} setPage={playersPaged.setPage} color="#7b5ea7" />
      </section>
      </>}
      <section className="card r4-panel">
        <Head icon="list" color="#ffb020">היסטוריית PvP</Head>
        {histList.length === 0 && <p className="muted">עוד לא נלחמת ב־PvP.</p>}
        {histPaged.slice.map((h: any) => (
          <div key={h.id} className="history-row r4-history-row">
            <span className={`r4-result-badge ${h.result === 'won' ? 'won' : 'lost'}`}>
              {h.result === 'won'
                ? <img src={itemSprite('gold-bottle-cap')} alt="" />
                : <Icon name="heart" size={17} />}</span>
            <span style={{ flex: 1 }}><b>{h.result === 'won' ? 'ניצחון' : 'הפסד'}</b> מול {h.opponent}</span>
            <small className="muted">{timeAgo(h.created_at)}</small>
          </div>
        ))}
        <GuidePager page={histPaged.page} pages={histPaged.pages} total={histList.length}
          perPage={histPaged.perPage} setPage={histPaged.setPage} color="#ffb020" />
      </section>
    </div>
  );
}

// ---------------- Leaderboards (6 boards + PvP, round 4) ----------------
const BOARD_META: any = {
  wins: [artwork(448), '#e64980', 'sword'],
  catches: [itemSprite('ultra-ball'), '#35b26f', 'target'],
  dex: [artwork(151), '#d63a2a', 'book'],
  wealth: [itemSprite('nugget'), '#e6a700', 'star'],
  badges: [itemSprite('gold-bottle-cap'), '#b08968', 'badge'],
  shiny: [itemSprite('shiny-stone'), '#f95587', 'sparkle'],
  pvpWins: [artwork(94), '#735797', 'vs'],
};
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
  const [boardArt, boardColor] = BOARD_META[board.id] || BOARD_META.wins;
  const paged = usePaged(sorted, 15, cat + ':' + sorted.length);
  const medal = (place: number) => (
    <span className={`r4-medal m${place + 1}`} title={`מקום ${place + 1}`}>
      {place === 0 ? <Icon name="crown" size={17} /> : place + 1}</span>
  );
  return (
    <div className="r3-page r4-page">
      <PageHero theme="leaderboard" kicker="קהילה · היכל התהילה" title="לוחות המובילים"
        sub="6 לוחות: קרבות, תפיסות, פוקידקס, עושר, תגים, שייני — וגם PvP. מי המאמן הגדול בעולם?">
        <HeroChip img={boardArt} hot>הלוח הנוכחי: {stripEmoji(board.he)}</HeroChip>
        {myRank && <HeroChip icon="trophy">המיקום שלי #{myRank}</HeroChip>}
        <HeroChip icon="team">{rows.length} מאמנים בדירוג</HeroChip>
      </PageHero>
      <div className="r4-board-nav" role="tablist" aria-label="לוחות מובילים">
        {boards.map((b: any) => {
          const [art, color, icon] = BOARD_META[b.id] || BOARD_META.wins;
          return (
            <button key={b.id} role="tab" aria-selected={cat === b.id}
              className={`r4-board-card ${cat === b.id ? 'active' : ''}`}
              style={{ ['--cat' as any]: color }} onClick={() => setCat(b.id)}>
              <span className="r3-disc sm"><img src={art} alt="" loading="lazy"
                style={{ width: 34, height: 34 }}
                onError={(e: any) => { e.currentTarget.style.display = 'none'; }} /></span>
              <span className="r4-board-card-text">
                <b><Icon name={icon} size={14} /> {stripEmoji(b.he)}</b>
                <small>{data?.myRanks?.[b.id] ? `המיקום שלי #${data.myRanks[b.id]}` : 'לחץ לצפייה'}</small>
              </span>
            </button>
          );
        })}
      </div>
      {me && (
        <section className="r4-my-rank" style={{ ['--cat' as any]: boardColor }}>
          <span className="r4-my-rank-num">#{myRank}</span>
          <ProfileAvatar boot={boot} user={me} size={52} />
          <div className="r4-my-rank-text">
            <b>המיקום שלי ב{stripEmoji(board.he)}</b>
            <small>דרגה {me.level} · {fmt(me.battles || 0)} קרבות · {fmt(me.wins || 0)} ניצחונות</small>
          </div>
          <span className="r4-my-rank-score">
            {board.id === 'wealth'
              ? <PriceTag currency="silver" amount={me[board.key] || 0} big />
              : <b>{scoreOf(me)}</b>}
            <small>{board.id === 'wealth' ? 'שווי (כסף + זהב בשער ההמרה)' : stripEmoji(board.he)}</small>
          </span>
        </section>
      )}
      {sorted.length > 0 && (
        <section className="r4-podium-stage" style={{ ['--cat' as any]: boardColor }}>
          <span className="r4-podium-ghost" aria-hidden><img src={boardArt} alt="" loading="lazy"
            onError={(e: any) => { e.currentTarget.style.display = 'none'; }} /></span>
          <span className="r4-podium-sparkles" aria-hidden><i /><i /><i /><i /><i /></span>
          <div className="podium r4-podium">
            {podiumOrder.map(r => {
              const place = sorted.indexOf(r);
              return (
                <div key={r.id} className={`podium-item p${place} ${r.me ? 'me' : ''}`}>
                  <button className="podium-profile" title="לפרופיל" onClick={() => openProfile(r.username)}>
                    <span className="r4-podium-avatar">
                      <ProfileAvatar boot={boot} user={r} size={place === 0 ? 92 : 72} />
                      {place === 0 && <span className="r4-podium-crown"><Icon name="crown" size={26} /></span>}
                    </span>
                    <b>{r.trainerName}{r.me ? ' (אני)' : ''}</b>
                  </button>
                  <small>דרגה {r.level}{r.title ? ` · ${r.title}` : ''}</small>
                  <span className="podium-score">
                    {board.id === 'wealth'
                      ? <PriceTag currency="silver" amount={r[board.key] || 0} />
                      : scoreOf(r)}
                  </span>
                  <div className="podium-base">{medal(place)}<span>{place + 1}</span></div>
                </div>
              );
            })}
          </div>
        </section>
      )}
      <section className="card table-wrap r4-lb-table-card">
        <Head icon="list" color={boardColor} sub={`מדורג לפי ${stripEmoji(board.he)}`}>
          הדירוג המלא</Head>
        <div className="r4-table-scroll">
        <table className="table r4-lb-table">
          <thead><tr><th>#</th><th>מאמן</th><th>דרגה</th><th>קרבות</th><th>ניצחונות</th>
            <th>תפיסות</th><th>פוקידקס</th><th>עושר</th><th>תגים</th><th>שייני</th><th>PvP</th></tr></thead>
          <tbody>{paged.slice.map((r) => {
            const i = sorted.indexOf(r);
            return (
            <tr key={r.id} className={`${r.me ? 'me' : ''} ${i < 3 ? 'top3' : ''}`}>
              <td>{i < 3 ? medal(i) : <span className="r4-rank-num">{i + 1}</span>}</td>
              <td><button className="profile-link r4-lb-name" title="לפרופיל" onClick={() => openProfile(r.username)}>
                <ProfileAvatar boot={boot} user={r} size={36} />
                <span><b><OnlineDot on={r.online} /> {r.trainerName}{r.me ? ' (אני)' : ''}</b>
                  <small className="muted">{r.title || ''}{r.status ? ` · ${r.status}` : ''}</small></span>
                <DeviceChip device={r.device} /></button></td>
              <td>{r.level}</td><td>{fmt(r.battles || 0)}</td><td>{fmt(r.wins || 0)}</td>
              <td>{fmt(r.catches || 0)}</td><td>{r.dex}/1025</td>
              <td><PriceTag currency="silver" amount={r.wealth || 0} /></td><td>{r.badges}/72</td>
              <td>{r.shiny}</td><td>{r.pvpWins}</td>
            </tr>
            );
          })}</tbody>
        </table>
        </div>
        {rows.length === 0 && <Empty icon="trophy" text="טוען לוחות מובילים…" />}
        <GuidePager page={paged.page} pages={paged.pages} total={sorted.length}
          perPage={paged.perPage} setPage={paged.setPage} color={boardColor} />
      </section>
    </div>
  );
}

// ---------------- Forum ----------------
export function ForumView({ ctx }: any) {
  const { say, boot, openProfile } = ctx;
  const isAdmin = isStaffUser(boot?.user); // staff moderation (admin/manager/moderator)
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
      <span className="chip admin-chip"><Icon name="shield" size={13} /> {ROLE_HE[roleOfUser(boot?.user)] || 'צוות'}</span>
      <button className="btn small" onClick={() => adminAct(
        () => api(`/api/admin/forum/threads/${t.id}/pin`, { body: {} }),
        t.pinned ? 'ההצמדה הוסרה' : 'האשכול הוצמד לראש הרשימה')}>
        {t.pinned ? 'בטל הצמדה' : 'הצמד לראש'}</button>
      <button className="btn small" onClick={() => adminAct(
        () => api(`/api/admin/forum/threads/${t.id}/lock`, { body: {} }),
        t.locked ? 'האשכול נפתח לתגובות' : 'האשכול ננעל')}>
        {t.locked ? 'פתח' : 'נעל'}</button>
      {!inList && <button className="btn small" onClick={() =>
        setEditing({ kind: 'thread', id: t.id, title: t.title, body: t.body })}>ערוך</button>}
      <button className="btn small danger" onClick={async () => {
        if (!await confirmDialog(`למחוק את האשכול "${t.title}" וכל תגובותיו?`, { confirmText: 'מחק' })) return;
        adminAct(async () => {
          await api(`/api/admin/forum/threads/${t.id}`, { method: 'DELETE' });
          setOpenThread(null);
        }, 'האשכול נמחק');
      }}>מחק</button>
    </div>
  );
  const saveEdit = async () => {
    try {
      if (editing.kind === 'thread')
        await api(`/api/admin/forum/threads/${editing.id}`, { method: 'PUT', body: { title: editing.title, body: editing.body } });
      else
        await api(`/api/admin/forum/posts/${editing.id}`, { method: 'PUT', body: { body: editing.body } });
      say('נשמר'); setEditing(null); refreshThread(); load();
    } catch (e: any) { say(e.message, 'error'); }
  };
  const sendReply = async () => {
    try {
      await api(`/api/forum/${openThread.thread.id}/posts`, { body: { body: reply } });
      setReply(''); refreshThread();
    } catch (e: any) { say(e.message, 'error'); }
  };
  const catMeta = (c: any, i: number) => {
    const palette: any[] = [
      [artwork(39), '#ff9ec7', 'chat'], [artwork(448), '#e64980', 'sword'],
      [itemSprite('town-map'), '#2f7fe0', 'compass'], [artwork(151), '#ff6eb4', 'book'],
      [itemSprite('ultra-ball'), '#35b26f', 'target'], [artwork(94), '#735797', 'moon'],
      [itemSprite('gold-bottle-cap'), '#ffb020', 'trophy'], [artwork(133), '#f26430', 'heart'],
    ];
    return palette[i % palette.length];
  };
  const threadsPaged = usePaged(visible, 10, category + ':' + search + ':' + visible.length);
  const postsPaged = usePaged(openThread?.posts || [], 10,
    String(openThread?.thread?.id || '') + ':' + (openThread?.posts?.length || 0));
  const activeCat = categories.find((c: any) => c.id === category);
  return (
    <div className="r3-page r4-page">
      <PageHero theme="forum" kicker="קהילה · דיונים ומדריכים" title="פורום המאמנים"
        sub="דיונים, מדריכים וקהילה — שתף תפיסות, שאל שאלות ובנה אסטרטגיות עם מאמנים אחרים.">
        <HeroChip img={artwork(39)} hot>{visible.length} אשכולות{activeCat ? ` ב${stripEmoji(activeCat.he)}` : ''}</HeroChip>
        {unreadTotal > 0 && <HeroChip icon="bell">{unreadTotal} לא נקראו</HeroChip>}
        <HeroChip icon="list">{categories.length} קטגוריות</HeroChip>
      </PageHero>
      {editing && (
        <Modal title={editing.kind === 'thread' ? 'עריכת אשכול (אדמין)' : 'עריכת תגובה (אדמין)'}
          onClose={() => setEditing(null)} wide>
          {editing.kind === 'thread' && (
            <input dir="auto" lang="he" value={editing.title} style={{ width: '100%', marginBottom: 8 }}
              onChange={e => setEditing({ ...editing, title: e.target.value })} />)}
          <RichEditor value={editing.body} minHeight={160}
            onChange={(body: string) => setEditing({ ...editing, body })} />
          <div className="row wrap">
            <button className="btn primary" onClick={saveEdit}>שמור</button>
            <button className="btn ghost" onClick={() => setEditing(null)}>ביטול</button>
          </div>
        </Modal>
      )}
      {openThread ? (
        <section className="card r4-panel r4-thread-view">
          <button className="link-btn r4-back-btn" onClick={() => { setOpenThread(null); load(); }}>
            <Icon name="compass" size={15} /> חזרה לאשכולות</button>
          <div className="r4-thread-head">
            <h3>{openThread.thread.pinned && <span className="r4-pin-badge"><Icon name="star" size={14} /> מוצמד</span>}
              {openThread.thread.title}</h3>
            <div className="r4-thread-tags">
              <span className="chip r4-cat-tag">{stripEmoji(openThread.thread.categoryHe)}</span>
              <span className="chip"><Icon name="search" size={13} /> {fmt(openThread.thread.views || 0)} צפיות</span>
              <span className="chip"><Icon name="chat" size={13} /> {openThread.posts.length} תגובות</span>
              {openThread.thread.locked && <span className="chip locked-chip"><Icon name="lock" size={13} /> נעול</span>}
            </div>
          </div>
          {threadAdminBar(openThread.thread)}
          <div className="post main-post r4-post main">
            <button className="profile-link" title="לפרופיל" onClick={() => openProfile(openThread.thread.account)}>
              <ProfileAvatar boot={boot} user={openThread.thread} size={52} /></button>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="r4-post-meta">
                <button className="profile-link" onClick={() => openProfile(openThread.thread.account)}>
                  <b>{openThread.thread.username}</b></button>
                <span className="r4-op-tag">פותח האשכול</span>
                <small className="muted">{timeAgo(openThread.thread.created_at)}
                  {Number(openThread.thread.edited_at) > 0 && ' · נערך'}</small>
              </div>
              <RichBody html={openThread.thread.body} />
            </div>
          </div>
          {postsPaged.slice.map((p: any, i: number) => (
            <div key={p.id} className="post r4-post" style={{ animationDelay: `${Math.min(i, 9) * 40}ms` }}>
              <button className="profile-link" title="לפרופיל" onClick={() => openProfile(p.account)}>
                <ProfileAvatar boot={boot} user={p} size={44} /></button>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="r4-post-meta">
                  <button className="profile-link" onClick={() => openProfile(p.account)}><b>{p.username}</b></button>
                  <RoleTag role={p.authorRole} />
                  <small className="muted">{timeAgo(p.created_at)}
                    {Number(p.edited_at) > 0 && ' · נערך'}</small>
                  <span className="r4-post-num">#{(postsPaged.page - 1) * postsPaged.perPage + i + 1}</span>
                </div>
                <RichBody html={p.body} />
                {isAdmin && (
                  <div className="row wrap forum-admin-bar">
                    <button className="btn small" onClick={() =>
                      setEditing({ kind: 'post', id: p.id, body: p.body })}>ערוך</button>
                    <button className="btn small danger" onClick={async () => {
                      if (!await confirmDialog('למחוק את התגובה?', { confirmText: 'מחק' })) return;
                      adminAct(() => api(`/api/admin/forum/posts/${p.id}`, { method: 'DELETE' }), 'התגובה נמחקה');
                    }}>מחק</button>
                  </div>)}
              </div>
            </div>
          ))}
          <GuidePager page={postsPaged.page} pages={postsPaged.pages}
            total={openThread.posts.length} perPage={postsPaged.perPage}
            setPage={postsPaged.setPage} color="#ff9ec7" />
          {openThread.thread.locked && !isAdmin
            ? <div className="locked-note"><Icon name="lock" size={15} /> האשכול נעול לתגובות על ידי המנהל.</div>
            : <div className="r4-reply-box">
              {openThread.thread.locked && <div className="locked-note"><Icon name="lock" size={15} /> האשכול נעול — כאיש צוות אתה עדיין יכול להגיב.</div>}
              <Head icon="chat" color="#ff9ec7">התגובה שלך</Head>
              <RichEditor value={reply} placeholder="כתוב תגובה מעוצבת…"
                minHeight={90} onChange={setReply} />
              <button className="btn primary" style={{ marginTop: 8 }}
                disabled={!richTextOf(reply) && !/<img/i.test(reply)} onClick={sendReply}>
                <Icon name="mail" size={15} /> שלח תגובה</button>
            </div>}
        </section>
      ) : <>
        <div className="r4-board-nav r4-forum-cats" role="tablist" aria-label="קטגוריות פורום">
          <button role="tab" aria-selected={category === 'all'}
            className={`r4-board-card ${category === 'all' ? 'active' : ''}`}
            style={{ ['--cat' as any]: '#ff9ec7' }}
            onClick={() => { setCategory('all'); load('all'); }}>
            <span className="r3-disc sm"><img src={artwork(39)} alt="" style={{ width: 36, height: 36 }} /></span>
            <span className="r4-board-card-text">
              <b><Icon name="list" size={14} /> כל הקטגוריות</b>
              <small>{unreadTotal ? `${unreadTotal} לא נקראו` : 'כל האשכולות'}</small>
            </span>
            {unreadTotal > 0 && <span className="r4-unread-badge">{unreadTotal}</span>}
          </button>
          {categories.map((c: any, i: number) => {
            const [art, color, icon] = catMeta(c, i);
            return (
              <button key={c.id} role="tab" aria-selected={category === c.id}
                className={`r4-board-card ${category === c.id ? 'active' : ''} ${c.enabled ? '' : 'disabled-cat'}`}
                style={{ ['--cat' as any]: color }}
                onClick={() => { setCategory(c.id); load(c.id); setForm(f => ({ ...f, category: c.id })); }}>
                <span className="r3-disc sm"><img src={art} alt="" loading="lazy"
                  style={{ width: 36, height: 36 }}
                  onError={(e: any) => { e.currentTarget.style.display = 'none'; }} /></span>
                <span className="r4-board-card-text">
                  <b><Icon name={c.enabled ? icon : 'lock'} size={14} /> {stripEmoji(c.he)}</b>
                  <small>{c.threads} אשכולות{c.unread ? ` · ${c.unread} חדשים` : ''}{c.enabled ? '' : ' · נעולה'}</small>
                </span>
                {c.unread > 0 && <span className="r4-unread-badge">{c.unread}</span>}
              </button>
            );
          })}
        </div>
        <section className="card r4-panel">
          <Head icon="chat" color="#ff9ec7" sub="כותרת טובה + תוכן מעוצב = דיון חי">אשכול חדש</Head>
          <div className="row wrap" style={{ marginBottom: 8 }}>
            <label>קטגוריה
              <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
                {categories.filter((c: any) => c.enabled || isAdmin).map((c: any) => (
                  <option key={c.id} value={c.id}>{stripEmoji(c.he)}</option>))}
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
                setForm({ title: '', body: '', category: form.category }); say('האשכול פורסם!'); open(r.id);
              } catch (e: any) { say(e.message, 'error'); }
            }}><Icon name="sparkle" size={15} /> פרסם אשכול</button>
        </section>
        <div className="row toolbar r4-toolbar">
          <SearchBox value={search} placeholder="חיפוש בפורום…"
            onChange={(v: string) => { setSearch(v); load(category, v); }} />
          <span className="r3-pct">{visible.length} אשכולות</span>
        </div>
        <div className="r4-thread-list">
        {threadsPaged.slice.map((t, i) => {
          const ci = categories.findIndex((c: any) => c.id === t.category);
          const [, color] = catMeta(t, Math.max(0, ci));
          return (
          <section key={t.id} className={`r3-living r4-thread-card ${t.pinned ? 'pinned' : ''} ${t.unread ? 'unread' : ''}`}
            style={{ ['--cat' as any]: color, animationDelay: `${Math.min(i, 9) * 40}ms` }}
            onClick={() => open(t.id)}>
            {t.pinned && <span className="r3-ribbon">מוצמד</span>}
            <button className="profile-link" title="לפרופיל" onClick={e => { e.stopPropagation(); openProfile(t.account); }}>
              <ProfileAvatar boot={boot} user={t} size={54} /></button>
            <div className="r4-thread-main">
              <b className="r4-thread-title">{t.title}
                {t.unread && <span className="chip unread-chip r4-unread-chip">לא נקרא</span>}
                {t.locked && <span className="chip locked-chip"><Icon name="lock" size={12} /> נעול</span>}</b>
              <small className="muted">מאת {t.username} <RoleTag role={t.authorRole} /> · {timeAgo(t.created_at)}</small>
              <p className="thread-preview">{t.preview}</p>
              {threadAdminBar(t, true)}
            </div>
            <div className="r4-thread-stats">
              <span className="chip r4-cat-tag">{stripEmoji(t.categoryHe)}</span>
              <span className="r4-thread-stat"><Icon name="chat" size={15} /><b>{t.replies}</b><small>תגובות</small></span>
              <span className="r4-thread-stat"><Icon name="search" size={15} /><b>{fmt(t.views || 0)}</b><small>צפיות</small></span>
            </div>
          </section>
          );
        })}
        </div>
        <GuidePager page={threadsPaged.page} pages={threadsPaged.pages} total={visible.length}
          perPage={threadsPaged.perPage} setPage={threadsPaged.setPage} color="#ff9ec7" />
        {visible.length === 0 && <Empty icon="chat" text="אין אשכולות עדיין — פתח את הראשון!" />}
      </>}
    </div>
  );
}

// ---------------- Messages ----------------
export function MessagesView({ ctx }: any) {
  const { boot, say, refresh, openProfile } = ctx;
  const [data, setData] = useState<any>(null);
  const [partner, setPartner] = useState<string>('');
  const [body, setBody] = useState('');
  const boxRef = useRef<HTMLDivElement>(null);
  const load = () => api('/api/messages').then(r => { setData(r); refresh(); }).catch(() => {});
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, []);
  const lastMsgId = lastMessageId(data?.messages);
  useLayoutEffect(() => {
    const el = boxRef.current; if (!el) return;
    el.scrollTop = el.scrollHeight;
    const t = setTimeout(() => { if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight; }, 120);
    return () => clearTimeout(t);
  }, [lastMsgId, partner]);
  const convos = new Map<string, any>();
  for (const m of data?.messages || []) {
    const otherId = m.from_user === boot.user.id ? m.to_user : m.from_user;
    const otherName = m.from_user === boot.user.id ? m.to_name : m.from_name;
    if (!convos.has(otherId)) convos.set(otherId, { id: otherId, name: otherName, last: m, count: 0 });
    convos.get(otherId).count++;
  }
  const convoList = [...convos.values()];
  const convosPaged = usePaged(convoList, 10, String(convoList.length));
  if (!data) return <p className="muted">טוען הודעות…</p>;
  const thread = partner
    ? data.messages.filter((m: any) => m.from_user === partner || m.to_user === partner).slice().reverse()
    : [];
  const partnerPlayer = data.players.find((p: any) => p.id === partner);
  const partnerName = partnerPlayer?.trainer_name || convos.get(partner)?.name || '';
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
  const avatarOf = (id: string, name: string, size = 46) => {
    const pl = data.players.find((x: any) => x.id === id);
    return pl
      ? <ProfileAvatar boot={boot} user={pl} size={size} />
      : <span className="avatar r4-letter-avatar" style={{ width: size, height: size }}>{name.slice(0, 1)}</span>;
  };
  return (
    <div className="r3-page r4-page">
      <PageHero theme="messages" kicker="קהילה · שיחות אישיות" title="הודעות פרטיות"
        sub="שיחות אישיות עם מאמנים אחרים — תאם קרבות, מסחר וסתם צ׳אט חברי.">
        <HeroChip img={artwork(279)} hot>{convoList.length} שיחות</HeroChip>
        <HeroChip icon="team">{data.players.filter((p: any) => p.online).length} מחוברים עכשיו</HeroChip>
        <HeroChip icon="lock">{data.messageFrom === 'friends' ? 'רק חברים כותבים לי'
          : data.messageFrom === 'none' ? 'הודעות סגורות' : 'כולם יכולים לכתוב לי'}</HeroChip>
      </PageHero>
      <section className="card r4-panel r4-privacy-row">
        <span className="r3-disc sm" style={{ ['--cat' as any]: '#4da3ff' }}><Icon name="lock" size={20} /></span>
        <b>מי יכול לכתוב לי?</b>
        <select value={data.messageFrom || 'all'} onChange={e => savePrivacy(e.target.value)}>
          <option value="all">כולם</option>
          <option value="friends">רק חברים (מי שאני עוקב אחריהם)</option>
          <option value="none">אף אחד</option>
        </select>
        <small className="muted">חסימות מההגדרות ממשיכות לחול תמיד. אדמין יכול לכתוב תמיד.</small>
      </section>
      <div className="messages-layout r4-messages-layout">
        <aside className="card convo-list r4-convo-panel">
          <Head icon="chat" color="#4da3ff" sub={`${convoList.length} שיחות פעילות`}>שיחות</Head>
          {convosPaged.slice.map(c => {
            const pl = data.players.find((x: any) => x.id === c.id);
            return (
            <button key={c.id} className={`convo r4-convo ${partner === c.id ? 'active' : ''}`} onClick={() => setPartner(c.id)}>
              <span className="r4-convo-avatar">{avatarOf(c.id, c.name)}
                {pl?.online && <i className="avatar-online" />}</span>
              <span className="r4-convo-main"><b>{c.name}</b>
                <small className="convo-preview">
                  {c.last.from_user === boot.user.id ? 'אתה: ' : ''}{c.last.body}</small></span>
              <span className="r4-convo-side">
                <small className="muted">{timeAgo(c.last.created_at)}</small>
                <span className="r4-convo-count">{c.count}</span>
              </span>
            </button>
            );
          })}
          {convos.size === 0 && <Empty icon="mail" text="אין שיחות עדיין — התחל אחת למטה" />}
          <GuidePager page={convosPaged.page} pages={convosPaged.pages} total={convoList.length}
            perPage={convosPaged.perPage} setPage={convosPaged.setPage} color="#4da3ff" />
          <Head icon="mail" color="#ffb020">שיחה חדשה</Head>
          <select value={partner} onChange={e => setPartner(e.target.value)} style={{ width: '100%' }}>
            <option value="">בחר שחקן…</option>
            {data.players.map((p: any) => <option key={p.id} value={p.id}>{p.online ? 'מחובר · ' : ''}{p.trainer_name} (דרגה {p.level})</option>)}
          </select>
          {data.players.length === 0 && <p className="muted">אין שחקנים אחרים עדיין.</p>}
        </aside>
        <section className="card chat-thread r4-thread-panel">
          {partner ? <>
            <div className="r4-thread-partner">
              {avatarOf(partner, partnerName, 52)}
              <div className="r4-convo-main">
                <b>{partnerName}</b>
                <small className="muted">
                  {partnerPlayer
                    ? <><OnlineDot on={partnerPlayer.online} /> דרגה {partnerPlayer.level}
                        {partnerPlayer.online ? ' · מחובר עכשיו' : ' · לא מחובר'}{' '}
                        <DeviceChip device={partnerPlayer.device} /></>
                    : 'שיחה קיימת'}
                </small>
              </div>
              {partnerPlayer?.username && (
                <button className="btn small ghost" onClick={() => openProfile(partnerPlayer.username)}>
                  <Icon name="profile" size={14} /> לפרופיל</button>)}
            </div>
            <div className="thread-messages r4-thread-messages" ref={boxRef}>
              {thread.length === 0 && (
                <div className="r4-thread-empty">
                  <img src={artwork(279)} alt="" loading="lazy" />
                  <b>תחילת השיחה עם {partnerName}</b>
                  <small className="muted">כתוב הודעה ראשונה — אולי אתגר לקרב?</small>
                </div>)}
              {thread.map((m: any) => (
                <div key={m.id} className={`bubble r4-bubble ${m.from_user === boot.user.id ? 'mine' : 'theirs'}`}>
                  <span className="r4-bubble-text">{m.body}</span>
                  <small>{fmtTime(m.created_at)} · {timeAgo(m.created_at)}</small>
                </div>
              ))}
            </div>
            <div className="row r4-compose">
              <input placeholder="כתוב הודעה…" value={body} style={{ flex: 1 }} onChange={e => setBody(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && !e.nativeEvent.isComposing && send()} />
              <button className="btn primary" disabled={!body.trim()} onClick={send}>
                <Icon name="mail" size={15} /> שלח</button>
            </div>
          </> : (
            <div className="r4-thread-empty big">
              <img src={artwork(279)} alt="" loading="lazy" />
              <b>בחר שיחה מהרשימה או התחל שיחה חדשה</b>
              <small className="muted">ההודעות הפרטיות שלך מחכות כאן</small>
            </div>)}
        </section>
      </div>
    </div>
  );
}

// ---------------- Profile ----------------

// ---------------- Notifications (full page) ----------------
export const NOTIF_META: any = {
  system: [itemSprite('master-ball'), '#7b2ff7', 'shield'],
  events: [artwork(133), '#f26430', 'gift'],
  trade: [itemSprite('kings-rock'), '#b06ee8', 'swap'],
  pvp: [artwork(448), '#e64980', 'sword'],
  forum: [artwork(39), '#ff9ec7', 'chat'],
  mentions: [artwork(279), '#4da3ff', 'bell'],
  achievements: [itemSprite('gold-bottle-cap'), '#ffb020', 'trophy'],
  drops: [itemSprite('key-stone'), '#e6a700', 'gift'],
};
export const notifMeta = (kind: string) => NOTIF_META[kind] || NOTIF_META.system;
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
    <div className="notif-page r3-page r4-page">
      <PageHero theme="notifications" kicker="העולם שלך · עדכונים" title="התראות"
        sub="כל מה שקרה בעולם שלך — מסחר, קרבות, פורום והישגים, במקום אחד."
        action={(
          <div className="r4-hero-actions">
            {data?.unread > 0 && (
              <button className="btn primary" onClick={markAll}>
                <Icon name="check" size={15} /> סמן הכול כנקרא</button>)}
            <button className="btn" onClick={() => go('profile')}>
              <Icon name="profile" size={15} /> לפרופיל שלי</button>
          </div>
        )}>
        <HeroChip img={artwork(358)} hot>
          {data ? `${data.total} התראות${data.unread ? ` · ${data.unread} חדשות שלא נקראו` : ' · הכול נקרא'}` : 'טוען…'}</HeroChip>
        {kind !== 'all' && <HeroChip icon={notifMeta(kind)[2]}>מסונן: {stripEmoji(NOTIF_KIND_HE[kind])}</HeroChip>}
      </PageHero>
      <div className="r4-board-nav r4-notif-kinds" role="tablist" aria-label="סוגי התראות">
        <button role="tab" aria-selected={kind === 'all'}
          className={`r4-board-card ${kind === 'all' ? 'active' : ''}`}
          style={{ ['--cat' as any]: '#ffb020' }}
          onClick={() => { setKind('all'); load(1, 'all'); }}>
          <span className="r3-disc sm"><img src={artwork(358)} alt="" style={{ width: 36, height: 36 }} /></span>
          <span className="r4-board-card-text"><b><Icon name="bell" size={14} /> הכול</b>
            <small>{data ? `${data.total} התראות` : 'טוען…'}</small></span>
          {data?.unread > 0 && <span className="r4-unread-badge">{data.unread}</span>}
        </button>
        {Object.entries(NOTIF_KIND_HE).map(([id, label]: any) => {
          const [art, color, icon] = notifMeta(id);
          const unread = data?.kindCounts?.[id]?.unread || 0;
          return (
            <button key={id} role="tab" aria-selected={kind === id}
              className={`r4-board-card ${kind === id ? 'active' : ''}`}
              style={{ ['--cat' as any]: color }}
              onClick={() => { setKind(id); load(1, id); }}>
              <span className="r3-disc sm"><img src={art} alt="" loading="lazy"
                style={{ width: 34, height: 34 }}
                onError={(e: any) => { e.currentTarget.style.display = 'none'; }} /></span>
              <span className="r4-board-card-text">
                <b><Icon name={icon} size={14} /> {stripEmoji(label)}</b>
                <small>{unread ? `${unread} חדשות` : 'אין חדשות'}</small></span>
              {unread > 0 && <span className="r4-unread-badge">{unread}</span>}
            </button>
          );
        })}
      </div>
      <section className="card notif-card r4-notif-card">
        {!data && <p className="muted center">טוען התראות…</p>}
        {data && data.notifications.length === 0 && (
          <div className="notif-empty r4-notif-empty">
            <img src={artwork(358)} alt="" loading="lazy" />
            <p>{kind === 'all'
              ? 'אין התראות עדיין. צא לקרבות שדה, סחר עם שחקנים — והעולם ידבר איתך כאן.'
              : `אין התראות מסוג ${stripEmoji(NOTIF_KIND_HE[kind])}.`}</p>
            <button className="btn primary" onClick={() => go('battle')}>
              <Icon name="grass" size={15} /> לקרבות שדה</button></div>
        )}
        {(data?.notifications || []).map((n: any, i: number) => {
          const [art, color, icon] = notifMeta(n.kind);
          return (
          <button key={n.id} className={`notif-item big r4-notif-item ${n.read ? '' : 'unread'}`}
            style={{ ['--cat' as any]: color, animationDelay: `${Math.min(i, 14) * 35}ms` }}
            onClick={() => markOne(n)}>
            <span className="r3-disc sm r4-notif-disc">
              <img src={n.image || art} alt="" loading="lazy" style={{ width: 34, height: 34 }}
                onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
              {!n.read && <i className="r4-notif-new-dot" aria-hidden />}
            </span>
            <span className="notif-body r4-notif-body">
              <span className="r4-notif-text">{n.body}</span>
              <small>
                <span className="r4-notif-kind"><Icon name={icon} size={12} /> {stripEmoji(NOTIF_KIND_HE[n.kind] || NOTIF_KIND_HE.system)}</span>
                {' · '}{timeAgo(n.created_at)} · {fmtDate(n.created_at)}
                {!n.read && <span className="r4-new-tag">חדש</span>}
              </small>
            </span>
            {!n.read && <span className="r4-mark-hint">לחץ לסימון כנקרא</span>}
          </button>
          );
        })}
        {data && data.pages > 1 && (
          <div className="guide-pager" style={{ ['--pager' as any]: '#ffb020' }}>
            <span className="guide-pager-count">עמוד <b>{page}</b> מתוך <b>{data.pages}</b>
              {' '}· {fmt(data.total)} התראות</span>
            <span className="guide-pager-btns">
              <button disabled={page <= 1} onClick={() => load(1)} title="עמוד ראשון">⏮</button>
              <button disabled={page <= 1} onClick={() => load(page - 1)}>› הקודם</button>
              <button className="active">{page}</button>
              <button disabled={page >= data.pages} onClick={() => load(page + 1)}>הבא ‹</button>
              <button disabled={page >= data.pages} onClick={() => load(data.pages)} title="עמוד אחרון">⏭</button>
            </span>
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
    <section className={`card profile-hero-v2 r4-profile-hero frame-${u.profileFrame || 'classic'}`} style={profileBgStyle(u.profileBg)}>
      <div className="profile-hero-shade" />
      <span className="guide-hero-sparkles" aria-hidden><i /><i /><i /><i /><i /></span>
      <div className="profile-hero-main">
        <span className="r4-profile-avatar-wrap">
          <ProfileAvatar boot={ctx.boot} user={u} size={124} />
          <span className={`r4-profile-presence ${data.online ? 'on' : 'off'}`}
            title={data.online ? 'מחובר עכשיו' : 'לא מחובר'} />
        </span>
        <div className="profile-hero-text">
          <span className="r3-kicker">{data.self ? 'הפרופיל שלי' : 'פרופיל מאמן'} · דרגה {u.level}</span>
          <h3>{u.trainerName} <RoleTag role={u.role} isAdmin={u.isAdmin} />
            {u.title && <span className="title-tag"><Icon name="trophy" size={13} /> {u.title}</span>}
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
          <div className="profile-follow-counts r4-profile-chips">
            <span className="r3-chip"><Icon name="team" size={14} /> <b>{data.followers.length}</b> עוקבים</span>
            <span className="r3-chip"><Icon name="compass" size={14} /> <b>{data.following.length}</b> נעקבים</span>
            <span className="r3-chip"><Icon name="badge" size={14} /> <b>{(u.badges || []).length}</b> תגים</span>
            {u.featuredSpecies > 0 && (
              <span className="r3-chip hot featured-chip"><img src={sprite(u.featuredSpecies)} alt="" /> פוקימון מוביל</span>)}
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
    <section className="card center r4-locked-panel"><img className="lock-art" src={itemSprite('master-ball')} alt="" />
      <p><b>הסטטיסטיקות פרטיות</b></p><p className="muted">המאמן בחר להסתיר את הנתונים שלו.</p></section>);
  const pills: any[] = [
    ...(data.self ? [
      [<CurrencyIcon kind="silver" size={20} />, fmt(u.silver), 'כסף'],
      [<CurrencyIcon kind="gold" size={20} />, u.gold, 'זהב'],
      [<CurrencyIcon kind="candy" size={20} />, u.candies, 'ממתקים'],
    ] : []),
    [<img className="stat-sprite" src={itemSprite('badge-case')} alt="" onError={(e: any) => { e.currentTarget.src = itemSprite('kings-rock'); }} />, `${u.badges.length}/72`, 'תגי מכון (כל המחוזות)'],
    [<img className="stat-sprite" src={itemSprite('gold-bottle-cap')} alt="" />, u.stats?.wins || 0, 'ניצחונות בכל הקרבות'],
    [<img className="stat-sprite" src={itemSprite('poke-ball')} alt="" />, u.stats?.catches || 0, 'תפיסות בכל הקרבות'],
    [<img className="stat-sprite" src={artwork(448)} alt="" />, u.stats?.pvpWins || 0, 'PvP'],
    [<img className="stat-sprite" src={itemSprite('town-map')} alt="" />, `${caughtCount ?? '—'}/1025`, 'פוקידקס'],
    [<img className="stat-sprite" src={itemSprite('shiny-stone')} alt="" />, data.shinyCount ?? 0, 'שייני'],
    [<img className="stat-sprite" src={itemSprite('great-ball')} alt="" />, data.totalPokemon ?? '—', 'פוקימונים'],
    [<img className="stat-sprite" src={itemSprite('exp-share')} alt="" />, data.fieldBattles?.total ?? '—', 'קרבות שדה (מצטבר)'],
    [<img className="stat-sprite" src={itemSprite('macho-brace')} alt="" />,
      data.fieldBattles ? `${data.fieldBattles.wins}/${data.fieldBattles.caught}` : '—', 'ניצחונות/תפיסות שדה בלבד'],
  ];
  const achievements = ACHIEVEMENTS(u, caughtCount);
  return (<>
    <section className="card r4-panel">
      <Head icon="trophy" color="#ffb020" sub="המספרים שמספרים את הסיפור">סטטיסטיקות המאמן</Head>
      <div className="r4-kpi-grid r4-profile-kpis">
        {pills.map(([icon, val, label]: any, i: number) => (
          <div key={i} className="r4-kpi" style={{ ['--cat' as any]: ['#ffb020','#f26430','#35b26f','#2f7fe0','#b06ee8','#ff6eb4'][i % 6] }}>
            <span className="r3-disc sm">{icon}</span>
            <b>{val}</b><small>{label}</small>
          </div>))}
      </div>
      <div className="r4-badge-wall-head">
        <b><Icon name="badge" size={16} /> קיר תגי המכון</b>
        <span className="r3-pct">{GYM_BADGES.filter(b => {
          const gym = (ctx?.boot?.gyms || []).find((g: any) => g.badgeSlug === b);
          return badgeOwned(u.badges, b, gym?.id);
        }).length}/8 נרכשו</span>
      </div>
      <div className="badge-wall r4-badge-wall" title="תגי מכון">
        {GYM_BADGES.map(b => {
          const gym = (ctx?.boot?.gyms || []).find((g: any) => g.badgeSlug === b);
          const owned = badgeOwned(u.badges, b, gym?.id);
          return (
            <span key={b} className={`badge-wall-item ${owned ? 'owned' : ''}`}
              title={gym ? `${gym.badge}${owned ? ' · נרכש ✓' : ''}` : b}>
              <BadgeIcon slug={b} owned={owned} size={52} />
              {owned && <span className="r4-badge-check"><Icon name="check" size={12} /></span>}
            </span>);
        })}
      </div>
    </section>
    <section className="card r4-panel">
      <Head icon="trophy" color="#e6a700"
        sub={`${achievements.filter(a => a.done).length} מתוך ${achievements.length} נפתחו`}
        action={<span className="r3-bar r4-ach-bar" style={{ ['--cat' as any]: '#e6a700' }}>
          <i style={{ width: (achievements.filter(a => a.done).length / Math.max(1, achievements.length) * 100) + '%' }} /></span>}>
        הישגים</Head>
      <div className="achievements r4-achievements">
        {achievements.map((a, i) => (
          <div key={a.label} className={`r3-living achievement r4-achievement ${a.done ? 'done' : 'locked'}`}
            style={{ ['--cat' as any]: a.done ? '#ffb020' : '#54709e', animationDelay: `${i * 40}ms` }}>
            {a.done && <span className="r3-ribbon done">נפתח</span>}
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
  const [tab, setTab] = useState<'followers' | 'following'>('followers');
  const list = tab === 'followers' ? data.followers : data.following;
  const paged = usePaged(list, 8, tab + ':' + list.length);
  const row = (r: any) => (
    <button key={r.id} className="follow-row r4-follow-row" onClick={() => ctx.openProfile(r.username)}>
      <span className="r4-convo-avatar">
        <ProfileAvatar boot={ctx.boot} user={r} size={46} />
        {r.online && <i className="avatar-online" />}
      </span>
      <span className="r4-convo-main"><b>{r.trainerName}</b>
        <small>@{r.username} · דרגה {r.level}{r.online ? ' · מחובר עכשיו' : ''}</small></span>
      <Icon name="compass" size={16} />
    </button>
  );
  if (!data.followers.length && !data.following.length) return null;
  return (
    <section className="card r4-panel">
      <Head icon="team" color="#35b26f" sub="הקהילה סביב המאמן">חברים ועוקבים</Head>
      <div className="r4-board-nav r4-follow-tabs" role="tablist" aria-label="עוקבים ונעקבים">
        <button role="tab" aria-selected={tab === 'followers'}
          className={`r4-board-card ${tab === 'followers' ? 'active' : ''}`}
          style={{ ['--cat' as any]: '#35b26f' }} onClick={() => setTab('followers')}>
          <span className="r3-disc sm"><Icon name="team" size={20} /></span>
          <span className="r4-board-card-text"><b>עוקבים</b><small>{data.followers.length} מאמנים</small></span>
        </button>
        <button role="tab" aria-selected={tab === 'following'}
          className={`r4-board-card ${tab === 'following' ? 'active' : ''}`}
          style={{ ['--cat' as any]: '#2f7fe0' }} onClick={() => setTab('following')}>
          <span className="r3-disc sm"><Icon name="compass" size={20} /></span>
          <span className="r4-board-card-text"><b>נעקבים</b><small>{data.following.length} מאמנים</small></span>
        </button>
      </div>
      <div className="r4-follow-grid">
        {paged.slice.map(row)}
        {!list.length && <p className="muted">{tab === 'followers' ? 'אין עוקבים עדיין' : 'לא עוקב אחרי אף אחד עדיין'}</p>}
      </div>
      <GuidePager page={paged.page} pages={paged.pages} total={list.length}
        perPage={paged.perPage} setPage={paged.setPage} color="#35b26f" />
    </section>
  );
}

function TeamSection({ ctx, data, title }: any) {
  if (data.teamHidden) return (
    <section className="card center r4-locked-panel"><img className="lock-art" src={itemSprite('master-ball')} alt="" />
      <p><b>השישייה חסומה</b></p><p className="muted">המאמן בחר להסתיר את הצוות שלו מעיניים זרות.</p></section>);
  return (
    <section className="card r4-panel">
      <Head icon="team" color="#f7d02c" sub={`${data.team.length}/6 פוקימונים בשישייה`}>{title}</Head>
      <div className="poke-grid">{data.team.map((p: any) => <PokeCard key={p.id} p={p} />)}</div>
      {!data.team.length && <Empty icon="team" text="אין פוקימונים בשישייה" />}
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
  const act = async (fn: () => Promise<any>, msg?: string, image?: string) => {
    try { const r = await fn(); if (r?.user) setData(r); await refresh();
      if (msg) say(msg, undefined, { image }); }
    catch (e: any) { say(e.message, 'error'); }
  };
  const share = async () => {
    const url = `${location.origin}${location.pathname}?profile=${u.username}`;
    try { await navigator.clipboard.writeText(url); say('הקישור לפרופיל הועתק'); }
    catch { say(url); }
  };
  return (
    <div className="r3-page r4-page">
      <ProfileHero ctx={ctx} data={data} />
      <div className="r4-profile-toolbar">
        <button className="btn" onClick={share}><Icon name="compass" size={15} /> שתף פרופיל</button>
        <span className="r3-chip light"><Icon name="profile" size={14} /> @{u.username}</span>
        <span className="r3-chip light"><OnlineDot on={data.online} /> {data.online ? 'מחובר עכשיו' : `נראה לאחרונה ${timeAgo(u.lastSeen)}`}</span>
      </div>
      <TrainerCard ctx={ctx} />
      {!data.self && (
        <section className="card profile-actions r4-panel">
          <Head icon="heart" color="#f26430" sub={`מה בא לך לעשות עם ${u.trainerName}?`}>פעולות מאמן</Head>
          <div className="r4-action-grid">
            <button className={`btn ${data.isFollowing ? 'ghost' : 'primary'}`}
              onClick={() => act(() => api(`/api/profile/${u.id}/follow`, { body: {} }),
                data.isFollowing ? 'הפסקת לעקוב' : `עכשיו אתה עוקב אחרי ${u.trainerName}`)}>
              <Icon name={data.isFollowing ? 'check' : 'heart'} size={16} />
              {data.isFollowing ? 'עוקב — בטל מעקב' : 'עקוב אחריו'}</button>
            <button className="btn" onClick={() => go('messages')}><Icon name="mail" size={16} /> הודעה פרטית</button>
            <button className="btn" onClick={() => go('pvp')}><Icon name="sword" size={16} /> אתגר PvP</button>
            <button className="btn" onClick={() => go('trade')}><Icon name="swap" size={16} /> הצע מסחר</button>
          </div>
          <div className="gift-box r4-gift-box">
            <b className="r4-gift-title">
              <span className="r3-disc sm" style={{ ['--cat' as any]: '#ffb020' }}>
                <img src={itemSprite('lucky-egg')} alt="" style={{ width: 32, height: 32 }} /></span>
              שלח מתנה</b>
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
              }, `המתנה נשלחה ל${u.trainerName} — ${fmt(gift.amount)} ${gift.currency === 'gold' ? 'זהב' : 'כסף'}`,
              itemSprite(gift.currency === 'gold' ? 'star-piece' : 'nugget'))}><Icon name="gift" size={15} /> שלח מתנה</button>
            </div>
            <small className="muted r4-balance-row">
              <span className="r3-chip light"><CurrencyIcon kind="silver" size={15} /> {fmt(ctx.boot.user.silver)} כסף</span>
              <span className="r3-chip light"><CurrencyIcon kind="gold" size={15} /> {fmt(ctx.boot.user.gold)} זהב</span>
            </small>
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
    `בואו לאתגר אותי ב־PokeNerds: ${url}`,
  ].join('\n');
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); say('כרטיס המאמן הועתק — הדבק בכל מקום'); }
    catch { say(url); }
  };
  const share = async () => {
    if ((navigator as any).share) {
      try { await (navigator as any).share({ title: `PokeNerds · כרטיס המאמן של ${u.trainerName}`, text, url }); return; }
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
    // golden nerd glasses (the PokeNerds logo) above the title
    g.strokeStyle = '#ffd75e'; g.lineWidth = 7; g.lineCap = 'round';
    g.fillStyle = 'rgba(255,215,94,.16)';
    for (const gx of [428, 516]) {
      g.beginPath(); g.roundRect(gx, 26, 62, 42, 15); g.fill(); g.stroke();
    }
    g.beginPath(); g.moveTo(490, 38); g.quadraticCurveTo(503, 28, 516, 38); g.stroke();
    g.beginPath(); g.moveTo(428, 36); g.lineTo(416, 27); g.moveTo(578, 36); g.lineTo(590, 27); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(442, 60); g.lineTo(462, 34); g.moveTo(530, 60); g.lineTo(550, 34); g.stroke();
    g.textAlign = 'right'; g.fillStyle = '#f7d02c';
    g.font = '900 34px system-ui, sans-serif';
    g.fillText('PokeNerds · כרטיס מאמן', 840, 84);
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
    a.download = `pokenerds-trainer-card-${u.username}.png`;
    a.href = c.toDataURL('image/png'); a.click();
    say('כרטיס המאמן ירד כתמונה 🎴');
  };
  return (
    <section className="card trainer-card-share r4-panel">
      <Head icon="profile" color="#f26430" sub="שתף את המאמן שלך עם העולם">כרטיס מאמן לשיתוף</Head>
      <div className="trainer-card-visual">
        <div className="trainer-card-main">
          <small>PokeNerds · כרטיס מאמן</small>
          <h3>{u.trainerName} <span>@{u.username}</span></h3>
          <p>דרגה {u.level} · {u.region} · תגים {u.badges.length}/72
            {u.title ? ` · ${u.title}` : ''}</p>
          <p>פוקידקס {boot.caughtCount ?? 0}/1025 · {u.stats?.wins || 0} ניצחונות
            {boot.guild ? ` · קבוצה: ${boot.guild.name}` : ''}</p>
          <div className="trainer-card-team">
            {(boot.team || []).map((p: any) => (
              <span key={p.id} title={`${pname(p)} · רמה ${p.level}`}>
                <PokeImg p={p} alt={pname(p)} />
                <small>{pname(p)}</small>
              </span>))}
          </div>
        </div>
        <PokeNerdsLogo mark />
      </div>
      <div className="row tight r4-action-grid">
        <button className="btn primary" onClick={share}><Icon name="compass" size={15} /> שתף כרטיס</button>
        <button className="btn" onClick={copy}><Icon name="list" size={15} /> העתק טקסט</button>
        <button className="btn" onClick={download}><Icon name="sparkle" size={15} /> הורד כתמונה PNG</button>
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
      await load(); await refresh(); say(`מסגרת ${f.label} נרכשה ונבחרה`, 'success',
        { image: itemSprite('gold-bottle-cap') });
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
    <div className="r3-page r4-page">
      <ProfileHero ctx={ctx} data={data} />
      <div className="r4-profile-toolbar">
        <button className="btn" onClick={share}><Icon name="compass" size={15} /> שתף פרופיל</button>
        <button className={`btn ${editing ? 'ghost' : 'primary'}`}
          onClick={() => editing ? setEditing(false) : startEdit()}>
          <Icon name="gear" size={15} /> {editing ? 'סגור עריכה' : 'ערוך פרופיל'}</button>
        <button className="btn" onClick={() => go('notifications')}>
          <Icon name="bell" size={15} /> כל ההתראות</button>
      </div>
      {editing && form && (
        <section className="card profile-editor pe2">
          <div className="pe2-preview" style={profileBgStyle(form.bg)}>
            <div className="pe2-preview-shade" />
            <span className="pe2-rings" aria-hidden><i /><i /><i /></span>
            <span className="guide-hero-sparkles pe2-sparkles" aria-hidden><i /><i /><i /><i /><i /><i /><i /></span>
            <div className="pe2-preview-char">
              {form.picture ? <ProfileAvatar boot={boot} user={{ ...u, profilePic: form.picture }} size={120} frame={form.frame} />
                : <span className={`pe2-dressed frame-${form.frame}`}><DressedTrainer boot={boot} user={boot.user} className="pe2-dressed-inner" /></span>}
              <span className="pe2-level-ring" title={`דרגה ${u.level}`}>{u.level}</span>
            </div>
            <div className="pe2-preview-text">
              <small>תצוגה חיה{u.title ? ` · ${u.title}` : ''}</small>
              <h3>{form.displayName || u.trainerName}</h3>
              <p>{form.status || 'אין סטטוס עדיין'}</p>
              {form.bio && <p className="pe2-preview-bio">{form.bio}</p>}
              {boot.user.xpNext > 0 && (
                <div className="pe2-xp">
                  <span>XP {boot.user.xp >= boot.user.xpNext ? `${fmt(boot.user.xpNext)} · MAX` : `${fmt(boot.user.xp)}/${fmt(boot.user.xpNext)}`}</span>
                  <div className="pe2-xp-bar"><i style={{ width: Math.min(100, boot.user.xp / boot.user.xpNext * 100) + '%' }} /></div>
                </div>)}
              <div className="pe2-chips">
                <span className="pe2-chip">דרגה {u.level}</span>
                <span className="pe2-chip">{boot.user.gender === 'female' ? 'מאמנת' : 'מאמן'}</span>
                <span className="pe2-chip"><Icon name="badge" size={13} /> {(boot.user.badges || []).length} תגים</span>
                {data.followers && <span className="pe2-chip"><Icon name="team" size={13} /> {data.followers.length} עוקבים</span>}
              </div>
            </div>
            {(form.featuredSpecies > 0 || boot.team?.length > 0) && (
              <div className="pe2-partner">
                <img className="pe2-partner-art"
                  src={artwork(form.featuredSpecies > 0 ? form.featuredSpecies : boot.team[0].speciesId)} alt=""
                  onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
                <span className="pe2-partner-platform" aria-hidden />
                {boot.team?.length > 0 && (
                  <div className="pe2-team-row">
                    {boot.team.slice(0, 6).map((p: any) => (
                      <span key={p.id} title={`${pname(p)} · רמה ${p.level}`}><PokeImg p={p} alt="" /></span>))}
                  </div>)}
              </div>)}
          </div>

          <div className="pe2-section">
            <h4><Icon name="profile" size={17} /> פרטים אישיים</h4>
            <div className="pe2-grid">
              <label>כינוי תצוגה<input dir="auto" lang="he" maxLength={30} value={form.displayName}
                onChange={e => setForm({ ...form, displayName: e.target.value })} /></label>
              <label>סטטוס קצר<input dir="auto" lang="he" maxLength={80} placeholder="למשל: צד שייני בדשא" value={form.status}
                onChange={e => setForm({ ...form, status: e.target.value })} /></label>
            </div>
            <label className="pe2-bio">ביו<textarea dir="auto" lang="he" maxLength={400} rows={3}
              placeholder="ספר קצת על עצמך כמאמן…" value={form.bio}
              onChange={e => setForm({ ...form, bio: e.target.value })} /></label>
          </div>

          <div className="pe2-section">
            <h4><Icon name="sparkle" size={17} /> תמונת פרופיל</h4>
            <div className="pe2-picker">
              <button className={`pe2-item ${!form.picture ? 'selected' : ''}`}
                onClick={() => setForm({ ...form, picture: '' })}>
                <DressedTrainer boot={boot} user={boot.user} className="pe2-item-dressed" />
                <small>הדמות שלי</small>{!form.picture && <em>✓</em>}
              </button>
              {boot.team.map((p: any) => (
                <button key={p.id} title={pname(p)}
                  className={`pe2-item ${form.picture === `pokemon:${p.speciesId}` ? 'selected' : ''}`}
                  onClick={() => setForm({ ...form, picture: `pokemon:${p.speciesId}` })}>
                  <PokeImg p={p} alt="" /><small>{pname(p)}</small>
                  {form.picture === `pokemon:${p.speciesId}` && <em>✓</em>}
                </button>
              ))}
              <button className={`pe2-item ${form.picture.startsWith('data:') ? 'selected' : ''}`}
                onClick={() => fileRef.current?.click()}>
                {form.picture.startsWith('data:') ? <img src={form.picture} alt="" /> : <img src={itemSprite('town-map')} alt="" />}
                <small>העלה תמונה</small>{form.picture.startsWith('data:') && <em>✓</em>}
              </button>
              <input ref={fileRef} type="file" accept="image/*" hidden
                onChange={e => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} />
            </div>
          </div>

          <div className="pe2-section">
            <h4><Icon name="sun" size={17} /> רקע</h4>
            <div className="pe2-picker pe2-bgs">
              {Object.entries(PROFILE_BGS).map(([id, [label]]: any) => (
                <button key={id} title={label} style={profileBgStyle(id)}
                  className={`pe2-item pe2-bg ${form.bg === id ? 'selected' : ''}`}
                  onClick={() => setForm({ ...form, bg: id })}>
                  <small>{label}</small>{form.bg === id && <em>✓</em>}
                </button>
              ))}
            </div>
          </div>

          <div className="pe2-section">
            <h4><Icon name="badge" size={17} /> מסגרת</h4>
            <div className="pe2-picker">
              {(data.frames || []).map((f: any) => {
                const has = owned.includes(f.id);
                return (
                  <button key={f.id} title={f.label}
                    className={`pe2-item ${form.frame === f.id ? 'selected' : ''}`}
                    onClick={() => has ? setForm({ ...form, frame: f.id }) : buyFrame(f)}>
                    <ProfileAvatar boot={boot} user={{ ...u, profilePic: form.picture }} size={56} frame={f.id} />
                    <small>{f.label}</small>
                    <small className="pe2-price">{has ? (form.frame === f.id ? 'נבחרה' : 'בבעלותך')
                      : <><CurrencyIcon kind="gold" size={14} /> {f.gold}</>}</small>
                    {form.frame === f.id && <em>✓</em>}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pe2-section">
            <h4><Icon name="gear" size={17} /> העדפות ופרטיות</h4>
            <div className="pe2-grid">
              <label>פוקימון מוביל
                <select value={form.featuredSpecies}
                  onChange={e => setForm({ ...form, featuredSpecies: Number(e.target.value) })}>
                  <option value={0}>ללא</option>
                  {boot.team.map((p: any) => (
                    <option key={p.id} value={p.speciesId}>{pname(p)} · Lv.{p.level}</option>))}
                </select></label>
              <div className="pe2-toggles">
                <label><input type="checkbox" checked={form.privacyTeam}
                  onChange={e => setForm({ ...form, privacyTeam: e.target.checked })} /> הסתר את השישייה שלי מאחרים</label>
                <label><input type="checkbox" checked={form.privacyStats}
                  onChange={e => setForm({ ...form, privacyStats: e.target.checked })} /> הסתר סטטיסטיקות והישגים מאחרים</label>
              </div>
            </div>
            <div className="pe2-gender">
              <span><b>מין הדמות:</b> {boot.user.gender === 'female' ? 'אישה · מאמנת' : 'גבר · מאמן'}
                <small>בגדים שלא מתאימים למין החדש יוסרו מהלבוש.</small></span>
              <button className="btn" onClick={async () => {
                const next = boot.user.gender === 'female' ? 'male' : 'female';
                const price = boot.genderChangeGold ?? 100;
                if (!await confirmDialog(`לשנות מין ל${next === 'female' ? 'אישה · מאמנת' : 'גבר · מאמן'} תמורת ${price} זהב?`, { confirmText: 'שנה מין' })) return;
                try { const gr: any = await api('/api/settings/gender', { body: { gender: next } }); if (gr.cosmetics) await saveCosmeticSnapshot(gr.cosmetics); say('המין שונה'); await refresh(); await load(); }
                catch (e: any) { say(e.message, 'error'); }
              }}>שנה ל{boot.user.gender === 'female' ? 'גבר' : 'אישה'} ב־{boot.genderChangeGold ?? 100} זהב</button>
            </div>
          </div>

          <div className="pe2-savebar">
            <button className="btn primary big-btn" onClick={save}><Icon name="check" size={16} /> שמור פרופיל</button>
            <button className="btn ghost" onClick={() => setEditing(false)}>ביטול</button>
          </div>
        </section>
      )}
      <ProfileStats ctx={ctx} data={data} />
      <TeamSection ctx={ctx} data={data} title="השישייה שלי" />
      <FollowLists ctx={ctx} data={data} />
      <section className="card r4-panel">
        <Head icon="bell" color="#ffb020" sub="העדכונים האחרונים שלך"
          action={(
            <span className="r4-head-btns">
              <button className="btn small ghost" onClick={async () => { await api('/api/notifications/read', { body: {} }); await refresh(); say('סומן כנקרא'); }}>
                סמן הכול כנקרא</button>
              <button className="btn small" onClick={() => go('notifications')}>כל ההתראות</button>
            </span>)}>
          התראות
        </Head>
        <div className="r4-mini-notifs">
        {(boot.notifications || []).slice(0, 6).map((n: any) => {
          const [art, color] = notifMeta(n.kind);
          return (
          <div key={n.id} className={`r4-mini-notif ${n.read ? '' : 'unread'}`}
            style={{ ['--cat' as any]: color }}>
            <span className="r3-disc sm">
              <img src={n.image || art} alt="" loading="lazy" style={{ width: 32, height: 32 }}
                onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
              {!n.read && <i className="r4-notif-new-dot" aria-hidden />}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>{n.body}
              <small className="muted" style={{ display: 'block' }}>{timeAgo(n.created_at)}</small></div>
          </div>
          );
        })}
        </div>
        {(!boot.notifications || boot.notifications.length === 0) && <Empty icon="bell" text="אין התראות" />}
        <div className="row r4-logout-row">
          <button className="btn ghost danger" onClick={async () => { await api('/api/auth/logout', { body: {} }); location.reload(); }}>
            <Icon name="lock" size={14} /> התנתק</button>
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
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [newBelow, setNewBelow] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // stickRef = reader is at (or near) the bottom, so new messages may
  // autoscroll. forceScrollRef = next render must land at the bottom no
  // matter what (first open, own message just sent).
  const stickRef = useRef(true);
  const forceScrollRef = useRef(true);
  const seenIdsRef = useRef<Set<string> | null>(null);
  const programmaticRef = useRef(0);
  const pinTokenRef = useRef(0);
  const viewingRef = useRef(true);
  viewingRef.current = tab === 'chat' && !minimized;
  const me = boot.user.trainerName;
  // Pin to the bottom RIGHT NOW (synchronous scrollTop, no rAF guesswork),
  // then keep re-pinning for a short window: avatar/tip images, webfonts,
  // emoji and the row entrance animation can all grow the content AFTER the
  // first pin, which is exactly how the view used to end up stranded one
  // message above the bottom. Any deliberate scroll-up cancels the retries
  // (token bump in onScroll), so reading history is never yanked away.
  const pinToBottom = () => {
    const el = boxRef.current; if (!el) return;
    programmaticRef.current = Date.now() + 250;
    el.scrollTop = el.scrollHeight;
  };
  const scrollToBottom = (smooth = false) => {
    const el = boxRef.current; if (!el) return;
    const token = ++pinTokenRef.current;
    if (smooth) {
      programmaticRef.current = Date.now() + 800;
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else pinToBottom();
    for (const delay of [0, 60, 180, 400, 800]) {
      setTimeout(() => {
        if (pinTokenRef.current !== token) return;
        if (!stickRef.current && !forceScrollRef.current) return;
        pinToBottom();
      }, delay);
    }
  };
  const load = () => api('/api/chat').then(r => {
    r.messages = orderedChatMessages(r.messages);
    // The endpoint returns only the newest 80 messages: once that window is
    // full the length stops changing, so new messages are detected by id.
    const fresh = unseenMessages(seenIdsRef.current, r.messages);
    seenIdsRef.current = messageIdSet(r.messages);
    const action = chatScrollAction({
      freshCount: fresh.length,
      hasOwnFresh: fresh.some((m: any) => m.mine || m.username === me),
      forceScroll: forceScrollRef.current,
      nearBottom: stickRef.current,
      viewing: viewingRef.current,
    });
    if (action === 'count-new') { stickRef.current = false; setNewBelow(x => x + fresh.length); }
    if (action === 'scroll') { stickRef.current = true; forceScrollRef.current = true; setNewBelow(0); }
    setData(r);
  }).catch(() => {});
  useEffect(() => { load(); const t = setInterval(load, 4000); return () => clearInterval(t); }, []);
  const lastId = lastMessageId(data?.messages);
  // Layout effect: runs after the DOM mutation, before paint, so the new
  // message is already measured — scrollTop lands on the real bottom in the
  // same frame the message appears, not two animation frames later.
  useLayoutEffect(() => {
    if (tab !== 'chat' || minimized) return;
    if (forceScrollRef.current || stickRef.current) {
      setNewBelow(0);
      scrollToBottom();
      forceScrollRef.current = false;
    }
  }, [lastId, tab, expanded, minimized]);
  // Belt and braces: ANY content change inside the message list (new row,
  // reaction chip, edited text, late-loading image changing a row's height)
  // or container resize (expand, mobile keyboard, dvh shift) re-pins while
  // the reader is stuck to the bottom. This does not depend on polling,
  // message ids or render timing at all.
  useEffect(() => {
    const el = boxRef.current;
    if (!el || tab !== 'chat' || minimized) return;
    const maybePin = () => {
      if (stickRef.current || forceScrollRef.current) pinToBottom();
    };
    const mo = new MutationObserver(maybePin);
    mo.observe(el, { childList: true, subtree: true, characterData: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(maybePin) : null;
    ro?.observe(el);
    for (const child of Array.from(el.children)) ro?.observe(child as Element);
    const moKids = new MutationObserver(() => {
      if (!ro) return;
      for (const child of Array.from(el.children)) ro.observe(child as Element);
    });
    moKids.observe(el, { childList: true });
    maybePin();
    return () => { mo.disconnect(); moKids.disconnect(); ro?.disconnect(); };
  }, [tab, minimized, expanded]);
  const onScroll = () => {
    const el = boxRef.current; if (!el) return;
    const near = isNearBottom(el);
    if (!near && Date.now() < programmaticRef.current) return;
    if (!near && stickRef.current) pinTokenRef.current++; // user scrolled up: cancel retries
    stickRef.current = near;
    if (near) setNewBelow(0);
  };
  const jumpDown = () => {
    stickRef.current = true; forceScrollRef.current = false; setNewBelow(0);
    scrollToBottom(true);
  };
  const send = async () => {
    if (!body.trim()) return;
    // Own message always lands at the bottom, even if scrolled up reading.
    stickRef.current = true; forceScrollRef.current = true; setNewBelow(0);
    try {
      await api('/api/chat', { body: { body } });
      setBody('');
      await load(); // renders own message; layout effect + observers pin
      stickRef.current = true; forceScrollRef.current = true;
      scrollToBottom();
    }
    catch (e: any) { say(e.message, 'error'); }
  };
  const react = async (id: string, emoji: string) => {
    setPickerFor(null);
    try { await api(`/api/chat/${id}/react`, { body: { emoji } }); load(); }
    catch (e: any) { say(e.message, 'error'); }
  };
  // Edit/delete from inside the chat: the server decides per message
  // (canEdit/canDelete) — admins get the menu on every message, regular
  // users only on their own.
  const saveEdit = async () => {
    if (!editing || !editing.text.trim()) return;
    try {
      await api(`/api/chat/${editing.id}`, { method: 'PUT', body: { body: editing.text } });
      setEditing(null); load();
    } catch (e: any) { say(e.message, 'error'); }
  };
  const deleteMsg = async (m: any) => {
    setMenuFor(null);
    if (!await confirmDialog(m.mine ? 'למחוק את ההודעה שלך?' : `למחוק את ההודעה של ${m.username}?`,
      { confirmText: 'מחק', danger: true })) return;
    try { await api(`/api/chat/${m.id}`, { method: 'DELETE' }); load(); }
    catch (e: any) { say(e.message, 'error'); }
  };
  const muteMsg = async (m: any, minutes: number) => {
    setMenuFor(null);
    const label = minutes === 0 ? 'לבטל את ההשתקה של' : `להשתיק את ${m.username} ל${minutes >= 1440 ? 'יום' : 'שעה'} —`;
    if (!await confirmDialog(`${label} ${m.username}?`, { confirmText: minutes === 0 ? 'בטל השתקה' : 'השתק' })) return;
    try {
      await api('/api/moderation/mute', { body: { userId: m.user_id, minutes } });
      say(minutes === 0 ? `ההשתקה של ${m.username} בוטלה 🔊` : `${m.username} הושתק 🔇`);
      load();
    } catch (e: any) { say(e.message, 'error'); }
  };
  const canMuteMsg = (m: any) => isStaffUser(boot?.user) && m.user_id && !m.mine
    && ({ admin: 3, manager: 2, moderator: 1 } as any)[roleOfUser(boot?.user)]
      > (({ admin: 3, manager: 2, moderator: 1 } as any)[m.role] || 0);
  const msgMenu = (m: any) => (m.canEdit || m.canDelete || canMuteMsg(m)) ? (
    <span className="chat-msg-menu-wrap">
      <button className="react-btn" title="אפשרויות הודעה" aria-label="אפשרויות הודעה"
        onClick={() => { setMenuFor(menuFor === m.id ? null : m.id); setPickerFor(null); }}>⋯</button>
      {menuFor === m.id && (
        <span className="chat-msg-menu">
          {m.canEdit && <button onClick={() => { setMenuFor(null); setEditing({ id: m.id, text: m.body }); }}>✎ ערוך</button>}
          {m.canDelete && <button className="danger" onClick={() => deleteMsg(m)}>🗑 מחק</button>}
          {canMuteMsg(m) && <button onClick={() => muteMsg(m, 60)}>🔇 השתק שעה</button>}
          {canMuteMsg(m) && <button onClick={() => muteMsg(m, 1440)}>🔇 השתק יום</button>}
          {canMuteMsg(m) && <button onClick={() => muteMsg(m, 0)}>🔊 בטל השתקה</button>}
        </span>
      )}
    </span>
  ) : null;
  const editBox = (m: any) => (
    <div className="chat-edit-box">
      <input dir="auto" lang="he" autoComplete="off" autoFocus maxLength={300}
        value={editing?.text || ''}
        onChange={e => setEditing({ id: m.id, text: e.target.value })}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) saveEdit();
          if (e.key === 'Escape') setEditing(null);
        }} />
      <button className="btn small primary" disabled={!editing?.text.trim()} onClick={saveEdit}>שמור</button>
      <button className="btn small ghost" onClick={() => setEditing(null)}>בטל</button>
    </div>
  );
  const editedTag = (m: any) => Number(m.edited_at) > 0
    ? <span className="chat-edited" title={m.edited_by ? `נערך על ידי האדמין ${m.edited_by}` : 'ההודעה נערכה'}>
        · נערך{m.edited_by ? ` על ידי ${m.edited_by}` : ''}</span>
    : null;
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
          <span className="chat-ball r4-chat-ball" aria-hidden>
            <img src={artwork(39)} alt="" /></span>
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
          <button className="icon-btn" title={expanded ? 'הקטן' : 'הרחב'} aria-label={expanded ? 'הקטן' : 'הרחב'}
            onClick={() => setExpanded(!expanded)}><Icon name={expanded ? 'list' : 'compass'} size={16} /></button>
          <button className="icon-btn" title={minimized ? 'פתח' : 'מזער'} aria-label={minimized ? 'פתח' : 'מזער'}
            onClick={() => setMinimized(!minimized)}>{minimized ? '▴' : '▾'}</button>
          <button className="icon-btn" title="סגור" aria-label="סגור" onClick={close}>✕</button>
        </div>
      </div>
      {!minimized && <>
        <div className="chat-tabs r4-chat-tabs">
          <button className={tab === 'chat' ? 'active' : ''} onClick={() => setTab('chat')}>
            <Icon name="chat" size={16} /> צ׳אט</button>
          <button className={tab === 'friends' ? 'active' : ''} onClick={() => setTab('friends')}>
            <Icon name="team" size={16} /> חברים <em>{online.length}</em></button>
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
                    <RoleTag role={o.role} isAdmin={o.isAdmin} />
                    {o.title && <span className="title-tag"><Icon name="trophy" size={11} /> {o.title}</span>}
                    <small>דרגה {o.level} · {o.online ? 'מחובר עכשיו' : 'לא מחובר'}
                      {o.device === 'mobile' ? ' · טלפון' : o.device === 'desktop' ? ' · מחשב' : ''}
                      {o.mutual ? ' · חברים הדדיים' : ''}</small>
                  </div>
                  {o.trainer_name !== me && <>
                    <button className="btn small ghost" onClick={() => mention(o.trainer_name)}>@ אזכר</button>
                    <button className="btn small ghost" title="הודעה פרטית" aria-label="הודעה פרטית"
                      onClick={() => { close(); go('messages'); }}><Icon name="mail" size={15} /></button>
                  </>}
                </div>
              );
              return (<>
                <div className="chat-friends-head"><Icon name="compass" size={15} /> אני עוקב אחרי ({following.length})</div>
                {following.map((o: any) => row(o, 'following'))}
                {following.length === 0 && <p className="muted center">עוד לא עוקב אחרי אף אחד — עקוב מפרופיל של מאמן</p>}
                <div className="chat-friends-head"><Icon name="heart" size={15} /> עוקבים אחריי ({followers.length})</div>
                {followers.map((o: any) => row(o, 'followers'))}
                {followers.length === 0 && <p className="muted center">אין עוקבים עדיין</p>}
                <div className="chat-friends-head"><span className="online-dot" /> מחוברים עכשיו ({online.length})</div>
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
                  <RoleTag role={o.role} isAdmin={o.isAdmin} />
                  <small>דרגה {o.level} · מחובר עכשיו{o.device === 'mobile' ? ' · טלפון' : o.device === 'desktop' ? ' · מחשב' : ''}{o.title ? ` · ${o.title}` : ''}</small>
                </div>
                {o.trainer_name !== me && <>
                  <button className="btn small ghost" onClick={() => mention(o.trainer_name)}>@ אזכר</button>
                  <button className="btn small ghost" title="הודעה פרטית" aria-label="הודעה פרטית"
                      onClick={() => { close(); go('messages'); }}><Icon name="mail" size={15} /></button>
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
          <div className="chat-messages" ref={boxRef} onScroll={onScroll}
            onWheel={() => { pinTokenRef.current++; }}
            onTouchMove={() => { pinTokenRef.current++; }}>
            {messages.map((m: any) => m.kind === 'tip'
              ? <div key={m.id} className="chat-tip r4-chat-tip">
                  <span className="r4-tip-disc"><img src={artwork(151)} alt="" /></span>
                  {editing?.id === m.id ? editBox(m)
                    : <span><b>הפרופסור:</b> {m.body}{editedTag(m)}</span>}
                  {msgMenu(m)}</div>
              : m.kind === 'system'
              ? <div key={m.id} className="chat-system r4-chat-system">
                  <Icon name="sparkle" size={13} />
                  {editing?.id === m.id ? editBox(m) : <span>{m.body}{editedTag(m)}</span>}
                  <Icon name="sparkle" size={13} /> {msgMenu(m)}</div>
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
                      <RoleTag role={m.role} isAdmin={m.isAdmin} />
                      {m.user_title && <span className="title-tag"><Icon name="trophy" size={11} /> {m.user_title}</span>}
                      {(m.device === 'mobile' || m.device === 'desktop') &&
                        <span className="device-tag r4-device-chip dark">{m.device === 'mobile' ? 'טלפון' : 'מחשב'}</span>}
                      {!ROLE_HE[m.role] && Number(m.user_level) >= 10 &&
                        <span className="role-tag vip"><Icon name="star" size={10} /> VIP</span>}
                      <span className="chat-time">{fmtTime(m.created_at)}{editedTag(m)}</span>
                      {msgMenu(m)}
                      <button className="react-btn" title="הגב באימוג׳י" aria-label="הגב באימוג׳י"
                        onClick={() => { setPickerFor(pickerFor === m.id ? null : m.id); setMenuFor(null); }}>
                        <Icon name="heart" size={15} /></button>
                    </div>
                    {editing?.id === m.id ? editBox(m)
                      : <div className="chat-text">{renderBody(m.body)}</div>}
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
                <span className="chat-empty-ball r4-chat-empty-art" aria-hidden>
                  <img src={artwork(39)} alt="" /></span>
                <b>הזירה שקטה… בינתיים</b>
                <p>כתוב הודעה ראשונה, אתגר מישהו לקרב,<br />או ספר לכולם מה תפסת היום!</p>
              </div>
            )}
          </div>
          {newBelow > 0 && (
            <button className="chat-new-below" onClick={jumpDown}>
              <Icon name="bell" size={14} /> {newBelow === 1 ? 'הודעה חדשה' : `${newBelow} הודעות חדשות`} ↓</button>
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
            <button className="btn primary" disabled={!body.trim()} onClick={send}>
              שלח <Icon name="mail" size={15} /></button>
          </div>
        </>}
      </>}
    </div>
  );
}
