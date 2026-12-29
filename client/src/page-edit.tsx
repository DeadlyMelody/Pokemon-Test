// In-page admin editing: a small edit button at the top-left of every
// page, rendered ONLY for the admin (role 'admin' — managers and
// moderators never see it, and the server rejects them with 403 anyway).
// Opens the prices / availability / content knobs of the current page.
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, Icon, Modal, fmt, EditorSelect } from './lib';
import { WardrobeEditor } from './views-cosmetics';
import { SummonEditor } from './views-summoning';
import { FieldTrainersEditor } from './views-field-trainers';
import { StoreEditor } from './views-store';

// Pages with their own edit knobs (mirrors PAGE_FIELDS in
// server/src/page-edit.ts). Every other page shows no edit button —
// its content is edited in place or from the admin panel.
const EDITABLE_VIEWS = new Set([
  'home', 'town', 'winter', 'wardrobe', 'profile', 'settings',
  'battle', 'gyms', 'trainers', 'pvp', 'regions',
  'shop', 'bag', 'premium', 'team', 'market', 'trade', 'guilds', 'forum',
  'movemaster', 'evtraining', 'workshop', 'farm', 'summoning', 'store',
]);

export function PageEditFab({ view, say, refresh, onSaved }: any) {
  const [open, setOpen] = useState(false);
  if (!EDITABLE_VIEWS.has(view)) return null;
  return (
    <>
      <button className="page-edit-fab" title="עריכת העמוד (אדמין בלבד)"
        aria-label="עריכת העמוד" onClick={() => setOpen(true)}>
        <Icon name="edit" size={16} /><span>ערוך עמוד</span>
      </button>
      {open && <PageEditModal view={view} say={say} refresh={refresh}
        onSaved={onSaved} close={() => setOpen(false)} />}
    </>
  );
}

function PageEditModal({ view, say, refresh, onSaved, close }: any) {
  const [data, setData] = useState<any>(null);
  const [fields, setFields] = useState<any>({});
  const [items, setItems] = useState<any[] | null>(null);
  const [wheel, setWheel] = useState<any[] | null>(null);
  const [customDrops, setCustomDrops] = useState<any[] | null>(null);
  const [dropQ, setDropQ] = useState('');
  const [fieldQ, setFieldQ] = useState('');
  const [q, setQ] = useState('');
  const [onlyActive, setOnlyActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saveReport, setSaveReport] = useState<any[] | null>(null);
  const [wardrobeDirty, setWardrobeDirty] = useState<string[]>([]);
  const wardrobeSaveRef = useRef<any>(null);

  useEffect(() => {
    api(`/api/admin/page-edit/${encodeURIComponent(view)}`)
      .then((r: any) => {
        setData(r);
        setFields(Object.fromEntries((r.fields || []).map((f: any) => [f.path, f.value])));
        setItems(r.items ? r.items.map((i: any) => ({ ...i })) : null);
        setWheel(r.wheel ? r.wheel.map((w: any) => ({ ...w })) : null);
        setCustomDrops(r.customDrops ? r.customDrops.map((d: any) => ({ ...d })) : null);
      })
      .catch((e: any) => setError(e.message || 'טעינה נכשלה'));
  }, [view]);

  const groups = useMemo(() => {
    const out: [string, any[]][] = [];
    const needle = fieldQ.trim();
    for (const f of data?.fields || []) {
      if (needle && !f.label.includes(needle) && !f.group.includes(needle)) continue;
      const g = out.find(([name]) => name === f.group);
      if (g) g[1].push(f); else out.push([f.group, [f]]);
    }
    return out;
  }, [data, fieldQ]);

  const shownItems = useMemo(() => {
    if (!items) return [];
    const needle = q.trim().toLowerCase();
    return items.filter(i =>
      (!onlyActive || i.active) &&
      (!needle || i.he.includes(needle) || (i.en || '').toLowerCase().includes(needle)
        || i.id.includes(needle) || (i.machine || '').toLowerCase().includes(needle)));
  }, [items, q, onlyActive]);

  const setItem = (id: string, patch: any) =>
    setItems(list => (list || []).map(i => i.id === id ? { ...i, ...patch } : i));

  // Pending edits on this page itself (fields/items/wheel/drops).
  const pageDirtyLabels: string[] = [];
  if (data) {
    const initFields = Object.fromEntries((data.fields || []).map((f: any) => [f.path, f.value]));
    if ((data.fields || []).some((f: any) => String(fields[f.path] ?? '') !== String(initFields[f.path] ?? '')))
      pageDirtyLabels.push('הגדרות עמוד');
    if (items && data.items && JSON.stringify(items.map(i => [i.id, i.price, i.gold, i.active, i.he, i.description]))
      !== JSON.stringify(data.items.map((i: any) => [i.id, i.price, i.gold, i.active, i.he, i.description])))
      pageDirtyLabels.push('פריטי עמוד');
    if (wheel && data.wheel && JSON.stringify(wheel) !== JSON.stringify(data.wheel))
      pageDirtyLabels.push('גלגל המזל');
    if (customDrops && data.customDrops && JSON.stringify(customDrops) !== JSON.stringify(data.customDrops))
      pageDirtyLabels.push('דרופים');
  }
  const allDirtyLabels = [...wardrobeDirty, ...pageDirtyLabels];

  // Main save = EVERYTHING pending: wardrobe editor (items, sets,
  // collections, magazine settings, trainer bodies) + this page's own
  // fields/items/wheel/drops, across all tabs/stages. Reports per part;
  // the modal stays open when any part failed so nothing is lost.
  const save = async () => {
    setBusy(true); setSaveReport(null);
    const results: { label: string; ok: boolean; error?: string }[] = [];
    try {
      if (wardrobeSaveRef.current)
        results.push(...await wardrobeSaveRef.current());
      if (pageDirtyLabels.length) {
        try {
          const body: any = { fields };
          if (items) body.items = items.map(i => ({
            id: i.id, price: Number(i.price) || 0, gold: Number(i.gold) || 0,
            active: !!i.active, he: i.he, description: i.description,
          }));
          if (wheel) body.wheel = wheel;
          if (customDrops) body.customDrops = customDrops.map(d => ({
            itemId: d.itemId, chancePct: Number(d.chancePct) || 0,
            qty: Math.max(1, Number(d.qty) || 1),
          }));
          const r = await api(`/api/admin/page-edit/${encodeURIComponent(view)}`,
            { method: 'PUT', body });
          results.push({ label: `הגדרות עמוד ${r.label}${r.changed ? ` (${r.changed} שינויים)` : ''}`, ok: true });
          setData((d: any) => d ? { ...d, fields: (d.fields || []).map((f: any) =>
            ({ ...f, value: fields[f.path] })), items: items || d.items,
            wheel: wheel || d.wheel, customDrops: customDrops || d.customDrops } : d);
        } catch (e: any) {
          results.push({ label: 'הגדרות עמוד', ok: false, error: e.message || 'השמירה נכשלה' });
        }
      }
      if (!results.length) {
        say('אין שינויים לשמור', 'success');
        setSaveReport([]);
        return;
      }
      setSaveReport(results);
      const failed = results.filter(r => !r.ok);
      say(failed.length
        ? `נשמרו ${results.length - failed.length} מתוך ${results.length}; נכשל: ${failed.map(r => r.label).join(', ')}`
        : `נשמר הכול: ${results.map(r => r.label).join(' · ')}`,
        failed.length ? 'error' : 'success');
      await refresh();
      onSaved?.();
      if (!failed.length) close();
    } finally { setBusy(false); }
  };

  const dropCatalog: any[] = data?.dropCatalog || [];
  const dropItem = (id: string) => dropCatalog.find(i => i.id === id);
  const dropMatches = useMemo(() => {
    const needle = dropQ.trim().toLowerCase();
    if (!needle || !customDrops) return [];
    const have = new Set(customDrops.map(d => d.itemId));
    return dropCatalog.filter(i => !have.has(i.id) &&
      (i.he.includes(needle) || (i.en || '').toLowerCase().includes(needle)
        || i.id.includes(needle) || (i.machine || '').toLowerCase().includes(needle)))
      .slice(0, 24);
  }, [dropQ, dropCatalog, customDrops]);

  return (
    <Modal wide className="page-edit-modal"
      title={<><Icon name="edit" size={20} /> עריכת עמוד — {data?.label || '…'}</>}
      onClose={close}>
      <p className="muted page-edit-note">
        אדמין בלבד. מחירים, זמינות ותוכן של העמוד הזה — נשמר מיד, חל על כל
        השחקנים ונרשם בלוג האדמין.
      </p>
      {error && <p className="page-edit-error">{error}</p>}
      {!data && !error && <p className="muted center">טוען הגדרות עמוד…</p>}
      {data && <>
        {view === 'wardrobe' && (
          <section className="page-edit-group">
            <h4>ארון הבגדים — פריטים, בונוסים וגופי מאמן</h4>
            <WardrobeEditor say={say} onSaved={() => { refresh(); onSaved?.(); }}
              registerSaveAll={(fn: any, labels: string[]) => {
                wardrobeSaveRef.current = fn;
                setWardrobeDirty(prev =>
                  JSON.stringify(prev) === JSON.stringify(labels) ? prev : labels);
              }} />
          </section>
        )}
        {view === 'summoning' && (
          <section className="page-edit-group">
            <h4>באנרי זימון — מאגרים, סיכויים, כרטיסים ו־Pity</h4>
            <SummonEditor say={say} onSaved={() => { refresh(); onSaved?.(); }}
              registerSaveAll={(fn: any, labels: string[]) => {
                wardrobeSaveRef.current = fn;
                setWardrobeDirty(prev =>
                  JSON.stringify(prev) === JSON.stringify(labels) ? prev : labels);
              }} />
          </section>
        )}
        {view === 'store' && (
          <section className="page-edit-group">
            <h4>עמוד רכישה — חבילות, מחירים והזמנות</h4>
            <StoreEditor say={say} onSaved={() => { refresh(); onSaved?.(); }}
              registerSaveAll={(fn: any, labels: string[]) => {
                wardrobeSaveRef.current = fn;
                setWardrobeDirty(prev =>
                  JSON.stringify(prev) === JSON.stringify(labels) ? prev : labels);
              }} />
          </section>
        )}
        {view === 'battle' && (
          <section className="page-edit-group">
            <h4>מאמני שדה — בוטים, צוותים ושלל</h4>
            <FieldTrainersEditor say={say} onSaved={() => { refresh(); onSaved?.(); }}
              registerSaveAll={(fn: any, labels: string[]) => {
                wardrobeSaveRef.current = fn;
                setWardrobeDirty(prev =>
                  JSON.stringify(prev) === JSON.stringify(labels) ? prev : labels);
              }} />
          </section>
        )}
        {(data.fields || []).length > 12 && (
          <div className="page-edit-item-tools">
            <input value={fieldQ} placeholder="חיפוש הגדרה בעמוד הזה…"
              onChange={e => setFieldQ(e.target.value)} />
          </div>
        )}
        {fieldQ.trim() && !groups.length && (
          <p className="muted center">אין הגדרה תואמת בעמוד הזה.</p>
        )}
        {groups.map(([group, list]) => (
          <section key={group} className="page-edit-group">
            <h4>{group}</h4>
            <div className="page-edit-fields">
              {list.map((f: any) => f.type === 'bool' ? (
                <label key={f.path} className="page-edit-bool">
                  <input type="checkbox" checked={fields[f.path] !== false}
                    onChange={e => setFields({ ...fields, [f.path]: e.target.checked })} />
                  <span>{f.label}</span>
                  {f.hint && <small>{f.hint}</small>}
                </label>
              ) : (
                <label key={f.path} className="page-edit-field">
                  <span>{f.label}{f.suffix ? ` (${f.suffix})` : ''}</span>
                  <input type="number" dir="ltr" min={f.min} max={f.max} step={f.step || 1}
                    value={fields[f.path] ?? ''}
                    onChange={e => setFields({ ...fields, [f.path]: e.target.value })} />
                  {f.hint && <small>{f.hint}</small>}
                </label>
              ))}
            </div>
          </section>
        ))}

        {wheel && (
          <section className="page-edit-group">
            <h4>גלגל המזל — פרסים</h4>
            <div className="page-edit-wheel">
              {wheel.map((w, i) => (
                <div key={i} className="page-edit-wheel-row">
                  <input value={w.label} placeholder="תווית" maxLength={40}
                    onChange={e => setWheel(wheel.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} />
                  <EditorSelect value={w.kind}
                    onChange={(v: string) => setWheel(wheel.map((x, j) => j === i ? { ...x, kind: v } : x))}
                    options={[{ value: 'silver', label: 'כסף' }, { value: 'gold', label: 'זהב' },
                      { value: 'candies', label: 'ממתקים' }, { value: 'item', label: 'פריט' }]} />
                  <input type="number" dir="ltr" min={0} value={w.amount}
                    onChange={e => setWheel(wheel.map((x, j) => j === i ? { ...x, amount: e.target.value } : x))} />
                  {w.kind === 'item' && (
                    <input dir="ltr" value={w.itemId} placeholder="item-id"
                      onChange={e => setWheel(wheel.map((x, j) => j === i ? { ...x, itemId: e.target.value } : x))} />)}
                  <button className="btn small ghost" disabled={wheel.length <= 2}
                    onClick={() => setWheel(wheel.filter((_, j) => j !== i))}>הסר</button>
                </div>
              ))}
              <button className="btn small" disabled={wheel.length >= 12}
                onClick={() => setWheel([...wheel, { label: 'פרס', kind: 'silver', amount: 100, itemId: '' }])}>
                + הוסף פלח
              </button>
            </div>
          </section>
        )}

        {customDrops && (
          <section className="page-edit-group">
            <h4>דרופי פריט נוספים — הוספה חופשית ({fmt(customDrops.length)})</h4>
            <p className="muted page-edit-note">
              כל פריט כאן מגלגל בנפרד בסיום קרב שדה (ניצחון או תפיסה),
              בנוסף לדרופים הרגילים שלמעלה. 0% = כבוי בלי למחוק.
            </p>
            <div className="page-edit-drops">
              {customDrops.map((d, i) => {
                const it = dropItem(d.itemId);
                return (
                  <div key={d.itemId} className="page-edit-drop-row">
                    {it?.sprite
                      ? <img src={it.sprite} alt="" loading="lazy"
                          onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
                      : <span className="page-edit-item-blank" />}
                    <span className="page-edit-drop-name">
                      <b>{it?.he || d.itemId}</b>
                      <small dir="ltr">{it?.machine ? `${it.machine} · ` : ''}{it?.en || d.itemId}</small>
                    </span>
                    <label>סיכוי %
                      <input type="number" dir="ltr" min={0} max={100} step={0.5}
                        value={d.chancePct}
                        onChange={e => setCustomDrops(customDrops.map((x, j) =>
                          j === i ? { ...x, chancePct: e.target.value } : x))} />
                    </label>
                    <label>כמות
                      <input type="number" dir="ltr" min={1} max={99}
                        value={d.qty}
                        onChange={e => setCustomDrops(customDrops.map((x, j) =>
                          j === i ? { ...x, qty: e.target.value } : x))} />
                    </label>
                    <button className="btn small ghost"
                      onClick={() => setCustomDrops(customDrops.filter((_, j) => j !== i))}>
                      הסר
                    </button>
                  </div>
                );
              })}
              {!customDrops.length &&
                <p className="muted center">אין דרופי פריט נוספים — חפש פריט למטה כדי להוסיף.</p>}
            </div>
            <div className="page-edit-item-tools" style={{ marginTop: 10 }}>
              <input value={dropQ} placeholder="הוסף דרופ: חיפוש פריט בעברית / English / TM…"
                onChange={e => setDropQ(e.target.value)} />
            </div>
            {!!dropMatches.length && (
              <div className="page-edit-drop-pick">
                {dropMatches.map(i => (
                  <button key={i.id} className="page-edit-drop-option"
                    disabled={customDrops.length >= 50}
                    onClick={() => {
                      setCustomDrops([...customDrops,
                        { itemId: i.id, chancePct: 5, qty: 1 }]);
                      setDropQ('');
                    }}>
                    {i.sprite && <img src={i.sprite} alt="" loading="lazy"
                      onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />}
                    <span><b>{i.he}</b><small dir="ltr">
                      {i.machine ? `${i.machine} · ` : ''}{i.en || i.id}</small></span>
                    <span className="page-edit-drop-add">+ הוסף</span>
                  </button>
                ))}
              </div>
            )}
            {dropQ.trim() && !dropMatches.length &&
              <p className="muted center">אין פריט תואם (או שהוא כבר ברשימה).</p>}
          </section>
        )}

        {items && (
          <section className="page-edit-group">
            <h4>פריטים — מחיר, זהב, זמינות ותוכן ({fmt(items.length)})</h4>
            <div className="page-edit-item-tools">
              <input value={q} placeholder="חיפוש פריט בעברית / English / TM…"
                onChange={e => setQ(e.target.value)} />
              <label><input type="checkbox" checked={onlyActive}
                onChange={e => setOnlyActive(e.target.checked)} /> רק פעילים בחנות</label>
              <small className="muted">מוצגים {fmt(shownItems.length)}</small>
            </div>
            <div className="page-edit-items">
              {shownItems.slice(0, 120).map(i => (
                <div key={i.id} className={`page-edit-item ${i.active ? '' : 'inactive'}`}>
                  {i.sprite
                    ? <img src={i.sprite} alt="" loading="lazy"
                        onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
                    : <span className="page-edit-item-blank" />}
                  <div className="page-edit-item-main">
                    <input className="page-edit-item-name" value={i.he} maxLength={60}
                      onChange={e => setItem(i.id, { he: e.target.value })} />
                    <small dir="ltr">{i.machine ? `${i.machine} · ` : ''}{i.en || i.id}</small>
                    <input className="page-edit-item-desc" value={i.description || ''}
                      placeholder="תיאור" maxLength={300}
                      onChange={e => setItem(i.id, { description: e.target.value })} />
                  </div>
                  <label>כסף<input type="number" dir="ltr" min={0} value={i.price}
                    onChange={e => setItem(i.id, { price: e.target.value })} /></label>
                  <label>זהב<input type="number" dir="ltr" min={0} value={i.gold}
                    onChange={e => setItem(i.id, { gold: e.target.value })} /></label>
                  <label className="page-edit-item-active">
                    <input type="checkbox" checked={!!i.active}
                      onChange={e => setItem(i.id, { active: e.target.checked })} />
                    בחנות
                  </label>
                </div>
              ))}
              {shownItems.length > 120 &&
                <p className="muted center">מוצגים 120 ראשונים — חפש כדי לצמצם. השמירה כוללת את כל הפריטים.</p>}
              {!shownItems.length && <p className="muted center">אין פריטים תואמים.</p>}
            </div>
          </section>
        )}

        <div className="page-edit-actions">
          <div className="page-edit-save-all">
            {!!allDirtyLabels.length && (
              <p className="page-edit-dirty">ממתין לשמירה ({allDirtyLabels.length}): {allDirtyLabels.join(' · ')}</p>)}
            {saveReport && !!saveReport.length && (
              <ul className="page-edit-report">
                {saveReport.map((r, i) => (
                  <li key={i} className={r.ok ? 'ok' : 'fail'}>
                    {r.ok ? '✓ נשמר' : '✕ נכשל'} — {r.label}{r.error ? `: ${r.error}` : ''}
                  </li>))}
              </ul>)}
            <div className="page-edit-actions-row">
              <button className="btn primary" disabled={busy} onClick={save}>
                {busy ? 'שומר הכול…' : `שמור את כל השינויים${allDirtyLabels.length ? ` (${allDirtyLabels.length})` : ''}`}
              </button>
              <button className="btn ghost" disabled={busy} onClick={close}>סגירה</button>
            </div>
          </div>
        </div>
      </>}
    </Modal>
  );
}
