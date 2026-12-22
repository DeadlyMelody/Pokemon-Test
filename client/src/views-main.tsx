// Home, battle, team/PC, center screens.
import React, { useEffect, useRef, useState } from 'react';
import {
  api, TYPE_HE, TYPE_COLOR, STAT_HE, STAT_SHORT, STATUS_HE, pname, speciesName, sprite, artwork,
  moveHe, fmt, timeAgo, moodOf, ivJudge, evoText, itemIcon,
  TypeBadges, HpBar, ExpBar, GradeBadge, PokeCard, SectionTitle, Empty, Modal, Pokeball, TRAINERS, trainerSrc, bootCharacters, characterSrc, ItemIcon, fmtDate, trainerSprite, richTextOf } from './lib';
import { ASSETS } from './assets';

export function Home({ ctx }: any) {
  const { boot, go, refresh, say } = ctx;
  const u = boot.user;
  const ace = [...boot.team].sort((a: any, b: any) => b.level - a.level || b.ivPercent - a.ivPercent)[0];
  const [rarity, setRarity] = useState('all');
  const [trainer, setTrainer] = useState(trainerSrc(boot));
  const [quests, setQuests] = useState<any[]>([]);
  const [news, setNews] = useState<any[]>([]);
  useEffect(() => {
    api('/api/town/quests').then(r => setQuests(r.quests)).catch(() => {});
    api('/api/news').then(r => setNews(r.news.slice(0, 3))).catch(() => {});
  }, []);
  const catches = (boot.recentCatches || []).filter((c: any) => rarity === 'all' || c.rarity === rarity);
  const hour = new Date().getHours();
  const greet = hour < 5 ? 'לילה טוב' : hour < 12 ? 'בוקר טוב' : hour < 17 ? 'צהריים טובים' : hour < 21 ? 'ערב טוב' : 'לילה טוב';
  const steps = [
    { label: 'צא לקרב ראשון', done: (u.stats.wins || 0) > 0, view: 'battle', icon: '⚔️' },
    { label: 'תפוס פוקימון', done: (u.stats.catches || 0) > 0, view: 'battle', icon: '🔴' },
    { label: 'אסוף פרס יומי', done: !boot.dailyAvailable, view: 'town', icon: '🎁' },
    { label: 'לטף את הצוות', done: (u.stats.pets || 0) > 0, view: 'team', icon: '💛' },
    { label: 'נצח במכון', done: u.badges.length > 0, view: 'gyms', icon: '🏅' },
    { label: 'השלם משימה יומית', done: quests.some(q => q.claimed), view: 'town', icon: '📋' },
  ];
  const next = steps.find(s => !s.done);
  const tiles: any[] = [
    ['battle','🌿','קרב פראי','8 אזורים, תפיסה ושייני','#3ddc84'],
    ['team','👥','הצוות ו-PC','IV, טבע, אושר והתפתחויות','#ff5a3c'],
    ['center','🏥','פוקי־סנטר','ריפוי מלא וחינם','#ff6eb4'],
    ['shop','🛒','פוקי־מארט','כדורים, שיקויים ואבנים','#ffb020'],
    ['gyms','🏟️','מכונים וליגה','8 תגים, Elite Four ואלוף','#4da3ff'],
    ['trainers','🥋','זירת מאמנים','מאמן נודד מתחלף כל שעה','#b06ee8'],
    ['pvp','🆚','קרב שחקנים','מול צוותים אמיתיים של שחקנים','#e64980'],
    ['market','🏪','השוק','קנה ומכור מול שחקנים','#f7d02c'],
    ['trade','🔄','מסחר','החלפות דו־צדדיות','#96d9d6'],
    ['farm','🌾','החווה','פירות, מיץ וביצים בוקעות','#7ac74c'],
    ['town','🏛️','העירייה','פרס יומי, גלגל ומשימות','#e2bf65'],
    ['pokedex','📕','פוקידקס','1,025 מינים וגלובל סטטס','#d63a2a'],
  ];
  const w = boot.weather;
  return (
    <div className="home-wrap">
      <section className="stage">
        <div className="stage-sun" aria-hidden />
        <img className="stage-trainer" src={trainer} alt="דמות המאמן שלך" />
        {ace && <img className="stage-buddy" src={ace.artwork || ace.sprite} alt={pname(ace)}
          onClick={() => go('team')} title={`${pname(ace)} · ${moodOf(ace).label}`} />}
        <div className="profile-panel">
          <h3>{u.trainerName} <span className="vip-tag">VIP</span></h3>
          <small>{greet} 👋 · {u.region} · דרגה {u.level} · תגים {u.badges.length}/8</small>
          <div className="xp-line">
            <span>XP <bdi dir="ltr">{fmt(u.xp)} / {fmt(u.xpNext)}</bdi></span>
            <div className="progress gold"><i style={{ width: Math.min(100, u.xp / u.xpNext * 100) + '%' }} /></div>
            <small className="muted">עוד {fmt(Math.max(0, u.xpNext - u.xp))} XP לדרגה הבאה</small>
          </div>
          <div className="stat-pills">
            <span>📕 {boot.caughtCount ?? '—'}<small>פוקידקס</small></span>
            <span>{u.badges.length}/8<small>תגים</small></span>
            <span>🏆 {u.stats.wins || 0}<small>ניצחונות</small></span>
            <span>🎯 {u.stats.catches || 0}<small>תפיסות</small></span>
          </div>
          {ace && <div className="ace-line" onClick={() => go('team')}>
            <b>⭐ {pname(ace)}{ace.shiny ? ' ✨' : ''}</b>
            <span className="muted">רמה {ace.level} · {moodOf(ace).icon} {moodOf(ace).label}</span>
            <HpBar hp={ace.hp} max={ace.maxHp} />
          </div>}
          <div className="trainer-picker" title="בחר דמות מאמן">
            {bootCharacters(boot).map((t: any) => (
              <button key={t.id} className={trainer === characterSrc(t) ? 'active' : ''} aria-label={t.label} title={t.label}
                onClick={async () => {
                  setTrainer(characterSrc(t));
                  const m = /^trainer-(\d)$/.exec(t.id); if (m) localStorage.setItem('trainerIdx', m[1]);
                  try { await api('/api/profile/avatar', { body: { characterId: t.id } }); refresh(); }
                  catch (e: any) { say(e.message); }
                }}>
                <img src={characterSrc(t)} alt={t.label} loading="lazy" onError={(e: any) => { e.currentTarget.parentElement.style.display = 'none'; }} />
              </button>
            ))}
          </div>
        </div>
        <div className="stage-pills">
          <span className="pill money">🪙 {fmt(u.silver)}</span>
          <span className="pill money gold">⭐ {u.gold}</span>
          <span className="pill money candy">🍬 {u.candies}</span>
          <div className="stage-icons">
            <button title="הודעות" onClick={() => go('messages')}>✉️{boot.unreadMessages > 0 && <em className="count-tag">{boot.unreadMessages}</em>}</button>
            <button title="פרס יומי" onClick={() => go('town')}>🎁{boot.dailyAvailable && <em className="count-tag">!</em>}</button>
            <button title="משימות" onClick={() => go('town')}>📋</button>
            <button title="התראות" onClick={() => go('profile')}>🔔</button>
          </div>
        </div>
        <button className="cta-arena" onClick={() => go('battle')}>אתגר לקרב זירה</button>
        {boot.dailyAvailable && <button className="cta-daily" onClick={() => go('town')}>🎁 פרס יומי מחכה</button>}
      </section>

      <div className="team-strip-head">
        <h3>הקבוצה שלי ({boot.team.length}/6{boot.pcCount ? ` · עוד ${boot.pcCount} ב-PC` : ''})</h3>
        <button className="link-btn" onClick={() => go('team')}>לניהול הצוות ←</button>
      </div>
      <div className="team-strip">
        {boot.team.map((p: any) => <PokeCard key={p.id} p={p} onClick={() => go('team')} />)}
        {Array.from({ length: 6 - boot.team.length }).map((_, i) => (
          <button key={i} className="poke-card empty-slot" onClick={() => go('battle')}><span>＋</span><small>צא לתפוס!</small></button>
        ))}
      </div>
      <div className="home-bottom-row">
        <button className="chat-strip" onClick={() => go('forum')}>💬 צ׳אט ופורום שחקנים · מישהו לקרב חברותי?</button>
        <span className="online-strip">מחוברים <b>{boot.online}</b></span>
      </div>

      <div className="home-grid">
      <div className="home-main">
        {w && (
          <section className="weather-card">
            <span className="weather-icon">{w.icon}</span>
            <div><b>מזג האוויר היום: {w.he}</b><small>{w.desc} · בכל האזורים</small></div>
            <span className="type" style={{ background: TYPE_COLOR[w.type] }}>{TYPE_HE[w.type]} +20%</span>
          </section>
        )}

        {news.length > 0 && (
          <section className="card home-news">
            <SectionTitle icon="📰" action={<button className="link-btn" onClick={() => go('news')}>כל החדשות ←</button>}>חדשות אחרונות</SectionTitle>
            {news.map((n, i) => (
              <button key={n.id} className="home-news-item" onClick={() => go('news')}>
                <span className="home-news-date">{i === 0 ? '🆕' : '📰'} {fmtDate(n.created_at)}</span>
                <b>{n.title}</b>
                <small>{richTextOf(n.body).slice(0, 140)}</small>
              </button>
            ))}
          </section>
        )}

        <section className="card">
          <SectionTitle icon="🏡">הבית של הצוות</SectionTitle>
          <div className="home-scene">
            <div className="scene-sun" /><div className="scene-hills" />
            {boot.team.map((p: any, i: number) => (
              <div key={p.id} className="wanderer" style={{ left: `${6 + i * 15}%`, animationDelay: `${i * 1.3}s`, animationDuration: `${7 + i}s` }}
                title={`${pname(p)} · ${moodOf(p).label}`} onClick={() => go('team')}>
                <span className="mood-bubble">{moodOf(p).icon}</span>
                <img src={p.sprite} alt={pname(p)} />
                <small>{pname(p)}</small>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <SectionTitle icon="🧭">הצעדים הראשונים שלך</SectionTitle>
          <div className="progress"><i style={{ width: (steps.filter(s => s.done).length / steps.length * 100) + '%' }} /></div>
          <div className="steps-grid">
            {steps.map(s => (
              <button key={s.label} className={`step ${s.done ? 'done' : ''}`} onClick={() => go(s.view)}>
                <span>{s.done ? '✅' : s.icon}</span>{s.label}
              </button>
            ))}
          </div>
          {next && <button className="btn primary" onClick={() => go(next.view)}>הצעד הבא: {next.label} ←</button>}
        </section>

        {quests.length > 0 && (
          <section className="card">
            <SectionTitle icon="📋" action={<button className="link-btn" onClick={() => go('town')}>לכל המשימות ←</button>}>משימות היום</SectionTitle>
            {quests.slice(0, 3).map(q => (
              <div key={q.id} className="quest-row">
                <span>{q.claimed ? '✅' : q.progress >= q.goal ? '🎁' : '○'} {q.he}</span>
                <div className="progress"><i style={{ width: (q.progress / q.goal * 100) + '%' }} /></div>
                <span className="muted">{q.progress}/{q.goal} · +{q.reward}🪙</span>
              </div>
            ))}
          </section>
        )}

        <div className="tiles">
          {tiles.map(([id, icon, label, sub, color]: any) => (
            <button key={label} className="tile" style={{ borderInlineStartColor: color }} onClick={() => go(id)}>
              <span className="tile-icon" style={{ background: color + '2e' }}>{icon}</span>
              <span><b>{label}</b><small>{sub}</small></span>
            </button>
          ))}
        </div>

      </div>

      <aside className="card feed">
        <SectionTitle icon="🎯">תפיסות אחרונות בשרת</SectionTitle>
        <div className="chips">
          {[['all','הכול'],['shiny','✨ שייני'],['legendary','👑 אגדי'],['rare','💜 נדיר'],['uncommon','💙 לא נפוץ'],['common','נפוץ']].map(([id, label]: any) => (
            <button key={id} className={`chip btn-chip ${rarity === id ? 'active' : ''}`} onClick={() => setRarity(id)}>{label}</button>
          ))}
        </div>
        {catches.length === 0 && <Empty icon="🌿" text="עדיין אין תפיסות בקטגוריה הזו… היה הראשון!" />}
        {catches.map((c: any, i: number) => (
          <div key={i} className={`catch-row rarity-${c.rarity}`}>
            <img src={c.sprite || sprite(c.species_id, !!c.shiny)} alt="" />
            <span>
              <b>{speciesName(c)}</b> רמה {c.level}{c.shiny ? ' ✨' : ''}
              <small>{c.trainer_name} · {timeAgo(c.caught_at)}</small>
            </span>
            <span className={`rarity-tag rarity-${c.rarity}`}>{c.rarity === 'shiny' ? 'שייני' : c.rarity === 'legendary' ? 'אגדי' : c.rarity === 'rare' ? 'נדיר' : c.rarity === 'uncommon' ? 'לא נפוץ' : 'נפוץ'}</span>
          </div>
        ))}
        <div className="feed-foot muted">🟢 {boot.online} מאמנים מחוברים עכשיו · מאגר מינים {boot.speciesSynced}/1025 מסונכרן</div>
      </aside>
      </div>
    </div>
  );
}

// ---------------- Battle ----------------
const ZONE_ART: any = {
  meadow: ['🌿', ASSETS.bgField],
  lake: ['🌊', ASSETS.bgBeach],
  beach: ['🏖️', ASSETS.bgBeach],
  cave: ['🪨', ASSETS.bgMountain],
  haunted: ['👻', ASSETS.bgNight],
  volcano: ['🌋', ASSETS.bgDesert],
  dojo: ['🥋', ASSETS.bgCity],
  snow: ['🏔️', ASSETS.bgSnow],
};
const zoneBgStyle = (id: string) => {
  const img = ZONE_ART[id]?.[1] || ASSETS.bgField;
  return { backgroundImage: `linear-gradient(180deg, rgba(16,32,74,.08), rgba(16,32,74,.28)), url("${img}")` };
};

export function BattleView({ ctx }: any) {
  const { boot, battle, setBattle, say, refresh, go } = ctx;
  const [zone, setZone] = useState(boot.zones[0].id);
  const [busy, setBusy] = useState(false);
  const [anim, setAnim] = useState('');
  const [result, setResult] = useState<any>(null);
  const [tab, setTab] = useState<'moves' | 'balls' | 'items' | 'switch'>('moves');
  const logRef = useRef<HTMLDivElement>(null);
  useEffect(() => { logRef.current?.scrollTo(0, 99999); }, [battle?.log?.length]);
  useEffect(() => { setTab('moves'); }, [battle?.active?.id]);

  const start = async (path: string, body: any = {}) => {
    setBusy(true); setResult(null);
    try { const r = await api(path, { body }); setBattle(r.battle); }
    catch (e: any) { say(e.message); }
    setBusy(false);
  };
  const act = async (body: any) => {
    if (busy) return;
    setBusy(true);
    const prevOppHp = battle.opponent.hp, prevMyHp = battle.active.hp, prevOppId = battle.opponent.speciesId;
    if (body.action === 'move') setAnim('lunge-player');
    if (body.action === 'catch') setAnim('catching');
    try {
      const r = await api('/api/battle/action', { body });
      if (body.action === 'catch') await new Promise(res => setTimeout(res, 1100));
      if (r.battle) {
        setBattle(r.battle);
        if (r.battle.opponent.hp < prevOppHp && r.battle.opponent.speciesId === prevOppId) setAnim('hurt-opp');
        else if (r.battle.active.hp < prevMyHp) setAnim('hurt-player');
        else setAnim('');
      } else {
        setAnim('');
        setBattle(null);
        setResult({ ...r, zone });
        refresh(); window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (e: any) { say(e.message); setAnim(''); }
    setTimeout(() => setAnim(''), 650);
    setBusy(false);
  };

  if (!battle) {
    const badges = boot.user.badges.length;
    return (
      <div>
        <h2>⚔️ קרב פראי — מפת האזורים</h2>
        {result && (
          <section className={`card result-card ${result.result}`}>
            {result.result === 'won' && <><div className="result-icon">🏆</div><h3>ניצחת!</h3>
              <p>+{fmt(result.rewardSilver || 0)} כסף{result.badge ? ` · קיבלת ${result.badge} 🏅` : ''}</p></>}
            {result.result === 'caught' && result.caught && <><div className="result-icon">🎉</div><h3>תפסת את {pname(result.caught)}!</h3>
              <img className="result-sprite" src={result.caught.sprite} alt="" />
              <p>רמה {result.caught.level} · IV {result.caught.ivPercent}% (דרגה {result.caught.ivGrade}){result.caught.shiny ? ' · ✨ שייני!' : ''} · נשלח ל{result.caught.location === 'team' ? 'צוות' : 'PC'}</p></>}
            {result.result === 'lost' && <><div className="result-icon">😵</div><h3>הצוות התעלף…</h3><p>רוץ לפוקי־סנטר לריפוי חינם.</p></>}
            {result.result === 'fled' && <><div className="result-icon">🏃</div><h3>ברחת בשלום</h3></>}
            {(result.log || []).length > 0 && <div className="battle-log mini">{result.log.slice(-4).map((l: string, i: number) => <div key={i}>{l}</div>)}</div>}
            <div className="row wrap center">
              <button className="btn primary" disabled={busy} onClick={() => start('/api/battle/wild', { zone: result.zone || zone })}>🌿 קרב נוסף באזור</button>
              {result.result === 'lost' && <button className="btn" onClick={() => go('center')}>🏥 לפוקי־סנטר</button>}
              <button className="btn ghost" onClick={() => { setResult(null); go('home'); }}>🏠 הביתה</button>
            </div>
          </section>
        )}
        <div className="zone-grid">
          {boot.zones.map((z: any, i: number) => {
            const needBadges = Math.max(0, i - 2);
            const locked = badges < needBadges;
            const [icon] = ZONE_ART[z.id] || ['🌿'];
            return (
              <button key={z.id} className={`zone-card ${zone === z.id ? 'selected' : ''} ${locked ? 'locked' : ''}`}
                style={zoneBgStyle(z.id)} disabled={locked} onClick={() => setZone(z.id)}>
                <span className="zone-icon">{locked ? '🔒' : icon}</span>
                <b>{z.he}</b>
                <small>רמות <bdi dir="ltr">{z.min}–{z.max}</bdi>{needBadges > 0 ? ` · צריך ${needBadges} תגים` : ' · פתוח'}</small>
                <TypeBadges types={z.types} />
                {(z.examples || []).length > 0 && (
                  <span className="zone-examples">
                    {z.examples.map((ex: any) => (
                      <img key={ex.id} src={ex.sprite} alt={ex.hebrew || ex.name} title={ex.hebrew || ex.name} loading="lazy" />
                    ))}
                  </span>
                )}
                <small className="zone-weather">{locked ? `🔒 נפתח עם ${needBadges} תגים` : `מזג אוויר: ${TYPE_HE[z.weather]} +20%`}</small>
              </button>
            );
          })}
        </div>
        <section className="card">
          <div className="row-between wrap">
            <div>
              <h3>{ZONE_ART[zone]?.[0]} {boot.zones.find((z: any) => z.id === zone)?.he}</h3>
              <p className="muted">סיכוי לשייני 1/256 · סיכוי קטן למפגש אגדי · הורד HP וגרום לסטטוס כדי לתפוס בקלות</p>
            </div>
            <button className="btn primary big-btn" disabled={busy} onClick={() => start('/api/battle/wild', { zone })}>🌿 היכנס לדשא</button>
          </div>
          <SectionTitle icon="👥">הצוות שיוצא לקרב</SectionTitle>
          <div className="poke-grid">{boot.team.map((p: any) => <PokeCard key={p.id} p={p} dim={p.hp <= 0} />)}</div>
          {boot.team.every((p: any) => p.hp <= 0) && (
            <div className="row"><span className="warn">⚠️ כל הצוות מעולף!</span>
              <button className="btn" onClick={() => go('center')}>🏥 רפא בפוקי־סנטר</button></div>
          )}
        </section>
      </div>
    );
  }

  const opp = battle.opponent, active = battle.active;
  const balls = boot.inventory.filter((i: any) => i.kind === 'ball');
  const items = boot.inventory.filter((i: any) => ['heal', 'cure', 'revive'].includes(i.kind));
  const zoneBg = zoneBgStyle(battle.zone?.id || 'meadow');
  const catchChance = battle.canCatch
    ? Math.min(100, Math.round(((3 * opp.maxHp - 2 * opp.hp) / (3 * opp.maxHp)) * 100)) : 0;
  return (
    <div>
      <div className="row-between wrap">
        <h2>{battle.label}</h2>
        <div className="chips">
          {battle.opponentsTotal > 1 && <span className="chip">יריבים שנותרו: {battle.opponentsLeft}/{battle.opponentsTotal}</span>}
          {battle.weather && <span className="chip">{battle.weather.icon} {battle.weather.he}</span>}
          {battle.rewardSilver > 0 && <span className="chip">🏆 פרס: {fmt(battle.rewardSilver)}🪙</span>}
        </div>
      </div>
      {battle.opponentsPreview?.length > 1 && (
        <div className="opp-preview">
          {battle.opponentsPreview.map((o: any, i: number) => (
            <span key={i} className={`opp-slot ${o.fainted ? 'fainted' : ''} ${o.current ? 'current' : ''}`} title={`${speciesName(o)} רמה ${o.level}`}>
              <img src={o.sprite} alt="" />
            </span>
          ))}
        </div>
      )}
      <section className="battle-arena" style={zoneBg} dir="ltr">
        <div className="arena-floor" aria-hidden />
        <div className="battle-log-pill" dir="rtl">{(battle.log || []).slice(-1)[0] || 'תורך לתקוף!'}</div>
        <div className="fighter player" dir="rtl">
          <div className="fighter-info">
            <div className="row-between"><b>{pname(active)} {active.shiny ? '✨' : ''}</b><span className="poke-lvl">Lv.{active.level}</span></div>
            <div className="row wrap tight"><TypeBadges types={active.types} />
              {battle.playerStatus && <span className="status-tag">{STATUS_HE[battle.playerStatus] || battle.playerStatus}</span>}
            </div>
            <HpBar hp={active.hp} max={active.maxHp} big />
            <ExpBar p={active} />
          </div>
          <div className={`sprite-wrap ${anim === 'lunge-player' ? 'lunge' : ''} ${anim === 'hurt-player' ? 'hurt' : ''}`}>
            <img className="battle-sprite" src={active.artwork || active.sprite} alt={pname(active)}
              onError={(e: any) => { e.target.src = active.sprite; }} />
            <div className="platform" aria-hidden />
          </div>
        </div>
        <div className="fighter opponent" dir="rtl">
          <div className="fighter-info">
            <div className="row-between"><b>{pname(opp)} {opp.shiny ? '✨' : ''}</b><span className="poke-lvl">Lv.{opp.level}</span></div>
            <div className="row wrap tight"><TypeBadges types={opp.types} />
              <GradeBadge grade={opp.ivPercent >= 90 ? 'S' : opp.ivPercent >= 75 ? 'A' : opp.ivPercent >= 55 ? 'B' : opp.ivPercent >= 35 ? 'C' : 'D'} pct={opp.ivPercent} />
              {opp.status && <span className="status-tag">{STATUS_HE[opp.status] || opp.status}</span>}
            </div>
            <HpBar hp={opp.hp} max={opp.maxHp} big />
            {battle.canCatch && <small className="catch-hint">🎯 מד תפיסה: {catchChance}%{opp.status ? ' + בונוס סטטוס' : ''}</small>}
          </div>
          <div className={`sprite-wrap ${anim === 'hurt-opp' ? 'hurt' : ''}`}>
            {anim === 'catching' && <span className="throw-ball"><Pokeball size={44} spinning /></span>}
            <img className={`battle-sprite ${opp.ivPercent >= 85 ? 'aura' : ''} ${anim === 'catching' ? 'sucked' : ''}`}
              src={opp.artwork || artwork(opp.speciesId)} alt={pname(opp)}
              onError={(e: any) => { e.target.src = opp.sprite; }} />
            <div className="platform foe" aria-hidden />
          </div>
        </div>
      </section>

      <section className="card battle-controls">
        <div className="tabs">
          <button className={tab === 'moves' ? 'active' : ''} onClick={() => setTab('moves')}>⚔️ מהלכים</button>
          {battle.canCatch && <button className={tab === 'balls' ? 'active' : ''} onClick={() => setTab('balls')}>🔴 כדורים</button>}
          <button className={tab === 'items' ? 'active' : ''} onClick={() => setTab('items')}>🎒 פריטים</button>
          <button className={tab === 'switch' ? 'active' : ''} onClick={() => setTab('switch')}>🔄 החלפה</button>
          {battle.canCatch && <button className="run-btn" disabled={busy} onClick={() => act({ action: 'run' })}>🏃 ברח</button>}
        </div>
        {tab === 'moves' && (
          <div className="move-grid">
            {(battle.moveDetails?.length ? battle.moveDetails : active.moves.map((m: string) => ({ name: m }))).map((m: any) => (
              <button key={m.name} className="move-btn" disabled={busy}
                style={{ borderInlineStartColor: TYPE_COLOR[m.type] || '#888', background: `linear-gradient(135deg, #ffffff, ${(TYPE_COLOR[m.type] || '#888')}30)` }}
                onClick={() => act({ action: 'move', move: m.name })}>
                <span className="move-name">{moveHe(m.name)}</span>
                <span className="move-meta">
                  {m.type && <span className="type" style={{ background: TYPE_COLOR[m.type] }}>{TYPE_HE[m.type] || m.type}</span>}
                  {m.power ? <span>עוצמה {m.power}</span> : <span>סטטוס</span>}
                  {m.accuracy ? <span>דיוק {m.accuracy}%</span> : null}
                  {m.pp ? <span>PP {m.pp}</span> : null}
                  {active.types.includes(m.type) && <span className="stab">STAB</span>}
                </span>
              </button>
            ))}
          </div>
        )}
        {tab === 'balls' && (
          <div className="row wrap">
            {balls.map((b: any) => (
              <button key={b.itemId} className="btn ball-btn" disabled={busy} onClick={() => act({ action: 'catch', itemId: b.itemId })}>
                <ItemIcon item={b} size={40} /> {b.he} <span dir="ltr">×{b.qty}</span><small>{b.en} · כוח ×{b.power}</small>
              </button>
            ))}
            {balls.length === 0 && <Empty icon="🎒" text="אין כדורים בתיק — קנה בפוקי־מארט" />}
          </div>
        )}
        {tab === 'items' && (
          <div className="row wrap">
            {items.map((b: any) => (
              <button key={b.itemId} className="btn ball-btn" disabled={busy || b.kind === 'revive'} onClick={() => act({ action: 'item', itemId: b.itemId })}>
                <ItemIcon item={b} size={40} /> {b.he} <span dir="ltr">×{b.qty}</span><small>{b.en} · {b.desc}</small>
              </button>
            ))}
            {items.length === 0 && <Empty icon="🧪" text="אין פריטי ריפוי בתיק" />}
          </div>
        )}
        {tab === 'switch' && (
          <div className="poke-grid small-grid">
            {boot.team.map((p: any) => (
              <PokeCard key={p.id} p={p} dim={p.hp <= 0 || p.id === active.id}
                onClick={p.hp > 0 && p.id !== active.id && !busy ? () => act({ action: 'switch', switchTo: p.id }) : undefined} />
            ))}
          </div>
        )}
        <div className="battle-log" ref={logRef}>
          {(battle.log || []).map((l: string, i: number) => <div key={i} className={i === battle.log.length - 1 ? 'last' : ''}>{l}</div>)}
        </div>
      </section>
    </div>
  );
}

// ---------------- Team / PC ----------------
export function TeamView({ ctx }: any) {
  const { say, refresh, boot, go } = ctx;
  const [data, setData] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('caught');
  const [selected, setSelected] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const load = () => api('/api/pokemon').then(setData).catch((e: any) => say(e.message));
  useEffect(() => { load(); }, []);
  if (!data) return <p className="muted">טוען צוות…</p>;
  const act = async (fn: () => Promise<any>, msg?: string) => {
    try {
      const r = await fn();
      if (r?.evolvedTo) say('✨ הפוקימון התפתח!');
      else if (msg) say(msg);
      load(); refresh();
      return r;
    } catch (e: any) { say(e.message); }
  };
  const sortFn = (a: any, b: any) =>
    sort === 'level' ? b.level - a.level : sort === 'iv' ? b.ivPercent - a.ivPercent
    : sort === 'name' ? pname(a).localeCompare(pname(b)) : (b.caughtAt || 0) - (a.caughtAt || 0);
  const pc = data.pc.filter((p: any) =>
    (pname(p).includes(search) || p.name.includes(search.toLowerCase()) || String(p.speciesId) === search) &&
    (filter === 'all' || (filter === 'shiny' ? p.shiny : filter === 'fainted' ? p.hp <= 0 : p.types.includes(filter))))
    .sort(sortFn);
  const detail = selected ? [...data.team, ...data.pc].find((p: any) => p.id === selected) : null;
  const toggleCheck = (id: string) => setChecked(prev => {
    const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n;
  });
  const bulk = async (to: string) => {
    const r = await act(() => api('/api/pokemon/bulk-move', { body: { ids: [...checked], to } }));
    if (r) { say(`הועברו ${r.moved} פוקימונים`); setChecked(new Set()); }
  };
  return (
    <div>
      <h2>👥 צוות ו-PC</h2>
      <section className="card">
        <SectionTitle icon="⭐" action={<span className="muted">לחץ על פוקימון לפרטים מלאים</span>}>השישייה ({data.team.length}/6)</SectionTitle>
        <div className="poke-grid">
          {data.team.map((p: any, i: number) => (
            <PokeCard key={p.id} p={p} onClick={() => setSelected(p.id)}>
              {i === 0 && <span className="lead-tag">מוביל</span>}
              <button className="btn small" onClick={e => { e.stopPropagation(); act(() => api(`/api/pokemon/${p.id}/move`, { body: { to: 'pc' } }), 'הועבר ל-PC'); }}>ל־PC</button>
            </PokeCard>
          ))}
          {Array.from({ length: 6 - data.team.length }).map((_, i) => (
            <div key={i} className="poke-card empty-slot"><span>＋</span><small>מקום פנוי</small></div>
          ))}
        </div>
      </section>

      <section className="card">
        <SectionTitle icon="🖥️">תיבת PC ({data.pc.length})</SectionTitle>
        <div className="row wrap toolbar">
          <input placeholder="🔍 חיפוש שם / מספר…" value={search} onChange={e => setSearch(e.target.value)} />
          <select value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="all">כל הטיפוסים</option><option value="shiny">✨ שייני בלבד</option><option value="fainted">😵 מעולפים</option>
            {Object.keys(TYPE_HE).map(t => <option key={t} value={t}>{TYPE_HE[t]}</option>)}
          </select>
          <select value={sort} onChange={e => setSort(e.target.value)}>
            <option value="caught">מיון: נתפס לאחרונה</option><option value="level">מיון: רמה</option>
            <option value="iv">מיון: IV</option><option value="name">מיון: שם</option>
          </select>
          {checked.size > 0 && <>
            <span className="chip">נבחרו {checked.size}</span>
            <button className="btn small" onClick={() => bulk('team')}>העבר לצוות</button>
            <button className="btn small ghost" onClick={() => setChecked(new Set())}>נקה בחירה</button>
          </>}
        </div>
        <div className="poke-grid">
          {pc.map((p: any) => (
            <div key={p.id} className="pc-wrap">
              <label className="pc-check" onClick={e => e.stopPropagation()}>
                <input type="checkbox" checked={checked.has(p.id)} onChange={() => toggleCheck(p.id)} />
              </label>
              <PokeCard p={p} selected={checked.has(p.id)} onClick={() => setSelected(p.id)}>
                <button className="btn small" disabled={data.team.length >= 6}
                  onClick={e => { e.stopPropagation(); act(() => api(`/api/pokemon/${p.id}/move`, { body: { to: 'team' } }), 'הצטרף לצוות!'); }}>
                  {data.team.length >= 6 ? 'השישייה מלאה' : 'לצוות'}</button>
              </PokeCard>
            </div>
          ))}
        </div>
        {pc.length === 0 && <Empty icon="🖥️" text={data.pc.length ? 'אין תוצאות לסינון הזה' : 'התיבה ריקה — צא לתפוס פוקימונים!'}
          ><button className="btn primary" onClick={() => go('battle')}>🌿 לקרב פראי</button></Empty>}
      </section>

      {detail && (
        <PokemonDetail p={detail} boot={boot} act={act} say={say} close={() => setSelected(null)}
          onRelease={async () => { await act(() => api(`/api/pokemon/${detail.id}/release`, { body: {} }), 'שוחרר לטבע 🕊️'); setSelected(null); }} />
      )}
    </div>
  );
}

export function PokemonDetail({ p, boot, act, say, close, onRelease }: any) {
  const [nickname, setNickname] = useState(p.nickname || '');
  const [chain, setChain] = useState<any[]>([]);
  const [moveDetails, setMoveDetails] = useState<any[]>([]);
  useEffect(() => {
    api('/api/species/' + p.speciesId).then(r => {
      setChain(r.chain || []);
      setMoveDetails((r.moves || []).filter((m: any) => p.moves.includes(m.move)));
    }).catch(() => {});
  }, [p.speciesId]);
  const mood = moodOf(p);
  const bond = p.happiness >= 200 ? 'קשר מקסימלי 💞' : p.happiness >= 140 ? 'קשר חזק 💛' : p.happiness >= 80 ? 'ידידותי 🙂' : 'עוד מתרגלים זה לזה';
  return (
    <Modal title={`${pname(p)} ${p.shiny ? '✨' : ''} · רמה ${p.level}`} onClose={close} wide>
      <div className="detail-grid">
        <div className="detail-side">
          <img className="detail-img" src={p.artwork || p.sprite} alt={pname(p)} />
          <TypeBadges types={p.types} />
          <div className="detail-facts">
            <span>#{p.speciesId} {p.name}</span>
            <span>טבע: {p.natureHe}{p.natureUp ? ` (+${STAT_HE[p.natureUp]} / −${STAT_HE[p.natureDown]})` : ' (ניטרלי)'}</span>
            <span>{mood.icon} {mood.label}</span>
            <span>נתפס: {p.caughtAt ? fmtDate(p.caughtAt) : '—'}</span>
          </div>
          <HpBar hp={p.hp} max={p.maxHp} big />
          <ExpBar p={p} />
          <small className="muted">EXP <bdi dir="ltr">{fmt(p.xp)} / {fmt(p.xpNext)}</bdi></small>
          <div className="row wrap">
            <input placeholder="כינוי…" value={nickname} maxLength={24} onChange={e => setNickname(e.target.value)} style={{ flex: 1 }} />
            <button className="btn small" onClick={() => act(() => api(`/api/pokemon/${p.id}/nickname`, { body: { nickname } }), 'הכינוי נשמר!')}>שמור</button>
          </div>
        </div>
        <div className="detail-main">
          <div className="row-between wrap">
            <h4>🧬 IV — דרגה {p.ivGrade} ({p.ivPercent}%)</h4>
            <GradeBadge grade={p.ivGrade} pct={p.ivPercent} />
          </div>
          <p className="nature-note">🌿 <b>טבע: {p.natureHe}</b>{p.natureUp
            ? <> — מגביר את <b className="stat-up">{STAT_HE[p.natureUp]} ב־10% ▲</b> ומפחית את <b className="stat-down">{STAT_HE[p.natureDown]} ב־10% ▼</b>. הטבע נקבע בלידה/תפיסה ומשפיע על הסטטים הסופיים.</>
            : ' — טבע ניטרלי, בלי בונוס או קנס לסטטים.'}</p>
          <div className="iv-bars">
            {Object.keys(STAT_HE).map(k => (
              <div key={k} className="iv-row">
                <span className={k === p.natureUp ? 'stat-up' : k === p.natureDown ? 'stat-down' : ''}>
                  {STAT_HE[k]}{k === p.natureUp ? ' ▲' : k === p.natureDown ? ' ▼' : ''}</span>
                <div className="progress"><i style={{ width: (p.ivs[k] / 31 * 100) + '%', background: p.ivs[k] === 31 ? 'linear-gradient(90deg,#ffb020,#ffd75e)' : undefined }} /></div>
                <b>{p.ivs[k]}/31</b>
                <span className="muted">{ivJudge(p.ivs[k])} · סטט {p.stats[k]}</span>
              </div>
            ))}
          </div>
          <h4>💛 אושר וקשר — {p.happiness}/255 · {bond}</h4>
          <div className="progress heart"><i style={{ width: (p.happiness / 255 * 100) + '%' }} /></div>
          <div className="row wrap">
            <button className="btn small" onClick={() => act(() => api(`/api/pokemon/${p.id}/care`, { body: { action: 'pet' } }), '💛 ליטפת! +5 אושר')}>💛 לטף</button>
            <button className="btn small" onClick={() => act(() => api(`/api/pokemon/${p.id}/care`, { body: { action: 'play' } }), '🎾 שיחקתם! +8 אושר')}>🎾 שחק</button>
            <button className="btn small" onClick={() => act(() => api(`/api/pokemon/${p.id}/care`, { body: { action: 'feed' } }), '🍓 טעים! +12 אושר')}>🍓 האכל פרי</button>
          </div>
          <h4>⚔️ מהלכים</h4>
          <div className="chips">
            {p.moves.map((m: string) => {
              const d = moveDetails.find((x: any) => x.move === m);
              return <span key={m} className="chip move-chip" style={{ borderColor: TYPE_COLOR[d?.type] || undefined }}>
                {moveHe(m)}{d?.power ? ` · ${d.power}` : ''}{d?.type ? ` · ${TYPE_HE[d.type]}` : ''}
              </span>;
            })}
          </div>
          {(p.evolutions || []).length > 0 && <>
            <h4>✨ התפתחות</h4>
            {p.evolutions.map((e: any, i: number) => {
              const target = chain.find((s: any) => s.id === e.to);
              const progress = e.level ? Math.min(100, p.level / e.level * 100)
                : e.happiness ? Math.min(100, p.happiness / e.happiness * 100) : null;
              return (
                <div key={i} className="evo-row">
                  <img src={target?.sprite || sprite(e.to)} alt="" />
                  <div style={{ flex: 1 }}>
                    <b>{target ? speciesName(target) : '#' + e.to}</b>
                    <small className="muted"> {evoText(e, boot.items)}
                      {e.level ? ` (אתה ברמה ${p.level})` : ''}{e.happiness ? ` (אושר ${p.happiness})` : ''}</small>
                    {progress != null && <div className="progress"><i style={{ width: progress + '%' }} /></div>}
                  </div>
                  {e.item && boot.items[e.item] && (
                    <button className="btn small" onClick={() => act(() => api(`/api/pokemon/${p.id}/evolve-stone`, { body: { itemId: e.item } }))}>
                      ✨ פתח עם {boot.items[e.item].he}</button>
                  )}
                </div>
              );
            })}
          </>}
          {chain.length > 1 && <>
            <h4>🔗 שרשרת התפתחות</h4>
            <div className="chain-row">
              {chain.map((s: any) => (
                <span key={s.id} className={`chain-item ${s.id === p.speciesId ? 'current' : ''}`}>
                  <img src={s.sprite} alt="" />{speciesName(s)}
                  {(s.evolutions || []).map((e: any, i: number) => <small key={i}>→ {evoText(e, boot.items)}</small>)}
                </span>
              ))}
            </div>
          </>}
          <div className="row wrap danger-row">
            <button className="btn small ghost danger" onClick={() => {
              if (confirm(`לשחרר את ${pname(p)} לטבע? אי אפשר לבטל.`)) onRelease();
            }}>🕊️ שחרר לטבע</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ---------------- Center ----------------
export function CenterView({ ctx }: any) {
  const { boot, say, refresh, go } = ctx;
  const [healing, setHealing] = useState(false);
  const [healed, setHealed] = useState(false);
  const needHeal = boot.team.some((p: any) => p.hp < p.maxHp);
  const heal = async () => {
    setHealing(true); setHealed(false);
    await new Promise(r => setTimeout(r, 1600));
    try {
      await api('/api/heal', { body: {} });
      setHealed(true); say('💚 הצוות רופא במלואו!');
      refresh();
    } catch (e: any) { say(e.message); }
    setHealing(false);
  };
  return (
    <div><h2>🏥 פוקי־סנטר</h2>
      <section className="card center-scene" style={{ backgroundImage: `linear-gradient(180deg, rgba(255,255,255,.72), rgba(255,255,255,.9)), url("${ASSETS.bgCenter}")` }} onError={undefined}>
        <div className="center-roof">🏥 POKÉMON CENTER</div>
        <div className="nurse-row">
          <img className="nurse-sprite" src={trainerSprite('nurse')} alt="אחות ג׳וי" onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
          <div className="speech">
            {healing ? 'רגע אחד… מרפאים את הצוות שלך ✨'
              : healed ? 'הצוות שלך בריא ומלא אנרגיה! בהצלחה בחוץ 💚'
              : needHeal ? 'ברוכים הבאים! הפוקימונים שלך נראים עייפים מהקרבות. לרפא אותם?'
              : 'ברוכים הבאים לפוקי־סנטר! הצוות שלך נראה מצוין היום.'}
          </div>
          <img className="chansey-sprite" src={artwork(113)} alt="Chansey" />
        </div>
        <div className="heal-machine">
          {boot.team.map((p: any) => (
            <div key={p.id} className={`heal-slot ${healing ? 'healing' : ''}`}>
              <Pokeball size={40} spinning={healing} />
              <img src={p.sprite} alt={pname(p)} />
              <small>{pname(p)}</small>
              <HpBar hp={healed ? p.maxHp : p.hp} max={p.maxHp} />
            </div>
          ))}
        </div>
        <button className="btn primary big-btn" disabled={healing} onClick={heal}>
          {healing ? '✨ מרפא…' : '💚 רפא את כל הצוות (חינם)'}
        </button>
        <div className="row wrap center">
          <button className="btn ghost" onClick={() => go('shop')}>🛒 לפוקי־מארט</button>
          <button className="btn ghost" onClick={() => go('battle')}>⚔️ חזרה לקרב</button>
        </div>
      </section>
    </div>
  );
}
