// Round-4 client: guilds (קבוצות) — create/join/request/invite, roles,
// members, guild chat board, treasury donations, guild leaderboard.
// Redesign round 4 (community): hero banner, banner-disc identity, living
// guild cards, treasury panel, message bubbles, designed pagination.
import React, { useEffect, useRef, useState } from 'react';
import {
  api, fmt, timeAgo, Empty, ProfileAvatar, confirmDialog, PageHero, HeroChip,
  Icon, CurrencyIcon, itemSprite, artwork,
} from './lib';
import { GuidePager } from './views-round2';
import {
  BannerDisc, bannerMeta, BANNER_META, Head, PriceTag, DeviceChip, usePaged,
} from './views-community';

const BANNERS = Object.keys(BANNER_META);

function BannerPicker({ value, onChange }: any) {
  return (
    <div className="r4-banner-pick" role="radiogroup" aria-label="באנר הקבוצה">
      {BANNERS.map(id => (
        <button key={id} type="button" role="radio" aria-checked={value === id}
          className={value === id ? 'active' : ''} title={bannerMeta(id)[2]}
          onClick={() => onChange(id)}>
          <BannerDisc banner={id} size={42} />
        </button>
      ))}
    </div>
  );
}
const roleMeta = (role: string) => role === 'leader'
  ? ['מנהיג', 'crown', '#ffb020'] : role === 'officer'
  ? ['קצין', 'star', '#57b6ff'] : ['חבר', 'team', '#35b26f'];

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
  const guildsPaged = usePaged(data?.guilds || [], 9, String((data?.guilds || []).length));
  const membersPaged = usePaged(detail?.members || [], 12,
    String(detail?.guild?.id || '') + ':' + (detail?.members?.length || 0));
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
  const sendMsg = () => {
    if (!msg.trim()) return;
    const body = msg; setMsg('');
    act(() => api(`/api/guilds/${g.id}/messages`, { body: { body } }), 'נשלח');
  };
  return (
    <div className="r3-page r4-page">
      <PageHero theme="guilds" kicker="קהילה · גילדות מאמנים" title="קבוצות"
        sub="חברים, צ׳אט קבוצה, קופה משותפת ולוח קבוצות — בנה את הצוות שלך בעולם.">
        <HeroChip img={artwork(681)} hot>{(data.guilds || []).length} קבוצות בעולם</HeroChip>
        {myGuild
          ? <HeroChip icon="shield">הקבוצה שלי: {myGuild.name} [{myGuild.tag}]</HeroChip>
          : <HeroChip img={itemSprite('star-piece')}>ייסוד קבוצה: {data.createGold} זהב</HeroChip>}
        <HeroChip icon="team">עד {data.maxMembers} חברים בקבוצה</HeroChip>
      </PageHero>
      {data.enabled === false && (
        <p className="locked-note"><Icon name="lock" size={15} /> קבוצות כבויות כרגע על ידי ההנהלה.</p>)}
      {(data.myRequests || []).length > 0 && (
        <section className="card r4-panel">
          <Head icon="mail" color="#e6a700" sub="הזמנות ובקשות שמחכות">הבקשות וההזמנות שלי</Head>
          {data.myRequests.map((r: any) => (
            <div key={r.id} className="history-row r4-history-row">
              <span className="r3-disc sm" style={{ ['--cat' as any]: '#e6a700' }}>
                <img src={artwork(681)} alt="" style={{ width: 36, height: 36 }} /></span>
              <span style={{ flex: 1 }}>{r.kind === 'invite'
                ? <>הוזמנת לקבוצה <b>{r.guildName}</b></>
                : <>בקשת הצטרפות ל<b>{r.guildName}</b> — ממתין לאישור</>}</span>
              {r.kind === 'invite' && <>
                <button className="btn small primary" onClick={() => act(
                  () => api(`/api/guilds/requests/${r.id}/respond`, { body: { accept: true } }),
                  'הצטרפת לקבוצה!', false).then(() => openDetail(r.guildId))}>הצטרף</button>
                <button className="btn small ghost" onClick={() => act(
                  () => api(`/api/guilds/requests/${r.id}/respond`, { body: { accept: false } }),
                  'ההזמנה נדחתה', false)}>דחה</button>
              </>}
            </div>
          ))}
        </section>
      )}
      {detail && g ? (
        <section className="card r4-panel">
          <button className="link-btn r4-back-btn" onClick={() => { setDetail(null); load(); }}>
            <Icon name="compass" size={15} /> חזרה ללוח הקבוצות</button>
          <div className="r4-stall-hero r4-guild-hero" style={{ ['--cat' as any]: bannerMeta(g.banner)[1], marginTop: 10 }}>
            <span className="r4-stall-ghost" aria-hidden>
              <img src={bannerMeta(g.banner)[0]} alt="" loading="lazy"
                onError={(e: any) => { e.currentTarget.style.display = 'none'; }} /></span>
            <div className="r4-stall-main">
              <BannerDisc banner={g.banner} size={92} />
              <div className="r4-stall-text">
                <span className="r3-kicker dark">קבוצת מאמנים · [{g.tag}]</span>
                <h3>{g.name}
                  {g.muted && <span className="chip locked-chip"><Icon name="lock" size={12} /> מושתקת</span>}</h3>
                <p>{g.description || 'אין תיאור לקבוצה עדיין.'}</p>
                <div className="r4-stall-chips">
                  <span className="r3-chip light"><Icon name="crown" size={14} /> מנהיג: {g.leaderName}</span>
                  <span className="r3-chip light"><Icon name="team" size={14} /> {g.members}/{data.maxMembers} חברים</span>
                  <span className="r3-chip light"><Icon name="shield" size={14} /> {g.joinPolicyHe}</span>
                  {g.myRole && <span className="r3-chip hot">
                    <Icon name={roleMeta(g.myRole)[1]} size={14} /> התפקיד שלי: {roleMeta(g.myRole)[0]}</span>}
                </div>
                <div className="r3-bar r4-cap-bar" style={{ ['--cat' as any]: bannerMeta(g.banner)[1] }}>
                  <i style={{ width: Math.min(100, g.members / Math.max(1, data.maxMembers) * 100) + '%' }} />
                </div>
              </div>
              <div className="r4-guild-hero-side">
                <span className="r4-treasury-box">
                  <small><Icon name="gift" size={13} /> קופת הקבוצה</small>
                  <PriceTag currency="silver" amount={g.treasurySilver} />
                  <PriceTag currency="gold" amount={g.treasuryGold} />
                </span>
                {!isMember && !myGuild && (
                  <button className="btn primary" onClick={() => act(
                    () => api(`/api/guilds/${g.id}/join`, { body: {} }),
                    g.joinPolicy === 'request' ? 'הבקשה נשלחה לקציני הקבוצה' : 'הצטרפת לקבוצה!')}>
                    <Icon name="shield" size={15} />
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
          </div>
          <div className="guild-layout r4-guild-layout">
            <div>
              <Head icon="team" color={bannerMeta(g.banner)[1]}
                sub={`${detail.members.filter((m: any) => m.online).length} מחוברים עכשיו`}>
                חברי הקבוצה ({detail.members.length})</Head>
              {membersPaged.slice.map((m: any) => {
                const [roleHe, roleIcon, roleColor] = roleMeta(m.role);
                return (
                <div key={m.id} className={`history-row r4-history-row r4-member-row ${m.me ? 'me' : ''}`}>
                  <span className="r4-convo-avatar">
                    <ProfileAvatar boot={boot} user={m} size={44} />
                    {m.online && <i className="avatar-online" />}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <button className="profile-link" onClick={() => openProfile(m.username)}>
                      <b>{m.trainer_name}{m.me ? ' (אני)' : ''}</b></button>
                    <small className="muted" style={{ display: 'block' }}>
                      <span className="r4-role-tag" style={{ ['--cat' as any]: roleColor }}>
                        <Icon name={roleIcon} size={11} /> {m.roleHe || roleHe}</span>
                      {' '}דרגה {m.level}{m.title ? ` · ${m.title}` : ''}{' '}
                      <DeviceChip device={m.device} />
                    </small>
                  </span>
                  {isLeader && !m.me && (
                    <span className="row r4-member-actions">
                      {m.role === 'member' && <button className="btn small" onClick={() => act(
                        () => api(`/api/guilds/${g.id}/role`, { body: { userId: m.id, role: 'officer' } }),
                        `${m.trainer_name} קודם לקצין`)}>קדם לקצין</button>}
                      {m.role === 'officer' && <button className="btn small ghost" onClick={() => act(
                        () => api(`/api/guilds/${g.id}/role`, { body: { userId: m.id, role: 'member' } }),
                        `${m.trainer_name} חזר להיות חבר`)}>הורד לחבר</button>}
                      <button className="btn small ghost" onClick={async () => {
                        if (await confirmDialog(`להעביר את המנהיגות ל־${m.trainer_name}?`, { confirmText: 'העבר' }))
                          act(() => api(`/api/guilds/${g.id}/role`, { body: { userId: m.id, role: 'leader' } }),
                            `${m.trainer_name} הוא המנהיג החדש`);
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
                );
              })}
              <GuidePager page={membersPaged.page} pages={membersPaged.pages}
                total={detail.members.length} perPage={membersPaged.perPage}
                setPage={membersPaged.setPage} color={bannerMeta(g.banner)[1]} />
              {isOfficer && (
                <>
                  <Head icon="mail" color="#57b6ff">הזמן שחקן</Head>
                  <div className="row wrap">
                    <select value={inviteSel} onChange={e => setInviteSel(e.target.value)}>
                      <option value="">בחר שחקן…</option>
                      {players.map(p => <option key={p.id} value={p.id}>{p.online ? 'מחובר · ' : ''}{p.trainer_name} (דרגה {p.level})</option>)}
                    </select>
                    <button className="btn small primary" disabled={!inviteSel} onClick={() => act(
                      () => api(`/api/guilds/${g.id}/invite`, { body: { userId: inviteSel } }),
                      'ההזמנה נשלחה')}><Icon name="mail" size={14} /> שלח הזמנה</button>
                  </div>
                  {(detail.requests || []).length > 0 && <>
                    <Head icon="bell" color="#ffb020">בקשות הצטרפות</Head>
                    {detail.requests.filter((r: any) => r.kind === 'request').map((r: any) => (
                      <div key={r.id} className="history-row r4-history-row">
                        <span style={{ flex: 1 }}><b>{r.trainerName}</b> <small className="muted">דרגה {r.level}</small></span>
                        <button className="btn small primary" onClick={() => act(
                          () => api(`/api/guilds/requests/${r.id}/respond`, { body: { accept: true } }),
                          `${r.trainerName} הצטרף לקבוצה`)}>אשר</button>
                        <button className="btn small ghost" onClick={() => act(
                          () => api(`/api/guilds/requests/${r.id}/respond`, { body: { accept: false } }),
                          'הבקשה נדחתה')}>דחה</button>
                      </div>
                    ))}
                  </>}
                  <Head icon="gear" color="#54709e">ניהול קבוצה</Head>
                  {edit && <div className="guild-edit r4-guild-edit">
                    <label>תג <input value={edit.tag} maxLength={5} style={{ width: 80 }}
                      onChange={e => setEdit({ ...edit, tag: e.target.value })} /></label>
                    <label>באנר
                      <BannerPicker value={edit.banner}
                        onChange={(banner: string) => setEdit({ ...edit, banner })} /></label>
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
                      'פרטי הקבוצה עודכנו')}><Icon name="check" size={14} /> שמור</button>
                  </div>}
                </>
              )}
            </div>
            <div>
              {isMember ? <>
                <Head icon="chat" color={bannerMeta(g.banner)[1]}>לוח הודעות הקבוצה</Head>
                <div className="guild-chat r4-guild-chat" ref={boxRef}>
                  {detail.messages.map((m: any) => m.user_id
                    ? <div key={m.id} className={`bubble r4-bubble ${m.user_id === boot.user.id ? 'mine' : 'theirs'}`}>
                        <b className="r4-bubble-name">{m.username}</b>
                        <span className="r4-bubble-text">{m.body}</span>
                        <small>{timeAgo(m.created_at)}</small></div>
                    : <div key={m.id} className="chat-system r4-chat-system light">
                        <Icon name="sparkle" size={13} /> <span>{m.body}</span></div>)}
                  {detail.messages.length === 0 && (
                    <div className="r4-thread-empty">
                      <BannerDisc banner={g.banner} size={72} />
                      <b>אין הודעות עדיין</b>
                      <small className="muted">כתוב ראשון לקבוצה!</small>
                    </div>)}
                </div>
                <div className="row r4-compose">
                  <input placeholder={g.muted && !isOfficer ? 'הקבוצה מושתקת — רק קצינים כותבים' : 'הודעה לקבוצה…'}
                    value={msg} style={{ flex: 1 }} maxLength={500}
                    onChange={e => setMsg(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') sendMsg(); }} />
                  <button className="btn primary" disabled={!msg.trim()} onClick={sendMsg}>
                    <Icon name="mail" size={15} /> שלח</button>
                </div>
                <Head icon="gift" color="#ffb020" sub="תרומות מחזקות את הקבוצה">תרומה לקופת הקבוצה</Head>
                <div className="r4-treasury-panel">
                  <span className="r4-treasury-box big">
                    <small>קופת הקבוצה</small>
                    <PriceTag currency="silver" amount={g.treasurySilver} big />
                    <PriceTag currency="gold" amount={g.treasuryGold} big />
                  </span>
                  <span className="r4-balance-row">
                    <span className="r3-chip light"><CurrencyIcon kind="silver" size={15} /> היתרה שלי {fmt(boot.user.silver)}</span>
                    <span className="r3-chip light"><CurrencyIcon kind="gold" size={15} /> {fmt(boot.user.gold)}</span>
                  </span>
                  <div className="row wrap">
                    <select value={donate.currency} onChange={e => setDonate({ ...donate, currency: e.target.value })}>
                      <option value="silver">כסף</option><option value="gold">זהב</option>
                    </select>
                    <input type="number" min={1} value={donate.amount} style={{ width: 110 }}
                      onChange={e => setDonate({ ...donate, amount: Number(e.target.value) })} />
                    <button className="btn primary" onClick={() => act(
                      () => api(`/api/guilds/${g.id}/donate`, { body: donate }),
                      `תרמת ${fmt(donate.amount)} לקופה!`)}>
                      <Icon name="gift" size={15} /> תרום</button>
                  </div>
                </div>
                {(detail.donations || []).slice(0, 8).map((d: any) => (
                  <div key={d.id} className="history-row r4-history-row">
                    <span className="r4-dir-badge in"><Icon name="gift" size={16} /></span>
                    <span style={{ flex: 1 }}>{d.trainer_name} תרם{' '}
                      <PriceTag currency={d.currency} amount={d.amount} plus /></span>
                    <small className="muted">{timeAgo(d.created_at)}</small>
                  </div>
                ))}
              </> : <Empty icon="shield" text="הצטרף לקבוצה כדי לראות את לוח ההודעות והקופה" />}
            </div>
          </div>
        </section>
      ) : <>
        {myGuild && (
          <section className="r4-my-rank" style={{ ['--cat' as any]: bannerMeta(myGuild.banner)[1] }}>
            <BannerDisc banner={myGuild.banner} size={58} />
            <div className="r4-my-rank-text">
              <b>הקבוצה שלי: {myGuild.name} [{myGuild.tag}]</b>
              <small>{myGuild.members} חברים · קופה {fmt(myGuild.treasurySilver)} כסף · {fmt(myGuild.treasuryGold)} זהב</small>
            </div>
            <button className="btn primary" onClick={() => openDetail(myGuild.id)}>
              <Icon name="shield" size={15} /> פתח את הקבוצה</button>
          </section>
        )}
        {!myGuild && (
          <section className="card guild-create r4-panel r4-guild-create">
            <Head icon="shield" color="#e6a700"
              sub={`עלות ייסוד: ${data.createGold} זהב · יש לך ${fmt(boot.user.gold)} זהב · חברות בקבוצה אחת בלבד`}>
              ייסד קבוצה חדשה</Head>
            <div className="r4-create-preview" style={{ ['--cat' as any]: bannerMeta(form.banner)[1] }}>
              <BannerDisc banner={form.banner} size={72} />
              <div>
                <b>{form.name.trim() || 'שם הקבוצה שלך'} {form.tag && <span className="r3-chip light">[{form.tag}]</span>}</b>
                <small className="muted">{form.description.trim() || 'ככה תיראה הקבוצה שלך בלוח הקבוצות'}</small>
              </div>
            </div>
            <div className="row wrap">
              <input placeholder="שם הקבוצה" value={form.name} maxLength={30}
                onChange={e => setForm({ ...form, name: e.target.value })} />
              <input placeholder="תג (ABC)" value={form.tag} maxLength={5} style={{ width: 90 }}
                onChange={e => setForm({ ...form, tag: e.target.value.toUpperCase() })} />
              <select value={form.joinPolicy} onChange={e => setForm({ ...form, joinPolicy: e.target.value })}>
                <option value="open">הצטרפות חופשית</option>
                <option value="request">בקשת הצטרפות</option>
                <option value="invite">בהזמנה בלבד</option>
              </select>
            </div>
            <label className="r4-banner-label">באנר הקבוצה
              <BannerPicker value={form.banner}
                onChange={(banner: string) => setForm({ ...form, banner })} /></label>
            <textarea placeholder="תיאור הקבוצה — מי אתם ומה המטרה?" value={form.description}
              maxLength={300} rows={2} style={{ width: '100%', marginTop: 8 }}
              onChange={e => setForm({ ...form, description: e.target.value })} />
            <button className="btn primary big-btn" disabled={form.name.trim().length < 3 || !form.tag}
              onClick={() => act(() => api('/api/guilds', { body: form }),
                'הקבוצה נוסדה! אתה המנהיג', false)
                .then((r: any) => r?.guild && openDetail(r.guild.id))}>
              <Icon name="crown" size={17} /> ייסד קבוצה ב־{data.createGold} זהב</button>
          </section>
        )}
        <Head icon="trophy" color="#e6a700" sub="מדורגות לפי גודל וקופה">לוח הקבוצות</Head>
        {(data.guilds || []).length === 0 && (
        <Empty icon="shield" text="עוד אין קבוצות בעולם — ייסד את הראשונה, הזמן חברים ובנה קופה משותפת.">
          <button className="btn primary" onClick={() => {
            const el = document.querySelector('.guild-create input, .guild-create') as HTMLElement;
            el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); el?.focus?.();
          }}>ייסד קבוצה ראשונה</button>
        </Empty>)}
        <div className="tiles gym-tiles r4-guild-tiles">
          {guildsPaged.slice.map((guild: any, idx: number) => {
            const place = guildsPaged.page * 0 + (guildsPaged.page - 1) * guildsPaged.perPage + idx;
            const color = bannerMeta(guild.banner)[1];
            return (
            <section key={guild.id} className={`r3-living r4-guild-card ${guild.myRole ? 'mine' : ''}`}
              style={{ ['--cat' as any]: color, animationDelay: `${Math.min(idx, 8) * 45}ms` }}>
              {place === 0 && <span className="r3-ribbon gold-ribbon">מובילה</span>}
              {guild.myRole && place !== 0 && <span className="r3-ribbon done">הקבוצה שלי</span>}
              <div className="r4-guild-card-head">
                <BannerDisc banner={guild.banner} size={66} />
                <span className="r3-card-title">
                  <b>{place === 0 && <Icon name="crown" size={16} />} {guild.name} [{guild.tag}]</b>
                  <small>מנהיג {guild.leaderName} · {guild.joinPolicyHe}
                    {guild.muted ? ' · מושתקת' : ''}</small>
                </span>
                <span className="r4-rank-num big">#{place + 1}</span>
              </div>
              <p className="thread-preview r4-guild-desc">{guild.description || '—'}</p>
              <div className="r4-guild-meta">
                <span className="r3-chip light"><Icon name="team" size={13} /> {guild.members}/{data.maxMembers} חברים</span>
                <PriceTag currency="silver" amount={guild.treasurySilver} />
                <PriceTag currency="gold" amount={guild.treasuryGold} />
              </div>
              <div className="r3-bar" style={{ ['--cat' as any]: color }}>
                <i style={{ width: Math.min(100, guild.members / Math.max(1, data.maxMembers) * 100) + '%' }} />
              </div>
              <button className="btn r3-cta" onClick={() => openDetail(guild.id)}>
                <Icon name="shield" size={15} />
                {guild.myRole ? 'פתח את הקבוצה שלי' : 'צפה בקבוצה'}</button>
            </section>
            );
          })}
        </div>
        <GuidePager page={guildsPaged.page} pages={guildsPaged.pages}
          total={(data.guilds || []).length} perPage={guildsPaged.perPage}
          setPage={guildsPaged.setPage} color="#e6a700" />
      </>}
    </div>
  );
}
