// Field trainer bots editor (admin only; server enforces). Categorized
// tabs: general / bots (one at a time, identity-team-loot sub-tabs) /
// Luck Boost — no infinite scroll. Used in page editor + admin panel.
import { useEffect, useMemo, useState } from 'react';
import { api, fmt, EditorSelect, TRAINERS } from './lib';

const TABS = [
  { id: 'general', he: 'הגדרות כלליות' },
  { id: 'bots', he: 'בוטים' },
  { id: 'luck', he: 'Luck Boost' },
] as const;
const BOT_TABS = [
  { id: 'identity', he: 'זהות ודמות' },
  { id: 'team', he: 'צוות' },
  { id: 'loot', he: 'שלל ופרסים' },
] as const;

export function FieldTrainersEditor({ say, onSaved, registerSaveAll }: any) {
  const [cfg, setCfg] = useState<any>(null);
  const [species, setSpecies] = useState<any[]>([]);
  const [banners, setBanners] = useState<any[]>([]);
  const [initial, setInitial] = useState('');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<string>('general');
  const [botTab, setBotTab] = useState<string>('identity');
  const [botIdx, setBotIdx] = useState(0);
  const [luck, setLuck] = useState<any>(null);
  const [luckInitial, setLuckInitial] = useState('');
  const [rates, setRates] = useState<any>(null);
  const [alertCfg, setAlertCfg] = useState<any>(null);
  useEffect(() => {
    api('/api/admin/field-trainers').then((r: any) => {
      setCfg(r.fieldTrainers); setSpecies(r.species || []); setBanners(r.banners || []);
      setInitial(JSON.stringify(r.fieldTrainers));
    }).catch((e: any) => say(e.message, 'error'));
    api('/api/admin/rates').then((r: any) => {
      setLuck(r.luck); setLuckInitial(JSON.stringify(r.luck));
      setRates(r.rates); setAlertCfg(r.legendaryAlert);
    }).catch(() => {});
  }, []);
  const dirty = cfg && JSON.stringify(cfg) !== initial;
  const luckDirty = luck && JSON.stringify(luck) !== luckInitial;
  const saveLuck = async () => {
    const r = await api('/api/admin/rates', { method: 'PUT',
      body: { rates, luck, legendaryAlert: alertCfg } });
    if (r.luck) { setLuck(r.luck); setLuckInitial(JSON.stringify(r.luck)); }
    if (r.rates) setRates(r.rates);
    return r;
  };
  const save = async () => {
    setBusy(true);
    try {
      const r = await api('/api/admin/field-trainers', { method: 'PUT', body: { fieldTrainers: cfg } });
      setCfg(r.fieldTrainers); setInitial(JSON.stringify(r.fieldTrainers));
      if (luckDirty) await saveLuck();
      say('מאמני השדה וה־Luck Boost נשמרו ונכנסו לתוקף מיד'); onSaved?.();
    } finally { setBusy(false); }
  };
  useEffect(() => {
    registerSaveAll?.(async () => {
      if (!dirty && !luckDirty) return [];
      try { await save(); return [{ label: 'מאמני שדה ו־Luck Boost', ok: true }]; }
      catch (e: any) { return [{ label: 'מאמני שדה ו־Luck Boost', ok: false, error: e.message }]; }
    }, (dirty || luckDirty) ? ['מאמני שדה ו־Luck Boost'] : []);
  }, [cfg, initial, luck, luckInitial]);
  const spName = (id: number) => species.find(s => s.id === id);
  const matches = useMemo(() => {
    const needle = q.trim().toLowerCase(); if (!needle) return [];
    return species.filter(s => s.name.toLowerCase().includes(needle) || String(s.id) === needle).slice(0, 18);
  }, [q, species]);
  if (!cfg) return <p className="muted">טוען מאמני שדה…</p>;
  const i = Math.min(botIdx, Math.max(0, cfg.bots.length - 1));
  const b = cfg.bots[i];
  const setBot = (patch: any) =>
    setCfg({ ...cfg, bots: cfg.bots.map((x: any, j: number) => j === i ? { ...x, ...patch } : x) });
  const num = (label: string, value: any, onChange: (v: number) => void, step = 1) => (
    <label className="page-edit-field"><span>{label}</span>
      <input type="number" dir="ltr" step={step} value={value ?? ''}
        onChange={e => onChange(Number(e.target.value))} /></label>
  );
  const tabBtn = (id: string, he: string, cur: string, set: (v: string) => void) => (
    <button key={id} type="button" role="tab" aria-selected={cur === id}
      className={`btn small ${cur === id ? 'primary' : 'ghost'}`}
      onClick={() => set(id)}>{he}</button>
  );
  return (
    <div className="field-trainers-editor">
      <div className="row wrap" role="tablist" aria-label="קטגוריות עורך מאמני שדה"
        style={{ gap: 8, marginBottom: 12 }}>
        {TABS.map(t => tabBtn(t.id, t.he + (t.id === 'bots' ? ` (${cfg.bots.length})` : ''), tab, setTab))}
      </div>

      {tab === 'general' && (<>
        <p className="muted" style={{ lineHeight: 1.6 }}>
          בוטים שקופצים מדי פעם בקרבות שדה. רמת הצוות שלהם = רמת הפוקימון
          הגבוהה ביותר של השחקן. שלל כסף/זהב לפי סיכוי, מוכפל בגודל הצוות.
          הפסד למאמן לוקח אחוז מהכסף. שחקן יכול לכבות מאמני שדה בהגדרות.
        </p>
        <div className="page-edit-fields">
          <label className="page-edit-bool">
            <input type="checkbox" checked={cfg.enabled !== false}
              onChange={e => setCfg({ ...cfg, enabled: e.target.checked })} />
            <span>מאמני שדה פעילים</span></label>
          {num('סיכוי מאמן בכל קרב שדה %', cfg.encounterChancePct, v => setCfg({ ...cfg, encounterChancePct: v }), 0.5)}
          {num('סיכוי ג׳וקר מתוך מפגשי מאמן %', cfg.jokerChancePct, v => setCfg({ ...cfg, jokerChancePct: v }), 0.5)}
          {num('הפסד למאמן — % כסף שנלקח', cfg.lossSilverPct, v => setCfg({ ...cfg, lossSilverPct: v }))}
        </div>
      </>)}

      {tab === 'bots' && (<>
        <div className="row wrap" style={{ gap: 8, marginBottom: 10 }}>
          {cfg.bots.map((x: any, j: number) => (
            <button key={j} type="button" aria-pressed={j === i}
              className={`btn small ${j === i ? 'primary' : 'ghost'}`}
              onClick={() => setBotIdx(j)}>
              {x.joker ? '🃏 ' : ''}{x.name} · צוות {x.teamSpeciesIds.length}
              {x.enabled === false ? ' · כבוי' : ''}</button>))}
          <button className="btn small" onClick={() => {
            setCfg({ ...cfg, bots: [...cfg.bots, {
              id: 'bot-' + Date.now().toString(36), name: 'מאמן חדש', title: 'מאמן שדה', intro: '',
              enabled: true, weight: 10, joker: false, teamSpeciesIds: [25],
              silverChancePct: 100, silverPerLevel: 6, goldChancePct: 10, goldMin: 1, goldMax: 2,
              ticketBannerId: '', ticketQty: 0, avatar: 'trainer-1' }] });
            setBotIdx(cfg.bots.length);
          }}>+ בוט חדש</button>
        </div>
        {b && (
        <section style={{ padding: 14, borderRadius: 10, background: 'rgba(127,160,220,.10)',
          border: b.joker ? '2px solid #ffb020' : '1px solid rgba(127,160,220,.35)' }}>
          <div className="row wrap" style={{ gap: 10, alignItems: 'center' }}>
            <b style={{ fontSize: 17 }}>{b.joker ? '🃏 ' : ''}{b.name}</b>
            <span className="muted">צוות {b.teamSpeciesIds.length} · משקל {b.weight}</span>
            <label className="page-edit-bool" style={{ marginInlineStart: 'auto' }}>
              <input type="checkbox" checked={b.enabled !== false}
                onChange={e => setBot({ enabled: e.target.checked })} /><span>פעיל</span></label>
            <label className="page-edit-bool">
              <input type="checkbox" checked={!!b.joker}
                onChange={e => setBot({ joker: e.target.checked })} /><span>ג׳וקר</span></label>
            <button className="btn small" onClick={() => {
              setCfg({ ...cfg, bots: [...cfg.bots, { ...b, id: b.id + '-copy', name: b.name + ' (עותק)' }] });
              setBotIdx(cfg.bots.length);
            }}>שכפל</button>
            <button className="btn small danger" onClick={() => {
              setCfg({ ...cfg, bots: cfg.bots.filter((_: any, j: number) => j !== i) });
              setBotIdx(0);
            }}>מחק</button>
          </div>
          <div className="row wrap" role="tablist" aria-label="קטגוריות בוט"
            style={{ gap: 8, margin: '12px 0' }}>
            {BOT_TABS.map(t => tabBtn(t.id, t.he, botTab, setBotTab))}
          </div>

          {botTab === 'identity' && (
          <div className="page-edit-fields">
            <label className="page-edit-field"><span>שם</span>
              <input value={b.name} onChange={e => setBot({ name: e.target.value })} /></label>
            <label className="page-edit-field"><span>תואר</span>
              <input value={b.title} onChange={e => setBot({ title: e.target.value })} /></label>
            <label className="page-edit-field"><span>מזהה</span>
              <input dir="ltr" value={b.id} onChange={e => setBot({ id: e.target.value })} /></label>
            {num('משקל הופעה', b.weight, v => setBot({ weight: v }))}
            <label className="page-edit-field"><span>דמות בקרב (מאחורי הפוקימון)</span>
              <span className="row wrap" style={{ gap: 6 }}>
                {[...TRAINERS.map((t: any) => ({ value: `trainer-${t.id}`, label: t.label, src: t.src })),
                  { value: 'joker', label: 'ג׳וקר', src: TRAINERS[3].src }].map((o: any) => (
                  <button key={o.value} type="button" title={o.label} aria-pressed={(b.avatar || 'trainer-1') === o.value}
                    onClick={() => setBot({ avatar: o.value })}
                    style={{ padding: 3, borderRadius: 8, cursor: 'pointer',
                      border: (b.avatar || 'trainer-1') === o.value ? '2px solid #ffb020' : '1px solid rgba(127,160,220,.4)',
                      background: o.value === 'joker' ? 'rgba(123,47,247,.25)' : 'rgba(127,160,220,.10)' }}>
                    <img src={o.src} alt={o.label} style={{ height: 52, display: 'block',
                      filter: o.value === 'joker' ? 'brightness(.82) hue-rotate(38deg) saturate(.75)' : undefined }} />
                    <small>{o.label}</small>
                  </button>))}
              </span></label>
            <label className="page-edit-field" style={{ gridColumn: '1 / -1' }}><span>משפט פתיחה</span>
              <input value={b.intro} onChange={e => setBot({ intro: e.target.value })} /></label>
          </div>)}

          {botTab === 'team' && (
          <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
            <b>צוות:</b>
            {b.teamSpeciesIds.map((sid: number, j: number) => {
              const sp = spName(sid);
              return (
                <span key={j} className="status-chip" title={sp?.name || String(sid)}>
                  {sp?.sprite && <img src={sp.sprite} alt="" width={28} height={28} />}
                  <span dir="ltr">{sp?.name || sid}</span>
                  <button className="btn small ghost" aria-label="הסר מהצוות"
                    onClick={() => setBot({ teamSpeciesIds: b.teamSpeciesIds.filter((_: any, k: number) => k !== j) })}>✕</button>
                </span>);
            })}
            {b.teamSpeciesIds.length < 6 && (
              <span style={{ position: 'relative' }}>
                <input value={q} placeholder="הוסף פוקימון לצוות…" style={{ width: 190 }}
                  onChange={e => setQ(e.target.value)} />
                {matches.length > 0 && (
                  <span className="editor-select-menu" style={{ position: 'absolute', zIndex: 5, insetInlineStart: 0, top: '100%' }}>
                    {matches.map((sp: any) => (
                      <button key={sp.id} className="editor-select-option" onClick={() => {
                        setBot({ teamSpeciesIds: [...b.teamSpeciesIds, sp.id] }); setQ('');
                      }}><img src={sp.sprite} alt="" width={26} height={26} />
                        <span dir="ltr">{sp.name}</span>{sp.legendary ? ' 👑' : ''}</button>
                    ))}
                  </span>)}
              </span>)}
          </div>)}

          {botTab === 'loot' && (<>
          <div className="page-edit-fields">
            {num('שלל כסף — סיכוי %', b.silverChancePct, v => setBot({ silverChancePct: v }), 0.5)}
            {num('שלל כסף — לכל רמה × גודל צוות', b.silverPerLevel, v => setBot({ silverPerLevel: v }), 0.5)}
            {num('שלל זהב — סיכוי %', b.goldChancePct, v => setBot({ goldChancePct: v }), 0.5)}
            {num('זהב מינימום (× גודל צוות)', b.goldMin, v => setBot({ goldMin: v }))}
            {num('זהב מקסימום (× גודל צוות)', b.goldMax, v => setBot({ goldMax: v }))}
            <label className="page-edit-field"><span>כרטיס זימון בפרס</span>
              <EditorSelect value={b.ticketBannerId || ''}
                onChange={(v: string) => setBot({ ticketBannerId: v })}
                options={[{ value: '', label: 'בלי כרטיס' },
                  ...banners.map((x: any) => ({ value: x.id, label: x.title }))]} /></label>
            {num('כמות כרטיסים', b.ticketQty, v => setBot({ ticketQty: v }))}
          </div>
          <p className="muted">דוגמה ברמה 50: כסף {fmt(Math.round(b.silverPerLevel * 50 * b.teamSpeciesIds.length))} בסיכוי {b.silverChancePct}% ·
            זהב {b.goldMin * b.teamSpeciesIds.length}–{b.goldMax * b.teamSpeciesIds.length} בסיכוי {b.goldChancePct}%</p>
          </>)}
        </section>)}
      </>)}

      {tab === 'luck' && (luck ? (<>
        <p className="muted" style={{ lineHeight: 1.6 }}>
          Luck Boost: מאות המפגשים הראשונים בכל יום מקבלים מכפיל לסיכויי
          נדיר ומעלה בקרבות שדה. המונה מתאפס עם האיפוס היומי הגלובלי
          בשעה <b dir="ltr">{luck.resetTime || '00:00'}</b> שעון ישראל.
        </p>
        <div className="page-edit-fields">
          <label className="page-edit-bool">
            <input type="checkbox" checked={!!luck.enabled}
              onChange={e => setLuck({ ...luck, enabled: e.target.checked })} />
            <span>Luck Boost פעיל</span></label>
        </div>
        {luck.tiers.map((t: any, ti: number) => (
          <div key={ti} className="page-edit-fields" style={{ marginTop: 8 }}>
            {num(`מדרגה ${ti + 1} — עד מפגשים היום`, t.upTo, v => {
              const tiers = [...luck.tiers]; tiers[ti] = { ...tiers[ti], upTo: v };
              setLuck({ ...luck, tiers }); })}
            {num(`מדרגה ${ti + 1} — מכפיל נדירות ×`, t.mult, v => {
              const tiers = [...luck.tiers]; tiers[ti] = { ...tiers[ti], mult: v };
              setLuck({ ...luck, tiers }); }, 0.05)}
            <button className="btn small danger" disabled={luck.tiers.length <= 1}
              onClick={() => setLuck({ ...luck,
                tiers: luck.tiers.filter((_: any, k: number) => k !== ti) })}>מחק מדרגה</button>
          </div>))}
        {luck.tiers.length < 6 && (
          <button className="btn small" style={{ marginTop: 10 }} onClick={() =>
            setLuck({ ...luck, tiers: [...luck.tiers,
              { upTo: (luck.tiers[luck.tiers.length - 1]?.upTo || 0) + 300, mult: 1.25 }] })}>
            + מדרגה</button>)}
      </>) : <p className="muted">טוען Luck Boost…</p>)}

      <div className="row wrap" style={{ gap: 10, marginTop: 14 }}>
        <button className="btn primary" disabled={busy || (!dirty && !luckDirty)}
          onClick={() => save().catch((e: any) => say(e.message, 'error'))}>
          שמור{(dirty || luckDirty) ? ' ●' : ''}</button>
        <button className="btn ghost" onClick={async () => {
          const r = await api('/api/admin/field-trainers', { method: 'PUT', body: { reset: true } });
          setCfg(r.fieldTrainers); setInitial(JSON.stringify(r.fieldTrainers)); setBotIdx(0);
          say('אופס לברירות המחדל'); onSaved?.();
        }}>איפוס מאמנים לברירת מחדל</button>
      </div>
    </div>
  );
}
