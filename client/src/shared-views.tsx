// Small components shared across view chunks. They live here (not inside a
// views-* file) so importing a pager/onboarding panel does not pull a whole
// page chunk into the initial bundle.
import React, { useEffect, useState } from 'react';
import { api, fmt, SectionTitle, Icon } from './lib';

export const NOTIF_KIND_HE: any = {
  system: '🛡️ מערכת', events: '🎉 אירועים וחברים', trade: '🔁 מסחר ושוק',
  pvp: '⚔️ PvP', forum: '💬 פורום והודעות', mentions: '📣 תיוגים', achievements: '🏆 הישגים', drops: '💎 דרופים מקרבות שדה',
};
export const NEWS_CAT_HE: any = { news: '📰 חדשות', changelog: '🛠️ יומן שינויים', daily: '📅 יומיות' };
export const rewardText = (r: any) => [
  r.silver ? `${fmt(r.silver)} כסף` : '', r.gold ? `${r.gold} זהב` : '',
].filter(Boolean).join(' + ') || '—';

// ---------------- onboarding panel (home) ----------------
export function OnboardingPanel({ ctx }: any) {
  const { boot, go, say, refresh } = ctx;
  const [state, setState] = useState<any>(boot.onboarding || null);
  const [busy, setBusy] = useState('');
  useEffect(() => { setState(boot.onboarding || null); }, [boot.onboarding]);
  if (!state) return null;
  if (state.claimedCount >= state.total) return null; // finished: hide forever
  const claim = async (step: any) => {
    setBusy(step.id);
    try {
      const r = await api(`/api/onboarding/${step.id}/claim`, { body: {} });
      setState(r.onboarding);
      say(`קיבלת +${rewardText(r)} על "${step.he}"`, 'success');
      refresh();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy('');
  };
  const next = state.steps.find((s: any) => !s.claimed);
  return (
    <section className="card onboarding-card">
      <SectionTitle icon="compass" action={
        <span className="chip gold-chip">{state.claimedCount}/{state.total} הושלמו</span>}>
        צעדים ראשונים — משימות היכרות עם פרסים</SectionTitle>
      <div className="progress"><i style={{ width: (state.claimedCount / state.total * 100) + '%' }} /></div>
      <div className="steps-grid">
        {state.steps.map((s: any) => (
          <div key={s.id} className={`step onboarding-step ${s.claimed ? 'done' : s.done ? 'ready' : ''}`}
            title={s.desc}>
            <span className="step-icon">{s.claimed ? <Icon name="check" size={17} /> : s.icon}</span>
            <span className="onboarding-step-text">
              <b>{s.he}</b>
              <small>{s.claimed ? 'הפרס נאסף ✓' : `פרס: ${rewardText(s)}`}</small>
            </span>
            {!s.claimed && (s.done
              ? <button className="btn small primary" disabled={busy === s.id} onClick={() => claim(s)}>
                  {busy === s.id ? '…' : 'אסוף פרס'}</button>
              : <button className="btn small ghost" onClick={() => go(s.view)}>לשם ←</button>)}
          </div>
        ))}
      </div>
      {next && !next.done && (
        <button className="btn primary" onClick={() => go(next.view)}>
          הצעד הבא: {next.he} ←</button>)}
    </section>
  );
}

export function GuidePager({ page, pages, total, perPage, setPage, color = '#ffb020' }: any) {
  if (pages <= 1) return total ? (
    <div className="guide-pager"><span className="guide-pager-count">מציג את כל {fmt(total)}</span></div>
  ) : null;
  const from = (page - 1) * perPage + 1, to = Math.min(total, page * perPage);
  const nums = [...new Set([1, 2, page - 1, page, page + 1, pages - 1, pages]
    .filter(n => n >= 1 && n <= pages))].sort((a, b) => a - b);
  const goPage = (n: number) => {
    setPage(Math.max(1, Math.min(pages, n)));
    document.querySelector('.guide-hero')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  return (
    <div className="guide-pager" style={{ ['--pager' as any]: color }}>
      <span className="guide-pager-count">מציג <b dir="ltr">{from}–{to}</b> מתוך <b>{fmt(total)}</b>
        · עמוד {page}/{pages}</span>
      <span className="guide-pager-btns">
        <button disabled={page <= 1} onClick={() => goPage(1)} title="עמוד ראשון">⏮</button>
        <button disabled={page <= 1} onClick={() => goPage(page - 1)}>› הקודם</button>
        {nums.map((n, i) => (
          <span key={n} className="guide-pager-numwrap">
            {i > 0 && nums[i - 1] < n - 1 && <span className="guide-pager-dots">…</span>}
            <button className={n === page ? 'active' : ''} onClick={() => goPage(n)}>{n}</button>
          </span>))}
        <button disabled={page >= pages} onClick={() => goPage(page + 1)}>הבא ‹</button>
        <button disabled={page >= pages} onClick={() => goPage(pages)} title="עמוד אחרון">⏭</button>
      </span>
    </div>
  );
}

export function Pager({ page, pages, total, perPage, setPage }: any) {
  if (total === 0) return <p className="muted pager-line">אין פריטים להצגה</p>;
  const from = (page - 1) * perPage + 1;
  const to = Math.min(total, page * perPage);
  const nums = [...new Set([1, 2, page - 1, page, page + 1, pages - 1, pages]
    .filter(n => n >= 1 && n <= pages))].sort((a, b) => a - b);
  return (
    <div className="pager">
      <span className="muted">מציג <b dir="ltr">{from}–{to}</b> מתוך <b>{fmt(total)}</b>
        {pages > 1 && <> · עמוד {page}/{pages}</>}</span>
      <span className="pager-btns">
        <button className="btn small ghost" disabled={page <= 1}
          onClick={() => setPage(1)} title="עמוד ראשון">⏮</button>
        <button className="btn small ghost" disabled={page <= 1}
          onClick={() => setPage(page - 1)}>› הקודם</button>
        {nums.map((n, i) => (
          <span key={n}>{i > 0 && nums[i - 1] < n - 1 && <span className="muted">…</span>}
            <button className={`btn small ${n === page ? 'primary' : 'ghost'}`}
              onClick={() => setPage(n)}>{n}</button></span>
        ))}
        <button className="btn small ghost" disabled={page >= pages}
          onClick={() => setPage(page + 1)}>הבא ‹</button>
        <button className="btn small ghost" disabled={page >= pages}
          onClick={() => setPage(pages)} title="עמוד אחרון">⏭</button>
      </span>
    </div>
  );
}
