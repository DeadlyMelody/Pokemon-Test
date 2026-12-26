// Trainer wardrobe: a Pokemon-boutique fitting room. Spotlit stage with a
// paper-doll slot rail around the character, rarity-glow item cards, and
// live try-on preview before buying.
import React, { useEffect, useMemo, useState } from 'react';
import { api, fmt, Icon, CurrencyIcon, PageHead, DressedTrainer, cosmeticBaseSrc, cosmeticLayerSrc } from './lib';

const RARITY_HE: any = { common: 'רגיל', rare: 'נדיר', epic: 'אפי', event: 'אירוע חורף' };
const SLOT_ICON: any = { hat: 'cap', top: 'sparkle', bottom: 'bag', shoes: 'star', accessory: 'crown' };

export function WardrobeView({ ctx }: any) {
  const { boot, refresh, say } = ctx;
  const [data, setData] = useState<any>(boot.cosmetics || null);
  const [rarity, setRarity] = useState('all');
  const [slotFilter, setSlotFilter] = useState('');
  const [busy, setBusy] = useState('');
  const [tryOn, setTryOn] = useState<any>(null); // item previewed on the doll
  useEffect(() => {
    api('/api/cosmetics').then(setData).catch((e: any) => say(e.message, 'error'));
  }, []);
  const owned = useMemo(() => new Set<string>(data?.owned || []), [data]);
  if (!data) return <div className="card">טוען ארון בגדים…</div>;
  const equipped = data.equipped || {};
  const catalog: any[] = data.catalog || [];
  const items = catalog.filter((c: any) => (rarity === 'all' || c.rarity === rarity) && (!slotFilter || c.slot === slotFilter));
  const previewEquipped = tryOn ? { ...equipped, [tryOn.slot]: tryOn.id } : equipped;
  const act = async (key: string, path: string, body: any, okMsg?: string) => {
    setBusy(key);
    try {
      const r = await api(path, { body });
      setData((d: any) => ({ ...d, ...r }));
      setTryOn(null);
      if (okMsg) say(okMsg, 'success');
      refresh();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy('');
  };
  const price = (c: any) => c.gold > 0
    ? <><CurrencyIcon kind="gold" size={15} /> {fmt(c.gold)}</>
    : <><CurrencyIcon kind="silver" size={15} /> {fmt(c.silver)}</>;
  return (
    <div className="wardrobe-wrap">
      <PageHead theme="profile" title="בוטיק המאמנים" sub="חדר המדידה שלכם — מודדים על הדמות, לובשים, ומקבלים בונוס בכל בגד" />
      <div className="wardrobe-grid">
        <section className="wardrobe-stage">
          <span className="wardrobe-spotlight" aria-hidden />
          <span className="wardrobe-sparkles" aria-hidden><i /><i /><i /><i /><i /><i /><i /><i /></span>
          <span className="wardrobe-arch" aria-hidden />
          {data.base ? (
            <>
              <div className="wardrobe-doll">
                <div className="wardrobe-rail">
                  {(data.slots || []).map((s: any) => {
                    const on = catalog.find((c: any) => c.id === equipped[s.id]);
                    return (
                      <button key={s.id} className={`wardrobe-rail-slot ${slotFilter === s.id ? 'active' : ''} ${on ? 'filled' : ''}`}
                        title={on ? `${s.he}: ${on.he}` : `${s.he}: ריק`}
                        onClick={() => { setSlotFilter(slotFilter === s.id ? '' : s.id); setTryOn(null); }}>
                        {on
                          ? <img src={cosmeticLayerSrc(on.id)} alt={on.he} />
                          : <Icon name={SLOT_ICON[s.id] || 'sparkle'} size={20} />}
                        <small>{s.he}</small>
                      </button>
                    );
                  })}
                </div>
                <span className="wardrobe-pedestal" aria-hidden />
                <DressedTrainer boot={{ cosmetics: data }} base={data.base} equipped={previewEquipped}
                  className={`wardrobe-dressed ${tryOn ? 'trying' : ''}`} />
              </div>
              {tryOn && (
                <div className="wardrobe-tryon-bar">
                  <span>מודדים: <b>{tryOn.he}</b> · +{tryOn.bonusPct}% {tryOn.bonusHe}</span>
                  {owned.has(tryOn.id)
                    ? <button disabled={!!busy} onClick={() => act(tryOn.id, '/api/cosmetics/equip',
                        { slot: tryOn.slot, itemId: tryOn.id }, `${tryOn.he} נלבש!`)}>לבש את זה</button>
                    : <button disabled={!!busy} onClick={() => act(tryOn.id, '/api/cosmetics/buy',
                        { itemId: tryOn.id }, `${tryOn.he} נוסף לארון ונלבש!`)}>קנה ולבש {price(tryOn)}</button>}
                  <button className="ghost" onClick={() => setTryOn(null)}>ביטול</button>
                </div>
              )}
              <div className="wardrobe-base-switch">
                {(data.bases || []).map((b: any) => (
                  <button key={b.id} className={data.base === b.id ? 'active' : ''} disabled={!!busy || data.base === b.id}
                    onClick={() => act('base-' + b.id, '/api/cosmetics/base', { base: b.id })}>
                    {b.he}
                  </button>
                ))}
              </div>
              <div className="wardrobe-bonuses">
                <h4><Icon name="sparkle" size={15} /> כוח הלבוש שלכם</h4>
                {(data.bonuses || []).length ? data.bonuses.map((b: any) => (
                  <span key={b.kind} className="wardrobe-bonus-chip">+{b.pct}% {b.he}</span>
                )) : <p>עוד לא לבשתם בגד עם בונוס. בונוסים מצטברים עד +{data.capPct}% לכל סוג.</p>}
              </div>
            </>
          ) : (
            <div className="wardrobe-pick-base">
              <h3>מי נכנס לחדר המדידה?</h3>
              <p>בחרו גוף בסיס להלבשה. אפשר להחליף בכל רגע, הבגדים נשארים שלכם.</p>
              <div className="wardrobe-bases">
                {(data.bases || []).map((b: any) => (
                  <button key={b.id} disabled={!!busy}
                    onClick={() => act('base-' + b.id, '/api/cosmetics/base', { base: b.id }, 'גוף הבסיס נבחר!')}>
                    <span className="wardrobe-base-art"><img src={cosmeticBaseSrc(b.id)} alt={b.he} /></span>
                    <b>{b.he}</b>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
        <section className="wardrobe-shop">
          <header className="wardrobe-shop-head">
            <div>
              <h3>קולקציית הבוטיק</h3>
              <p>לחיצה על בגד מודדת אותו על הדמות לפני קנייה</p>
            </div>
            <div className="wardrobe-wallet">
              <span><CurrencyIcon kind="silver" size={16} /> {fmt(data.silver ?? boot.user.silver)}</span>
              <span><CurrencyIcon kind="gold" size={16} /> {fmt(data.gold ?? boot.user.gold)}</span>
            </div>
          </header>
          <div className="wardrobe-slots wardrobe-rarities" role="tablist">
            <button role="tab" aria-selected={rarity === 'all'}
              className={rarity === 'all' ? 'active' : ''} onClick={() => { setRarity('all'); setTryOn(null); }}>
              <Icon name="sparkle" size={15} /> הכול
            </button>
            {['common','rare','epic','event'].map(r => (
              <button key={r} role="tab" aria-selected={rarity === r}
                className={`rarity-tab-${r} ${rarity === r ? 'active' : ''}`}
                onClick={() => { setRarity(r); setTryOn(null); }}>
                {RARITY_HE[r]}<em>{catalog.filter((c: any) => c.rarity === r).length}</em>
              </button>
            ))}
            {slotFilter && (
              <button className="wardrobe-slot-clear" onClick={() => setSlotFilter('')}>
                {(data.slots || []).find((x: any) => x.id === slotFilter)?.he} ✕
              </button>
            )}
          </div>
          <div className="wardrobe-items">
            {items.length ? items.map((c: any) => {
              const isOwned = owned.has(c.id);
              const isOn = equipped[c.slot] === c.id;
              const isTrying = tryOn?.id === c.id;
              return (
                <article key={c.id}
                  className={`wardrobe-item rarity-${c.rarity} ${isOn ? 'equipped' : ''} ${isTrying ? 'trying' : ''}`}
                  onClick={() => !isOn && setTryOn(isTrying ? null : c)}>
                  <span className="wardrobe-rarity-tag">{RARITY_HE[c.rarity] || c.rarity}</span>
                  {isOn && <span className="wardrobe-on-tag">לבוש עכשיו</span>}
                  <span className="wardrobe-item-art"><img src={cosmeticLayerSrc(c.id)} alt={c.he} loading="lazy" /></span>
                  <b>{c.he}</b>
                  <small>{c.desc}</small>
                  <span className="wardrobe-item-bonus">+{c.bonusPct}% {c.bonusHe}</span>
                  {isOwned ? (
                    <button disabled={!!busy}
                      onClick={(e) => { e.stopPropagation(); act(c.id, '/api/cosmetics/equip',
                        { slot: c.slot, itemId: isOn ? '' : c.id }, isOn ? 'הבגד הוסר' : `${c.he} נלבש!`); }}>
                      {isOn ? 'הסר' : 'לבש'}
                    </button>
                  ) : (
                    <button disabled={!!busy}
                      onClick={(e) => { e.stopPropagation(); act(c.id, '/api/cosmetics/buy',
                        { itemId: c.id }, `${c.he} נוסף לארון ונלבש!`); }}>
                      {price(c)}
                    </button>
                  )}
                </article>
              );
            }) : (
              <div className="wardrobe-empty">
                <Icon name="sparkle" size={28} />
                <b>המדף הזה עוד ריק</b>
                <p>בגדים חדשים למשבצת הזו בדרך לבוטיק.</p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
