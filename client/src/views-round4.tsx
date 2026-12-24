// Round-4 client: guilds (קבוצות) — create/join/request/invite, roles,
// members, guild chat board, treasury donations, guild leaderboard.
import React, { useEffect, useRef, useState } from 'react';
import {
  api, fmt, timeAgo, SectionTitle, Empty, PageHead, ProfileAvatar, confirmDialog,
} from './lib';

const BANNER_ICON: any = { gold: '🏆', grass: '🌿', water: '🌊', fire: '🔥', electric: '⚡', psychic: '🔮', dragon: '🐉', fairy: '🧚' };
const BANNERS = Object.entries(BANNER_ICON);

export function GuildsView({ ctx }: any) {
  const { boot, say, refresh, openProfile } = ctx;
  const [data, setData] = useState<any>(null);
  const [detail, setDetail] = useState<any>(null);
  const [form, setForm] = useState({ name: '', tag: '', description: '', banner: 'gold', joinPolicy: 'open' });
  const [edit, setEdit] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const [donate, setDonate] = useState({ currency: 'silver', amount: 1000 });
  const [inviteSel, setInviteSel] = useState('');
  const [players, setPlayers] = useState<any[]>([]);
  const boxRef = useRef<HTMLDivElement>(null);
  const load = () => api('/api/guilds').then(setData).catch((e: any) => say(e.message, 'error'));
  const openDetail = (id: string) => api('/api/guilds/' + id).then((r: any) => {
    setDetail(r);
    setEdit({ description: r.guild.description, tag: r.guild.tag,
      banner: r.guild.banner, joinPolicy: r.guild.joinPolicy });
  }).catch((e: any) => say(e.message, 'error'));
  useEffect(() => {
    load();
    api('/api/players').then(r => setPlayers(r.players)).catch(() => {});
  }, []);
  useEffect(() => {
    if (!detail?.guild?.id) return;
    const id = detail.guild.id;
    const t = setInterval(() => { openDetail(id); }, 8000);
    return () => clearInterval(t);
  }, [detail?.guild?.id]);
  useEffect(() => { boxRef.current?.scrollTo(0, 99999); }, [detail?.messages?.length]);
  if (!data) return <p className="muted">טוען קבוצות…</p>;
  const act = async (fn: () => Promise<any>, msgOk: string, reopen = true) => {
    try {
      const r = await fn();
      say(msgOk); await load(); await refresh();
      if (reopen && detail?.guild?.id) await openDetail(detail.guild.id);
      return r;
    } catch (e: any) { say(e.message, 'error'); }
  };
  const myGuild = data.myGuild;
  const g = detail?.guild;
  const isMember = !!g?.myRole;
  const isOfficer = g?.myRole === 'leader' || g?.myRole === 'officer';
  const isLeader = g?.myRole === 'leader';
  return (
    <div>
      <PageHead theme="guilds" title="קבוצות" sub="גילדות מאמנים: חברים, צ׳אט קבוצה, קופה משותפת ולוח קבוצות" />
      {data.enabled === false && <p className="locked-note">🔒 קבוצות כבויות כרגע על ידי ההנהלה.</p>}
      {(data.myRequests || []).length > 0 && (
        <section className="card">
          <SectionTitle icon="📨">הבקשות וההזמנות שלי</SectionTitle>
          {data.myRequests.map((r: any) => (
            <div key={r.id} className="history-row">
              <span>🛡️</span>
              <span style={{ flex: 1 }}>{r.kind === 'invite'
                ? <>הוזמנת לקבוצה <b>{r.guildName}</b></>
                : <>בקשת הצטרפות ל<b>{r.guildName}</b> — ממתין לאישור</>}</span>
              {r.kind === 'invite' && <>
                <button className="btn small primary" onClick={() => act(
                  () => api(`/api/guilds/requests/${r.id}/respond`, { body: { accept: true } }),
                  '🎉 הצטרפת לקבוצה!', false).then(() => openDetail(r.guildId))}>הצטרף</button>
                <button className="btn small ghost" onClick={() => act(
                  () => api(`/api/guilds/requests/${r.id}/respond`, { body: { accept: false } }),
                  'ההזמנה נדחתה', false)}>דחה</button>
              </>}
            </div>
          ))}
        </section>
      )}
      {detail && g ? (
        <section className="card">
          <button className="link-btn" onClick={() => { setDetail(null); load(); }}>← חזרה ללוח הקבוצות</button>
          <div className={`stall-hero banner-${g.banner}`} style={{ marginTop: 8 }}>
            <div className="stall-hero-head">
              <span className="stall-banner-icon">{BANNER_ICON[g.banner] || '🛡️'}</span>
              <div style={{ flex: 1 }}>
                <h3>{g.name} <span className="chip">[{g.tag}]</span>{g.muted && <span className="chip locked-chip">🔇 מושתקת</span>}</h3>
                <p className="muted">{g.description || 'אין תיאור לקבוצה עדיין.'}</p>
                <small className="muted">מנהיג: {g.leaderName} · {g.members}/{data.maxMembers} חברים · {g.joinPolicyHe}
                  {' '}· קופה: {fmt(g.treasurySilver)}🪙 {fmt(g.treasuryGold)}⭐
                  {g.myRole ? ` · התפקיד שלי: ${g.myRole === 'leader' ? '👑 מנהיג' : g.myRole === 'officer' ? '⭐ קצין' : 'חבר'}` : ''}</small>
              </div>
              {!isMember && !myGuild && (
                <button className="btn primary" onClick={() => act(
                  () => api(`/api/guilds/${g.id}/join`, { body: {} }),
                  g.joinPolicy === 'request' ? '📨 הבקשה נשלחה לקציני הקבוצה' : '🎉 הצטרפת לקבוצה!')}>
                  {g.joinPolicy === 'request' ? 'בקש להצטרף' : g.joinPolicy === 'invite' ? 'בהזמנה בלבד' : 'הצטרף לקבוצה'}
                </button>
              )}
              {isMember && (
                <button className="btn ghost danger" onClick={async () => {
                  if (await confirmDialog(isLeader && g.members > 1
                    ? 'לעזוב את הקבוצה? המנהיגות תעבור לקצין הבכיר.'
                    : 'לעזוב את הקבוצה?', { confirmText: 'עזוב', danger: true }))
                    act(() => api(`/api/guilds/${g.id}/leave`, { body: {} }), 'עזבת את הקבוצה', false)
                      .then(() => setDetail(null));
                }}>עזוב קבוצה</button>
              )}
            </div>
          </div>
          <div className="guild-layout">
            <div>
              <SectionTitle icon="👥">חברי הקבוצה ({detail.members.length})</SectionTitle>
              {detail.members.map((m: any) => (
                <div key={m.id} className="history-row">
                  <ProfileAvatar boot={boot} user={m} size={34} />
                  <span style={{ flex: 1 }}>
                    <button className="profile-link" onClick={() => openProfile(m.username)}>
                      <b>{m.online ? '🟢 ' : ''}{m.trainer_name}{m.me ? ' (אני)' : ''}</b></button>
                    <small className="muted" style={{ display: 'block' }}>
                      {m.role === 'leader' ? '👑' : m.role === 'officer' ? '⭐' : '•'} {m.roleHe} · דרגה {m.level}
                      {m.title ? ` · 🏆 ${m.title}` : ''}
                      {m.device === 'mobile' ? ' · 📱' : m.device === 'desktop' ? ' · 🖥️' : ''}</small>
                  </span>
                  {isLeader && !m.me && (
                    <span className="row">
                      {m.role === 'member' && <button className="btn small" onClick={() => act(
                        () => api(`/api/guilds/${g.id}/role`, { body: { userId: m.id, role: 'officer' } }),
                        `⭐ ${m.trainer_name} קודם לקצין`)}>קדם לקצין</button>}
                      {m.role === 'officer' && <button className="btn small ghost" onClick={() => act(
                        () => api(`/api/guilds/${g.id}/role`, { body: { userId: m.id, role: 'member' } }),
                        `${m.trainer_name} חזר להיות חבר`)}>הורד לחבר</button>}
                      <button className="btn small ghost" onClick={async () => {
                        if (await confirmDialog(`להעביר את המנהיגות ל־${m.trainer_name}?`, { confirmText: 'העבר' }))
                          act(() => api(`/api/guilds/${g.id}/role`, { body: { userId: m.id, role: 'leader' } }),
                            `👑 ${m.trainer_name} הוא המנהיג החדש`);
                      }}>העבר מנהיגות</button>
                    </span>
                  )}
                  {isOfficer && !m.me && m.role === 'member' && (
                    <button className="btn small ghost danger" onClick={async () => {
                      if (await confirmDialog(`להדיח את ${m.trainer_name} מהקבוצה?`, { confirmText: 'הדח', danger: true }))
                        act(() => api(`/api/guilds/${g.id}/kick`, { body: { userId: m.id } }),
                          `${m.trainer_name} הודח מהקבוצה`);
                    }}>הדח</button>
                  )}
                </div>
              ))}
              {isOfficer && (
                <>
                  <SectionTitle icon="✉️">הזמן שחקן</SectionTitle>
                  <div className="row wrap">
                    <select value={inviteSel} onChange={e => setInviteSel(e.target.value)}>
                      <option value="">בחר שחקן…</option>
                      {players.map(p => <option key={p.id} value={p.id}>{p.online ? '🟢' : '⚪'} {p.trainer_name} (דרגה {p.level})</option>)}
                    </select>
                    <button className="btn small primary" disabled={!inviteSel} onClick={() => act(
                      () => api(`/api/guilds/${g.id}/invite`, { body: { userId: inviteSel } }),
                      '✉️ ההזמנה נשלחה')}>שלח הזמנה</button>
                  </div>
                  {(detail.requests || []).length > 0 && <>
                    <SectionTitle icon="📨">בקשות הצטרפות</SectionTitle>
                    {detail.requests.filter((r: any) => r.kind === 'request').map((r: any) => (
                      <div key={r.id} className="history-row">
                        <span style={{ flex: 1 }}><b>{r.trainerName}</b> <small className="muted">דרגה {r.level}</small></span>
                        <button className="btn small primary" onClick={() => act(
                          () => api(`/api/guilds/requests/${r.id}/respond`, { body: { accept: true } }),
                          `🎉 ${r.trainerName} הצטרף לקבוצה`)}>אשר</button>
                        <button className="btn small ghost" onClick={() => act(
                          () => api(`/api/guilds/requests/${r.id}/respond`, { body: { accept: false } }),
                          'הבקשה נדחתה')}>דחה</button>
                      </div>
                    ))}
                  </>}
                  <SectionTitle icon="⚙️">ניהול קבוצה</SectionTitle>
                  {edit && <div className="guild-edit">
                    <label>תג <input value={edit.tag} maxLength={5} style={{ width: 80 }}
                      onChange={e => setEdit({ ...edit, tag: e.target.value })} /></label>
                    <label>באנר
                      <select value={edit.banner} onChange={e => setEdit({ ...edit, banner: e.target.value })}>
                        {BANNERS.map(([id, icon]: any) => <option key={id} value={id}>{icon} {id}</option>)}
                      </select></label>
                    <label>מדיניות הצטרפות
                      <select value={edit.joinPolicy} onChange={e => setEdit({ ...edit, joinPolicy: e.target.value })}>
                        <option value="open">הצטרפות חופשית</option>
                        <option value="request">בקשת הצטרפות</option>
                        <option value="invite">בהזמנה בלבד</option>
                      </select></label>
                    <textarea placeholder="תיאור הקבוצה" value={edit.description} maxLength={300} rows={3}
                      onChange={e => setEdit({ ...edit, description: e.target.value })} />
                    <button className="btn small primary" onClick={() => act(
                      () => api(`/api/guilds/${g.id}`, { method: 'PUT', body: edit }),
                      '⚙️ פרטי הקבוצה עודכנו')}>שמור</button>
                  </div>}
                </>
              )}
            </div>
            <div>
              {isMember ? <>
                <SectionTitle icon="💬">לוח הודעות הקבוצה</SectionTitle>
                <div className="guild-chat" ref={boxRef}>
                  {detail.messages.map((m: any) => m.user_id
                    ? <div key={m.id} className={`bubble ${m.user_id === boot.user.id ? 'mine' : 'theirs'}`}>
                        <b>{m.username}</b><br />{m.body}<small>{timeAgo(m.created_at)}</small></div>
                    : <div key={m.id} className="chat-system">{m.body}</div>)}
                  {detail.messages.length === 0 && <p className="muted center">אין הודעות עדיין — כתוב ראשון!</p>}
                </div>
                <div className="row">
                  <input placeholder={g.muted && !isOfficer ? 'הקבוצה מושתקת — רק קצינים כותבים' : 'הודעה לקבוצה…'}
                    value={msg} style={{ flex: 1 }} maxLength={500}
                    onChange={e => setMsg(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && msg.trim()) {
                        const body = msg; setMsg('');
                        act(() => api(`/api/guilds/${g.id}/messages`, { body: { body } }), 'נשלח');
                      }
                    }} />
                  <button className="btn primary" disabled={!msg.trim()} onClick={() => {
                    const body = msg; setMsg('');
                    act(() => api(`/api/guilds/${g.id}/messages`, { body: { body } }), 'נשלח');
                  }}>שלח</button>
                </div>
                <SectionTitle icon="💰">תרומה לקופת הקבוצה</SectionTitle>
                <p className="muted">קופה: {fmt(g.treasurySilver)}🪙 · {fmt(g.treasuryGold)}⭐ · היתרה שלך {fmt(boot.user.silver)}🪙 {fmt(boot.user.gold)}⭐</p>
                <div className="row wrap">
                  <select value={donate.currency} onChange={e => setDonate({ ...donate, currency: e.target.value })}>
                    <option value="silver">🪙 כסף</option><option value="gold">⭐ זהב</option>
                  </select>
                  <input type="number" min={1} value={donate.amount} style={{ width: 110 }}
                    onChange={e => setDonate({ ...donate, amount: Number(e.target.value) })} />
                  <button className="btn primary" onClick={() => act(
                    () => api(`/api/guilds/${g.id}/donate`, { body: donate }),
                    `💰 תרמת ${fmt(donate.amount)} לקופה!`)}>תרום</button>
                </div>
                {(detail.donations || []).slice(0, 8).map((d: any) => (
                  <div key={d.id} className="history-row">
                    <span>💰</span>
                    <span style={{ flex: 1 }}>{d.trainer_name} תרם {fmt(d.amount)} {d.currency === 'gold' ? '⭐' : '🪙'}</span>
                    <small className="muted">{timeAgo(d.created_at)}</small>
                  </div>
                ))}
              </> : <Empty icon="🛡️" text="הצטרף לקבוצה כדי לראות את לוח ההודעות והקופה" />}
            </div>
          </div>
        </section>
      ) : <>
        {myGuild && (
          <section className="card my-rank-card">
            <b>🛡️ הקבוצה שלי: {myGuild.name} [{myGuild.tag}]</b>
            <span className="muted"> · {myGuild.members} חברים · קופה {fmt(myGuild.treasurySilver)}🪙 {fmt(myGuild.treasuryGold)}⭐</span>
            <button className="btn small primary" style={{ marginInlineStart: 10 }}
              onClick={() => openDetail(myGuild.id)}>פתח את הקבוצה</button>
          </section>
        )}
        {!myGuild && (
          <section className="card guild-create">
            <SectionTitle icon="🛡️">ייסד קבוצה חדשה — {data.createGold}⭐ זהב</SectionTitle>
            <div className="row wrap">
              <input placeholder="שם הקבוצה" value={form.name} maxLength={30}
                onChange={e => setForm({ ...form, name: e.target.value })} />
              <input placeholder="תג (ABC)" value={form.tag} maxLength={5} style={{ width: 90 }}
                onChange={e => setForm({ ...form, tag: e.target.value.toUpperCase() })} />
              <select value={form.banner} onChange={e => setForm({ ...form, banner: e.target.value })}>
                {BANNERS.map(([id, icon]: any) => <option key={id} value={id}>{icon} {id}</option>)}
              </select>
              <select value={form.joinPolicy} onChange={e => setForm({ ...form, joinPolicy: e.target.value })}>
                <option value="open">הצטרפות חופשית</option>
                <option value="request">בקשת הצטרפות</option>
                <option value="invite">בהזמנה בלבד</option>
              </select>
            </div>
            <textarea placeholder="תיאור הקבוצה — מי אתם ומה המטרה?" value={form.description}
              maxLength={300} rows={2} style={{ width: '100%', marginTop: 8 }}
              onChange={e => setForm({ ...form, description: e.target.value })} />
            <button className="btn primary" disabled={form.name.trim().length < 3 || !form.tag}
              onClick={() => act(() => api('/api/guilds', { body: form }),
                '🛡️ הקבוצה נוסדה! אתה המנהיג 👑', false)
                .then((r: any) => r?.guild && openDetail(r.guild.id))}>
              ייסד קבוצה ב־{data.createGold}⭐</button>
            <small className="muted" style={{ display: 'block', marginTop: 6 }}>
              יש לך {fmt(boot.user.gold)}⭐ זהב. אפשר להיות חבר בקבוצה אחת בלבד.</small>
          </section>
        )}
        <SectionTitle icon="🏆">לוח הקבוצות</SectionTitle>
        {(data.guilds || []).length === 0 && (
        <Empty icon="shield" text="עוד אין קבוצות בעולם — ייסד את הראשונה, הזמן חברים ובנה קופה משותפת.">
          <button className="btn primary" onClick={() => {
            const el = document.querySelector('.guild-create input, .guild-create') as HTMLElement;
            el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); el?.focus?.();
          }}>ייסד קבוצה ראשונה</button>
        </Empty>)}
        <div className="tiles gym-tiles">
          {(data.guilds || []).map((guild: any, i: number) => (
            <section key={guild.id} className={`card gym-card guild-card banner-${guild.banner}`}>
              <div className="row-between">
                <b>{i === 0 ? '👑 ' : ''}{BANNER_ICON[guild.banner] || '🛡️'} {guild.name} [{guild.tag}]</b>
                <span className="muted">#{i + 1}</span>
              </div>
              <small className="muted" style={{ display: 'block' }}>
                מנהיג {guild.leaderName} · {guild.members}/{data.maxMembers} חברים · {guild.joinPolicyHe}
                {guild.muted ? ' · 🔇 מושתקת' : ''}</small>
              <p className="thread-preview">{guild.description || '—'}</p>
              <small className="muted">קופה: {fmt(guild.treasurySilver)}🪙 {fmt(guild.treasuryGold)}⭐</small>
              <button className="btn" onClick={() => openDetail(guild.id)}>
                {guild.myRole ? 'פתח את הקבוצה שלי' : 'צפה בקבוצה'}</button>
            </section>
          ))}
        </div>
      </>}
    </div>
  );
}
