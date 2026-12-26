// Trainer wardrobe: layered dress-up with per-item bonuses.
import React, { useEffect, useState } from 'react';
import { api, fmt, Icon, CurrencyIcon, PageHead, DressedTrainer, cosmeticBaseSrc, cosmeticLayerSrc } from './lib';

const RARITY_HE: any = { common: 'רגיל', rare: 'נדיר', epic: 'אפי', event: 'אירוע' };

export function WardrobeView({ ctx }: any) {
  const { boot, refresh, say } = ctx;
  const [data, setData] = useState<any>(boot.cosmetics || null);
  const [slot, setSlot] = useState('hat');
  const [busy, setBusy] = useState('');
  useEffect(() => {
    api('/api/cosmetics').then(setData).catch((e: any) => say(e.message, 'error'));
  }, []);
  if (!data) return <div className="card">טוען ארון בגדים…</div>;
  const owned = new Set<string>(data.owned || []);
  const equipped = data.equipped || {};
  const items = (data.catalog || []).filter((c: any) => c.slot === slot);
  const act = async (key: string, path: string, body: any, okMsg?: string) => {
    setBusy(key);
    try {
      const r = await api(path, { body });
      setData((d: any) => ({ ...d, ...r }));
      if (okMsg) say(okMsg, 'success');
      refresh();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy('');
  };
  return (
    <div className="wardrobe-wrap">
      <PageHead theme="profile" title="ארון הבגדים" sub="הלבישו את המאמן שלכם — כל בגד נותן גם בונוס קטן במשחק" />
      <div className="wardrobe-grid">
        <section className="card wardrobe-stage">
          {data.base ? (
            <DressedTrainer boot={{ cosmetics: data }} base={data.base} equipped={equipped} className="wardrobe-dressed" />
          ) : (
            <div className="wardrobe-pick-base">
              <h3>בחרו גוף בסיס</h3>
              <p className="muted">הדמות שתלבישו. אפשר להחליף בכל רגע, הבגדים נשארים שלכם.</p>
              <div className="wardrobe-bases">
                {(data.bases || []).map((b: any) => (
                  <button key={b.id} disabled={!!busy}
                    onClick={() => act('base-' + b.id, '/api/cosmetics/base', { base: b.id }, 'גוף הבסיס נבחר!')}>
                    <img src={cosmeticBaseSrc(b.id)} alt={b.he} />
                    <b>{b.he}</b>
                  </button>
                ))}
              </div>
            </div>
          )}
          {data.base && (
            <>
              <div className="wardrobe-base-switch">
                {(data.bases || []).map((b: any) => (
                  <button key={b.id} className={data.base === b.id ? 'active' : ''} disabled={!!busy || data.base === b.id}
                    onClick={() => act('base-' + b.id, '/api/cosmetics/base', { base: b.id })}>
                    {b.he}
                  </button>
                ))}
              </div>
              <div className="wardrobe-bonuses">
                <h4><Icon name="sparkle" size={15} /> בונוסים פעילים מהלבוש</h4>
                {(data.bonuses || []).length ? data.bonuses.map((b: any) => (
                  <span key={b.kind} className="wardrobe-bonus-chip">+{b.pct}% {b.he}</span>
                )) : <p className="muted">עוד לא לבשתם בגד עם בונוס. בונוסים מצטברים עד +{data.capPct}% לכל סוג.</p>}
              </div>
            </>
          )}
        </section>
        <section className="card wardrobe-shop">
          <div className="wardrobe-slots" role="tablist">
            {(data.slots || []).map((s: any) => (
              <button key={s.id} role="tab" aria-selected={slot === s.id}
                className={slot === s.id ? 'active' : ''} onClick={() => setSlot(s.id)}>
                {s.he}{equipped[s.id] ? ' ✓' : ''}
              </button>
            ))}
          </div>
          <div className="wardrobe-items">
            {items.length ? items.map((c: any) => {
              const isOwned = owned.has(c.id);
              const isOn = equipped[c.slot] === c.id;
              return (
                <article key={c.id} className={`wardrobe-item rarity-${c.rarity} ${isOn ? 'equipped' : ''}`}>
                  <span className="wardrobe-item-art"><img src={cosmeticLayerSrc(c.id)} alt={c.he} loading="lazy" /></span>
                  <b>{c.he}</b>
                  <small className="muted">{RARITY_HE[c.rarity] || c.rarity} · {c.desc}</small>
                  <span className="wardrobe-item-bonus">+{c.bonusPct}% {c.bonusHe}</span>
                  {isOwned ? (
                    <button disabled={!!busy}
                      onClick={() => act(c.id, '/api/cosmetics/equip', { slot: c.slot, itemId: isOn ? '' : c.id },
                        isOn ? 'הבגד הוסר' : `${c.he} נלבש!`)}>
                      {isOn ? 'הסר' : 'לבש'}
                    </button>
                  ) : (
                    <button disabled={!!busy}
                      onClick={() => act(c.id, '/api/cosmetics/buy', { itemId: c.id }, `${c.he} נוסף לארון ונלבש!`)}>
                      {c.gold > 0
                        ? <><CurrencyIcon kind="gold" size={15} /> {fmt(c.gold)}</>
                        : <><CurrencyIcon kind="silver" size={15} /> {fmt(c.silver)}</>}
                    </button>
                  )}
                </article>
              );
            }) : <p className="muted">עוד אין בגדים במשבצת הזו — בקרוב.</p>}
          </div>
          <p className="muted wardrobe-note">
            היתרה שלכם: <CurrencyIcon kind="silver" size={14} /> {fmt(data.silver ?? boot.user.silver)}
            {' · '}<CurrencyIcon kind="gold" size={14} /> {fmt(data.gold ?? boot.user.gold)}
          </p>
        </section>
      </div>
    </div>
  );
}
