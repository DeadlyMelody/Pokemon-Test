// Trainer wardrobe: a Pokemon-boutique fitting room. Spotlit stage with a
// paper-doll slot rail around the character, rarity-glow item cards, and
// live try-on preview before buying.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, fmt, Icon, CurrencyIcon, PageHead, DressedTrainer, cosmeticBaseSrc, cosmeticLayerSrc, cosmeticThumbSrc, isAdminUser, saveCosmeticSnapshot, Modal, confirmDialog, EditorSelect } from './lib';

const RARITY_HE: any = { common: 'רגיל', rare: 'נדיר', epic: 'אפי', event: 'אירוע חורף' };
const SLOT_ICON: any = { hat: 'cap', top: 'sparkle', bottom: 'bag', shoes: 'star', accessory: 'crown' };


// Uniform collection thumbs: ONE fixed square frame for every item.
// Source images come in different sizes/framing, so trim transparent
// padding and fit the item inside the same square frame with the same
// padding, whatever its original dimensions were.
const trimCache = new Map<string, string>();
function trimmedThumb(src: string): Promise<string> {
  if (trimCache.has(src)) return Promise.resolve(trimCache.get(src)!);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, 420 / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d')!; g.drawImage(img, 0, 0, w, h);
        const d = g.getImageData(0, 0, w, h).data;
        let minX = w, minY = h, maxX = -1, maxY = -1;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          if (d[(y * w + x) * 4 + 3] > 12) {
            if (x < minX) minX = x; if (x > maxX) maxX = x;
            if (y < minY) minY = y; if (y > maxY) maxY = y;
          }
        }
        if (maxX < 0) { trimCache.set(src, src); return resolve(src); }
        const tw = maxX - minX + 1, th = maxY - minY + 1;
        const FRAME = 320, PAD = 14;
        const s = Math.min((FRAME - PAD * 2) / tw, (FRAME - PAD * 2) / th);
        const out = document.createElement('canvas');
        out.width = FRAME; out.height = FRAME;
        out.getContext('2d')!.drawImage(c, minX, minY, tw, th,
          (FRAME - tw * s) / 2, (FRAME - th * s) / 2, tw * s, th * s);
        const url = out.toDataURL('image/png');
        trimCache.set(src, url); resolve(url);
      } catch { resolve(src); }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });
}
function ItemThumb({ item }: any) {
  const raw = cosmeticThumbSrc(item.id, item);
  const [src, setSrc] = useState(trimCache.get(raw) || raw);
  useEffect(() => { let on = true; trimmedThumb(raw).then((u) => { if (on) setSrc(u); }); return () => { on = false; }; }, [raw]);
  return <img src={src} alt={item.he} loading="lazy" />;
}

export function WardrobeView({ ctx }: any) {
  const { boot, refresh, say, go } = ctx;
  const [data, setData] = useState<any>(boot.cosmetics || null);
  const [rarity, setRarity] = useState('all');
  const [slotFilter, setSlotFilter] = useState('');
  const [busy, setBusy] = useState('');
  const [tryOn, setTryOn] = useState<any>(null); // item previewed on the doll
  const [trySet, setTrySet] = useState<any>(null); // whole set previewed
  const [mode, setMode] = useState<'magazine' | 'boutique'>('magazine');
  const [stageEdit, setStageEdit] = useState<any>(null); // {item,x,y,w} admin drag on stage
  const [tuningOpen, setTuningOpen] = useState(false); // tuning buttons card, closed by default
  useEffect(() => {
    api('/api/cosmetics').then(async (d: any) => {
      setData(d);
      if (!d.snapshot) { const snap = await saveCosmeticSnapshot(d); if (snap) { setData((x: any) => ({ ...x, snapshot: snap })); refresh(); } }
    }).catch((e: any) => say(e.message, 'error'));
  }, []);
  const owned = useMemo(() => new Set<string>(data?.owned || []), [data]);
  if (!data) return <div className="card">טוען ארון בגדים…</div>;
  const equipped = data.equipped || {};
  const catalog: any[] = data.catalog || [];
  const items = catalog.filter((c: any) => (!c.gender || c.gender === 'both' || !data.base || c.gender === data.base) && (!c.disabled || owned.has(c.id)) && (rarity === 'all' || c.rarity === rarity) && (!slotFilter || c.slot === slotFilter));
  const previewEquipped = trySet
    ? { ...equipped, ...Object.fromEntries(trySet.pieces.filter((x: any) => x.itemId).map((x: any) => [x.slot, x.itemId])) }
    : tryOn ? { ...equipped, [tryOn.slot]: tryOn.id } : equipped;
  const stageCatalog = stageEdit ? catalog.map((c: any) => c.id === stageEdit.item.id
    ? { ...c, x: stageEdit.x, y: stageEdit.y, w: stageEdit.w, fit: '', h: undefined } : c) : catalog;
  const saveStage = async () => {
    if (!stageEdit) return;
    setBusy('stage');
    try {
      const r = await api('/api/admin/cosmetics/item', { body: { ...stageEdit.item, x: stageEdit.x, y: stageEdit.y, w: stageEdit.w, fit: '', h: undefined } });
      const fresh = await api('/api/cosmetics'); setData(fresh); setStageEdit(null);
      await saveCosmeticSnapshot(fresh);
      say('המיקום נשמר', 'success'); refresh();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy('');
  };
  const act = async (key: string, path: string, body: any, okMsg?: string) => {
    setBusy(key);
    try {
      const r = await api(path, { body });
      setData((d: any) => ({ ...d, ...r }));
      if (/cosmetics\/(equip|buy|base)/.test(path)) {
        const snap = await saveCosmeticSnapshot({ ...data, ...r });
        if (snap) setData((d: any) => ({ ...d, snapshot: snap }));
      }
      setTryOn(null);
      if (okMsg) say(okMsg, 'success');
      refresh();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy('');
  };
  const wearSet = async (set: any) => {
    setBusy('set-' + set.id);
    try {
      for (const piece of set.pieces.filter((x: any) => x.itemId && x.owned))
        await api('/api/cosmetics/equip', { body: { slot: piece.slot, itemId: piece.itemId } });
      const fresh = await api('/api/cosmetics'); setData(fresh); setTrySet(null); setTryOn(null);
      const snap = await saveCosmeticSnapshot(fresh);
      if (snap) setData((d: any) => ({ ...d, snapshot: snap }));
      say(`הסט ${set.he} נלבש!`, 'success'); refresh();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy('');
  };
  const price = (c: any) => c.gold > 0
    ? <><CurrencyIcon kind="gold" size={15} /> {fmt(c.gold)}</>
    : <><CurrencyIcon kind="silver" size={15} /> {fmt(c.silver)}</>;
  return (
    <div className="wardrobe-wrap">
      {isAdminUser(boot.user) && createPortal(
        <button className={`wardrobe-tuning-fab ${tuningOpen ? 'open' : ''}`}
          title="כוונון פריטים על הדמות (אדמין בלבד)"
          aria-expanded={tuningOpen} aria-controls="wardrobe-tuning-card"
          onClick={() => setTuningOpen(o => !o)}>
          <Icon name="sparkle" size={16} /><span>כוונון פריטים</span>
          <span className="wardrobe-tuning-chevron" aria-hidden>{tuningOpen ? '▴' : '▾'}</span>
        </button>, document.body)}
      <PageHead theme="profile" title="בוטיק המאמנים" sub="מגזין הסטים שלכם — כל עמוד הוא סט, מודדים על הדמות ומקבלים בונוס סט" />
      <div className="wardrobe-mode-toggle" role="tablist" aria-label="תצוגת ארון">
        <button role="tab" aria-selected={mode === 'magazine'} className={mode === 'magazine' ? 'active' : ''}
          onClick={() => setMode('magazine')}>מגזין הסטים</button>
        <button role="tab" aria-selected={mode === 'boutique'} className={mode === 'boutique' ? 'active' : ''}
          onClick={() => setMode('boutique')}>בוטיק</button>
      </div>
      <div className={`wardrobe-grid ${mode === 'magazine' ? 'magazine-mode' : ''}`}>
        <section className="wardrobe-stage">
          <span className="wardrobe-spotlight" aria-hidden />
          <span className="wardrobe-sparkles" aria-hidden><i /><i /><i /><i /><i /><i /><i /><i /></span>
          <span className="wardrobe-arch" aria-hidden />
          {true ? (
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
                          ? <img src={cosmeticLayerSrc(on.id, on)} alt={on.he} />
                          : <Icon name={SLOT_ICON[s.id] || 'sparkle'} size={20} />}
                        <small>{s.he}</small>
                      </button>
                    );
                  })}
                </div>
                <span className="wardrobe-pedestal" aria-hidden />
                <DressedTrainer boot={{ cosmetics: { ...data, catalog: stageCatalog } }} base={data.base} equipped={previewEquipped}
                  live className={`wardrobe-dressed ${tryOn ? 'trying' : ''}`} />
                {isAdminUser(boot.user) && stageEdit && (
                  <div className="wardrobe-stage-drag" title="גרור למיקום מדויק"
                    onPointerDown={e => {
                      const box = (e.currentTarget.parentElement as HTMLDivElement).getBoundingClientRect();
                      const move = (ev: PointerEvent) => {
                        const x = ((ev.clientX - box.left) / box.width) * 100 - stageEdit.w / 2;
                        const y = ((ev.clientY - box.top) / box.height) * 100 - 5;
                        setStageEdit((d: any) => ({ ...d, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }));
                      };
                      move(e.nativeEvent);
                      const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
                      window.addEventListener('pointermove', move);
                      window.addEventListener('pointerup', up);
                    }} />
                )}
              </div>
              {isAdminUser(boot.user) && tuningOpen && !stageEdit && (
                <div className="wardrobe-stage-edit-bar" id="wardrobe-tuning-card">
                  {(data.slots || []).filter((sl: any) => equipped[sl.id]).length
                    ? (data.slots || []).filter((sl: any) => equipped[sl.id]).map((sl: any) => {
                        const it = catalog.find((c: any) => c.id === equipped[sl.id]);
                        return it ? <button key={sl.id} className="ghost"
                          onClick={() => setStageEdit({ item: it, x: it.x, y: it.y, w: it.w })}>
                          כוונון {sl.he}</button> : null;
                      })
                    : <span>לבשו פריט כדי לכוונן אותו על הדמות</span>}
                </div>
              )}
              {stageEdit && (
                <div className="wardrobe-stage-edit-bar">
                  <span>מכווננים: <b>{stageEdit.item.he}</b> · גרור על הדמות</span>
                  <label>גודל {stageEdit.w}%
                    <input type="range" min="5" max="120" step="0.5" value={stageEdit.w}
                      onChange={e => setStageEdit((d: any) => ({ ...d, w: Number(e.target.value) }))} />
                  </label>
                  <button disabled={!!busy} onClick={saveStage}>שמור מיקום</button>
                  <button className="ghost" onClick={() => setStageEdit(null)}>ביטול</button>
                </div>
              )}
              {/* Magazine: no try-on bar (item click still previews on
                  the doll; buying/wearing happens in the info panel). */}
              {tryOn && mode !== 'magazine' && (
                <div className="wardrobe-tryon-bar">
                  <span>מודדים: <b>{tryOn.he}</b> · +{tryOn.bonusPct}% {tryOn.bonusHe}</span>
                  {owned.has(tryOn.id)
                    ? <button disabled={!!busy} onClick={() => act(tryOn.id, '/api/cosmetics/equip',
                        { slot: tryOn.slot, itemId: tryOn.id }, `${tryOn.he} נלבש!`)}>לבש את זה</button>
                    : tryOn.obtain && !tryOn.obtain.wardrobeBuyable
                      ? <button disabled title={tryOn.obtain.lockedReason}>נעול · {tryOn.obtain.criterionTarget > 0
                          ? `[${fmt(Math.min(tryOn.obtain.progress, tryOn.obtain.criterionTarget))}/${fmt(tryOn.obtain.criterionTarget)}] ${tryOn.obtain.criterionStatHe}`
                          : tryOn.obtain.obtainTypeHe}</button>
                      : <button disabled={!!busy} onClick={() => act(tryOn.id, '/api/cosmetics/buy',
                        { itemId: tryOn.id }, `${tryOn.he} נוסף לארון ונלבש!`)}>קנה ולבש {price(tryOn)}</button>}
                  <button className="ghost" onClick={() => setTryOn(null)}>ביטול</button>
                </div>
              )}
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
                    <span className="wardrobe-base-art"><img src={cosmeticBaseSrc(b.id, data.bases)} alt={b.he} /></span>
                    <b>{b.he}</b>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
        {mode === 'magazine' ? (
          <MagazineView nav={go} data={data} catalog={catalog} owned={owned} equipped={equipped} busy={busy}
            act={act} tryOn={tryOn} setTryOn={(x: any) => { setTrySet(null); setTryOn(x); }}
            trySet={trySet} setTrySet={(x: any) => { setTryOn(null); setTrySet(x); }} wearSet={wearSet} />
        ) : (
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
                  onClick={() => !isOn && !c.disabled && setTryOn(isTrying ? null : c)}>
                  <span className="wardrobe-rarity-tag">{RARITY_HE[c.rarity] || c.rarity}</span>
                  {isOn && <span className="wardrobe-on-tag">לבוש עכשיו</span>}
                  {c.disabled && <span className="wardrobe-on-tag">מושבת</span>}
                  <span className="wardrobe-item-art"><ItemThumb item={c} /></span>
                  <b>{c.he}</b>
                  <small>{c.desc}</small>
                  <span className="wardrobe-item-bonus">+{c.bonusPct}% {c.bonusHe}</span>
                  {isOwned ? (
                    <button disabled={!!busy}
                      onClick={(e) => { e.stopPropagation(); act(c.id, '/api/cosmetics/equip',
                        { slot: c.slot, itemId: isOn ? '' : c.id }, isOn ? 'הבגד הוסר' : `${c.he} נלבש!`); }}>
                      {isOn ? 'הסר' : 'לבש'}
                    </button>
                  ) : c.obtain && !c.obtain.wardrobeBuyable ? (
                    <button disabled title={c.obtain.lockedReason}>נעול · {c.obtain.criterionTarget > 0
                      ? `[${fmt(Math.min(c.obtain.progress, c.obtain.criterionTarget))}/${fmt(c.obtain.criterionTarget)}]`
                      : c.obtain.obtainTypeHe}</button>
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
        )}
      </div>
    </div>
  );
}

// ---------- magazine of sets ----------
// One page per set. Hebrew magazine: spine on the right, pages flip
// leftwards. Unowned pieces are grayed with their obtain source;
// owned pieces are full color and wearable. Character stage stays on
// the left (see .magazine-mode grid order).
function MagazineView({ nav, data, catalog, owned, equipped, busy, act, tryOn, setTryOn, trySet, setTrySet, wearSet }: any) {
  const sets: any[] = data.sets || [];
  const [page, setPage] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [turn, setTurn] = useState<any>(null); // {dir, n} page transition
  const pageRef = React.useRef(0);
  pageRef.current = page;
  const go = (to: number) => {
    if (!sets.length) return;
    const next = Math.max(0, Math.min(sets.length - 1, to));
    if (next === page) return;
    // No page-flip: a soft direction-aware slide + fade + shine sweep,
    // entirely inside the magazine card. RTL: next enters from the
    // left, prev from the right.
    setTurn({ dir: next > page ? 'next' : 'prev', n: Date.now() });
    setPage(next);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input,textarea,select')) return;
      // RTL magazine: next page is to the left.
      if (e.key === 'ArrowLeft') go(pageRef.current + 1);
      if (e.key === 'ArrowRight') go(pageRef.current - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sets.length]);
  if (!sets.length) return (
    <section className="magazine-wrap"><div className="magazine-empty">
      <Icon name="sparkle" size={30} /><b>המגזין עוד בדפוס</b>
      <p>סטים חדשים יגיעו בגיליון הבא.</p></div></section>
  );
  const renderPage = (set: any, idx: number) => {
    const definedPieces = set.pieces.filter((x: any) => x.defined || x.itemId);
    const sel = definedPieces.find((x: any) => x.slot === selectedSlot)
      || definedPieces.find((x: any) => !x.owned) || definedPieces[0] || set.pieces[0];
    const selItem = sel && !sel.variantMissing
      ? catalog.find((c: any) => c.id === sel.itemId) || sel.item : null;
    const selAvail = sel?.availability || 'available';
    return (
    <article className={`magazine-page rarity-${set.rarity} ${set.complete ? 'complete' : ''}`} key={set.id}>
      <span className="magazine-ribbon">{set.collection}</span>
      <header className="magazine-masthead">
        {(() => { const t = String(data.magazine?.title || 'PokeNerds STYLE');
          const sp = t.lastIndexOf(' ');
          return <span className="magazine-logo">{sp > 0 ? <>{t.slice(0, sp)} <em>{t.slice(sp + 1)}</em></> : t}</span>; })()}
        <span className="magazine-issue">גיליון {idx + 1} · {data.base === 'female' ? 'מהדורת מאמנת' : 'מהדורת מאמן'}</span>
      </header>
      <div className="magazine-headline">
        <span className="magazine-kicker">{RARITY_HE[set.rarity] || set.rarity} · סט שלם, מראה שלם</span>
        <h3>{set.he}</h3>
        <p>{set.desc}</p>
        <span className="magazine-progress" aria-label={`הושלמו ${set.ownedCount} מתוך ${set.totalPieces}`}>
          {set.pieces.filter((x: any) => x.defined || x.itemId).map((x: any) => (
            <i key={x.slot} className={x.owned ? 'on' : ''} />))}
          <b>{set.ownedCount}/{set.totalPieces}</b>
        </span>
      </div>
      <div className="magazine-pieces">
        {set.pieces.map((piece: any) => {
          const item = piece.variantMissing ? null
            : catalog.find((c: any) => c.id === piece.itemId) || piece.item;
          if (!item) return (
            <div key={piece.slot} onClick={() => setSelectedSlot(piece.slot)}
              className={`magazine-piece missing locked ${sel?.slot === piece.slot ? 'selected' : ''}`}>
              <span className="magazine-piece-slot">{piece.slotHe}</span>
              {piece.variantMissing && <span className="magazine-piece-lock">טרם הושג</span>}
              <span className="magazine-piece-art"><Icon name={SLOT_ICON[piece.slot] || 'sparkle'} size={34} /></span>
              <b>{piece.variantMissing
                ? (data.base === 'female' ? 'גרסת מאמנת בקרוב' : 'גרסת מאמן בקרוב')
                : 'בקרוב'}</b>
              <small>{piece.variantMissing ? (piece.source || set.source) : 'הפריט עוד בעיצוב'}</small>
            </div>
          );
          const isOn = equipped[piece.slot] === item.id;
          const usable = piece.available !== false && catalog.some((c: any) => c.id === item.id);
          return (
            <div key={piece.slot}
              className={`magazine-piece ${piece.owned && usable ? 'owned' : 'locked'} ${isOn ? 'equipped' : ''} ${tryOn?.id === item.id ? 'trying' : ''} ${sel?.slot === piece.slot ? 'selected' : ''}`}
              onClick={() => { setSelectedSlot(piece.slot); if (usable) setTryOn(tryOn?.id === item.id ? null : item); }}
              title={piece.owned ? 'לחיצה למדידה על הדמות' : 'לחיצה למדידה — עדיין לא הושג'}>
              <span className="magazine-piece-slot">{piece.slotHe}</span>
              {isOn && <span className="magazine-piece-on">לבוש</span>}
              {(!piece.owned || !usable) && <span className="magazine-piece-lock">טרם הושג</span>}
              <span className="magazine-piece-art"><ItemThumb item={item} /></span>
              <b>{item.he}</b>
              <span className="magazine-piece-bonus">+{item.bonusPct}% {item.bonusHe}</span>
              {piece.owned && usable ? (
                <button disabled={!!busy} onClick={(e) => { e.stopPropagation();
                  act(item.id, '/api/cosmetics/equip', { slot: item.slot, itemId: isOn ? '' : item.id },
                    isOn ? 'הפריט הוסר' : `${item.he} נלבש!`); }}>
                  {isOn ? 'הסר' : 'לבש'}</button>
              ) : (
                <small className="magazine-piece-source">{piece.source || set.source}</small>
              )}
            </div>
          );
        })}
      </div>
      {sel && (
        <section className={`magazine-item-info avail-${selAvail}`} aria-live="polite">
          <div className="magazine-item-info-main">
            <span className="magazine-item-info-kicker">{sel.slotHe} · {set.collection}</span>
            <h4>{selItem ? selItem.he : (sel.variantMissing
              ? (data.base === 'female' ? 'גרסת מאמנת בקרוב' : 'גרסת מאמן בקרוב') : 'בקרוב')}</h4>
            <p>{sel.desc || selItem?.desc || 'הפריט עוד בעיצוב — פרטים נוספים בקרוב.'}</p>
            <div className="magazine-item-info-chips">
              {selItem && <span>+{selItem.bonusPct}% {selItem.bonusHe}</span>}
              {selItem && <span>{RARITY_HE[selItem.rarity] || selItem.rarity}</span>}
              <span>{sel.slotHe}</span>
              <span className={sel.owned ? 'owned' : ''}>{sel.owned ? 'בבעלותך' : 'עדיין לא הושג'}</span>
              <span className="avail">{sel.availabilityHe || AVAILABILITY_HE[selAvail]}</span>
              {sel.obtain && (sel.obtain.silver > 0 || sel.obtain.gold > 0) &&
                <span>{[sel.obtain.silver ? `${fmt(sel.obtain.silver)} Silver` : '', sel.obtain.gold ? `${sel.obtain.gold} זהב` : ''].filter(Boolean).join(' + ')}</span>}
              {sel.obtain && <span className="avail">{sel.obtain.obtainTypeHe}</span>}
            </div>
          </div>
          <div className="magazine-item-obtain">
            <b>{sel.obtain?.obtainType === 'unavailable' ? 'לא ניתן להשיג יותר' : 'איך משיגים?'}</b>
            <p>{sel.obtain?.obtainType === 'unavailable'
              ? 'הפריט כבר לא זמין להשגה. מי שהשיג אותו בעבר שומר אותו בארון.'
              : (sel.obtainText || sel.source || set.source || 'פרטי ההשגה יפורסמו בקרוב.')}</p>
            {sel.obtain?.criterionTarget > 0 && !sel.owned && (
              <div className="magazine-unlock">
                <div className="magazine-unlock-row"><span>{sel.obtain.criterionStatHe}</span>
                  <b dir="ltr">[{fmt(Math.min(sel.obtain.progress, sel.obtain.criterionTarget))}/{fmt(sel.obtain.criterionTarget)}]</b></div>
                <div className="magazine-unlock-bar"><i style={{ width: `${Math.min(100, sel.obtain.criterionTarget ? sel.obtain.progress / sel.obtain.criterionTarget * 100 : 100)}%` }} /></div>
                <small>{sel.obtain.criterionMet ? 'המשימה הושלמה — הפריט נפתח לרכישה!'
                  : `נותרו עוד ${fmt(Math.max(0, sel.obtain.criterionTarget - sel.obtain.progress))} ${sel.obtain.criterionStatHe}`}</small>
              </div>)}
            {!sel.owned && selItem && (sel.obtain?.wardrobeBuyable ? (
              <button className="magazine-buy" disabled={!!busy} onClick={() =>
                act(selItem.id, '/api/cosmetics/buy', { itemId: selItem.id, setId: set.id },
                  `${selItem.he} נוסף לארון!`)}>
                {sel.obtain.silver > 0 || sel.obtain.gold > 0
                  ? `לקנייה${sel.obtain.silver ? ` · ${fmt(sel.obtain.silver)} Silver` : ''}${sel.obtain.gold ? ` · ${sel.obtain.gold} זהב` : ''}`
                  : 'קבל את הפריט'}</button>
            ) : (<>
              {sel.obtain?.obtainType === 'mission' && !sel.obtain?.criterionMet && (
                <button className="magazine-buy" disabled>
                  {sel.obtain.silver > 0 || sel.obtain.gold > 0
                    ? `לקנייה${sel.obtain.silver ? ` · ${fmt(sel.obtain.silver)} Silver` : ''}${sel.obtain.gold ? ` · ${sel.obtain.gold} זהב` : ''}`
                    : 'קבל את הפריט'}</button>)}
              <span className="magazine-locked-note">{sel.obtain?.lockedReason || 'הפריט נעול'}</span>
            </>))}
            {!sel.owned && sel.obtain?.link && (
              <button className="magazine-buy" onClick={() => nav && nav(sel.obtain.link.route)}>
                {sel.obtain.link.label}{sel.obtain.link.eventId ? ` · ${sel.obtain.link.eventId}` : ''} ←</button>
            )}
            {!sel.owned && sel.obtain?.endsAt && !sel.obtain.ended && (
              <small>זמין עד {new Date(sel.obtain.endsAt).toLocaleDateString('he-IL')}</small>)}
          </div>
        </section>
      )}
      <footer className="magazine-set-bonus">
        <div>
          <span>בונוס השלמת סט</span>
          <b>+{set.bonusPct}% {set.bonusHe}</b>
          <small>{set.wearingFull ? 'הסט לבוש במלואו — הבונוס פעיל'
            : set.complete ? 'הסט שלם בארון — לבשו את כולו כדי להפעיל'
            : `חסרים ${set.totalPieces - set.ownedCount} פריטים להשלמה`}</small>
        </div>
        <div className="magazine-set-actions">
          <button className="ghost" onClick={() => setTrySet(trySet?.id === set.id ? null : set)}>
            {trySet?.id === set.id ? 'בטל מדידה' : 'מדוד את הסט'}</button>
          <button disabled={!!busy || !set.complete || set.wearingFull} onClick={() => wearSet(set)}>
            {set.wearingFull ? 'הסט לבוש' : 'לבש סט מלא'}</button>
        </div>
      </footer>
      <span className="magazine-page-no">{idx + 1} / {sets.length}</span>
    </article>
    );
  };
  const current = sets[Math.min(page, sets.length - 1)];
  const collections: any[] = (data.collections || []).filter((c: any) =>
    sets.some((x: any) => x.collection === c.name));
  return (
    <section className="magazine-wrap" aria-label="מגזין הסטים">
      {collections.length > 1 && (
        <nav className="magazine-collections" aria-label="קולקציות המגזין">
          {collections.map((c: any) => (
            <button key={c.name} className={current.collection === c.name ? 'active' : ''}
              title={c.desc || c.name}
              onClick={() => go(sets.findIndex((x: any) => x.collection === c.name))}>
              {c.name}<em>{sets.filter((x: any) => x.collection === c.name).length}</em>
            </button>))}
        </nav>
      )}
      <div className="magazine-book">
        <span className="magazine-spine" aria-hidden />
        <div key={`${current.id}-${turn?.n || 0}`}
          className={`magazine-turn ${turn ? `enter-${turn.dir}` : ''}`}>
          {renderPage(current, Math.min(page, sets.length - 1))}
          <span className="magazine-shine" aria-hidden />
        </div>
        <button className="magazine-arrow next" disabled={page >= sets.length - 1}
          onClick={() => go(page + 1)} aria-label="העמוד הבא">‹</button>
        <button className="magazine-arrow prev" disabled={page <= 0}
          onClick={() => go(page - 1)} aria-label="העמוד הקודם">›</button>
      </div>
      <nav className="magazine-dots" aria-label="עמודי המגזין">
        {sets.map((s: any, i: number) => (
          <button key={s.id} className={i === page ? 'active' : ''} onClick={() => go(i)}
            aria-label={s.he} title={`${s.he} · ${s.ownedCount}/${s.totalPieces}`} />))}
      </nav>
      {!!data.magazine?.hint && <p className="magazine-hint">{data.magazine.hint}</p>}
    </section>
  );
}

// ---------- admin wardrobe editor ----------
const BONUS_HE: any = { trainer_xp: 'EXP למאמן', pokemon_xp: 'EXP לפוקימון', money: 'כסף מקרבות', luck: 'מזל למפגשים נדירים', friendship: 'חברות' };
const AVAILABILITY_HE: any = { available: 'זמין להשגה', event: 'בלעדי לאירוע', premium: 'בלעדי לפרימיום', unavailable: 'לא זמין יותר להשגה' };
const AVAILABILITY_OPTS = Object.entries(AVAILABILITY_HE).map(([k,v]:any)=>({value:k,label:v}));
const OBTAIN_HE: any = { direct: 'רכישה ישירה בארון', mission: 'משימה (קריטריון)', event: 'חנות אירוע בלבד', premium: 'חנות פרימיום בלבד', unavailable: 'לא זמין יותר' };
const OBTAIN_OPTS = Object.entries(OBTAIN_HE).map(([k,v]:any)=>({value:k,label:v}));
const CRITERION_OPTS = [{value:'field_battles',label:'קרבות שדה (סה״כ)'},{value:'field_wins',label:'ניצחונות קרבות שדה'},{value:'catches',label:'תפיסות'}];
// Mirror of the server parser: "השלם 10,000 קרבות שדה" in the free
// obtain text is a mission criterion, enforced even on direct type.
function parseCriterionText(text: string): { stat: string; target: number } | null {
  const NUM = String.raw`(\d{1,3}(?:[,.]\d{3})+|\d+)\s*(אלף|[kK])?`;
  const patterns: [string, RegExp][] = [
    ['field_wins', new RegExp(String.raw`(?:ניצחונות|נצחונות)\s+ב?קרבות\s+שדה\s*[:\-]?\s*` + NUM)],
    ['field_wins', new RegExp(NUM + String.raw`\s+(?:ניצחונות|נצחונות)\s+ב?קרבות\s+שדה`)],
    ['field_wins', new RegExp(String.raw`(?:נצח|לנצח|ניצח)\s+ב?-?\s*` + NUM + String.raw`\s+קרבות\s+שדה`)],
    ['field_battles', new RegExp(NUM + String.raw`\s+קרבות\s+שדה`)],
    ['field_battles', new RegExp(String.raw`קרבות\s+שדה\s*[:\-]\s*` + NUM)],
    ['catches', new RegExp(NUM + String.raw`\s+תפיסות`)],
    ['catches', new RegExp(String.raw`תפיסות\s*[:\-]\s*` + NUM)],
    ['catches', new RegExp(String.raw`(?:תפוס|לתפוס)\s+` + NUM + String.raw`\s+פוקימונים`)],
  ];
  for (const [stat, re] of patterns) {
    const m = String(text || '').match(re);
    if (!m) continue;
    let target = Number(m[1].replace(/[,.]/g, ''));
    if (m[2] && target < 1000) target *= 1000;
    if (target > 0) return { stat, target: Math.round(target) };
  }
  return null;
}
function ObtainFields({ value, onChange, allowInherit }: any) {
  const set = (k: string, v: any) => onChange({ ...value, [k]: v });
  const parsed = parseCriterionText(value.obtainText || value.source || '');
  // Typing a criterion into the text flips the type to mission for you.
  useEffect(() => {
    if (parsed && (!value.obtainType || value.obtainType === 'direct'))
      onChange({ ...value, obtainType: 'mission', criterionStat: parsed.stat, criterionTarget: parsed.target });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.obtainText, value.source]);
  return (<>
    <label>סוג השגה<EditorSelect value={value.obtainType || (allowInherit ? '' : 'direct')}
      onChange={(v: string) => set('obtainType', v)}
      options={[...(allowInherit ? [{value:'',label:'לפי הפריט'}] : []), ...OBTAIN_OPTS]} /></label>
    {(value.obtainType === 'event' || value.obtainType === 'premium') && <>
      <label>עמוד יעד<EditorSelect value={value.obtainRoute || (value.obtainType === 'event' ? 'winter' : 'premium')}
        onChange={(v: string) => set('obtainRoute', v)}
        options={[{value:'winter',label:'אירוע החורף'},{value:'premium',label:'חנות הפרימיום'},{value:'town',label:'עירייה'},{value:'shop',label:'פוקי־מארט'}]} /></label>
      <label>מזהה אירוע (אופציונלי)<input value={value.obtainEventId || ''}
        onChange={e => set('obtainEventId', e.target.value)} /></label>
    </>}
    {value.obtainType && value.obtainType !== 'direct' && <>
      <label>זמין מתאריך<input type="datetime-local" value={(value.obtainStartsAt || '').slice(0,16)}
        onChange={e => set('obtainStartsAt', e.target.value)} /></label>
      <label>זמין עד תאריך<input type="datetime-local" value={(value.obtainEndsAt || '').slice(0,16)}
        onChange={e => set('obtainEndsAt', e.target.value)} /></label>
    </>}
    {(value.obtainType === 'mission') && <>
      <label>קריטריון<EditorSelect value={value.criterionStat || 'field_battles'}
        onChange={(v: string) => set('criterionStat', v)} options={CRITERION_OPTS} /></label>
      <label>יעד (למשל 5000)<input type="number" step="1" value={value.criterionTarget ?? ''}
        onChange={e => set('criterionTarget', e.target.value === '' ? '' : Number(e.target.value))} /></label>
    </>}
    {parsed && value.obtainType !== 'event' && value.obtainType !== 'premium' && value.obtainType !== 'unavailable' &&
      <small className="editor-hint">זוהה קריטריון מהטקסט: {fmt(parsed.target)} {CRITERION_OPTS.find((o: any) => o.value === parsed.stat)?.label} — ייאכף כמשימה עם התקדמות, גם אם נבחרה רכישה ישירה.</small>}
  </>);
}
const SLOT_HE: any = { hat: 'כובע', top: 'עליון', bottom: 'תחתון', shoes: 'נעליים', accessory: 'אביזר' };
const blankSet = () => ({ id: '', he: '', en: '', desc: '', collection: '', rarity: 'common',
  order: 99, source: '', bonusKind: 'trainer_xp', bonusPct: 10, pieces: {}, disabled: false });
const blankItem = () => ({ id: '', slot: 'hat', he: '', en: '', desc: '', rarity: 'common',
  silver: 3000, gold: 0, bonusKind: 'trainer_xp', bonusPct: 5, availability: 'available', obtainText: '', x: 25, y: 5, w: 50, z: 30, disabled: false, art: '', fit: 'zone' });

// Downscale an uploaded image to max 640px wide, keep transparency.
function fileToDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      // Auto-trim transparent borders so zone-fit fills the slot exactly.
      const probe = document.createElement('canvas');
      probe.width = img.width; probe.height = img.height;
      const pctx = probe.getContext('2d')!;
      pctx.drawImage(img, 0, 0);
      const data = pctx.getImageData(0, 0, img.width, img.height).data;
      let minX = img.width, minY = img.height, maxX = -1, maxY = -1;
      for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
        if (data[(y * img.width + x) * 4 + 3] > 128) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
      const sx = maxX >= 0 ? minX : 0, sy = maxY >= 0 ? minY : 0;
      const sw = maxX >= 0 ? maxX - minX + 1 : img.width;
      const sh = maxY >= 0 ? maxY - minY + 1 : img.height;
      const scale = Math.min(1, 640 / sw);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(sw * scale);
      canvas.height = Math.round(sh * scale);
      canvas.getContext('2d')!.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(img.src);
      resolve(canvas.toDataURL('image/webp', 0.9));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

// Standard trainer frame: every base body is fitted into the same
// 640x1600 frame, character height 93%, same head/feet lines and center,
// so male and female always render at the same size.
export const BASE_FRAME = { w: 640, h: 1600, charH: 1489, top: 61, centerX: 347 };
function baseFileToDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const probe = document.createElement('canvas');
      probe.width = img.width; probe.height = img.height;
      const pctx = probe.getContext('2d')!;
      pctx.drawImage(img, 0, 0);
      const data = pctx.getImageData(0, 0, img.width, img.height).data;
      let minX = img.width, minY = img.height, maxX = -1, maxY = -1;
      for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
        if (data[(y * img.width + x) * 4 + 3] > 128) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
      const sx = maxX >= 0 ? minX : 0, sy = maxY >= 0 ? minY : 0;
      const sw = maxX >= 0 ? maxX - minX + 1 : img.width;
      const sh = maxY >= 0 ? maxY - minY + 1 : img.height;
      const scale = BASE_FRAME.charH / sh;
      const dw = Math.round(sw * scale);
      const canvas = document.createElement('canvas');
      canvas.width = BASE_FRAME.w; canvas.height = BASE_FRAME.h;
      canvas.getContext('2d')!.drawImage(img, sx, sy, sw, sh,
        Math.round(BASE_FRAME.centerX - dw / 2), BASE_FRAME.top, dw, BASE_FRAME.charH);
      URL.revokeObjectURL(img.src);
      resolve(canvas.toDataURL('image/webp', 0.9));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

const stableJson = (v: any): string => JSON.stringify(v, (_k, val) =>
  val && typeof val === 'object' && !Array.isArray(val)
    ? Object.fromEntries(Object.entries(val).sort(([a], [b]) => a.localeCompare(b))) : val);

export function WardrobeEditor({ say, onSaved, registerSaveAll }: any) {
  const [admin, setAdmin] = useState<any>(null);
  const [offsets, setOffsets] = useState<any>({});
  const [form, setForm] = useState<any>(null);
  const [magSet, setMagSet] = useState<any>(null);
  const [dragSet, setDragSet] = useState('');
  const [newCollection, setNewCollection] = useState('');
  const [collectionEdit, setCollectionEdit] = useState<any>(null);
  const [magSettings, setMagSettings] = useState<any>(null);
  const [quickItem, setQuickItem] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('items');
  const [itemQ, setItemQ] = useState('');
  const [itemSlot, setItemSlot] = useState('all');
  const [itemGender, setItemGender] = useState('all');
  const load = () => api('/api/admin/cosmetics').then(setAdmin).catch((e: any) => say(e.message, 'error'));
  useEffect(() => { load(); }, []);
  const call = async (path: string, body: any, msg: string) => {
    setBusy(true);
    try {
      const r = await api(path, { body });
      setAdmin((a: any) => ({ ...a, ...r }));
      say(msg, 'success'); onSaved();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy(false);
  };
  const set = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));
  const setSet = (k: string, v: any) => setMagSet((f: any) => ({ ...f, [k]: v }));
  const setPiece = (slot: string, k: string, v: any) => setMagSet((f: any) => ({
    ...f, pieces: { ...(f.pieces || {}), [slot]: { ...(f.pieces?.[slot] || {}), [k]: v } } }));
  const moveInList = (list: string[], i: number, dir: number) => {
    const next = [...list]; const j = i + dir;
    if (j < 0 || j >= next.length) return list;
    [next[i], next[j]] = [next[j], next[i]]; return next;
  };
  const reorderSets = (ids: string[]) =>
    call('/api/admin/cosmetics/sets/reorder', { ids }, 'סדר הגיליונות נשמר');
  const reorderCollections = (names: string[]) =>
    call('/api/admin/cosmetics/collections/reorder', { names }, 'סדר הקולקציות נשמר');
  const slotOrderOf = (set: any) => {
    const base = Object.keys(SLOT_HE);
    const cur = (set.slotOrder || []).filter((x: string) => base.includes(x));
    return [...cur, ...base.filter(x => !cur.includes(x))];
  };
  const num = (k: string, label: string, step = 'any') => (
    <label>{label}<input type="number" step={step} value={form[k]}
      onChange={e => set(k, e.target.value === '' ? '' : Number(e.target.value))} /></label>
  );
  const upload = async (file: File | undefined, apply: (uri: string) => void) => {
    if (!file) return;
    try { apply(await fileToDataUri(file)); } catch { say('לא הצלחתי לקרוא את התמונה', 'error'); }
  };
  const uploadBase = async (file: File | undefined, apply: (uri: string) => void) => {
    if (!file) return;
    try { apply(await baseFileToDataUri(file)); } catch { say('לא הצלחתי לקרוא את התמונה', 'error'); }
  };
  // A new item reusing an existing ID would silently overwrite that item
  // (the ID is the catalog key). Warn before saving; editing the item
  // itself (isExisting) never warns.
  const idClash = form && !form.isExisting
    ? (admin?.catalog || []).find((c: any) => c.id === String(form.id || '').trim().toLowerCase())
    : null;
  const saveItem = async () => {
    if (idClash && !(await confirmDialog(
      `המזהה "${idClash.id}" כבר שייך לפריט "${idClash.he}". שמירה תחליף את הפריט הקיים בחדש. להחליף?`,
      { title: 'המזהה כבר תפוס', confirmText: 'כן, להחליף', danger: true }))) return;
    await call('/api/admin/cosmetics/item', form, 'הפריט נשמר'); setForm(null);
  };
  // ---- global save-all: every pending edit in every tab ----
  // Snapshots of each edit form as opened; dirty = differs from snapshot.
  const snaps = useRef<any>({});
  const trackSnap = (key: string, val: any, idOf: (v: any) => string) => {
    if (!val) { snaps.current[key] = null; return; }
    if (!snaps.current[key] || idOf(snaps.current[key]) !== idOf(val))
      snaps.current[key] = JSON.parse(JSON.stringify(val));
  };
  useEffect(() => { trackSnap('form', form, v => `${v.id}|${!!v.isExisting}`); }, [form]);
  useEffect(() => { trackSnap('magSet', magSet, v => `${v.id}|${!!v.isExisting}`); }, [magSet]);
  useEffect(() => { trackSnap('quickItem', quickItem, v => String(v.id)); }, [quickItem]);
  useEffect(() => { trackSnap('collectionEdit', collectionEdit, v => String(v.from)); }, [collectionEdit]);
  const dirtyOf = (key: string, val: any) =>
    !!val && !!snaps.current[key] && stableJson(val) !== stableJson(snaps.current[key]);
  const dirtyOffsets = Object.keys(offsets).filter(id =>
    stableJson(offsets[id]) !== stableJson(admin?.baseOffsets?.[id] || { x: 0, y: 0 }));
  const dirtyLabels: string[] = [
    ...(newCollection.trim() ? [`קולקציה חדשה "${newCollection.trim()}"`] : []),
    ...(dirtyOf('collectionEdit', collectionEdit) ? [`קולקציה "${collectionEdit.from}"`] : []),
    ...(dirtyOf('form', form) ? [`פריט "${form.he || form.id || 'חדש'}"`] : []),
    ...(dirtyOf('quickItem', quickItem) ? [`פריט מהיר "${quickItem.he || quickItem.id}"`] : []),
    ...(dirtyOf('magSet', magSet) ? [`סט "${magSet.he || magSet.id || 'חדש'}"`] : []),
    ...(magSettings && stableJson(magSettings) !== stableJson(admin?.magazine)
      ? ['הגדרות מגזין'] : []),
    ...dirtyOffsets.map(id => `מיקום גוף ${id === 'male' ? 'מאמן' : 'מאמנת'}`),
  ];
  const saveAll = async (): Promise<{ label: string; ok: boolean; error?: string }[]> => {
    const results: { label: string; ok: boolean; error?: string }[] = [];
    const part = async (label: string, fn: () => Promise<void>) => {
      try { await fn(); results.push({ label, ok: true }); }
      catch (e: any) { results.push({ label, ok: false, error: e.message || 'שגיאה' }); }
    };
    const raw = async (path: string, body: any) => {
      const r = await api(path, { body });
      setAdmin((a: any) => ({ ...a, ...r }));
    };
    setBusy(true);
    try {
      if (newCollection.trim()) await part(`קולקציה חדשה "${newCollection.trim()}"`, async () => {
        await raw('/api/admin/cosmetics/collection', { name: newCollection.trim() });
        setNewCollection('');
      });
      if (dirtyOf('collectionEdit', collectionEdit)) {
        const c = (admin?.collections || []).find((x: any) => x.name === collectionEdit.from);
        await part(`קולקציה "${collectionEdit.from}"`, async () => {
          await raw('/api/admin/cosmetics/collection', { name: collectionEdit.name,
            desc: collectionEdit.desc, renameFrom: collectionEdit.from, order: c?.order });
          setCollectionEdit(null);
        });
      }
      if (dirtyOf('form', form)) await part(`פריט "${form.he || form.id || 'חדש'}"`, async () => {
        if (idClash) throw new Error(`המזהה "${idClash.id}" תפוס על ידי "${idClash.he}" — לא הוחלף`);
        await raw('/api/admin/cosmetics/item', form); setForm(null);
      });
      let quickPending = dirtyOf('quickItem', quickItem);
      if (quickPending) await part(`פריט מהיר "${quickItem.he || quickItem.id}"`, async () => {
        await raw('/api/admin/cosmetics/item', quickItem); setQuickItem(null); quickPending = false;
      });
      if (dirtyOf('magSet', magSet)) await part(`סט "${magSet.he || magSet.id || 'חדש'}"`, async () => {
        await raw('/api/admin/cosmetics/set', magSet); setMagSet(null);
        if (!quickPending) setQuickItem(null);
      });
      if (magSettings && stableJson(magSettings) !== stableJson(admin?.magazine))
        await part('הגדרות מגזין', async () => {
          await raw('/api/admin/cosmetics/magazine-settings', magSettings);
          setMagSettings(null);
        });
      for (const id of dirtyOffsets)
        await part(`מיקום גוף ${id === 'male' ? 'מאמן' : 'מאמנת'}`, async () => {
          await raw('/api/admin/cosmetics/base-offset',
            { base: id, x: offsets[id]?.x || 0, y: offsets[id]?.y || 0 });
          setOffsets((o: any) => { const n = { ...o }; delete n[id]; return n; });
        });
    } finally { setBusy(false); }
    if (results.some(r => r.ok)) onSaved();
    return results;
  };
  const saveAllRef = useRef(saveAll); saveAllRef.current = saveAll;
  useEffect(() => {
    registerSaveAll?.(() => saveAllRef.current(), dirtyLabels);
  });
  return (
    <div className="wardrobe-editor-embed">
      {!admin ? <p>טוען…</p> : form ? (
        <div className="wardrobe-editor-form">
          <div className="wardrobe-editor-actions">
            <button disabled={busy} onClick={saveItem}>שמירה</button>
            <button className="ghost" onClick={() => setForm(null)}>חזרה לרשימה</button>
          </div>
          <div className="wardrobe-editor-preview">
            <div className="wardrobe-joystick" title="גרור את הפריט על הדמות"
              onPointerDown={e => {
                const box = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
                const move = (ev: PointerEvent) => {
                  const x = ((ev.clientX - box.left) / box.width) * 100 - (Number(form.w) || 50) / 2;
                  const y = ((ev.clientY - box.top) / box.height) * 100 - 5;
                  setForm((f: any) => ({ ...f, fit: '', x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }));
                };
                move(e.nativeEvent);
                const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
                window.addEventListener('pointermove', move);
                window.addEventListener('pointerup', up);
              }}>
              <img className="wardrobe-joystick-base" src={cosmeticBaseSrc('male', admin.bases)} alt="" draggable={false}
                style={form.replaceHead ? { clipPath: 'inset(18.5% 0 0 0)' } : undefined} />
              {(form.art || cosmeticLayerSrc(form.id)) && (
                <img className="wardrobe-joystick-item" src={form.art || cosmeticLayerSrc(form.id)} alt="" draggable={false}
                  style={{ left: `${form.x}%`, top: `${form.y}%`, width: `${form.w}%`,
                    ...(form.fit === 'zone' && form.h ? { height: `${form.h}%`, objectFit: 'fill' as const } : {}) }} />
              )}
            </div>
            <small>🕹️ גרור על הדמות למיקום מדויק</small>
            <label>גודל הפריט {form.w}%
              <input type="range" min="5" max="120" step="0.5" value={form.w}
                onChange={e => setForm((f: any) => ({ ...f, fit: '', w: Number(e.target.value) }))} />
            </label>
            <label className="wardrobe-upload">העלאת תמונת פריט
              <input type="file" accept="image/*" hidden
                onChange={e => upload(e.target.files?.[0], uri => set('art', uri))} />
            </label>
            {form.art && <button className="ghost" onClick={() => set('art', '')}>הסר תמונה מותאמת</button>}
            <label className="wardrobe-upload">העלאת תמונת תצוגה (לקולקציה)
              <input type="file" accept="image/*" hidden
                onChange={e => upload(e.target.files?.[0], uri => set('thumb', uri))} />
            </label>
            {form.thumb && <img src={form.thumb} alt="" style={{ maxWidth: 120 }} />}
            {form.thumb && <button className="ghost" onClick={() => set('thumb', '')}>הסר תמונת תצוגה</button>}
          </div>
          <div className="wardrobe-editor-fields">
            <h5 className="editor-section-title">פרטי הפריט</h5>
            <label>מזהה (אנגלית, מקפים)<input value={form.id} disabled={!!form.isExisting}
              onChange={e => set('id', e.target.value)} dir="ltr" />
              {idClash && <small className="wardrobe-id-clash">
                המזהה כבר תפוס על ידי "{idClash.he}" — שמירה תחליף אותו. לפריט חדש בחר מזהה אחר.
              </small>}
            </label>
            <label>שם בעברית<input value={form.he} onChange={e => set('he', e.target.value)} /></label>
            <label>שם באנגלית<input value={form.en} onChange={e => set('en', e.target.value)} dir="ltr" /></label>
            <label>תיאור<input value={form.desc} onChange={e => set('desc', e.target.value)} /></label>
            <label>זמינות להשגה<EditorSelect value={form.availability || 'available'}
              onChange={(v: string) => set('availability', v)} options={AVAILABILITY_OPTS} /></label>
            <label>איך משיגים את הפריט<input value={form.obtainText || ''}
              placeholder="למשל: השלם 10,000 קרבות שדה / חנות אירוע החורף / חנות הפרימיום"
              onChange={e => set('obtainText', e.target.value)} /></label>
            <ObtainFields value={form} onChange={(v: any) => { set('obtainType', v.obtainType); set('criterionStat', v.criterionStat); set('criterionTarget', v.criterionTarget); set('obtainRoute', v.obtainRoute); set('obtainEventId', v.obtainEventId); set('obtainStartsAt', v.obtainStartsAt); set('obtainEndsAt', v.obtainEndsAt); }} />
            <h5 className="editor-section-title">סיווג, מחיר ובונוס</h5>
            <label>משבצת<EditorSelect value={form.slot} onChange={(v: string) => set('slot', v)}
              options={Object.entries(SLOT_HE).map(([k, v]: any) => ({ value: k, label: v }))} /></label>
            <label>נדירות<EditorSelect value={form.rarity} onChange={(v: string) => set('rarity', v)}
              options={Object.entries(RARITY_HE).map(([k, v]: any) => ({ value: k, label: v }))} /></label>
            <label>מתאים ל<EditorSelect value={form.gender || 'both'} onChange={(v: string) => set('gender', v)}
              options={[{ value: 'both', label: 'מאמן ומאמנת' }, { value: 'male', label: 'מאמן בלבד' }, { value: 'female', label: 'מאמנת בלבד' }]} /></label>
            {num('silver', 'מחיר Silver', '1')}
            {num('gold', 'מחיר זהב', '1')}
            <label>סוג בונוס<EditorSelect value={form.bonusKind} onChange={(v: string) => set('bonusKind', v)}
              options={Object.entries(BONUS_HE).map(([k, v]: any) => ({ value: k, label: v }))} /></label>
            {num('bonusPct', 'אחוז בונוס (0–50)')}
            <h5 className="editor-section-title">מיקום על הדמות</h5>
            <label className="wardrobe-check">
              <input type="checkbox" checked={form.fit === 'zone'}
                onChange={e => set('fit', e.target.checked ? 'zone' : '')} />
              התאם לאזור המשבצת (התמונה תשב בדיוק באזור הקבוע של המשבצת)
            </label>
            {form.fit !== 'zone' && <>{num('x', 'מיקום X %')}{num('y', 'מיקום Y %')}{num('w', 'רוחב %')}</>}
            {num('z', 'שכבה Z', '1')}
            <label className="wardrobe-check">
              <input type="checkbox" checked={!!form.replaceHead} onChange={e => set('replaceHead', e.target.checked)} />
              מחליף ראש (מסתיר את ראש הדמות כשהפריט לבוש, חוזר כשמסירים)
            </label>
            <label className="wardrobe-check">
              <input type="checkbox" checked={!!form.disabled} onChange={e => set('disabled', e.target.checked)} />
              מושבת (לא למכירה/לבישה, בעלים שומרים)
            </label>
          </div>
        </div>
      ) : (
        <div className="wardrobe-editor">
          <nav className="editor-tabs" aria-label="מדורי עריכת הארון">
            {[['items', 'פריטים'], ['sets', 'סטים במגזין'], ['collections', 'קולקציות'],
              ['bases', 'גופי מאמן'], ['settings', 'הגדרות מגזין']].map(([id, label]) => (
              <button key={id} type="button" className={tab === id ? 'active' : ''}
                onClick={() => setTab(id)}>{label}</button>
            ))}
          </nav>
          {tab === 'items' && <>
          <div className="editor-toolbar">
            <input className="editor-search" value={itemQ} placeholder="חיפוש פריט לפי שם או מזהה…"
              onChange={e => setItemQ(e.target.value)} />
            <button onClick={() => setForm(blankItem())}>+ פריט חדש</button>
          </div>
          {(() => {
            const q = itemQ.trim().toLowerCase();
            const genderOf = (c: any) => c.gender === 'male' || c.gender === 'female' ? c.gender : 'both';
            const matchQ = (c: any) => !q || c.he.includes(itemQ.trim()) || c.id.includes(q);
            const slotOpts = [['all', 'הכל'], ['hat', 'כובע'], ['top', 'עליון / חולצה'],
              ['bottom', 'תחתון / מכנס'], ['shoes', 'נעליים'], ['accessory', 'אביזר']];
            const genderOpts = [['all', 'הכל'], ['male', 'מאמן'], ['female', 'מאמנת'], ['both', 'שני המינים']];
            const filtered = admin.catalog.filter((c: any) => matchQ(c)
              && (itemSlot === 'all' || c.slot === itemSlot)
              && (itemGender === 'all' || genderOf(c) === itemGender));
            const hasFilters = itemSlot !== 'all' || itemGender !== 'all' || !!q;
            return <>
          <div className="editor-filters" aria-label="מסנני פריטים">
            <div className="editor-filter-row">
              <span className="editor-filter-label">משבצת</span>
              {slotOpts.map(([id, label]) => (
                <button key={id} type="button" className={`editor-chip${itemSlot === id ? ' active' : ''}`}
                  onClick={() => setItemSlot(id)}>
                  {label}<small>{admin.catalog.filter((c: any) => matchQ(c)
                    && (itemGender === 'all' || genderOf(c) === itemGender)
                    && (id === 'all' || c.slot === id)).length}</small>
                </button>
              ))}
            </div>
            <div className="editor-filter-row">
              <span className="editor-filter-label">מתאים ל</span>
              {genderOpts.map(([id, label]) => (
                <button key={id} type="button" className={`editor-chip${itemGender === id ? ' active' : ''}`}
                  onClick={() => setItemGender(id)}>
                  {label}<small>{admin.catalog.filter((c: any) => matchQ(c)
                    && (itemSlot === 'all' || c.slot === itemSlot)
                    && (id === 'all' || genderOf(c) === id)).length}</small>
                </button>
              ))}
              {hasFilters && <button type="button" className="editor-chip clear"
                onClick={() => { setItemSlot('all'); setItemGender('all'); setItemQ(''); }}>נקה מסננים ✕</button>}
            </div>
            <p className="editor-filter-count">מציג {filtered.length} מתוך {admin.catalog.length} פריטים</p>
          </div>
          <div className="wardrobe-editor-list">
            {filtered.length === 0 && <p className="editor-filter-empty">לא נמצאו פריטים במסננים האלה.</p>}
            {filtered.map((c: any) => (
              <div key={c.id} className="wardrobe-editor-row">
                <img src={cosmeticThumbSrc(c.id, c)} alt="" />
                <div>
                  <b>{c.he}</b>{c.disabled && <em> מושבת</em>}{c.gender === 'male' && <em> מאמן</em>}{c.gender === 'female' && <em> מאמנת</em>}{c.hasOverride && <em> נערך</em>}
                  <small>{SLOT_HE[c.slot]} · {RARITY_HE[c.rarity]} · +{c.bonusPct}% {BONUS_HE[c.bonusKind]} ·
                    {' '}{c.gold ? `${c.gold} זהב` : `${fmt(c.silver)} Silver`} · בבעלות {admin.owners?.[c.id] || 0}</small>
                </div>
                <button disabled={busy} onClick={() => setForm({ ...blankItem(), ...c,
                  // blankItem defaults fit:'zone' for NEW items; an existing
                  // manually-calibrated item has no fit field, so without this
                  // it inherited zone-fit and saving (even a rename) reset
                  // its x/y/w to the slot zone. Preserve every field as-is.
                  fit: c.fit || '', art: c.art || '', thumb: c.thumb || '',
                  gender: c.gender || 'both', replaceHead: !!c.replaceHead,
                  disabled: !!c.disabled, isExisting: true })}>עריכה</button>
                {c.hasOverride && c.isStatic && (
                  <button className="ghost" disabled={busy}
                    onClick={() => call('/api/admin/cosmetics/item/reset', { itemId: c.id }, 'אופס לברירת מחדל')}>איפוס</button>
                )}
                <button className="ghost" disabled={busy} onClick={async () => {
                  if (await confirmDialog(`למחוק את ${c.he} לצמיתות? יוסר גם מהבעלות של שחקנים.`))
                    call('/api/admin/cosmetics/item/delete', { itemId: c.id }, 'הפריט נמחק');
                }}>מחיקה</button>
              </div>
            ))}
          </div>
            </>;
          })()}
          </>}
          {(tab === 'sets' || tab === 'collections' || tab === 'settings') &&
            <h4>מגזין הסטים — שליטה מלאה בעמוד</h4>}
          {magSet && tab === 'sets' ? (
            <div className="wardrobe-editor-form magazine-editor-form">
              <div className="wardrobe-editor-actions">
                <button disabled={busy} onClick={async () => {
                  await call('/api/admin/cosmetics/set', magSet, 'הסט נשמר'); setMagSet(null); setQuickItem(null);
                }}>שמירת סט</button>
                <button className="ghost" onClick={() => { setMagSet(null); setQuickItem(null); }}>חזרה לרשימה</button>
                {magSet.isExisting && (
                  <button className="ghost" disabled={busy} onClick={async () => {
                    await call('/api/admin/cosmetics/set/publish',
                      { setId: magSet.id, published: !!magSet.disabled },
                      magSet.disabled ? 'הסט פורסם במגזין' : 'הסט הוסתר מהמגזין');
                    setMagSet((f: any) => ({ ...f, disabled: !f.disabled }));
                  }}>{magSet.disabled ? 'פרסם במגזין' : 'הסתר מהמגזין'}</button>
                )}
              </div>
              <div className="wardrobe-editor-fields">
                <h5 className="editor-section-title">פרטי הסט</h5>
                <label>מזהה סט (אנגלית, מקפים)<input value={magSet.id} disabled={!!magSet.isExisting}
                  onChange={e => setSet('id', e.target.value)} dir="ltr" /></label>
                <label>שם הסט בעברית<input value={magSet.he} onChange={e => setSet('he', e.target.value)} /></label>
                <label>שם באנגלית<input value={magSet.en} onChange={e => setSet('en', e.target.value)} dir="ltr" /></label>
                <h5 className="editor-section-title">קולקציה ותוכן העמוד</h5>
                <label>קולקציה
                  <EditorSelect value={magSet.collection} onChange={(v: string) => setSet('collection', v)}
                    options={[...new Set([...(admin.collections || []).map((c: any) => c.name), magSet.collection].filter(Boolean))]
                      .map((name: string) => ({ value: name, label: name }))} /></label>
                <label>או קולקציה חדשה לסט הזה<input placeholder="שם קולקציה חדשה"
                  onChange={e => { if (e.target.value.trim()) setSet('collection', e.target.value.trim()); }} /></label>
                <label>תיאור העמוד<input value={magSet.desc} onChange={e => setSet('desc', e.target.value)} /></label>
                <label>איך משיגים (משימות/פאס/דאנג׳ן/זירה/קרבות שדה)
                  <input value={magSet.source} onChange={e => setSet('source', e.target.value)} /></label>
                <h5 className="editor-section-title">נדירות, סדר ובונוס</h5>
                <label>נדירות<EditorSelect value={magSet.rarity} onChange={(v: string) => setSet('rarity', v)}
                  options={Object.entries(RARITY_HE).map(([k, v]: any) => ({ value: k, label: v }))} /></label>
                <label>סדר עמוד במגזין<input type="number" step="1" value={magSet.order}
                  onChange={e => setSet('order', e.target.value === '' ? '' : Number(e.target.value))} /></label>
                <label>בונוס השלמת סט<EditorSelect value={magSet.bonusKind} onChange={(v: string) => setSet('bonusKind', v)}
                  options={Object.entries(BONUS_HE).map(([k, v]: any) => ({ value: k, label: v }))} /></label>
                <label>אחוז בונוס סט (0–50)<input type="number" step="any" value={magSet.bonusPct}
                  onChange={e => setSet('bonusPct', e.target.value === '' ? '' : Number(e.target.value))} /></label>
                <label className="wardrobe-check">
                  <input type="checkbox" checked={!!magSet.disabled}
                    onChange={e => setSet('disabled', e.target.checked)} />
                  מוסתר מהמגזין (טיוטה, לא מפורסם)
                </label>
              </div>
              <h5 className="editor-section-title standalone">סדר הפריטים בעמוד</h5>
              <div className="magazine-slot-order">
                {slotOrderOf(magSet).map((slot: string, i: number, arr: string[]) => (
                  <span key={slot}>{i + 1}. {SLOT_HE[slot]}
                    <button className="ghost" disabled={i === 0}
                      onClick={() => setSet('slotOrder', moveInList(arr, i, -1))}>↑</button>
                    <button className="ghost" disabled={i === arr.length - 1}
                      onClick={() => setSet('slotOrder', moveInList(arr, i, 1))}>↓</button>
                  </span>))}
              </div>
              <h5 className="editor-section-title standalone">חלקי הסט — פריט לכל משבצת</h5>
              <div className="magazine-editor-pieces">
                {slotOrderOf(magSet).map((slot: string) => (
                  <fieldset key={slot}>
                    <legend>{SLOT_HE[slot]}</legend>
                    {((!!magSet.pieces?.[slot]?.male) !== (!!magSet.pieces?.[slot]?.female)) && (
                      <p className="magazine-editor-missing">
                        חסרה {magSet.pieces?.[slot]?.female ? 'גרסת מאמן' : 'גרסת מאמנת'} —
                        במגזין תופיע משבצת נעולה "בקרוב", בלי פריט מהמגדר השני.
                      </p>
                    )}
                    {(['male', 'female'] as const).map(g => (
                      <label key={g}>{g === 'male' ? 'גרסת מאמן' : 'גרסת מאמנת'}
                        {magSet.pieces?.[slot]?.[g === 'male' ? 'female' : 'male']
                          && !magSet.pieces?.[slot]?.[g] ? ' — חסרה!' : ''}
                        <EditorSelect value={magSet.pieces?.[slot]?.[g] || ''}
                          onChange={(v: string) => setPiece(slot, g, v)}
                          options={[{ value: '', label: '— בלי פריט —' },
                            ...(admin.catalog || [])
                              .filter((c: any) => c.slot === slot && (!c.gender || c.gender === 'both' || c.gender === g))
                              .map((c: any) => ({ value: c.id, label: `${c.he} (${c.id})`,
                                img: cosmeticThumbSrc(c.id, c) }))]} /></label>
                    ))}
                    <label>מקור לפריט (אופציונלי, דורס את מקור הסט)
                      <input value={magSet.pieces?.[slot]?.source || ''}
                        onChange={e => setPiece(slot, 'source', e.target.value)} /></label>
                    <label>זמינות להשגה במשבצת זו<EditorSelect
                      value={magSet.pieces?.[slot]?.availability || ''}
                      onChange={(v: string) => setPiece(slot, 'availability', v)}
                      options={[{ value: '', label: 'לפי הפריט' }, ...AVAILABILITY_OPTS]} /></label>
                    <label>איך משיגים (דורס את הפריט)
                      <input value={magSet.pieces?.[slot]?.obtainText || ''}
                        placeholder="למשל: השלם 10,000 קרבות שדה"
                        onChange={e => setPiece(slot, 'obtainText', e.target.value)} /></label>
                    <ObtainFields allowInherit value={magSet.pieces?.[slot] || {}}
                      onChange={(v: any) => { setPiece(slot, 'obtainType', v.obtainType); setPiece(slot, 'criterionStat', v.criterionStat); setPiece(slot, 'criterionTarget', v.criterionTarget); setPiece(slot, 'obtainRoute', v.obtainRoute); setPiece(slot, 'obtainEventId', v.obtainEventId); setPiece(slot, 'obtainStartsAt', v.obtainStartsAt); setPiece(slot, 'obtainEndsAt', v.obtainEndsAt); }} />
                    <label>מחיר Silver במשבצת (ריק = לפי הפריט)<input type="number" step="1"
                      value={magSet.pieces?.[slot]?.silver ?? ''}
                      onChange={e => setPiece(slot, 'silver', e.target.value === '' ? '' : Number(e.target.value))} /></label>
                    <label>מחיר זהב במשבצת (ריק = לפי הפריט)<input type="number" step="1"
                      value={magSet.pieces?.[slot]?.gold ?? ''}
                      onChange={e => setPiece(slot, 'gold', e.target.value === '' ? '' : Number(e.target.value))} /></label>
                    <label>תיאור לפאנל המידע (דורס את הפריט)
                      <input value={magSet.pieces?.[slot]?.desc || ''}
                        onChange={e => setPiece(slot, 'desc', e.target.value)} /></label>
                    {[...new Set([magSet.pieces?.[slot]?.male, magSet.pieces?.[slot]?.female].filter(Boolean))]
                      .map((itemId: string) => {
                        const item = (admin.catalog || []).find((c: any) => c.id === itemId);
                        if (!item) return null;
                        const open = quickItem?.id === itemId;
                        return (
                          <div key={itemId}>
                            <button className="ghost" onClick={() => setQuickItem(open ? null : {
                              ...item, gender: item.gender || 'both' })}>
                              {open ? 'סגור עריכת פריט' : `עריכה מהירה: ${item.he} (+${item.bonusPct}% ${BONUS_HE[item.bonusKind]})`}
                            </button>
                            {open && (
                              <div className="magazine-quick-item">
                                <b>עריכת פריט — {item.he}</b>
                                <label>שם בעברית<input value={quickItem.he}
                                  onChange={e => setQuickItem((f: any) => ({ ...f, he: e.target.value }))} /></label>
                                <label>תיאור<input value={quickItem.desc || ''}
                                  onChange={e => setQuickItem((f: any) => ({ ...f, desc: e.target.value }))} /></label>
                                <label>זמינות להשגה<EditorSelect value={quickItem.availability || 'available'}
                                  onChange={(v: string) => setQuickItem((f: any) => ({ ...f, availability: v }))}
                                  options={AVAILABILITY_OPTS} /></label>
                                <label>איך משיגים את הפריט<input value={quickItem.obtainText || ''}
                                  placeholder="משימה / חנות אירוע / חנות פרימיום"
                                  onChange={e => setQuickItem((f: any) => ({ ...f, obtainText: e.target.value }))} /></label>
                                <ObtainFields value={quickItem} onChange={(v: any) => setQuickItem((f: any) => ({ ...f, obtainType: v.obtainType, criterionStat: v.criterionStat, criterionTarget: v.criterionTarget, obtainRoute: v.obtainRoute, obtainEventId: v.obtainEventId, obtainStartsAt: v.obtainStartsAt, obtainEndsAt: v.obtainEndsAt }))} />
                                <label>מתאים ל<EditorSelect value={quickItem.gender}
                                  onChange={(v: string) => setQuickItem((f: any) => ({ ...f, gender: v }))}
                                  options={[{ value: 'both', label: 'מאמן ומאמנת' }, { value: 'male', label: 'מאמן בלבד' }, { value: 'female', label: 'מאמנת בלבד' }]} /></label>
                                <label>נדירות<EditorSelect value={quickItem.rarity}
                                  onChange={(v: string) => setQuickItem((f: any) => ({ ...f, rarity: v }))}
                                  options={Object.entries(RARITY_HE).map(([k, v]: any) => ({ value: k, label: v }))} /></label>
                                <label>סוג בונוס פריט<EditorSelect value={quickItem.bonusKind}
                                  onChange={(v: string) => setQuickItem((f: any) => ({ ...f, bonusKind: v }))}
                                  options={Object.entries(BONUS_HE).map(([k, v]: any) => ({ value: k, label: v }))} /></label>
                                <label>אחוז בונוס פריט (0–50)<input type="number" step="any"
                                  value={quickItem.bonusPct}
                                  onChange={e => setQuickItem((f: any) => ({ ...f,
                                    bonusPct: e.target.value === '' ? '' : Number(e.target.value) }))} /></label>
                                <label>מחיר Silver<input type="number" step="1" value={quickItem.silver}
                                  onChange={e => setQuickItem((f: any) => ({ ...f,
                                    silver: e.target.value === '' ? '' : Number(e.target.value) }))} /></label>
                                <label>מחיר זהב<input type="number" step="1" value={quickItem.gold}
                                  onChange={e => setQuickItem((f: any) => ({ ...f,
                                    gold: e.target.value === '' ? '' : Number(e.target.value) }))} /></label>
                                <label className="wardrobe-check">
                                  <input type="checkbox" checked={!!quickItem.disabled}
                                    onChange={e => setQuickItem((f: any) => ({ ...f, disabled: e.target.checked }))} />
                                  מושבת (לא למכירה/לבישה)
                                </label>
                                <div className="wardrobe-editor-actions">
                                  <button disabled={busy} onClick={async () => {
                                    await call('/api/admin/cosmetics/item', quickItem, 'הפריט נשמר');
                                    setQuickItem(null);
                                  }}>שמור פריט</button>
                                  <button className="ghost" onClick={() => {
                                    setMagSet(null); setQuickItem(null);
                                    setForm({ ...blankItem(), ...item, fit: item.fit || '',
                                      art: item.art || '', thumb: item.thumb || '',
                                      gender: item.gender || 'both',
                                      replaceHead: !!item.replaceHead,
                                      disabled: !!item.disabled, isExisting: true });
                                  }}>עריכה מלאה (תמונה ומיקום)</button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </fieldset>
                ))}
              </div>
            </div>
          ) : (
            <div className="magazine-admin">
              {tab === 'sets' && <section className="editor-card">
                <h5>גיליונות — סדר העמודים במגזין (גרירה או חצים)</h5>
                <div className="wardrobe-editor-actions">
                  <button onClick={() => setMagSet({ ...blankSet(),
                    order: Math.max(0, ...(admin.sets || []).map((x: any) => x.order)) + 1,
                    collection: (admin.collections || [])[0]?.name || '' })}>+ סט חדש במגזין</button>
                </div>
                <div className="wardrobe-editor-list">
                  {(admin.sets || []).map((s: any, i: number, arr: any[]) => (
                    <div key={s.id} draggable
                      className={`wardrobe-editor-row magazine-admin-row ${dragSet === s.id ? 'dragging' : ''}`}
                      onDragStart={() => setDragSet(s.id)}
                      onDragEnd={() => setDragSet('')}
                      onDragOver={e => e.preventDefault()}
                      onDrop={() => {
                        if (!dragSet || dragSet === s.id) return;
                        const ids = arr.map((x: any) => x.id).filter((id: string) => id !== dragSet);
                        ids.splice(i, 0, dragSet); setDragSet(''); reorderSets(ids);
                      }}>
                      <div>
                        <b>עמוד {i + 1} · {s.he}</b>
                        {s.disabled ? <em> מוסתר (טיוטה)</em> : <em> מפורסם</em>}
                        {s.hasOverride && <em> נערך</em>}
                        <small>{s.collection} · {RARITY_HE[s.rarity]} · בונוס סט +{s.bonusPct}% {BONUS_HE[s.bonusKind]} ·
                          {' '}{Object.keys(s.pieces || {}).length}/5 משבצות · {s.source}
                          {(() => { const miss = Object.values(s.pieces || {})
                            .filter((p: any) => (!!p.male) !== (!!p.female)).length;
                            return miss ? ` · חסרות ${miss} גרסאות מגדר` : ''; })()}</small>
                      </div>
                      <div className="magazine-admin-tools">
                        <button className="ghost" disabled={busy || i === 0}
                          onClick={() => reorderSets(moveInList(arr.map((x: any) => x.id), i, -1))}>↑</button>
                        <button className="ghost" disabled={busy || i === arr.length - 1}
                          onClick={() => reorderSets(moveInList(arr.map((x: any) => x.id), i, 1))}>↓</button>
                        <button disabled={busy} onClick={() => setMagSet({ ...blankSet(), ...s,
                          slotOrder: slotOrderOf(s),
                          pieces: JSON.parse(JSON.stringify(s.pieces || {})), isExisting: true })}>עריכה</button>
                        <button className="ghost" disabled={busy}
                          onClick={() => call('/api/admin/cosmetics/set/publish',
                            { setId: s.id, published: !!s.disabled },
                            s.disabled ? 'הסט פורסם במגזין' : 'הסט הוסתר מהמגזין')}>
                          {s.disabled ? 'פרסם' : 'הסתר'}</button>
                        <button className="ghost" disabled={busy}
                          onClick={() => call('/api/admin/cosmetics/set/duplicate', { setId: s.id },
                            'הסט שוכפל כטיוטה מוסתרת')}>שכפל</button>
                        {s.hasOverride && s.isStatic && (
                          <button className="ghost" disabled={busy}
                            onClick={() => call('/api/admin/cosmetics/set/reset', { setId: s.id }, 'הסט אופס לברירת מחדל')}>איפוס</button>
                        )}
                        <button className="ghost" disabled={busy} onClick={async () => {
                          if (await confirmDialog(`למחוק את הסט ${s.he} מהמגזין? הפריטים עצמם נשארים בארון.`))
                            call('/api/admin/cosmetics/set/delete', { setId: s.id }, 'הסט נמחק');
                        }}>מחיקה</button>
                      </div>
                    </div>
                  ))}
                  {!(admin.sets || []).length && <p>אין סטים במגזין עדיין.</p>}
                </div>
              </section>}
              {tab === 'collections' && <section className="editor-card">
                <h5>קולקציות — יצירה, שם, סדר ושיוך סטים</h5>
                <div className="wardrobe-editor-actions">
                  <input placeholder="שם קולקציה חדשה" value={newCollection}
                    onChange={e => setNewCollection(e.target.value)} />
                  <button disabled={busy || !newCollection.trim()} onClick={async () => {
                    await call('/api/admin/cosmetics/collection', { name: newCollection.trim() },
                      'הקולקציה נוצרה'); setNewCollection('');
                  }}>+ קולקציה</button>
                </div>
                <div className="wardrobe-editor-list">
                  {(admin.collections || []).map((c: any, i: number, arr: any[]) => (
                    <div key={c.name} className="wardrobe-editor-row magazine-admin-row">
                      <div>
                        <b>{i + 1}. {c.name}</b>
                        <small>{(c.setIds || []).length} סטים
                          {(admin.sets || []).filter((x: any) => x.collection === c.name)
                            .map((x: any) => ` · ${x.he}`).join('')}
                          {c.desc ? ` — ${c.desc}` : ''}</small>
                        {collectionEdit?.from === c.name && (
                          <div className="wardrobe-editor-fields">
                            <label>שם קולקציה<input value={collectionEdit.name}
                              onChange={e => setCollectionEdit((f: any) => ({ ...f, name: e.target.value }))} /></label>
                            <label>תיאור<input value={collectionEdit.desc}
                              onChange={e => setCollectionEdit((f: any) => ({ ...f, desc: e.target.value }))} /></label>
                            <div className="wardrobe-editor-actions">
                              <button disabled={busy} onClick={async () => {
                                await call('/api/admin/cosmetics/collection',
                                  { name: collectionEdit.name, desc: collectionEdit.desc,
                                    renameFrom: c.name, order: c.order },
                                  'הקולקציה נשמרה'); setCollectionEdit(null);
                              }}>שמור קולקציה</button>
                              <button className="ghost" onClick={() => setCollectionEdit(null)}>ביטול</button>
                            </div>
                          </div>
                        )}
                        {(admin.sets || []).length > 0 && (
                          <label>שייך סט לקולקציה
                            <EditorSelect value="" placeholder="— בחר סט —" onChange={async (v: string) => {
                              const set = (admin.sets || []).find((x: any) => x.id === v);
                              if (set) await call('/api/admin/cosmetics/set',
                                { ...set, collection: c.name }, `${set.he} שויך ל${c.name}`);
                            }}
                              options={(admin.sets || []).filter((x: any) => x.collection !== c.name)
                                .map((x: any) => ({ value: x.id, label: `${x.he} (${x.collection})` }))} /></label>
                        )}
                      </div>
                      <div className="magazine-admin-tools">
                        <button className="ghost" disabled={busy || i === 0}
                          onClick={() => reorderCollections(moveInList(arr.map((x: any) => x.name), i, -1))}>↑</button>
                        <button className="ghost" disabled={busy || i === arr.length - 1}
                          onClick={() => reorderCollections(moveInList(arr.map((x: any) => x.name), i, 1))}>↓</button>
                        <button disabled={busy} onClick={() => setCollectionEdit(
                          { from: c.name, name: c.name, desc: c.desc || '' })}>עריכה</button>
                        <button className="ghost" disabled={busy} onClick={async () => {
                          if (await confirmDialog(
                            `למחוק את הקולקציה ${c.name}? הסטים שלה יעברו לקולקציה כללית.`))
                            call('/api/admin/cosmetics/collection/delete', { name: c.name },
                              'הקולקציה נמחקה, הסטים עברו לקולקציה כללית');
                        }}>מחיקה</button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>}
              {tab === 'settings' && <section className="editor-card">
                <h5>הגדרות מגזין</h5>
                <div className="wardrobe-editor-fields">
                  <label>כותרת המגזין (מאסטהד)
                    <input value={(magSettings ?? admin.magazine)?.title || ''}
                      onChange={e => setMagSettings({ ...(magSettings ?? admin.magazine), title: e.target.value })} /></label>
                  <label>טקסט רמז מתחת למגזין (ריק = מוסתר)
                    <input value={(magSettings ?? admin.magazine)?.hint || ''}
                      onChange={e => setMagSettings({ ...(magSettings ?? admin.magazine), hint: e.target.value })} /></label>
                </div>
                <button disabled={busy || !magSettings} onClick={async () => {
                  await call('/api/admin/cosmetics/magazine-settings', magSettings, 'הגדרות המגזין נשמרו');
                  setMagSettings(null);
                }}>שמור הגדרות מגזין</button>
              </section>}
            </div>
          )}
          {tab === 'bases' && <>
          <h4>גופי מאמן ומאמנת</h4>
          <div className="wardrobe-editor-bases">
            {[['male', 'מאמן'], ['female', 'מאמנת']].map(([id, he]: any) => (
              <div key={id} className="wardrobe-editor-base">
                <img src={admin.bases?.[id] || cosmeticBaseSrc(id)} alt={he}
                  style={{ transform: `translate(${(offsets[id] ?? admin.baseOffsets?.[id])?.x || 0}%, ${(offsets[id] ?? admin.baseOffsets?.[id])?.y || 0}%)` }} />
                <b>{he}</b>
                <label>הזזה לצדדים {(offsets[id] ?? admin.baseOffsets?.[id])?.x || 0}%
                  <input type="range" min="-30" max="30" step="0.5"
                    value={(offsets[id] ?? admin.baseOffsets?.[id])?.x || 0}
                    onChange={e => setOffsets((o: any) => ({ ...o, [id]: { x: Number(e.target.value), y: (o[id] ?? admin.baseOffsets?.[id])?.y || 0 } }))} /></label>
                <label>הזזה למעלה/למטה {(offsets[id] ?? admin.baseOffsets?.[id])?.y || 0}%
                  <input type="range" min="-30" max="30" step="0.5"
                    value={(offsets[id] ?? admin.baseOffsets?.[id])?.y || 0}
                    onChange={e => setOffsets((o: any) => ({ ...o, [id]: { y: Number(e.target.value), x: (o[id] ?? admin.baseOffsets?.[id])?.x || 0 } }))} /></label>
                <button disabled={busy} onClick={() => call('/api/admin/cosmetics/base-offset',
                  { base: id, x: (offsets[id] ?? admin.baseOffsets?.[id])?.x || 0, y: (offsets[id] ?? admin.baseOffsets?.[id])?.y || 0 },
                  'מיקום הגוף נשמר')}>שמור מיקום גוף</button>
                <label className="wardrobe-upload">החלפת תמונה
                  <input type="file" accept="image/*" hidden
                    onChange={e => uploadBase(e.target.files?.[0], uri =>
                      call('/api/admin/cosmetics/base', { base: id, art: uri }, `גוף ה${he} עודכן`))} />
                </label>
                {admin.bases?.[id] && (
                  <button className="ghost" disabled={busy}
                    onClick={() => call('/api/admin/cosmetics/base', { base: id }, 'אופס לברירת מחדל')}>איפוס</button>
                )}
              </div>
            ))}
            <div className="wardrobe-editor-base">
              <img src={admin.bases?.['female-bald'] || cosmeticBaseSrc('female-bald')} alt="מאמנת עם כובע" />
              <b>מאמנת עם כובע</b>
              <small>הגוף שמוצג כשהמאמנת לובשת כובע, כדי שהשיער לא ייחתך מתחתיו.</small>
              <label className="wardrobe-upload">החלפת תמונה
                <input type="file" accept="image/*" hidden
                  onChange={e => uploadBase(e.target.files?.[0], uri =>
                    call('/api/admin/cosmetics/base', { base: 'female-bald', art: uri }, 'גוף המאמנת עם כובע עודכן'))} />
              </label>
              {admin.bases?.['female-bald'] && (
                <button className="ghost" disabled={busy}
                  onClick={() => call('/api/admin/cosmetics/base', { base: 'female-bald' }, 'אופס לברירת מחדל')}>איפוס</button>
              )}
            </div>
          </div>
          </>}
        </div>
      )}
    </div>
  );
}
