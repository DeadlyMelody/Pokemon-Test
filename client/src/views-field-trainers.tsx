// Field trainer bots editor (admin only; server enforces). Used in the
// battle page editor and the admin panel tab.
import { useEffect, useMemo, useState } from 'react';
import { api, fmt, EditorSelect, TRAINERS } from './lib';

export function FieldTrainersEditor({ say, onSaved, registerSaveAll }: any) {
  const [cfg, setCfg] = useState<any>(null);
  const [species, setSpecies] = useState<any[]>([]);
  const [banners, setBanners] = useState<any[]>([]);
  const [initial, setInitial] = useState('');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api('/api/admin/field-trainers').then((r: any) => {
      setCfg(r.fieldTrainers); setSpecies(r.species || []); setBanners(r.banners || []);
      setInitial(JSON.stringify(r.fieldTrainers));
    }).catch((e: any) => say(e.message, 'error'));
  }, []);
  const dirty = cfg && JSON.stringify(cfg) !== initial;
  useEffect(() => {
    registerSaveAll?.(async () => {
      if (!dirty) return [];
      try { await save(); return [{ label: 'מאמני שדה', ok: true }]; }
      catch (e: any) { return [{ label: 'מאמני שדה', ok: false, error: e.message }]; }
    }, dirty ? ['מאמני שדה'] : []);
  }, [cfg, initial]);
  const save = async () => {
    setBusy(true);
    try {
      const r = await api('/api/admin/field-trainers', { method: 'PUT', body: { fieldTrainers: cfg } });
      setCfg(r.fieldTrainers); setInitial(JSON.stringify(r.fieldTrainers));
      say('מאמני השדה נשמרו ונכנסו לתוקף מיד'); onSaved?.();
    } finally { setBusy(false); }
  };
  const spName = (id: number) => species.find(s => s.id === id);
  const matches = useMemo(() => {
    const needle = q.trim().toLowerCase(); if (!needle) return [];
    return species.filter(s => s.name.toLowerCase().includes(needle) || String(s.id) === needle).slice(0, 18);
  }, [q, species]);
  if (!cfg) return <p className="muted">טוען מאמני שדה…</p>;
  const setBot = (i: number, patch: any) =>
    setCfg({ ...cfg, bots: cfg.bots.map((b: any, j: number) => j === i ? { ...b, ...patch } : b) });
  const num = (label: string, value: any, onChange: (v: number) => void, step = 1) => (
    <label className="page-edit-field"><span>{label}</span>
      <input type="number" dir="ltr" step={step} value={value ?? ''}
        onChange={e => onChange(Number(e.target.value))} /></label>
  );
  return (
    <div className="field-trainers-editor">
      <p className="muted" style={{ lineHeight: 1.6 }}>
        בוטים שקופצים מדי פעם בקרבות שדה. רמת הצוות שלהם = רמת הפוקימון
        הגבוהה ביותר של השחקן. שלל כסף/זהב לפי סיכוי, מוכפל בגודל הצוות
        (בוט עם פוקימון אחד = שלל חלש, צוות מלא = שלל נחשק). הפסד למאמן
        לוקח אחוז מהכסף של השחקן. שחקן יכול לכבות מאמני שדה בהגדרות הפרופיל.
        בקרב פראי רגיל הכסף מובטח לפי סיכוי הנפילה בדרופים (ברירת מחדל 100%).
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
      {cfg.bots.map((b: any, i: number) => (
        <section key={i} style={{ marginTop: 14, padding: 14, borderRadius: 10, background: 'rgba(127,160,220,.10)', border: b.joker ? '2px solid #ffb020' : '1px solid rgba(127,160,220,.35)' }}>
          <div className="row wrap" style={{ gap: 10, alignItems: 'center' }}>
            <b style={{ fontSize: 17 }}>{b.joker ? '🃏 ' : ''}{b.name}</b>
            <span className="muted">צוות {b.teamSpeciesIds.length} · משקל {b.weight}</span>
            <label className="page-edit-bool" style={{ marginInlineStart: 'auto' }}>
              <input type="checkbox" checked={b.enabled !== false}
                onChange={e => setBot(i, { enabled: e.target.checked })} /><span>פעיל</span></label>
            <label className="page-edit-bool">
              <input type="checkbox" checked={!!b.joker}
                onChange={e => setBot(i, { joker: e.target.checked })} /><span>ג׳וקר</span></label>
            <button className="btn small" onClick={() => setCfg({ ...cfg,
              bots: [...cfg.bots, { ...b, id: b.id + '-copy', name: b.name + ' (עותק)' }] })}>שכפל</button>
            <button className="btn small danger" onClick={() =>
              setCfg({ ...cfg, bots: cfg.bots.filter((_: any, j: number) => j !== i) })}>מחק</button>
          </div>
          <div className="page-edit-fields" style={{ marginTop: 10 }}>
            <label className="page-edit-field"><span>שם</span>
              <input value={b.name} onChange={e => setBot(i, { name: e.target.value })} /></label>
            <label className="page-edit-field"><span>תואר</span>
              <input value={b.title} onChange={e => setBot(i, { title: e.target.value })} /></label>
            <label className="page-edit-field"><span>מזהה</span>
              <input dir="ltr" value={b.id} onChange={e => setBot(i, { id: e.target.value })} /></label>
            {num('משקל הופעה', b.weight, v => setBot(i, { weight: v }))}
            <label className="page-edit-field"><span>דמות בקרב (מאחורי הפוקימון)</span>
              <span className="row wrap" style={{ gap: 6 }}>
                {[...TRAINERS.map((t: any) => ({ value: `trainer-${t.id}`, label: t.label, src: t.src })),
                  { value: 'joker', label: 'ג׳וקר', src: TRAINERS[3].src }].map((o: any) => (
                  <button key={o.value} type="button" title={o.label} aria-pressed={(b.avatar || 'trainer-1') === o.value}
                    onClick={() => setBot(i, { avatar: o.value })}
                    style={{ padding: 3, borderRadius: 8, cursor: 'pointer',
                      border: (b.avatar || 'trainer-1') === o.value ? '2px solid #ffb020' : '1px solid rgba(127,160,220,.4)',
                      background: o.value === 'joker' ? 'rgba(123,47,247,.25)' : 'rgba(127,160,220,.10)' }}>
                    <img src={o.src} alt={o.label} style={{ height: 52, display: 'block',
                      filter: o.value === 'joker' ? 'brightness(.82) hue-rotate(38deg) saturate(.75)' : undefined }} />
                    <small>{o.label}</small>
                  </button>))}
              </span></label>
            <label className="page-edit-field" style={{ gridColumn: '1 / -1' }}><span>משפט פתיחה</span>
              <input value={b.intro} onChange={e => setBot(i, { intro: e.target.value })} /></label>
          </div>
          <div className="row wrap" style={{ gap: 8, marginTop: 10, alignItems: 'center' }}>
            <b>צוות:</b>
            {b.teamSpeciesIds.map((sid: number, j: number) => {
              const sp = spName(sid);
              return (
                <span key={j} className="status-chip" title={sp?.name || String(sid)}>
                  {sp?.sprite && <img src={sp.sprite} alt="" width={28} height={28} />}
                  <span dir="ltr">{sp?.name || sid}</span>
                  <button className="btn small ghost" aria-label="הסר מהצוות"
                    onClick={() => setBot(i, { teamSpeciesIds: b.teamSpeciesIds.filter((_: any, k: number) => k !== j) })}>✕</button>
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
                        setBot(i, { teamSpeciesIds: [...b.teamSpeciesIds, sp.id] }); setQ('');
                      }}><img src={sp.sprite} alt="" width={26} height={26} />
                        <span dir="ltr">{sp.name}</span>{sp.legendary ? ' 👑' : ''}</button>
                    ))}
                  </span>)}
              </span>)}
          </div>
          <div className="page-edit-fields" style={{ marginTop: 10 }}>
            {num('שלל כסף — סיכוי %', b.silverChancePct, v => setBot(i, { silverChancePct: v }), 0.5)}
            {num('שלל כסף — לכל רמה × גודל צוות', b.silverPerLevel, v => setBot(i, { silverPerLevel: v }), 0.5)}
            {num('שלל זהב — סיכוי %', b.goldChancePct, v => setBot(i, { goldChancePct: v }), 0.5)}
            {num('זהב מינימום (× גודל צוות)', b.goldMin, v => setBot(i, { goldMin: v }))}
            {num('זהב מקסימום (× גודל צוות)', b.goldMax, v => setBot(i, { goldMax: v }))}
            <label className="page-edit-field"><span>כרטיס זימון בפרס</span>
              <EditorSelect value={b.ticketBannerId || ''}
                onChange={(v: string) => setBot(i, { ticketBannerId: v })}
                options={[{ value: '', label: 'בלי כרטיס' },
                  ...banners.map((x: any) => ({ value: x.id, label: x.title }))]} /></label>
            {num('כמות כרטיסים', b.ticketQty, v => setBot(i, { ticketQty: v }))}
          </div>
          <p className="muted">דוגמה ברמה 50: כסף {fmt(Math.round(b.silverPerLevel * 50 * b.teamSpeciesIds.length))} בסיכוי {b.silverChancePct}% ·
            זהב {b.goldMin * b.teamSpeciesIds.length}–{b.goldMax * b.teamSpeciesIds.length} בסיכוי {b.goldChancePct}%</p>
        </section>
      ))}
      <div className="row wrap" style={{ gap: 10, marginTop: 14 }}>
        <button className="btn" onClick={() => setCfg({ ...cfg, bots: [...cfg.bots, {
          id: 'bot-' + Date.now().toString(36), name: 'מאמן חדש', title: 'מאמן שדה', intro: '',
          enabled: true, weight: 10, joker: false, teamSpeciesIds: [25],
          silverChancePct: 100, silverPerLevel: 6, goldChancePct: 10, goldMin: 1, goldMax: 2,
          ticketBannerId: '', ticketQty: 0, avatar: 'trainer-1' }] })}>+ בוט חדש</button>
        <button className="btn primary" disabled={busy || !dirty}
          onClick={() => save().catch((e: any) => say(e.message, 'error'))}>
          שמור מאמני שדה{dirty ? ' ●' : ''}</button>
        <button className="btn ghost" onClick={async () => {
          const r = await api('/api/admin/field-trainers', { method: 'PUT', body: { reset: true } });
          setCfg(r.fieldTrainers); setInitial(JSON.stringify(r.fieldTrainers));
          say('אופס לברירות המחדל'); onSaved?.();
        }}>איפוס לברירת מחדל</button>
      </div>
    </div>
  );
}
