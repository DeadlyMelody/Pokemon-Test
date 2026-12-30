// Home, battle, team/PC, center screens.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  api, TYPE_HE, TYPE_COLOR, STAT_HE, pname, speciesName, sprite, artwork, PlayerBattleSprite, PokeImg, pokemonImage as pokeImgUrl,
  moveHe, fmt, timeAgo, moodOf, ivJudge, evoText, TypeBadges, HpBar, ExpBar, GradeBadge, PokeCard, OriginBadge, SearchBox, FancySelect, EmptySlot, SectionTitle, Empty, Modal, Pokeball, TRAINERS, trainerSrc, bootCharacters, characterSrc, ItemIcon, fmtDate, trainerSprite, richTextOf, Icon, CurrencyIcon, itemSprite, capName, PageHead, PageHero, HeroChip, ThemeIcon, confirmDialog, StatusTags, statusTagsOf, useGameClock, cleanBattleLog, isStatusMove, weatherBonusPct, zoneWeather, GenderBadge, GENDER_HE, itemImage, pokemonImage, playEncounterAlert, legendTier, LegendCrown, LegendTag, RarityTag, convertMegaStone, GENERIC_MEGA_STONE_ID, DressedTrainer, usePokemonHover, preloadEncounterPool, preloadPokemonSprite } from './lib';
import { ASSETS } from './assets';
import { freshChain, advanceChain } from './chain';
import { timerShouldFire } from './turn-timer-client';
import { visibleAlertBanner } from './alert-banner';
import { moveDescription } from './move-desc';
import { BattleFx, parseHit, playFxSound, FX_TIMING, type BattleFxState, type FxSpeedMode } from './battle-fx';
import { OnboardingPanel, GuidePager, Pager } from './shared-views';

// Displayed EXP never exceeds the cap for the level (level 100 = MAX).
const cappedXp = (p: any) => {
  const xpNext = Math.max(1, Number(p?.xpNext) || 1);
  return { ...p, xp: Math.min(Math.max(0, Number(p?.xp) || 0), xpNext), xpNext };
};

export function Home({ ctx }: any) {
  const { boot, go, refresh, say } = ctx;
  const clock = useGameClock(boot.clock);
  const u = boot.user;
  const ace = [...boot.team].sort((a: any, b: any) => b.level - a.level || b.ivPercent - a.ivPercent)[0];
  const aceHover = usePokemonHover(ace);
  const [rarity, setRarity] = useState('all');
  const [trainer, setTrainer] = useState(trainerSrc(boot));
  const [quests, setQuests] = useState<any[]>([]);
  const [news, setNews] = useState<any[]>([]);
  const [catchPage, setCatchPage] = useState(1);
  useEffect(() => {
    api('/api/town/quests').then(r => setQuests(r.quests)).catch(() => {});
    api('/api/news').then(r => setNews(r.news.slice(0, 3)))
      .catch((e: any) => say('לא הצלחנו לטעון חדשות: ' + e.message, 'error'));
  }, []);
  const catches = (boot.recentCatches || []).filter((c: any) => rarity === 'all' || c.rarity === rarity);
  const CATCH_PER_PAGE = 8;
  const catchPages = Math.max(1, Math.ceil(catches.length / CATCH_PER_PAGE));
  const safeCatchPage = Math.min(catchPage, catchPages);
  const shownCatches = catches.slice((safeCatchPage - 1) * CATCH_PER_PAGE, safeCatchPage * CATCH_PER_PAGE);
  const kpis: any[] = [
    { id: 'pokedex', color: '#d63a2a', img: artwork(151), value: `${boot.caughtCount != null ? fmt(boot.caughtCount) : '—'} / ${fmt(1025)}`,
      label: 'מינים בפוקידקס', sub: 'אסוף את כולם', pct: ((boot.caughtCount || 0) / 1025) * 100 },
    { id: 'gyms', color: '#ffb020', img: itemSprite('gold-bottle-cap'), value: `${u.badges.length} / 72`,
      label: 'תגי מכון', sub: '9 ליגות ואלופים', pct: (u.badges.length / 72) * 100 },
    { id: 'trainers', color: '#35b26f', img: artwork(448), value: fmt(u.stats.wins || 0),
      label: 'ניצחונות', sub: 'קרבות שדה ומאמנים', pct: null },
    { id: 'battle', color: '#2f7fe0', img: itemSprite('ultra-ball'), value: fmt(u.stats.catches || 0),
      label: 'תפיסות', sub: 'פוקימונים שנתפסו', pct: null },
  ];
  const hour = new Date().getHours();
  const greet = hour < 5 ? 'לילה טוב' : hour < 12 ? 'בוקר טוב' : hour < 17 ? 'צהריים טובים' : hour < 21 ? 'ערב טוב' : 'לילה טוב';
  const tiles: any[] = [
    ['battle','קרבות שדה','8 אזורים, תפיסה ושייני','#3ddc84', artwork(1)],
    ['team','הצוות ו-PC','IV, מצב, אושר והתפתחויות','#ff5a3c', artwork(25)],
    ['center','פוקי־סנטר','ריפוי מלא וחינם','#ff6eb4', artwork(113)],
    ['shop','פוקי־מארט','כדורים, שיקויים ואבנים','#ffb020', itemSprite('poke-ball')],
    ['gyms','מכונים וליגה','72 מכונים, 9 ליגות ואלופים','#4da3ff', artwork(95)],
    ['regions','מסוף טיסות','9 מחוזות · טיסה ב־200 כסף','#57b6ff', artwork(279)],
    ['trainers','זירת מאמנים','מאמן נודד מתחלף כל שעה','#b06ee8', trainerSprite('red')],
    ['pvp','קרב שחקנים','מול צוותים אמיתיים של שחקנים','#e64980', artwork(448)],
    ['market','השוק','קנה ומכור מול שחקנים','#f7d02c', itemSprite('nugget')],
    ['trade','מסחר','החלפות דו־צדדיות','#96d9d6', artwork(133)],
    ['farm','החווה','פירות, מיץ וביצים בוקעות','#7ac74c', itemSprite('oran-berry')],
    ['town','העירייה','פרס יומי, גלגל ומשימות','#e2bf65', itemSprite('lucky-egg')],
    ['pokedex','פוקידקס','1,025 מינים וגלובל סטטס','#d63a2a', artwork(151)],
  ];
  const w = boot.weather;
  return (
    <div className="home-wrap home2">
      <section className="stage">
        <div className="stage-sun" aria-hidden />
        <div className="stage-glass" aria-hidden />
        <span className="stage-sparkles" aria-hidden><i /><i /><i /><i /><i /><i /></span>
        <span className="stage-clouds" aria-hidden><i /><i /><i /></span>
        <span className="stage-trainer stage-dressed" title="המאמן הלבוש שלך — לחץ לארון הבגדים"
            onClick={() => go('wardrobe')} style={{ cursor: 'pointer' }}>
            <DressedTrainer boot={boot} user={u} className="stage-dressed-inner" />
          </span>
        {ace && <PokeImg p={ace} className="stage-buddy" alt={pname(ace)}
          onClick={() => go('team')} title={`${pname(ace)} · ${moodOf(ace).label}`} />}
        <div className="profile-panel">
          <h3>{u.trainerName} <span className="vip-tag">VIP</span>{u.title && <span className="title-tag"><Icon name="trophy" size={13} /> {u.title}</span>}</h3>
          <div className="home-greet" title="הברכה לפי השעה במכשיר שלך; שעון המשחק (יום = שעתיים) מוצג בסרגל העליון">{greet}, {u.gender === 'female' ? 'מאמנת' : 'מאמן'} <small className="muted">(לפי השעה אצלך)</small></div>
          <div className="home-meta-chips">
            <span className="home-meta-chip"><Icon name="compass" size={13} /> <bdi dir="ltr">{u.region}</bdi></span>
            <span className="home-meta-chip"><Icon name="star" size={13} /> דרגה {u.level}</span>
            <span className="home-meta-chip"><Icon name="badge" size={13} /> תגים <bdi dir="ltr">{u.badges.length}/72</bdi></span>
            {u.isPremium && <span className="home-meta-chip premium"><Icon name="crown" size={13} /> פרמיום</span>}
          </div>
          <div className="xp-line">
            <div className="xp-head">
              <span>XP {u.xp >= u.xpNext
                ? <bdi dir="ltr">{fmt(u.xpNext)} · MAX</bdi>
                : <bdi dir="ltr">{fmt(u.xp)} / {fmt(u.xpNext)}</bdi>}</span>
              <small className="muted">עוד {fmt(Math.max(0, u.xpNext - u.xp))} XP לדרגה הבאה</small>
            </div>
            <div className="progress gold" dir="ltr"><i style={{ width: Math.min(100, u.xp / u.xpNext * 100) + '%' }} /></div>
          </div>
          <div className="stat-pills">
            <span><Icon name="book" size={16} /> {boot.caughtCount != null ? fmt(boot.caughtCount) : '—'}<small>פוקידקס</small></span>
            <span><Icon name="badge" size={16} /> {u.badges.length}/72<small>תגים</small></span>
            <span><Icon name="trophy" size={16} /> {fmt(u.stats.wins || 0)}<small>ניצחונות</small></span>
            <span><Icon name="target" size={16} /> {fmt(u.stats.catches || 0)}<small>תפיסות</small></span>
          </div>
          {ace && <div className="ace-line" {...aceHover.hoverProps} onClick={() => go('team')}>
            <b><Icon name="star" size={15} /> {pname(ace)}{ace.shiny ? ' · שייני' : ''}</b>
            <span className="muted">רמה {ace.level} · מצב <bdi dir="ltr">{ace.natureEn || ace.natureHe}</bdi> · מצב רוח {moodOf(ace).label}</span>
            <HpBar hp={ace.hp} max={ace.maxHp} />
          </div>}{aceHover.hoverCard}
        </div>
        <div className="stage-pills">
          <span className="pill money"><CurrencyIcon kind="silver" size={19} /> {fmt(u.silver)}</span>
          <span className="pill money gold"><CurrencyIcon kind="gold" size={19} /> {fmt(u.gold)}</span>
          <span className="pill money candy"><CurrencyIcon kind="candy" size={19} /> {fmt(u.candies)}</span>
          <div className="stage-icons">
            <button title="הודעות" onClick={() => go('messages')}><Icon name="mail" size={20} />{boot.unreadMessages > 0 && <em className="count-tag">{boot.unreadMessages}</em>}</button>
            <button title="פרס יומי" onClick={() => go('town')}><Icon name="gift" size={20} />{boot.dailyAvailable && <em className="count-tag">!</em>}</button>
            <button title="משימות" onClick={() => go('town')}><Icon name="list" size={20} /></button>
            <button title="התראות" onClick={() => ctx.openNotifications?.()}><Icon name="bell" size={20} />
              {(boot.notifications || []).some((n: any) => !n.read) && <em className="count-tag">{(boot.notifications || []).filter((n: any) => !n.read).length}</em>}</button>
          </div>
          <div className="stage-status">
            {boot.clock && (() => { const c = clock; return (
              <button className="stage-status-chip" onClick={() => go('regions')}>
                <img src={itemSprite(c.isNight ? 'moon-stone' : 'sun-stone')} alt="" />
                <span><b>{c.label} · {c.isNight ? 'לילה' : 'יום'}</b><small>{c.isNight ? 'Dusk Ball ×3' : 'מפגשים בשדה'}</small></span>
              </button>); })()}
            {w && <button className="stage-status-chip" onClick={() => go('battle')}>
              <span className="stage-status-dot" style={{ background: TYPE_COLOR[w.bonusType || w.type] }} />
              <span><b>{w.he}</b><small>{TYPE_HE[w.bonusType || w.type]} +{weatherBonusPct(w)}% היום</small></span>
            </button>}
            <button className="stage-status-chip" onClick={() => go('pvp')}>
              <span className="online-dot" />
              <span><b>{fmt(boot.online || 0)} מחוברים</b><small>אתגר שחקן לקרב</small></span>
            </button>
          </div>
          <div className="stage-cta">
            {boot.dailyAvailable && <button className="cta-daily" onClick={() => go('town')}><Icon name="gift" size={17} /> פרס יומי מחכה</button>}
            <button className="cta-arena" onClick={() => go('battle')}>היכנס לקרב שדה</button>
          </div>
        </div>
      </section>

      <div className="home-kpi-grid">
        {kpis.map((k, i) => (
          <button key={k.id} className="admin-kpi home-kpi" onClick={() => go(k.id)}
            style={{ ['--kpi' as any]: k.color, ['--i' as any]: i }}>
            <span className="admin-kpi-disc"><img src={k.img} alt="" loading="lazy"
              onError={(e: any) => { e.currentTarget.style.display = 'none'; }} /></span>
            <span className="admin-kpi-body">
              <b dir="ltr">{k.value}</b>
              <small>{k.label} · {k.sub}</small>
              {k.pct != null && (
                <span className="home-kpi-bar"><i style={{ width: Math.min(100, k.pct) + '%' }} /></span>)}
            </span>
            <span className="admin-kpi-go" aria-hidden>←</span>
          </button>
        ))}
      </div>

      <div className="team-strip-head home-team-head">
        <h3><span className="home-team-disc"><img src={itemSprite('poke-ball')} alt="" /></span>
          הקבוצה שלי
          <span className="home-team-count">{boot.team.length}/6{boot.pcCount ? ` · עוד ${boot.pcCount} ב-PC` : ''}</span>
        </h3>
        <button className="link-btn home-team-link" onClick={() => go('team')}>לניהול הצוות ←</button>
      </div>
      <div className="team-strip">
        {boot.team.map((p: any) => <PokeCard key={p.id} p={cappedXp(p)} onClick={() => go('team')} />)}
        {Array.from({ length: 6 - boot.team.length }).map((_, i) => (
          <EmptySlot key={i} onClick={() => go('battle')} label="צא לתפוס!" sub="מקום פנוי בשישייה" />
        ))}
      </div>
      <div className="home-bottom-row">
        <button className="chat-strip" onClick={() => go('forum')}><Icon name="chat" size={18} /> צ׳אט ופורום שחקנים · מישהו לקרב חברותי?</button>
        <span className="online-strip prominent"><span className="online-dot" /> <b>{boot.online}</b> מאמנים מחוברים עכשיו</span>
      </div>

      <div className="home-grid">
      <div className="home-main">
        {boot.clock && (() => { const c = clock; return (
          <section className={`weather-card clock-home ${c.isNight ? 'night' : ''}`} onClick={() => go('regions')} role="button">
            <span className="weather-disc"><img src={itemSprite(c.isNight ? 'moon-stone' : 'sun-stone')} alt="" /></span>
            <div><b>שעון המשחק {c.label} · {c.isNight ? 'לילה' : 'יום'}</b>
              <small>{c.isNight ? 'Dusk Ball ×3 · רוח ואופל נפוצים יותר בשדה' : 'עשב ומעופף נפוצים יותר בשדה'} · יום משחק = שעתיים אמיתיות</small></div>
            {(boot.services?.boosts || []).map((b: any) => (
              <span key={b.kind} className="chip gold-chip"><Icon name="bolt" size={14} /> {b.he} פעיל</span>))}
          </section>); })()}
        {w && (
          <section className="weather-card">
            <span className="weather-disc"><img src={itemSprite(
              ({ water: 'mystic-water', fire: 'fire-stone', grass: 'leaf-stone', electric: 'thunder-stone',
                 ice: 'never-melt-ice', rock: 'hard-stone', ground: 'soft-sand', flying: 'sharp-beak' } as any)[w.type]
              || 'mystic-water')} alt="" /></span>
            <div><b>מזג האוויר היום: {w.he}</b><small>מהלכי {TYPE_HE[w.bonusType || w.type]} חזקים ב־{weatherBonusPct(w)}%{w.zoneId ? ` · באזור ${boot.zones.find((z: any) => z.id === w.zoneId)?.he || w.zoneId}` : ' בקרבות שדה'} · לכל אזור מזג משלו</small></div>
            <span className="type" style={{ background: TYPE_COLOR[w.bonusType || w.type] }}>{TYPE_HE[w.bonusType || w.type]} +{weatherBonusPct(w)}%</span>
          </section>
        )}

        {news.length > 0 && (
          <section className="card home-news">
            <SectionTitle icon="news" action={<button className="link-btn" onClick={() => go('news')}>כל החדשות ←</button>}>חדשות אחרונות</SectionTitle>
            {news.map((n, i) => (
              <button key={n.id} className="home-news-item" onClick={() => ctx.openNews ? ctx.openNews(n.id) : go('news')}
                style={{ display: 'flex', alignItems: 'center', gap: 14, textAlign: 'start' }}>
                <span style={{ flex: 1, minWidth: 0, display: 'grid', gap: 2 }}>
                  <span className="home-news-date">{i === 0 ? 'חדש · ' : ''}{fmtDate(n.created_at)}
                    {' · '}<Icon name="chat" size={13} /> {n.comments || 0} תגובות</span>
                  <b>{n.title}</b>
                  <small>{richTextOf(n.body).slice(0, 140) || 'לחץ לקריאת העדכון המלא ←'}</small>
                </span>
                <img src={artwork([151, 25, 133][i % 3])} alt="" loading="lazy" aria-hidden
                  style={{ width: 84, height: 84, flexShrink: 0, objectFit: 'contain', borderRadius: 16, padding: 6, boxSizing: 'border-box',
                    background: 'radial-gradient(circle at 35% 30%, #ffffff, rgba(77,163,255,.28))' }}
                  onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
              </button>
            ))}
          </section>
        )}

        <section className="card">
          <SectionTitle icon="home">הבית של הצוות</SectionTitle>
          <div className="home-scene">
            <div className="scene-sun" /><div className="scene-hills" />
            {boot.team.map((p: any, i: number) => (
              <div key={p.id} className="wanderer" style={{ left: `${6 + i * 15}%`, animationDelay: `${i * 1.3}s`, animationDuration: `${7 + i}s` }}
                title={`${pname(p)} · ${moodOf(p).label}`} onClick={() => go('team')}>
                <span className="mood-bubble"><Icon name="heart" size={12} /></span>
                <PokeImg p={p} alt={pname(p)} />
                <small className="heal-name" dir="ltr">{pname(p)}</small>
              </div>
            ))}
          </div>
        </section>

        <OnboardingPanel ctx={ctx} />

        {boot.dailyBoard && (
          <section className="card daily-home">
            <SectionTitle icon="gift" action={<button className="link-btn" onClick={() => go('town')}>לעירייה ←</button>}>
              לוח כניסה יומי · רצף {boot.dailyBoard.streak} ימים · מחזור {Math.floor(Math.max(0, boot.dailyBoard.streak - 1) / 7) + 1} (מסלול 7 ימים חוזר)
            </SectionTitle>
            <div className="daily-week">
              {boot.dailyBoard.days.map((d: any) => (
                <div key={d.day} className={`daily-day ${d.state === 'next' ? 'next' : d.state === 'done' ? 'done' : ''}`}>
                  <small>יום {d.day}</small>
                  <span className="daily-coin">
                    <img src={itemSprite(d.crown ? 'kings-rock' : d.day >= 5 ? 'star-piece' : 'nugget')} alt=""
                      onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
                    {d.state === 'done' && <span className="daily-check"><Icon name="check" size={12} /></span>}
                  </span>
                  <b dir="ltr">{fmt(d.reward)}</b>
                </div>
              ))}
            </div>
            <button className="btn primary town-cta" disabled={!boot.dailyAvailable}
              onClick={() => go('town')}>
              {boot.dailyAvailable
                ? <><Icon name="gift" size={18} /> אסוף היום {fmt(boot.dailyBoard.nextReward)} כסף (יום {boot.dailyBoard.nextDay})</>
                : <><Icon name="check" size={18} /> נאסף היום — נתראה מחר</>}
            </button>
          </section>
        )}

        {quests.length > 0 && (
          <section className="card home-quests">
            <SectionTitle icon="trophy" action={<button className="link-btn" onClick={() => go('town')}>לכל המשימות ←</button>}>משימות היום</SectionTitle>
            <div className="home-quest-grid">
              {quests.slice(0, 3).map((q, i) => {
                const done = q.progress >= q.goal;
                const pct = Math.min(100, Math.round(q.progress / Math.max(1, q.goal) * 100));
                return (
                  <button key={q.id} className={`home-quest-card ${q.claimed ? 'claimed' : done ? 'ready' : ''}`}
                    style={{ ['--cat' as any]: ['#ffb020', '#2f7fe0', '#35b26f'][i % 3], ['--i' as any]: i }}
                    onClick={() => go('town')}>
                    <span className="quest-disc">
                      <Icon name={q.claimed ? 'check' : done ? 'gift' : 'trophy'} size={22} /></span>
                    <span className="home-quest-body">
                      <b>{q.he}</b>
                      <span className="quest-progress">
                        <span className="progress quest-bar"><i style={{ width: pct + '%' }} /></span>
                        <span className="quest-pct" dir="ltr">{pct}%</span>
                      </span>
                      <small>
                        <span dir="ltr">{q.progress}/{q.goal}</span>
                        {' · פרס '}<CurrencyIcon kind="silver" size={15} /> <b dir="ltr">{fmt(q.reward)}</b>
                        {done && !q.claimed ? ' · מוכן לאיסוף בעירייה!' : q.claimed ? ' · נאסף' : ''}
                      </small>
                    </span>
                    <span className="home-quest-go" aria-hidden>←</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <div className="tiles2">
          {tiles.map(([id, label, sub, color, img]: any, i: number) => (
            <button key={label} className="tile2" style={{ ['--tile' as any]: color, ['--i' as any]: i }}
              onClick={() => go(id)}>
              <span className="tile2-ghost" aria-hidden><img src={img} alt="" loading="lazy"
                onError={(e: any) => e.currentTarget.remove()} /></span>
              <span className="tile2-disc"><img src={img} alt="" loading="lazy"
                onError={(e: any) => { e.currentTarget.style.display = 'none'; }} /></span>
              <span className="tile2-text"><b>{label}</b><small>{sub}</small></span>
              <span className="tile2-go" aria-hidden>←</span>
            </button>
          ))}
        </div>
      </div>

      <aside className="card feed feed2">
        <SectionTitle icon="target">תפיסות אחרונות בשרת</SectionTitle>
        <div className="chips">
          {[['all','הכול'],['shiny','שייני'],['legendary','אגדי'],['veryRare','כמעט אגדי'],['rare','נדיר מאוד'],['uncommon','נדיר'],['common','נפוץ']].map(([id, label]: any) => (
            <button key={id} className={`chip btn-chip ${rarity === id ? 'active' : ''}`} onClick={() => { setRarity(id); setCatchPage(1); }}>{label}</button>
          ))}
        </div>
        {catches.length === 0 && <Empty icon="grass" text="עדיין אין תפיסות בקטגוריה הזו… היה הראשון!" />}
        {shownCatches.map((c: any, i: number) => (
          <div key={i} className={`catch-row rarity-${c.rarity}`}>
            <span className="catch-disc"><PokeImg p={c} alt="" loading="lazy" />
              {c.shiny ? <span className="catch-shiny"><Icon name="sparkle" size={12} /></span> : null}</span>
            <span>
              <b>{speciesName(c)}</b> רמה {c.level}{c.shiny ? ' · שייני' : ''}
              <small>{c.trainer_name} · {timeAgo(c.caught_at)}</small>
            </span>
            <span className={`rarity-tag rarity-${c.rarity}`}>{c.rarity === 'shiny' ? 'שייני' : c.rarity === 'legendary' ? 'אגדי' : c.rarity === 'veryRare' ? 'כמעט אגדי' : c.rarity === 'rare' ? 'נדיר מאוד' : c.rarity === 'uncommon' ? 'נדיר' : 'נפוץ'}</span>
          </div>
        ))}
        {catches.length > CATCH_PER_PAGE && (
          <Pager page={safeCatchPage} pages={catchPages} total={catches.length}
            perPage={CATCH_PER_PAGE} setPage={setCatchPage} />)}
        <div className="feed-foot muted"><span className="online-dot" /> {boot.online} מאמנים מחוברים עכשיו · מאגר מינים {boot.speciesSynced}/1025 מסונכרן</div>
      </aside>
      </div>
    </div>
  );
}

// ---------------- Battle ----------------
const ZONE_ART: any = {
  meadow: ['grass', ASSETS.arenaMeadow, '#3ddc84', 'אחו פתוח מתחת לשמיים — המקום שבו כל מסע מתחיל'],
  lake: ['wave', ASSETS.bgBeach, '#4da3ff', 'מים צלולים וצללים שזזים מתחת לפני השטח'],
  beach: ['wave', ASSETS.bgBeach, '#ffb020', 'חול חם, גלים, וכנפיים מעל קו המים'],
  cave: ['compass', ASSETS.bgMountain, '#b08968', 'חושך, הד צעדים, ועיניים נוצצות במעמקים'],
  haunted: ['moon', ASSETS.arenaForest, '#735797', 'הירח מלא והקירות לוחשים — אל תביט אחורה'],
  volcano: ['flame', ASSETS.bgDesert, '#ee8130', 'אדמה רועדת ולבה זורמת — רק החזקים שורדים'],
  dojo: ['trainer', ASSETS.arenaStadium, '#c22e28', 'זירת אימונים קשוחה ללוחמים אמיתיים'],
  premium: ['star', ASSETS.arenaStadium, '#ffb020', 'כל פוקימוני המחוז במקום אחד — האזור היחיד שמרכז את כולם, רק ל־VIP'],
};
const zoneBgStyle = (id: string) => {
  const img = ZONE_ART[id]?.[1] || ASSETS.bgField;
  return { backgroundImage: `linear-gradient(180deg, rgba(16,32,74,.08), rgba(16,32,74,.28)), url("${img}")` };
};


// ---- battle experience: move tooltip, intro flash, result celebration ----
const CLS_HE: any = { physical: 'פיזי', special: 'מיוחד', status: 'סטטוס' };
const CLS_ICON: any = { physical: 'sword', special: 'sparkle', status: 'star' };
// Battle log: classify each line so it gets an event icon + colour, and
// bold the fighters' names + move slugs inside the Hebrew text.
function logKindOf(l: string) {
  if (/הורעל|סובל מההרעלה|מורעל/.test(l)) return 'poison';
  if (/נכווה|סובל מהכוויה|כווי/.test(l)) return 'burn';
  if (/שותק|משותק|שיתוק/.test(l)) return 'paralysis';
  if (/נרדם|ישן|התעורר|רדום/.test(l)) return 'sleep';
  if (/קפא|הפשיר|קפוא/.test(l)) return 'freeze';
  if (/מבולבל|התבלבל|בלבול|פגע בעצמו/.test(l)) return 'confusion';
  if (/קללה|מקולל/.test(l)) return 'curse';
  if (/זרעי יניקה|יניקה/.test(l)) return 'leech-seed';
  if (/לכוד|לכידה|השתחרר/.test(l)) return 'trap';
  if (/מאוהב|התאהב/.test(l)) return 'infatuation';
  if (/נרתע/.test(l)) return 'flinch';
  if (/מושמץ|הושמץ/.test(l)) return 'taunt';
  if (/סיוט/.test(l)) return 'nightmare';
  if (/שיר הכיליון|כיליון/.test(l)) return 'perish-song';
  if (/נתפס|לכד|תפס/.test(l)) return 'catch';
  if (/ריפא|החלים|שיקוי|התאושש/.test(l)) return 'heal';
  if (/התעלף|נפל|הובס|ניצח/.test(l)) return 'faint';
  if (/עלה לרמה|רמה \d|התפתח/.test(l)) return 'level';
  if (/החליף|יצא לקרב|חזר|שלח/.test(l)) return 'switch';
  if (/ברח|נמלט/.test(l)) return 'run';
  if (/החטיא|פספס|אין השפעה|לא השפיע/.test(l)) return 'miss';
  if (/קריטי/.test(l)) return 'crit';
  if (/נזק|פגע|השתמש/.test(l)) return 'hit';
  return 'info';
}
const LOG_ICON: any = { poison: 'drop', burn: 'flame', paralysis: 'bolt', sleep: 'moon',
  freeze: 'snow', confusion: 'sparkle', curse: 'moon', 'leech-seed': 'drop', trap: 'target',
  infatuation: 'heart', flinch: 'bolt', taunt: 'flame', nightmare: 'moon', 'perish-song': 'moon',
  catch: 'target', heal: 'heart',
  faint: 'trophy', level: 'star', switch: 'swap', run: 'compass', miss: 'shield',
  crit: 'bolt', hit: 'sword', info: 'info' };
function LogText({ text, names }: any) {
  const clean = cleanBattleLog(text, names || []);
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const uniq = [...new Set((names || []).filter(Boolean)
    .map((n: string) => /^[a-z][a-z0-9-]*$/i.test(n) ? capName(n.toLowerCase()) : n))];
  if (!uniq.length) return <>{clean}</>;
  const re = new RegExp(`(${uniq.map(esc).join('|')})`, 'gi');
  const parts = clean.split(re).filter((x: string) => x !== '');
  return <>{parts.map((x: string, i: number) =>
    uniq.some((n: string) => n.toLowerCase() === x.toLowerCase())
      ? <b key={i} className="log-name" dir="ltr">{x}</b> : <span key={i}>{x}</span>)}</>;
}
// Specific description from canonical move data (move-desc.ts) —
// Leech Seed drains HP each turn, Growl lowers Attack, and so on.
function moveEffectText(m: any) { return moveDescription(m); }
function MoveTip({ tip, opp, active, onClose }: any) {
  const tipRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<any>(null);
  // Clamp with the real rendered size so the tip never leaves the window,
  // whichever side the move button sits on (desktop + mobile).
  useLayoutEffect(() => {
    const el = tipRef.current;
    if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight, pad = 8;
    const x = Math.max(pad, Math.min(tip.x, window.innerWidth - w - pad));
    const desiredY = tip.above ? tip.y - h : tip.y;
    const y = Math.max(pad, Math.min(desiredY, Math.max(pad, window.innerHeight - h - pad)));
    setPos((prev: any) => (prev && Math.abs(prev.x - x) < .5 && Math.abs(prev.y - y) < .5) ? prev : { x, y });
  }, [tip]);
  const m = tip.m;
  const eff = m.eff ?? 1;
  const effText = m.abilityImmune ? `חסין בגלל יכולת ${capName(opp?.ability || '')} — בלי נזק`
    : eff === 0 ? 'אין השפעה בכלל!' : eff >= 4 ? 'סופר־סופר אפקטיבי!' : eff > 1 ? 'סופר אפקטיבי!'
    : eff < 1 ? 'לא ממש אפקטיבי…' : 'יעילות רגילה';
  const color = TYPE_COLOR[m.type] || '#888';
  return (
    <div className="move-tip" role="tooltip" ref={tipRef}
      style={{ left: pos ? pos.x : tip.x, top: pos ? pos.y : tip.y,
        transform: pos ? 'none' : (tip.above ? 'translateY(-100%)' : 'none'), ['--tip' as any]: color }}>
      <div className="move-tip-head">
        <b dir="ltr">{moveHe(m.name)}</b>
        <span className="type" style={{ background: color }}>{TYPE_HE[m.type] || m.type}</span>
        <span className="move-tip-cls">{CLS_HE[m.cls] || m.cls}</span>
        {tip.pinned && <button type="button" className="move-tip-close" aria-label="סגור" onClick={onClose}>✕</button>}
      </div>
      <div className="move-tip-stats">
        <span><small>עוצמה</small><b>{m.power || '—'}</b></span>
        <span><small>דיוק</small><b>{m.accuracy ? `${m.accuracy}%` : 'תמיד'}</b></span>
        <span><small>PP</small><b>{m.ppInfinite ? '∞' : m.pp ?? '—'}</b></span>
      </div>
      <p className="move-tip-effect">{moveEffectText(m)}</p>
      {!isStatusMove(m) && (
      <div className="move-tip-rows">
        <span className={`move-tip-eff ${eff > 1 ? 'good' : eff < 1 ? 'bad' : ''}`}>
          נגד {pname(opp)}: <b dir="ltr">×{eff}</b> · {effText}
        </span>
        {m.stab && <span className="move-tip-stab"><Icon name="star" size={14} /> STAB — אותו סוג כמו {pname(active)}: נזק ×1.5</span>}
      </div>)}
    </div>
  );
}
const CONFETTI_COLORS = ['#f26430', '#ffb020', '#2fbf71', '#2f7fe0', '#ff6eb4', '#7b5ea7', '#ffd166'];
function Confetti({ count = 22 }: any) {
  return <div className="battle-confetti" aria-hidden>
    {Array.from({ length: count }).map((_, i) => (
      <i key={i} style={{ insetInlineStart: `${(i * 47) % 100}%`, background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        animationDelay: `calc(${(i % 7) * 0.12}s / var(--battle-speed, 1))`, animationDuration: `calc(${1.5 + (i % 5) * 0.25}s / var(--battle-speed, 1))` }} />
    ))}
  </div>;
}
function BattleResult({ result, busy, onNext, onHome, onCenter, onTeam, chain, fast, onStopChain }: any) {
  const r = result.result;
  const opp = result.opponent || result.caught;
  const caught = result.caught;
  const hero = caught || opp;
  // The real ball that caught it: server sends catchBall (and stores it
  // as caught.origin); fall back to origin, then a plain Poke Ball.
  const catchBall = String(result.catchBall || caught?.origin || '');
  const catchBallId = catchBall.endsWith('-ball') ? catchBall : 'poke-ball';
  const levelUps = (result.xpEvents || []).filter((e: string) => e.startsWith('level:')).map((e: string) => e.split(':')[1]);
  const evolved = (result.xpEvents || []).some((e: string) => e.startsWith('evolved:'));
  const evEntries = Object.entries(result.ev || {}).filter(([, v]: any) => Number(v) > 0);
  // EXP is always shown on a win/catch, under whichever field name the
  // server sent it (xpGain today; expGain/xp/exp tolerated).
  const expGain = Number(result.xpGain ?? result.expGain ?? result.xp ?? result.exp ?? result.experience ?? 0) || 0;
  const logNames = [pname(opp), pname(result.activeAfter), opp?.name, result.activeAfter?.name].filter(Boolean);
  const title = r === 'won' ? 'ניצחת!' : r === 'caught' ? `תפסת את ${pname(caught)}!`
    : r === 'lost' && result.timeoutForfeit ? 'הפסד בגלל חוסר פעולה'
    : r === 'lost' ? 'הצוות התעלף…' : 'ברחת בשלום';
  const sub = r === 'won' ? `${pname(opp)} התעלף — קרב מצוין, מאמן!`
    : r === 'caught' ? `רמה ${caught.level} · IV ${caught.ivPercent}% (דרגה ${caught.ivGrade})${caught.shiny ? ' · שייני נוצץ!' : ''} · נשלח ל${caught.location === 'team' ? 'שישייה' : 'PC'}`
    : r === 'lost' && result.timeoutForfeit
      ? `הזמן לתור נגמר ${result.timeoutStreak || 2} פעמים ברצף בלי פעולה.`
    : r === 'lost' ? 'אל דאגה — פוקי־סנטר מרפא את כולם בחינם.' : 'לפעמים נסיגה חכמה היא הניצחון האמיתי.';
  return (
    <section className={`battle-result ${r}`}>
      {(r === 'won' || r === 'caught') && <Confetti />}
      <div className="battle-result-hero"
        style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
          gap: 14, flexWrap: 'wrap', minHeight: 0, paddingTop: 8 }}>
        {result.activeAfter && r !== 'lost' && (
          <PokeImg p={result.activeAfter} className="battle-result-ace"
            style={{ position: 'relative', inset: 'auto', flex: '0 1 auto', maxWidth: '28%' }}
            alt={pname(result.activeAfter)} title={pname(result.activeAfter)} />)}
        {hero && <PokeImg p={hero} className={`battle-result-art ${r === 'won' ? 'fainted-art' : ''} ${r === 'lost' ? 'dim-art' : ''}`}
          style={{ flex: '0 1 auto', maxWidth: '52%' }} alt={pname(hero)} />}
        {r === 'caught' && (
          <span className="battle-result-ball" title={`נלכד ב־${capName(catchBallId)}`}
            style={{ position: 'relative', inset: 'auto', flex: 'none' }}>
            <img src={itemImage(null, catchBallId)} alt={capName(catchBallId)}
              onError={(e: any) => { e.currentTarget.src = itemSprite('poke-ball'); }} />
          </span>)}
        {r === 'won' && <span className="battle-result-badge"
          style={{ position: 'relative', inset: 'auto', flex: 'none' }}><Icon name="trophy" size={30} /></span>}
      </div>
      <h3>{title}</h3>
      <p className="battle-result-sub">{sub}</p>
      <div className="battle-rewards" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        {result.rewardSilver > 0 && <span className="reward-chip"><CurrencyIcon kind="silver" size={26} /><b dir="ltr">+{fmt(result.rewardSilver)}</b><small>כסף</small></span>}
        {result.rewardGold > 0 && <span className="reward-chip gold"><CurrencyIcon kind="gold" size={26} /><b dir="ltr">+{fmt(result.rewardGold)}</b><small>זהב · דרופ</small></span>}
        {result.rewardCandies > 0 && <span className="reward-chip gold"><CurrencyIcon kind="candy" size={26} /><b dir="ltr">+{fmt(result.rewardCandies)}</b><small>ממתקים · דרופ</small></span>}
        {r === 'lost' && result.lossPenalty > 0 && <span className="reward-chip"><CurrencyIcon kind="silver" size={26} /><b dir="ltr">−{fmt(result.lossPenalty)}</b><small>כסף · קנס הפסד</small></span>}
        {/* EXP is split by damage dealt: one chip per recipient when
            several team members shared the pool. */}
        {Array.isArray(result.xpShares) && result.xpShares.length > 1
          ? result.xpShares.map((sh: any) => (
            <span key={sh.instanceId} className="reward-chip"><img src={itemSprite('exp-share')} alt="" width={26} height={26} />
              <b dir="ltr">+{fmt(sh.exp)} EXP</b><small>{sh.hebrew || sh.name} · {sh.pct}% מהנזק</small></span>))
          : (r === 'won' || r === 'caught' || expGain > 0) && <span className="reward-chip"><img src={itemSprite('exp-share')} alt="" width={26} height={26} />{result.activeAfter?.level >= 100 && !(result.xpShares || []).some((sh: any) => sh.instanceId !== result.activeAfter?.id && sh.exp > 0)
          ? <><b dir="ltr">EXP MAX</b><small>{pname(result.activeAfter)} · רמה 100 — EXP לא מצטבר עוד</small></>
          : <><b dir="ltr">+{fmt(expGain)} EXP</b><small>{result.activeAfter?.xpNext ? `${pname(result.activeAfter)} · EXP ${fmt(Math.min(result.activeAfter.xp || 0, result.activeAfter.xpNext))}/${fmt(result.activeAfter.xpNext)}` : 'EXP לצוות'}</small></>}</span>}
        {(r === 'won' || r === 'caught') && evEntries.map(([k, v]: any) => (
          <span key={k} className="reward-chip"><img src={itemSprite('macho-brace')} alt="" width={26} height={26} />
            <b dir="ltr">+{v} EV</b><small>{STAT_HE[k] || k}</small></span>))}
        {result.badge && <span className="reward-chip gold"><Icon name="badge" size={26} /><b>{/^[a-z][a-z0-9-]*$/.test(String(result.badge)) ? capName(String(result.badge)) : result.badge}</b><small>תג מכון חדש!</small></span>}
        {levelUps.length > 0 && <span className="reward-chip gold"><img src={itemSprite('rare-candy')} alt="" width={26} height={26} />
          <b>רמה {levelUps[levelUps.length - 1]}</b><small>{pname(result.activeAfter)} עלה רמה!</small></span>}
        {evolved && <span className="reward-chip gold"><Icon name="sparkle" size={26} /><b>התפתחות!</b><small>הפוקימון שלך התפתח</small></span>}
        {(result.drops || []).map((d: any) => (
          <span key={d.itemId} className="reward-chip gold">
            <ItemIcon item={d} id={d.itemId} size={26} />
            <b>{d.he}{d.qty > 1 ? ` ×${d.qty}` : ''}</b><small>מצאת בקרב · נוסף לתיק</small></span>))}
        {result.trainerLevelUp && <span className="reward-chip gold"><Icon name="star" size={26} /><b>דרגת מאמן {result.trainerLevel}</b><small>טווחי שדה חדשים נפתחו</small></span>}
        {result.activeAfter && <span className="reward-chip"><Icon name="heart" size={24} />
          <b dir="ltr">{result.activeAfter.hp}/{result.activeAfter.maxHp} HP</b>
          <small>{pname(result.activeAfter)} — HP שנותר</small></span>}
      </div>
      {(result.log || []).length > 0 && (
        <div className="battle-result-log">
          {result.log.map((l: string, i: number) => <div key={i}><i aria-hidden /><span><LogText text={l} names={logNames} /></span></div>)}
        </div>)}
      <div className="battle-result-actions">
        {r === 'lost'
          ? <button className="btn primary big-btn" onClick={onCenter}>לפוקי־סנטר לריפוי</button>
          : <button className="btn primary big-btn" disabled={busy} onClick={onNext}>
              {busy ? 'מחפש מפגש…' : <>קרב שדה נוסף באזור <Icon name="grass" size={18} /></>}</button>}
        {r === 'caught' && <button className="btn" onClick={onTeam}>לראות בצוות</button>}
        <button className="btn ghost" onClick={onHome}>הביתה</button>
      </div>
    </section>
  );
}

function LuckPanel({ luck }: any) {
  const totalMult = luck?.totalMultiplier ?? luck?.multiplier ?? 1;
  const bd = luck?.breakdown || {};
  const [nowMs, setNowMs] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNowMs(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (!luck) return null;
  const left = Math.max(0, (luck.resetsAt || 0) - nowMs);
  const hh = Math.floor(left / 3600000), mm = Math.floor(left / 60000) % 60, ss = Math.floor(left / 1000) % 60;
  const countdown = `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  const tiers = luck.tiers || [];
  const maxUpTo = tiers.length ? tiers[tiers.length - 1].upTo : 900;
  const rows: any[] = [
    ['uncommon', 'נדיר', 448], ['rare', 'נדיר מאוד', 149],
    ['veryRare', 'כמעט אגדי', 248], ['legendary', 'אגדי', 150],
  ];
  return (
    <section className={`luck-panel ${luck.enabled && totalMult > 1 ? 'active' : ''}`} aria-label="Luck Boost">
      <div className="luck-head">
        <b><Icon name="sparkle" size={20} /> Luck Boost</b>
        {luck.enabled
          ? <span className="luck-mult" dir="ltr" title="מכפיל כולל: יומי × בוסט מתוזמן × קוסמטיקה">×{totalMult}</span>
          : <span className="luck-off">כבוי כרגע</span>}
        {(bd.timed > 1 || bd.cosmetic > 1) && (
          <span className="luck-breakdown">
            יומי <bdi dir="ltr">×{bd.daily ?? luck.multiplier}</bdi>
            {bd.timed > 1 && <> · בוסט מתוזמן <bdi dir="ltr">×{bd.timed}</bdi>
              {luck.timedExpiresAt ? <> עד {new Date(luck.timedExpiresAt).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</> : null}</>}
            {bd.cosmetic > 1 && <> · קוסמטיקה <bdi dir="ltr">×{bd.cosmetic}</bdi></>}
          </span>)}
        <span>מפגשים היום: <bdi dir="ltr">{fmt(luck.countToday)}</bdi></span>
        <span>איפוס בעוד <bdi dir="ltr">{countdown}</bdi></span>
      </div>
      <div className="luck-bar" aria-hidden>
        <i style={{ width: `${Math.min(100, (luck.countToday / maxUpTo) * 100)}%` }} />
        {tiers.map((t: any, i: number) => (
          <em key={i} style={{ insetInlineStart: `${Math.min(100, (t.upTo / maxUpTo) * 100)}%` }}
            title={`עד ${t.upTo}: ×${t.mult}`} />))}
      </div>
      <div className="luck-tiers">
        {tiers.map((t: any, i: number) => {
          const from = i === 0 ? 0 : tiers[i - 1].upTo;
          const current = luck.enabled && luck.countToday >= from && luck.countToday < t.upTo;
          return <span key={i} className={current ? 'current' : ''}>
            <bdi dir="ltr">{from}–{t.upTo}</bdi> מפגשים · <b dir="ltr">×{t.mult}</b></span>;
        })}
        <span className={luck.enabled && luck.countToday >= maxUpTo ? 'current' : ''}>
          <bdi dir="ltr">{maxUpTo}+</bdi> · בלי בוסט</span>
      </div>
      <div className="luck-chances">
        {rows.map(([id, he, speciesId]: any) => (
          <span key={id} className="luck-chance">
            <img src={artwork(speciesId)} alt="" loading="lazy"
              className={totalMult > 1 ? '' : 'silhouette'} />
            <small>{he}</small>
            <b dir="ltr">{luck.chances?.[id]}%</b>
            {totalMult > 1 && <small className="luck-base">במקום <bdi dir="ltr">{luck.baseChances?.[id]}%</bdi></small>}
          </span>))}
      </div>
      <p className="luck-note">הבוסט מכפיל את סיכויי הנדיר ומעלה במפגשי שדה, ומתאפס עם האיפוס היומי הגלובלי בשעה <bdi dir="ltr">{luck.resetTime || `${String(luck.resetHour).padStart(2, '0')}:${String(luck.resetMinute || 0).padStart(2, '0')}`}</bdi> שעון ישראל.</p>
    </section>
  );
}


// ---- Living ailments: icon chips with hover detail + sprite auras ----
const AILMENT_META: any = {
  poison:    { he: 'מורעל',  color: '#c44bd8', deep: '#6d1b7a' },
  burn:      { he: 'נשרף',   color: '#ff7a2f', deep: '#8a2b00' },
  paralysis: { he: 'משותק',  color: '#ffc400', deep: '#7a5800' },
  sleep:     { he: 'ישן',    color: '#7fa8e0', deep: '#274a7c' },
  freeze:    { he: 'קפוא',   color: '#6fd3ff', deep: '#0b4a6e' },
  confusion: { he: 'מבולבל', color: '#ff5c8a', deep: '#7c1d3d' },
  curse:     { he: 'מקולל',  color: '#9b7bff', deep: '#2c1a5e' },
  'badly-poisoned': { he: 'מורעל קשות', color: '#a11fc4', deep: '#4a0a5e' },
  'leech-seed': { he: 'זרעי יניקה', color: '#2fbf71', deep: '#0d5c33' },
  trap:      { he: 'לכוד',   color: '#e08a3c', deep: '#6e3a08' },
  infatuation: { he: 'מאוהב', color: '#ff6b9d', deep: '#7c1d3d' },
  nightmare: { he: 'סיוט',   color: '#5a4bd8', deep: '#1d145e' },
  taunt:     { he: 'מושמץ',  color: '#ff5340', deep: '#6e1408' },
  encore:    { he: 'הדרן',   color: '#ffb020', deep: '#6e4a00' },
  disable:   { he: 'מנוטרל', color: '#8a93a8', deep: '#2c3247' },
  yawn:      { he: 'מפהק',   color: '#7fa8e0', deep: '#274a7c' },
  'perish-song': { he: 'שיר כיליון', color: '#c44bd8', deep: '#4a0a5e' },
  ingrain:   { he: 'מושרש',  color: '#4caf50', deep: '#14532d' },
  embargo:   { he: 'אמברגו', color: '#b3261e', deep: '#4a0d0a' },
  'heal-block': { he: 'חסום ריפוי', color: '#e05299', deep: '#5e1038' },
  torment:   { he: 'מיוסר',  color: '#7a5af8', deep: '#2c1a5e' },
  silence:   { he: 'מושתק',  color: '#607d8b', deep: '#263238' },
  protect:   { he: 'מוגן',   color: '#57b6ff', deep: '#123a6e' },
  reflect:   { he: 'Reflect', color: '#f95587', deep: '#6e1230' },
  'light-screen': { he: 'Light Screen', color: '#ffd75e', deep: '#7a5200' },
  ability:   { he: 'יכולת',  color: '#7ac74c', deep: '#245c14' },
};
function AilmentIcon({ type, size = 15 }: any) {
  const paths: any = {
    poison: 'M12 3c3.5 4.2 6 7.6 6 11a6 6 0 1 1-12 0c0-3.4 2.5-6.8 6-11z M9.2 14.2a1.4 1.4 0 1 0 0 .01M14.8 14.2a1.4 1.4 0 1 0 0 .01',
    burn: 'M12 2.5c1 3.8-3.2 5.6-3.2 9a3.4 3.4 0 0 0 6.8 0c0-1.5-.8-2.6-1.6-3.8 2.6 1.4 4.5 4 4.5 7A6.5 6.5 0 0 1 5.5 21a6.5 6.5 0 0 1-.4-13C7.6 6 10.4 4.6 12 2.5z',
    paralysis: 'M13 2 4.5 13.5H11L9.8 22 19 10h-6.5L13 2z',
    sleep: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z',
    freeze: 'M12 2v20M4 6l16 12M20 6L4 18M12 2l-2.5 3M12 2l2.5 3M12 22l-2.5-3M12 22l2.5-3',
    confusion: 'M12 12m-1.6 0a1.6 1.6 0 1 0 3.2 0a3.4 3.4 0 1 0-3.4 3.4a5.6 5.6 0 1 0 5.6-5.6a8 8 0 1 0-8 8',
    curse: 'M12 3a7 7 0 0 1 7 7v9l-2.6-2.2L14 19l-2-2.2L10 19l-2.4-2.2L5 19v-9a7 7 0 0 1 7-7z M9.4 11.4a1.3 1.3 0 1 0 0 .01M14.6 11.4a1.3 1.3 0 1 0 0 .01',
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden focusable="false">
      <path d={paths[type] || paths.confusion} fillRule="evenodd" />
    </svg>
  );
}
const ailmentDetail = (a: any, name: string) => {
  const turns = a.turnsRemaining != null
    ? `נותרו עוד ${a.turnsRemaining} ${a.turnsRemaining === 1 ? 'תור' : 'תורות'}` : '';
  switch (a.type) {
    case 'poison': return [`${name} מאבד ${a.perTurnDamage ?? '⅛'} HP בסוף כל תור מהרעל.`,
      'נמשך עד ריפוי (Antidote / Full Heal / פוקי־סנטר) — החלפה לא מרפאה.'];
    case 'burn': return [`${name} מאבד ${a.perTurnDamage ?? '⅛'} HP בסוף כל תור מהכוויה, וההתקפה הפיזית שלו חצויה.`,
      'נמשך עד ריפוי (Burn Heal / Full Heal / פוקי־סנטר).'];
    case 'paralysis': return ['המהירות חצויה, ובכל תור יש 25% סיכוי שלא יוכל לזוז כלל.',
      'נמשך עד ריפוי (Paralyze Heal / Full Heal / פוקי־סנטר).'];
    case 'sleep': return [`${name} ישן ולא יכול לתקוף.`, `${turns} של שינה — או הערה ב־Awakening.`];
    case 'freeze': return [`${name} קפוא ולא יכול לזוז.`,
      'בכל תור 20% סיכוי להפשיר; מתקפת אש מפשירה מיד.'];
    case 'confusion': return ['בכל תור 33% סיכוי לפגוע בעצמו במקום לתקוף.',
      `${turns} של בלבול — החלפת פוקימון מסיימת אותו מיד.`];
    case 'curse': return [`הקללה גובה ${a.perTurnDamage ?? '¼'} HP בסוף כל תור.`,
      'נמשכת עד החלפת פוקימון או סוף הקרב.'];
    case 'badly-poisoned': return [`${name} מאבד ${a.perTurnDamage ?? '⅟₁₆'} HP בסוף התור, והנזק גדל בכל תור.`,
      'נמשך עד ריפוי — החלפה מאפסת את מונה הנזק.'];
    case 'leech-seed': return [`זרעי היניקה שואבים ${a.perTurnDamage ?? '⅛'} HP בכל תור ומרפאים את היריב.`,
      'נמשך עד החלפת פוקימון.'];
    case 'trap': return [`${name} לכוד, מאבד ${a.perTurnDamage ?? '⅛'} HP בכל תור ולא יכול להתחלף או לברוח.`, turns];
    case 'infatuation': return ['בכל תור 50% סיכוי שלא יוכל לתקוף מרוב אהבה.', 'החלפת פוקימון מסיימת זאת מיד.'];
    case 'nightmare': return [`הסיוט גובה ${a.perTurnDamage ?? '¼'} HP בכל תור שינה.`, 'נגמר כשהפוקימון מתעורר.'];
    case 'taunt': return ['יכול להשתמש רק במהלכי תקיפה.', turns];
    case 'encore': return [`חייב לחזור על המהלך ${a.move || ''}.`, turns];
    case 'disable': return [`המהלך ${a.move || ''} מנוטרל.`, turns];
    case 'yawn': return [`${name} יירדם בסוף התור.`, 'החלפה לפני כן תמנע את השינה.'];
    case 'perish-song': return ['כשספירת הכיליון מגיעה לאפס, הפוקימון מתעלף.', 'החלפת פוקימון מבטלת את הספירה.'];
    case 'ingrain': return [`מתרפא ${a.perTurnHeal ?? '⅟₁₆'} HP בכל תור, אבל לא יכול להתחלף או לברוח.`, ''];
    case 'embargo': return ['אי אפשר להשתמש בפריטים בקרב.', turns];
    case 'heal-block': return ['אי אפשר להתרפא ממהלכים או פריטים.', turns];
    case 'torment': return ['לא יכול להשתמש באותו מהלך פעמיים ברצף.', 'החלפת פוקימון מסיימת זאת.'];
    case 'silence': return ['מהלכי קול חסומים.', turns];
    case 'protect': return ['מוגן לגמרי מפני מתקפות בתור הזה.', 'שימוש רצוף עלול להיכשל.'];
    case 'reflect': return ['נזק ממתקפות פיזיות חצוי.', turns];
    case 'light-screen': return ['נזק ממתקפות מיוחדות חצוי.', turns];
    case 'ability': return [`היכולת הפעילה: ${a.ability || ''} (worry-seed).`, 'החלפת פוקימון מחזירה את היכולת המקורית.'];
    default: return ['אפקט סטטוס פעיל.'];
  }
};
// Server sends rich ailments; fall back to deriving from legacy fields.
function ailmentsOf(fighter: any, battle: any, side: 'player' | 'opponent') {
  const rich = fighter?.ailments || (side === 'player' ? battle?.playerAilments : battle?.opponentAilments);
  if (Array.isArray(rich) && rich.length) return rich;
  const out: any[] = [];
  const st = fighter?.status || (side === 'player' ? battle?.playerStatus : battle?.opponentStatus);
  if (st) out.push({ type: st, turnsRemaining: st === 'sleep' ? Math.max(1, fighter?.sleepTurns || 1) : null,
    perTurnDamage: (st === 'poison' || st === 'burn') && fighter?.maxHp ? Math.max(1, Math.floor(fighter.maxHp / 8)) : null });
  const conf = fighter?.confusionTurns || (side === 'player' ? battle?.playerConfusionTurns : 0);
  if (conf > 0 || fighter?.confusion) out.push({ type: 'confusion', turnsRemaining: conf || null });
  if (fighter?.cursed || (side === 'player' ? battle?.playerCursed : battle?.opponentCursed))
    out.push({ type: 'curse', turnsRemaining: null, perTurnDamage: fighter?.maxHp ? Math.max(1, Math.floor(fighter.maxHp / 4)) : null });
  return out;
}
function AilmentChips({ fighter, battle, side }: any) {
  const [open, setOpen] = useState('');
  const [pos, setPos] = useState<any>(null);
  const chipRefs = useRef<any>({});
  const tipRefs = useRef<any>({});
  const openedAt = useRef(0);
  const list = ailmentsOf(fighter, battle, side);
  const listKey = list.map((a: any) => a.type).join(',');
  // Smart placement: the tip is portalled to <body> and position:fixed.
  // The portal is essential — .fighter-info has backdrop-filter, which
  // makes it the containing block for fixed descendants, so a tip left
  // inside the card gets viewport coordinates applied relative to the
  // card and lands outside the arena, clipped by its overflow:hidden
  // (hover showed nothing at all). From <body>, fixed really is the
  // viewport: centred on the chip, then clamped inside both the arena
  // and the window — so the opponent's tip on the right flips leftwards
  // instead of being cut at the arena edge, on mobile too. Flips above
  // the chip when there is no room below.
  const place = (type: string) => {
    const chip = chipRefs.current[type];
    const tip = tipRefs.current[type];
    if (!chip || !tip) return;
    const r = chip.getBoundingClientRect();
    const w = tip.offsetWidth, h = tip.offsetHeight, pad = 8;
    const arena = chip.closest('.battle-arena')?.getBoundingClientRect();
    let minX = pad, maxX = window.innerWidth - w - pad;
    if (arena && arena.width >= w + pad * 2) {
      minX = Math.max(pad, arena.left + pad);
      maxX = Math.min(maxX, arena.right - w - pad);
    }
    const left = Math.max(minX, Math.min(r.left + r.width / 2 - w / 2, Math.max(minX, maxX)));
    let top = r.bottom + 10, above = false;
    if (top + h > window.innerHeight - pad && r.top - h - 10 >= pad) {
      above = true; top = r.top - h - 10;
    }
    top = Math.max(pad, Math.min(top, Math.max(pad, window.innerHeight - h - pad)));
    const arrow = Math.max(20, Math.min(r.left + r.width / 2 - left, w - 20));
    setPos({ type, left, top, above, arrow });
  };
  const show = (type: string) => {
    if (open !== type) openedAt.current = Date.now();
    setOpen(type);
    place(type);
  };
  const hide = () => setOpen('');
  // Close if the ailment disappears (cured / next chained battle), and
  // keep the tip glued to its chip on scroll/resize while open.
  useEffect(() => { if (open && !listKey.split(',').includes(open)) hide(); }, [listKey]);
  useEffect(() => {
    if (!open) return;
    place(open);
    const onMove = () => place(open);
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => { window.removeEventListener('resize', onMove); window.removeEventListener('scroll', onMove, true); };
  }, [open, listKey]);
  if (!list.length) return null;
  return (
    <span className="ailment-chips">
      {list.map((a: any) => {
        const meta = AILMENT_META[a.type] || AILMENT_META.confusion;
        const lines = ailmentDetail(a, pname(fighter));
        const isOpen = open === a.type && pos?.type === a.type;
        return (
          <span key={a.type} ref={(el: any) => { chipRefs.current[a.type] = el; }}
            className={`ailment-chip ail-${a.type} ${isOpen ? 'open' : ''}`}
            style={{ ['--ail' as any]: meta.color, ['--ail-deep' as any]: meta.deep }}>
            <button type="button" className="ailment-btn" aria-expanded={isOpen}
              aria-label={`${meta.he}${a.turnsRemaining != null ? `, נותרו ${a.turnsRemaining} תורות` : ''} — פרטים`}
              onClick={e => { e.stopPropagation();
                // A tap fires mouseenter+focus before click; don't let that
                // same tap toggle the tip straight back closed on mobile.
                if (open === a.type && Date.now() - openedAt.current > 450) hide();
                else show(a.type); }}
              onMouseEnter={() => show(a.type)} onMouseLeave={hide}
              onFocus={() => show(a.type)} onBlur={hide}>
              <span className="ailment-icon"><AilmentIcon type={a.type} /></span>
              <span>{meta.he}</span>
              {a.turnsRemaining != null && <span className="ailment-turns" dir="ltr">×{a.turnsRemaining}</span>}
            </button>
            {createPortal(
              <span className={`ailment-tip ${isOpen ? 'open' : ''} ${pos?.type === a.type && pos?.above ? 'above' : ''}`}
                role="tooltip" dir="rtl"
                ref={(el: any) => { tipRefs.current[a.type] = el; }}
                style={{ ['--ail' as any]: meta.color, ['--ail-deep' as any]: meta.deep,
                  ...(pos?.type === a.type
                    ? { left: pos.left, top: pos.top, ['--tip-arrow' as any]: `${pos.arrow}px` }
                    : {}) }}>
                <b><AilmentIcon type={a.type} size={17} /> {meta.he}
                  {a.turnsRemaining != null && <em>נותרו {a.turnsRemaining} {a.turnsRemaining === 1 ? 'תור' : 'תורות'}</em>}</b>
                {lines.map((l: string, i: number) => <span key={i}>{l}</span>)}
              </span>, document.body)}
          </span>
        );
      })}
    </span>
  );
}
// Animated status aura around the sprite: poison bubbles, burn flames,
// paralysis sparks, orbiting confusion stars, floating Zzz, curse wisps,
// freeze crystals. Pure CSS particles, cheap and reduced-motion aware.
function AilmentAura({ fighter, battle, side }: any) {
  const list = ailmentsOf(fighter, battle, side);
  if (!list.length) return null;
  const glyph: any = { sleep: 'Z', confusion: '✦', freeze: '✧', curse: '✦' };
  return (
    <span className="ailment-aura" aria-hidden>
      {list.map((a: any) => (
        <span key={a.type} className={`aura aura-${a.type}`}>
          {Array.from({ length: a.type === 'confusion' ? 5 : 7 }).map((_, i) => (
            <i key={i} style={{ ['--i' as any]: i }}>{glyph[a.type] || ''}</i>
          ))}
        </span>
      ))}
    </span>
  );
}

// Forced replacement after a faint: support every field shape the server
// may send, plus the plain signal (active at 0 HP with a healthy teammate).
function battleNeedsSwitch(b: any): boolean {
  if (!b?.active) return false;
  if (b.needSwitch || b.mustSwitch || b.switchRequired || b.awaitingSwitch
    || b.forcedSwitch || b.phase === 'switch' || b.me?.needsSwitch) return true;
  const team = b.team?.length ? b.team : [];
  return b.active.hp <= 0 && team.some((p: any) => p.id !== b.active.id && p.hp > 0);
}
// Preserve the page scroll position across a battle start/end render.
const restoreScroll = (y: number) => {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y);
  }));
};


// Mid-battle evolution consent: approve evolves now; refusing blocks
// that evolution forever (server-enforced).
const CELEB_SPARKS = [
  [8, 18], [16, 62], [26, 30], [72, 22], [84, 55], [92, 30], [60, 12], [38, 10],
] as const;
function CelebSparks() {
  return <>{CELEB_SPARKS.map(([x, y], i) => (
    <span key={i} className="celeb-spark"
      style={{ left: x + '%', top: y + '%', animationDelay: (i * 0.23) + 's' }} />))}</>;
}

export function EvolutionPrompt({ pokemon, onDecide, busy }: any) {
  const pending = pokemon?.pendingEvo;
  if (!pending?.to) return null;
  const color = TYPE_COLOR[(pokemon?.types || [])[0]] || '#8b5cf6';
  return (
    <Modal title="✨ התפתחות!" onClose={() => {}} wide className="celeb-modal">
      <div className="celeb" style={{ ['--celeb' as any]: color }}>
        <div className="celeb-hero">
          <CelebSparks />
          <span className="celeb-kicker">✨ רגע של התפתחות ✨</span>
          <h3 className="celeb-title">{pname(pokemon)} רוצה להתפתח!</h3>
          <p className="celeb-sub">האור כבר עוטף אותו… לאשר את ההתפתחות
            ל־<b dir="ltr">{capName(pending.toName || '')}</b>?</p>
          <div className="celeb-stage">
            <div className="celeb-fig small">
              <img src={artwork(pending.from)} alt={pending.fromName} />
              <span className="celeb-name" dir="ltr">{capName(pending.fromName || pname(pokemon))}</span>
              <span className="celeb-lv">Lv.{pokemon.level}</span>
            </div>
            <span className="celeb-arrow">⬅</span>
            <div className="celeb-fig">
              <span className="celeb-ring" />
              <img src={artwork(pending.to)} alt={pending.toName} />
              <span className="celeb-name" dir="ltr">{capName(pending.toName || '')}</span>
              <span className="celeb-lv">הצורה החדשה ✨</span>
            </div>
          </div>
        </div>
        <div className="celeb-body">
          <div className="celeb-warn"><span>⚠️</span><span>
            אם תסרב, ההתפתחות הזו <b>לא תוצע שוב לעולם</b> — והמהלכים של
            הצורה המפותחת לא יהיו זמינים גם ברמה 100.
          </span></div>
          <div className="celeb-actions">
            <button className="celeb-btn gold" disabled={busy} onClick={() => onDecide(true)}>
              ✨ להתפתח עכשיו!</button>
            <button className="celeb-btn ghost" disabled={busy} onClick={() => onDecide(false)}>
              לא</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

// Mid-battle level-up move learning: full info on the new move and on
// each of the current four; with a full moveset the player picks which
// move to sacrifice. Refusing keeps the move in the Move Master.
const MOVE_CLS_HE: any = { physical: 'פיזי', special: 'מיוחד', status: 'סטטוס' };
function MoveInfoCard({ d, pokemon, action }: any) {
  if (!d) return null;
  const mc = TYPE_COLOR[d.type] || '#7b8db0';
  const stab = d.type && d.power > 0 && (pokemon?.types || []).includes(d.type);
  const ailmentHe: any = { burn: 'כוויה', poison: 'הרעלה', paralysis: 'שיתוק', sleep: 'שינה',
    freeze: 'הקפאה', confusion: 'בלבול', 'bad-poison': 'הרעלה חמורה', trap: 'לכידה',
    'leech-seed': 'זרעי יניקה', infatuation: 'התאהבות', nightmare: 'סיוט', yawn: 'פיהוק',
    torment: 'ייסורים', disable: 'נטרול', embargo: 'אמברגו', 'heal-block': 'חסימת ריפוי',
    'perish-song': 'שיר כיליון', ingrain: 'השרשה', 'tar-shot': 'זפת', silence: 'השתקה' };
  const tags: any[] = [];
  if (stab) tags.push(<span key="stab" className="celeb-tag hot">STAB ×1.5 ⭐</span>);
  if (d.ailment && ailmentHe[d.ailment])
    tags.push(<span key="ail" className="celeb-tag">{ailmentHe[d.ailment]}{d.ailmentChance ? ` ${d.ailmentChance}%` : ''}</span>);
  if (d.drain > 0) tags.push(<span key="dr" className="celeb-tag">שואב {d.drain}% מהנזק</span>);
  if (d.drain < 0) tags.push(<span key="rc" className="celeb-tag">נזק חוזר {Math.abs(d.drain)}%</span>);
  if (d.healing > 0) tags.push(<span key="he" className="celeb-tag">מרפא {d.healing}%</span>);
  if (d.minHits) tags.push(<span key="mh" className="celeb-tag">{d.minHits}–{d.maxHits} פגיעות</span>);
  // Stat changes are spelled out in the description below (Hebrew stat
  // names), so no duplicate English tags here.
  return (
    <div className="celeb-move" style={{ ['--move' as any]: mc }}>
      <div className="celeb-move-top">
        <b dir="ltr">{moveHe(d.move || d.name)}</b>
        {d.type && <span className="type" style={{ background: mc }}>{TYPE_HE[d.type]}</span>}
        {(d.cls || d.damage_class) &&
          <span className="celeb-cls">{MOVE_CLS_HE[d.cls || d.damage_class] || ''}</span>}
      </div>
      <div className="celeb-stats">
        <div className="celeb-stat"><small>עוצמה</small>
          <b dir="ltr">{d.power || '—'}</b></div>
        <div className="celeb-stat"><small>דיוק</small>
          <b dir="ltr">{d.accuracy ? d.accuracy + '%' : '—'}</b></div>
        <div className="celeb-stat"><small>PP</small><b dir="ltr">{d.pp || '—'}</b></div>
        <div className="celeb-stat"><small>עדיפות</small>
          <b dir="ltr">{d.priority ? (d.priority > 0 ? '+' + d.priority : d.priority) : '0'}</b></div>
      </div>
      {d.power > 0 &&
        <div className="celeb-power"><i style={{ width: Math.min(100, d.power / 1.5) + '%' }} /></div>}
      <p className="celeb-move-desc">{moveDescription(d)}</p>
      {tags.length > 0 && <div className="celeb-tags">{tags}</div>}
      {action}
    </div>
  );
}

export function PendingMovePrompt({ pokemon, onDecide, busy, chainNote }: any) {
  const queue = pokemon?.pendingMoves || [];
  const [data, setData] = useState<any>(null);
  const headKey = queue[0] ? `${pokemon.id}|${queue[0].move}|${queue.length}` : '';
  // Synchronous submit lock: the parent's busy state only disables the
  // buttons after a re-render, so a fast double-click sent the decision
  // twice and the second request toasted "אין מהלך ממתין להחלטה".
  const lockRef = useRef('');
  const decide = (approve: boolean, replaceMove?: string) => {
    if (lockRef.current === headKey) return;
    lockRef.current = headKey;
    Promise.resolve(onDecide(approve, replaceMove))
      .catch(() => {})
      .finally(() => { if (lockRef.current === headKey) lockRef.current = ''; });
  };
  useEffect(() => {
    if (!headKey) { setData(null); return; }
    // Details shipped with the battle/result payload: buttons usable
    // immediately, no separate fetch wait (audit item 18).
    if (pokemon.pendingMoveDetails?.pending?.move === queue[0]?.move) {
      setData(pokemon.pendingMoveDetails);
      return;
    }
    let live = true;
    api(`/api/pokemon/${pokemon.id}/pending-moves`)
      .then(r => { if (live) setData(r); }).catch(() => {});
    return () => { live = false; };
  }, [headKey]);
  if (!queue.length) return null;
  const full = (pokemon.moves || []).length >= 4;
  const pending = data?.pending;
  const color = TYPE_COLOR[pending?.type] || TYPE_COLOR[(pokemon?.types || [])[0]] || '#f97316';
  return (
    <Modal title="⚔️ מהלך חדש!" onClose={() => {}} wide className="celeb-modal">
      <div className="celeb" style={{ ['--celeb' as any]: color }}>
        <div className="celeb-hero">
          <CelebSparks />
          <span className="celeb-kicker">⚔️ מהלך חדש נפתח ⚔️</span>
          <h3 className="celeb-title">{pname(pokemon)} עלה לרמה {pokemon.level}!</h3>
          <p className="celeb-sub">
            {full ? 'כל 4 המשבצות תפוסות — בחר איזה מהלך להקריב בשביל החדש, או סרב.'
              : 'יש משבצת פנויה — ללמוד את המהלך החדש?'}
          </p>
          <div className="celeb-stage">
            <div className="celeb-fig">
              <span className="celeb-ring" />
              {pokemon.speciesId
                ? <img src={artwork(pokemon.speciesId)} alt={pname(pokemon)} />
                : <PokeImg p={pokemon} alt={pname(pokemon)} style={{ width: 150, height: 150 }} />}
              <span className="celeb-name" dir="ltr">{pname(pokemon)}</span>
              <span className="celeb-lv">Lv.{pokemon.level} ⬆</span>
            </div>
          </div>
          {queue.length > 1 &&
            <span className="celeb-queue">ממתינים עוד {queue.length - 1} מהלכים אחריו</span>}
        </div>
        <div className="celeb-body">
          {pending
            ? <MoveInfoCard d={pending} pokemon={pokemon} />
            : <div className="celeb-note">טוען פרטי מהלך…</div>}
          {full && data?.current?.length > 0 && (
            <>
              <div className="celeb-section">המהלכים הנוכחיים — מי יוקרב?</div>
              <div className="celeb-grid">
                {data.current.map((d: any) => (
                  <MoveInfoCard key={d.move} d={d} pokemon={pokemon}
                    action={<button className="celeb-sacrifice" disabled={busy || !pending}
                      onClick={() => decide(true, d.move)}>
                      להקריב את <span dir="ltr">{moveHe(d.move)}</span></button>} />
                ))}
              </div>
            </>
          )}
          <div className="celeb-actions">
            {!full && <button className="celeb-btn" disabled={busy || !pending}
              onClick={() => decide(true)}>⚔️ למד את המהלך!</button>}
            <button className="celeb-btn ghost" disabled={busy}
              onClick={() => decide(false)}>לא עכשיו — יישאר במאסטר המהלכים</button>
          </div>
          <div className="celeb-note">סירוב לא מוחק כלום: המהלך יישאר זמין במאסטר המהלכים מתי שתרצה.</div>
          {chainNote && <div className="celeb-note">⚡ שרשרת הקרבות המהירה מושהית בזמן ההחלטה ותמשיך מיד אחריה.</div>}
        </div>
      </div>
    </Modal>
  );
}

const fieldTrainerSrc = (trainer: any) => {
  const joker = !!trainer?.joker || trainer?.avatar === 'joker';
  const n = Number(String(trainer?.avatar || '').split('-')[1]) || (joker ? 4 : 1);
  return (TRAINERS.find((t: any) => t.id === n) || TRAINERS[0]).src;
};
// Versus split-screen intro for field-trainer encounters: trainer vs the
// player's dressed character, speed lines, then reveal. Click/key skips.
function TrainerVsIntro({ boot, trainer, onSkip }: any) {
  const joker = !!trainer?.joker || trainer?.avatar === 'joker';
  useEffect(() => {
    // Capture phase + preventDefault: the keypress that skips the intro
    // must never also activate a focused move/run button underneath.
    const skip = (e: KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); onSkip(); };
    window.addEventListener('keydown', skip, true);
    return () => window.removeEventListener('keydown', skip, true);
  }, [onSkip]);
  return (
    <div className={`trainer-vs-intro ${joker ? 'joker' : ''}`} dir="ltr" role="status"
      aria-label={`קרב מול ${trainer.name}`} onClick={onSkip} title="לחץ לדילוג">
      <span className="vs-speed-lines" aria-hidden>{Array.from({ length: 14 }).map((_, i) => <i key={i} style={{ ['--i' as any]: i }} />)}</span>
      <div className="vs-side vs-player">
        <span className="vs-char"><DressedTrainer boot={boot} user={boot.user} className="vs-dressed" /></span>
        <span className="vs-name" dir="rtl"><small>אתה</small><b>{boot.user.trainerName || boot.user.username}</b></span>
      </div>
      <div className="vs-side vs-trainer">
        <span className="vs-char"><img src={fieldTrainerSrc(trainer)} alt="" draggable={false} />
          {joker && <span className="field-trainer-cards" aria-hidden><i>♠</i><i>♥</i><i>♣</i></span>}</span>
        <span className="vs-name" dir="rtl"><small>{trainer.title || 'מאמן שדה'}</small><b>{joker ? '🃏 ' : ''}{trainer.name}</b></span>
      </div>
      <span className="vs-badge" aria-hidden>VS</span>
      <span className="vs-skip" dir="rtl">לחץ לדילוג</span>
    </div>
  );
}

// Legendary/mythical encounter intro: flashing WARNING, the legendary
// itself front and center. Actions stay locked until it ends (same lock
// as the trainer VS intro); click/key skips the animation, never acts.
function LegendaryIntro({ battle, onSkip }: any) {
  const opp = battle.opponent, a = battle.alert;
  useEffect(() => {
    const skip = (e: KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); onSkip(); };
    window.addEventListener('keydown', skip, true);
    return () => window.removeEventListener('keydown', skip, true);
  }, [onSkip]);
  return (
    <div className={`legendary-intro tier-${a.tier}`} dir="rtl" role="alert"
      aria-label={`${a.tierHe} הופיע: ${pname(opp)}`} onClick={onSkip} title="לחץ לדילוג">
      <span className="legendary-intro-stripes" aria-hidden />
      <span className="legendary-intro-warning" dir="ltr" aria-hidden>⚠ WARNING ⚠</span>
      <span className="legendary-intro-rays" aria-hidden />
      <PokeImg p={opp} className="legendary-intro-art" alt={pname(opp)} />
      <span className="legendary-intro-name">
        <small>{a.tier === 'mythical' ? '🔮 מיתולוגי הופיע!' : '👑 אגדי הופיע!'}{a.shiny ? ' · שייני ✨' : ''}</small>
        <b dir="ltr">{pname(opp)}</b>
        <span>רמה {opp.level} — אל תיתן לו לברוח!</span>
      </span>
      <span className="vs-skip">לחץ לדילוג</span>
    </div>
  );
}

// Field-trainer figure standing BEHIND the opponent pokemon, so the
// encounter reads as a trainer battle, not a wild pokemon with a label.
function FieldTrainerFigure({ trainer }: any) {
  if (!trainer) return null;
  const joker = !!trainer.joker || trainer.avatar === 'joker';
  const src = fieldTrainerSrc(trainer);
  return (
    <figure className={`field-trainer-figure ${joker ? 'joker' : ''}`} aria-label={`${trainer.name} — ${trainer.title || 'מאמן שדה'}`}>
      <span className="field-trainer-aura" aria-hidden />
      {joker && <span className="field-trainer-cards" aria-hidden><i>♠</i><i>♥</i><i>♣</i></span>}
      <img src={src} alt="" draggable={false} />
      <figcaption dir="rtl"><b>{joker ? '🃏 ' : ''}{trainer.name}</b>{trainer.title && <small>{trainer.title}</small>}</figcaption>
    </figure>
  );
}

export function BattleView({ ctx }: any) {
  const { boot, battle, setBattle, say, refresh, go, patchBoot } = ctx;
  const zoneLockedInit = (z: any, i: number) => {
    const isVip = !!(boot.user.isVip || boot.user.isAdmin || boot.user.level >= 10);
    return z.premium ? !isVip : (boot.user.badges?.length || 0) < Math.max(0, i - 2);
  };
  const [zone, setZone] = useState(() => {
    // Remember the chosen zone (incl. VIP) across visits (audit item 9);
    // fall back if it no longer exists or became locked.
    const saved = localStorage.getItem(`fieldZone:${boot.user.username}`);
    const idx = boot.zones.findIndex((z: any) => z.id === saved);
    return idx >= 0 && !zoneLockedInit(boot.zones[idx], idx) ? saved : boot.zones[0].id;
  });
  useEffect(() => {
    localStorage.setItem(`fieldZone:${boot.user.username}`, zone);
  }, [zone]);
  const fl = boot.fieldLevels || { multiplier: 2, rangeWidth: 5, maxLevel: 100, startLevel: 2,
    trainerLevel: boot.user.level, unlockedMax: Math.max(6, boot.user.level * 2), maxLow: Math.max(2, boot.user.level * 2 - 4),
    nextTrainerLevel: null, nextUnlockedMax: null };
  const clampLow = (v: number) => Math.max(fl.startLevel, Math.min(fl.maxLow, Math.round(v) || fl.startLevel));
  const [levelLow, setLevelLow] = useState(() => {
    const saved = Number(localStorage.getItem(`fieldLevelLow:${boot.user.username}`));
    return clampLow(Number.isFinite(saved) && saved > 0 ? saved : boot.user.level);
  });
  useEffect(() => { setLevelLow(v => clampLow(v)); }, [fl.maxLow, fl.startLevel]);
  useEffect(() => { localStorage.setItem(`fieldLevelLow:${boot.user.username}`, String(levelLow)); }, [levelLow]);
  const levelHigh = levelLow + fl.rangeWidth - 1;
  const [busy, setBusyState] = useState(false);
  const busyRef = useRef(false);
  const timerFiredRef = useRef({ key: '', at: 0 });
  const setBusy = (v: boolean) => { busyRef.current = v; setBusyState(v); };
  const battleRef = useRef<any>(null);
  useEffect(() => { battleRef.current = battle; }, [battle]);
  const [anim, setAnim] = useState('');
  // Juicy type-based attack effects (visual only, click arena to skip)
  const [fx, setFx] = useState<BattleFxState | null>(null);
  const fxTimers = useRef<any[]>([]);
  const clearFx = () => { fxTimers.current.forEach(clearTimeout); fxTimers.current = []; setFx(null); };
  const fxLater = (ms: number, fn: () => void) => { fxTimers.current.push(setTimeout(fn, ms)); };
  // The exact ball thrown (item row, so custom/admin balls keep their
  // sprite too) — the arena animation must show Master Ball as Master
  // Ball, Ultra as Ultra, and so on for every ball.
  const [thrownBall, setThrownBall] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [evoBusy, setEvoBusy] = useState(false);
  const movePokemon = battle?.active?.pendingMoves?.length ? battle.active
    : result?.activeAfter?.pendingMoves?.length ? result.activeAfter : null;
  const [moveBusy, setMoveBusy] = useState(false);
  const moveBusyRef = useRef(false);
  const decideMove = async (approve: boolean, replaceMove?: string) => {
    if (!movePokemon || moveBusyRef.current) return;
    moveBusyRef.current = true; setMoveBusy(true);
    try {
      const r = await api(`/api/pokemon/${movePokemon.id}/move-decision`,
        { body: { approve, replaceMove } });
      say(r.learned ? `⚔️ ${pname(r.pokemon)} למד את ${moveHe(r.learned)}!${r.replaced ? ` במקום ${moveHe(r.replaced)}` : ''}`
        : `${moveHe(r.refused)} לא נלמד — זמין במאסטר המהלכים`,
        r.learned ? 'success' : 'warn', { image: pokemonImage(r.pokemon) });
      setResult((prev: any) => prev ? { ...prev, activeAfter: r.pokemon } : prev);
      if (r.battle) setBattle(r.battle);
      else setBattle((prev: any) => prev ? { ...prev, active: { ...prev.active, ...r.pokemon } } : prev);
      // Release busy BEFORE the background refresh: the next queued
      // decision must not wait on a full bootstrap (audit item 18).
      moveBusyRef.current = false; setMoveBusy(false);
      refresh();
      return;
    } catch (e: any) {
      if (/אין מהלך ממתין/.test(e.message || '')) refresh();
      else say(e.message, 'error');
    }
    moveBusyRef.current = false; setMoveBusy(false);
  };
  const evoPokemon = !movePokemon && battle?.active?.pendingEvo ? battle.active
    : !movePokemon && result?.activeAfter?.pendingEvo ? result.activeAfter : null;
  const decideEvolution = async (approve: boolean) => {
    if (!evoPokemon || evoBusy) return;
    setEvoBusy(true);
    try {
      const r = await api(`/api/pokemon/${evoPokemon.id}/evolution-decision`, { body: { approve } });
      say(approve ? `✨ ${pname(r.pokemon)} התפתח!` : 'ההתפתחות בוטלה לצמיתות', approve ? 'success' : 'warn',
        { image: pokemonImage(r.pokemon) });
      setResult((prev: any) => prev ? { ...prev, activeAfter: r.pokemon } : prev);
      setBattle((prev: any) => prev ? { ...prev, active: { ...prev.active, ...r.pokemon } } : prev);
      await refresh();
    } catch (e: any) { say(e.message, 'error'); }
    setEvoBusy(false);
  };
  const [tab, setTab] = useState<'moves' | 'balls' | 'items' | 'switch'>('moves');
  const [tip, setTip] = useState<any>(null);
  const [fleeConfirmOpen, setFleeConfirmOpen] = useState(false);
  const [intro, setIntro] = useState('');
  // VS intro lock: from the first frame of a field-trainer battle until
  // the intro ends AND the pokemon have appeared, no battle action may
  // fire — moves, balls, items, switch, run, keys or the turn timer.
  const [finishedIntroKey, setFinishedIntroKey] = useState('');
  const [pokemonReveal, setPokemonReveal] = useState(false);
  const revealTimerRef = useRef<any>(null);
  const trainerIntroKey = battle?.kind === 'field-trainer' ? `trainer|${battle.id}` : '';
  const legendaryIntroKey = battle?.kind === 'wild'
    && (battle.alert?.tier === 'legendary' || battle.alert?.tier === 'mythical')
    ? `legendary|${battle.id}` : '';
  const introLocked = !!battle && (((!!trainerIntroKey && finishedIntroKey !== trainerIntroKey)
    || (!!legendaryIntroKey && finishedIntroKey !== legendaryIntroKey)) || pokemonReveal);
  const introLockedRef = useRef(false);
  introLockedRef.current = introLocked;
  const finishIntro = (trainer: boolean, key = '') => {
    setIntro('');
    if (!trainer && !key) return;
    setFinishedIntroKey(key || trainerIntroKey);
    // Brief reveal beat: pokemon pop in, controls stay locked.
    setPokemonReveal(true);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    clearTimeout(revealTimerRef.current);
    revealTimerRef.current = setTimeout(() => setPokemonReveal(false), fast ? 0 : reduced ? 160 : 520);
  };
  const [searching, setSearching] = useState(false);
  // Single "מהיר" toggle: faster animations + automatic field-battle chain
  // (next battle in the same zone/range starts by itself when one ends).
  const [fast, setFast] = useState<boolean>(() => {
    const saved = localStorage.getItem(`battleFast:${boot.user.username}`);
    if (saved != null) return saved === '1';
    return Number(localStorage.getItem(`battleSpeed:${boot.user.username}`)) > 1;
  });
  useEffect(() => { localStorage.setItem(`battleFast:${boot.user.username}`, fast ? '1' : '0'); }, [fast]);
  const battleSpeed = fast ? 2.5 : 1;
  // Battle effect pace: off / fast (current ~880ms) / cinematic (~1.85s).
  // Saved per user on the server; default cinematic unless the player chose otherwise.
  const [fxMode, setFxMode] = useState<FxSpeedMode>(() =>
    boot.user.settings?.battleFxSpeed === 'off' || boot.user.settings?.battleFxSpeed === 'fast'
      ? boot.user.settings.battleFxSpeed : 'cinematic');
  const cycleFxMode = () => {
    const next: FxSpeedMode = fxMode === 'fast' ? 'cinematic' : fxMode === 'cinematic' ? 'off' : 'fast';
    setFxMode(next); clearFx();
    api('/api/settings', { method: 'PUT', body: { settings: { battleFxSpeed: next } } }).catch(() => {});
  };
  // In fast chain mode the effect pace is capped at 'fast' so a chain
  // never pays cinematic time per hit; the player's saved choice is
  // untouched and applies again outside fast mode.
  const effFxMode: FxSpeedMode = fast ? 'off' : fxMode; // fast chain: no animation wait at all
  const fxTiming = FX_TIMING[effFxMode];
  // Field-battle popups are opt-in (profile/settings, default off):
  // encounter banners/toasts and field result toasts stay silent
  // unless the player enabled them. Errors always show.
  const fieldPopups = boot.user.settings?.fieldBattlePopups === true;
  // Legendary/mythical popup is independent of field-battle popups:
  // its own toggle, default ON.
  const legendaryPopups = boot.user.settings?.alertLegendary !== false;
  const rarePopups = boot.user.settings?.alertRare !== false;
  const fieldSay = (...args: any[]) => {
    const isField = battle?.kind === 'wild' || battle?.kind === 'field-trainer';
    if (!isField || fieldPopups) (say as any)(...args);
  };
  // Live game clock (1s tick, server-anchored): night/day + label in the
  // arena always match the toolbar clock.
  const clock = useGameClock(boot.clock || battle?.clock);
  // Capture sequence timing: phases run on their own clock (not gated on
  // API latency) and fast mode is capped so the suck-in + 3 wiggles stay
  // clearly visible. Inline animationDuration matches these exactly.
  const [catchSeq, setCatchSeq] = useState(0);
  const catchSpeed = fast ? 4 : Math.min(battleSpeed, 1.5);
  const catchMs = { throw: 1050 / catchSpeed, wiggle: 1260 / catchSpeed,
    success: 680 / catchSpeed, fail: 620 / catchSpeed };
  const [chain, setChain] = useState<any>(null);
  const [chainWaiting, setChainWaiting] = useState(false); // quick waiting anim between chained battles
  const chainRef = useRef<any>(null);
  const startRef = useRef<any>(null);
  // Chain transition: while the next battle loads the arena stays on
  // screen with no summary banner. The view never drops to the
  // field/zones screen or a "searching" panel between chained battles,
  // and the next encounter is requested immediately — no timer delay.
  // Stopping the chain is done by toggling מהיר off.
  const holdRef = useRef<any>(null); // { gen, since, swapped }
  const holdTimer = useRef<any>(null);
  const chainGen = useRef(0); // invalidates an in-flight chain start on stop
  const lastBattleRef = useRef<any>(null);
  useEffect(() => { if (battle) lastBattleRef.current = battle; }, [battle]);
  const mountedRef = useRef(true);
  useEffect(() => {
    // Restore on (re)mount: StrictMode's mount->cleanup->remount cycle ran
    // the cleanup once and left this false forever, which made start()
    // discard every chained battle it had just loaded.
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (holdTimer.current) clearTimeout(holdTimer.current);
    };
  }, []);
  const setChainBoth = (c: any) => { chainRef.current = c; setChain(c); };
  // Restore a live battle when the screen (re)mounts (audit item 10):
  // leaving to another tab and coming back, or a page refresh, must
  // land back in the same arena — never a fresh field screen while
  // the server still holds the battle.
  const restoredRef = useRef(false);
  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;
    if (battleRef.current) return;
    let live = true;
    api('/api/battle/current').then((r: any) => {
      if (!live || battleRef.current || !r?.battle) return;
      setBattle(r.battle);
      if (r.battle.zone?.id) setZone(r.battle.zone.id);
      if (r.battle.levelLow) setLevelLow(clampLow(r.battle.levelLow));
    }).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const clearHold = () => {
    if (holdTimer.current) { clearTimeout(holdTimer.current); holdTimer.current = null; }
    holdRef.current = null;
  };
  const stopChain = (reason = '') => {
    setChainWaiting(false);
    chainGen.current++; // a chain start still loading must not jump in
    const h = holdRef.current;
    clearHold();
    if (chainRef.current) setChainBoth({ ...chainRef.current, pending: false, stoppedReason: reason });
    // Stopping mid-transition (next battle not on screen yet) exits the
    // arena to the result panel; stopping during a live battle only ends
    // the chain after it. Busy stays owned by the in-flight start, which
    // clears it when the request settles.
    if (h && !h.swapped) setBattle(null);
  };
  // Roll straight into the next field battle: encounter request fired
  // immediately, arena never leaves the screen, no banner.
  const rollChain = (next: any, res: any) => {
    if (holdTimer.current) { clearTimeout(holdTimer.current); holdTimer.current = null; }
    setChainWaiting(true);
    const gen = ++chainGen.current;
    holdRef.current = { gen, since: Date.now(), swapped: false };
    startRef.current?.('/api/battle/wild', { zone: next.zone, levelLow: next.levelLow }, true, gen);
  };
  // Balls left must come from the freshest inventory we have: the battle
  // result carries the post-catch inventory, boot.inventory can be stale
  // mid-chain and falsely stop the chain after a catch.
  const ballsLeftNow = (caughtJustNow = false, inventory?: any[]) => (inventory || boot.inventory)
    .filter((i: any) => i.kind === 'ball')
    .reduce((sum: number, i: any) => sum + i.qty, 0) - (!inventory && caughtJustNow ? 1 : 0);
  const [zap, setZap] = useState(false);
  const toggleFast = (e?: any) => {
    // Client-only toggle: no API call, no battle action, no bubbling into
    // the arena/controls underneath (the reported "אין קרב פעיל" toast).
    e?.preventDefault?.(); e?.stopPropagation?.();
    setZap(true); setTimeout(() => setZap(false), 480);
    if (fast) { setFast(false); stopChain('השרשרת נעצרה'); return; }
    setFast(true);
    // Arming mid-battle: the chain picks up from this battle's zone/range.
    if ((battle?.kind === 'wild' || battle?.kind === 'field-trainer') && !chainRef.current?.pending)
      setChainBoth(freshChain(battle.zone?.id || zone, battle.levelLow ?? levelLow));
    // Arming at the result screen (the reported bug): roll straight into
    // the next battle instead of leaving the big result panel blocking.
    else if (!battle && (result?.kind === 'wild' || result?.kind === 'field-trainer') && (result.result === 'won' || result.result === 'caught')) {
      const next = advanceChain(chainRef.current, result, result.zone || zone, levelLow,
        ballsLeftNow(result.result === 'caught', result.inventory), result._chainKey || '');
      setChainBoth(next);
      if (next.pending) {
        // Re-enter the arena we just left so the transition happens there,
        // not on the field screen. Scroll position is preserved.
        const y = window.scrollY;
        if (lastBattleRef.current) setBattle(lastBattleRef.current);
        restoreScroll(y);
        rollChain(next, result);
      }
    }
  };
  // Fast already on + wild battle active but no chain (view remounted, battle
  // resumed): arm it — the chain must not depend on when fast was toggled.
  useEffect(() => {
    if (fast && (battle?.kind === 'wild' || battle?.kind === 'field-trainer') && !chainRef.current)
      setChainBoth(freshChain(battle.zone?.id || zone, battle.levelLow ?? levelLow));
  }, [fast, battle?.kind]);
  const speedButton = (className = '') => (
    <button type="button" disabled={introLocked} className={`battle-speed-btn speed-${fast ? 2 : 1} ${fast ? 'fast-on' : ''} ${zap ? 'zap' : ''} ${className}`} onClick={toggleFast}
      aria-pressed={fast}
      aria-label={fast ? 'מצב מהיר פעיל — לחיצה עוצרת את שרשרת הקרבות' : 'הפעל מצב מהיר ושרשרת קרבות שדה'}
      title={fast ? 'מהיר פעיל: קרב הבא מתחיל אוטומטית. לחיצה לעצירה' : 'מהיר: אנימציות מהירות ושרשרת קרבות שדה אוטומטית'}>
      <span className="battle-speed-bolt" aria-hidden>⚡</span>
      <span>{fast ? 'מהיר פעיל' : 'מהיר'}</span>
      {fast && chain?.count > 0 && <span className="battle-speed-pips" aria-hidden><i className="on" /></span>}
    </button>
  );
  const [zoneSpecies, setZoneSpecies] = useState<any>(null);
  const [speciesPage, setSpeciesPage] = useState(1);
  const loadZoneSpecies = (zid: string) =>
    api(`/api/zones/${zid}/species`).then((r: any) => {
      setZoneSpecies(r);
      preloadEncounterPool(r.species || [], `zone:${zid}:${boot.user.region}`);
      return r;
    }).catch(() => null);
  useEffect(() => {
    let live = true; setZoneSpecies(null); setSpeciesPage(1);
    api(`/api/zones/${zone}/species`).then(r => { if (live) { setZoneSpecies(r); preloadEncounterPool(r.species || [], `zone:${zone}:${boot.user.region}`); } }).catch(() => {});
    return () => { live = false; };
  }, [zone, boot.user.region]);
  // While a field battle runs, warm the likely next encounters in idle
  // time (zone pool + trainer preview) so the chain swap is instant.
  useEffect(() => {
    if (!battle || (battle.kind !== 'wild' && battle.kind !== 'field-trainer')) return;
    preloadPokemonSprite(battle.opponent);
    preloadPokemonSprite(battle.active, true);
    (battle.opponentsPreview || []).forEach((o: any) => preloadPokemonSprite(o));
    const zid = battle.zone?.id;
    if (zid && zid !== zone) {
      api(`/api/zones/${zid}/species`).then(r => preloadEncounterPool(r.species || [], `zone:${zid}:${boot.user.region}`)).catch(() => {});
    } else if (zoneSpecies?.species) {
      preloadEncounterPool(zoneSpecies.species, `zone:${zone}:${boot.user.region}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [battle?.id]);
  const introKey = useRef('');
  const skipIntroRef = useRef(false); // chained battles land instantly, no intro splash
  const pressTimer = useRef<any>(null);
  const suppressClick = useRef(false);
  useEffect(() => {
    if (!battle) { introKey.current = ''; return; }
    const skipIntro = skipIntroRef.current; skipIntroRef.current = false;
    const key = battle.kind === 'field-trainer' ? `trainer|${battle.id}`
      : (battle.alert?.tier === 'legendary' || battle.alert?.tier === 'mythical') ? `legendary|${battle.id}`
      : `${battle.label}|${battle.opponent?.speciesId}|${battle.opponentsLeft}`;
    if (introKey.current === key) return;
    introKey.current = key;
    const isLegendary = battle.kind === 'wild'
      && (battle.alert?.tier === 'legendary' || battle.alert?.tier === 'mythical');
    if (skipIntro && battle.kind !== 'field-trainer' && !isLegendary) { setIntro(''); return; }
    setIntro(battle.kind === 'wild' ? `פוקימון פראי הופיע! ${pname(battle.opponent)}` : battle.kind === 'field-trainer' ? `מאמן שדה קפץ עליך! ${battle.fieldTrainer?.name || battle.label}` : battle.label);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const ms = battle.kind === 'field-trainer' ? (reduced ? 700 : 2100)
      : isLegendary ? (reduced ? 900 : 2600) : 1050;
    const t = setTimeout(() => finishIntro(battle.kind === 'field-trainer' || isLegendary, key), fast ? 0 : ms / battleSpeed);
    return () => clearTimeout(t);
  }, [battle?.id, battle?.kind, battle?.label, battle?.opponent?.speciesId, battle?.opponentsLeft, battleSpeed]);
  // Legendary/mythical/very-rare/shiny encounter alert: dramatic banner,
  // toast with artwork and a fanfare, once per battle.
  const [alertBanner, setAlertBanner] = useState<any>(null);
  const alertSeenRef = useRef('');
  useEffect(() => {
    // The banner belongs to one battle only: a new battle (chain roll,
    // flee + re-encounter) or battle end clears any previous banner
    // immediately — its auto-hide timer is cancelled by the cleanup
    // below, so without this it would linger over the next opponent.
    const tier = battle?.alert?.tier;
    const popupAllowed = tier === 'legendary' || tier === 'mythical' ? legendaryPopups
      : tier === 'rare' ? rarePopups : fieldPopups;
    if (!popupAllowed || !battle?.alert || battle.kind !== 'wild') { setAlertBanner(null); return; }
    if (alertSeenRef.current === battle.id) return;
    alertSeenRef.current = battle.id;
    const a = battle.alert, opp = battle.opponent;
    setAlertBanner({ ...a, battleId: battle.id, speciesId: opp.speciesId,
      name: pname(opp), level: opp.level, ivPercent: opp.ivPercent,
      ivGrade: opp.ivGrade, image: pokeImgUrl(opp), zone: battle.zone?.he || '' });
    say(`${a.tierHe} הופיע! ${pname(opp)}${a.shiny && a.tier !== 'shiny' ? ' שייני' : ''} · רמה ${opp.level}`,
      'success', { key: 'encounter-alert', duration: 7000,
        image: pokeImgUrl(opp), imageAlt: pname(opp) });
    if (a.sound) playEncounterAlert(a.tier);
    const t = setTimeout(() => setAlertBanner(null), a.tier === 'legendary' || a.tier === 'mythical' ? 5200 : 3800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [battle?.id, battle?.alert]);
  const showTip = (e: any, m: any, pinned = false) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const w = Math.min(310, window.innerWidth - 16);
    const x = Math.max(8, Math.min(rect.left + rect.width / 2 - w / 2, window.innerWidth - w - 8));
    const above = rect.top > 310;
    setTip({ m, x, y: above ? rect.top - 10 : rect.bottom + 10, above, pinned });
  };
  const logRef = useRef<HTMLDivElement>(null);
  const logStickRef = useRef(true);
  useEffect(() => { logStickRef.current = true; }, [battle?.id]);
  useEffect(() => {
    const el = logRef.current; if (!el || !logStickRef.current) return;
    const raf = requestAnimationFrame(() => el.scrollTo({ top: el.scrollHeight, behavior: fast ? 'auto' : 'smooth' }));
    return () => cancelAnimationFrame(raf);
  }, [battle?.log?.length, battle?.log?.[battle.log.length - 1], battleSpeed, tab]);
  // Switch panel: a faint that needs a replacement opens it (and locks
  // the other actions below); once a healthy fighter is in — voluntary
  // switch or chosen replacement — it closes back to moves.
  const needSwitchNow = battleNeedsSwitch(battle);
  useEffect(() => {
    if (!battle) return;
    setTab(needSwitchNow ? 'switch' : 'moves');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [battle?.id, battle?.active?.id, needSwitchNow]);
  // Safety net: with מהיר on, a won/caught wild battle must NEVER sit on
  // the result panel waiting for a "קרב שדה נוסף" click — whatever path
  // dropped the chain (remount, silent cancel), roll straight on. An
  // explicit stop sets stoppedReason and fast-off disables this entirely,
  // so the player can always halt the chain.
  const autoRolledFor = useRef<any>(null);
  useEffect(() => {
    if (!fast || battle || searching || !result || (result.kind !== 'wild' && result.kind !== 'field-trainer') || result.activeAfter?.pendingEvo || result.activeAfter?.pendingMoves?.length) return;
    if (result.result !== 'won' && result.result !== 'caught') return;
    if (chain?.pending || chain?.stoppedReason) return;
    if (autoRolledFor.current === result) return;
    autoRolledFor.current = result;
    const next = advanceChain(chainRef.current, result, result.zone || zone, levelLow,
      ballsLeftNow(result.result === 'caught', result.inventory), result._chainKey || '');
    setChainBoth(next);
    if (next.pending) {
      const y = window.scrollY;
      if (lastBattleRef.current) setBattle(lastBattleRef.current);
      restoreScroll(y);
      rollChain(next, result);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fast, battle, searching, result, chain?.pending, chain?.stoppedReason]);

  const start = async (path: string, body: any = {}, fromChain = false, gen = 0, attempt = 0) => {
    // A chain roll starts while the finishing act() still holds busy; it
    // takes ownership of busy instead of bouncing off the guard.
    if (busyRef.current && !fromChain) return false;
    const scrollY = window.scrollY;
    setBusy(true); setTip(null);
    // Chained battles stay in the arena: no searching panel, result kept
    // for the summary overlay, no scroll.
    if (!fromChain) { setSearching(true); setResult(null); }
    try {
      const r = await api(path, { body });
      if (fromChain && (gen !== chainGen.current || !mountedRef.current)) {
        // Chain stopped (or view left) while loading: don't jump into
        // the battle. The live server battle is kept (never
        // overwritten); re-entering the arena resyncs to it.
        setBusy(false);
        return false;
      }
      // Decode the next foe before swapping the arena (bounded wait:
      // crossfade covers anything slower, no waiting animation).
      if (r.battle?.opponent) {
        await Promise.race([
          Promise.all([preloadPokemonSprite(r.battle.opponent), preloadPokemonSprite(r.battle.active, true)]),
          new Promise(res => setTimeout(res, fromChain ? 0 : 250)),
        ]);
        if (fromChain && (gen !== chainGen.current || !mountedRef.current)) { setBusy(false); return false; }
      }
      if (fromChain && r.battle?.kind !== 'field-trainer') skipIntroRef.current = true;
      setTab(battleNeedsSwitch(r.battle) ? 'switch' : 'moves');
      setBattle(r.battle);
      // The previous battle's result was only an overlay while this one
      // loaded. It must not outlive the swap: a stale result blocked
      // the turn-timer expiry effect forever (countdown frozen at 0 in
      // fast chain battles) and could resurrect a decided modal.
      if (fromChain) setResult(null);
      restoreScroll(scrollY);
      // Legendary / field-trainer encounters NEVER break fast mode:
      // the chain stays armed and a win rolls straight to the next battle.
      if (!fromChain) {
        if (fast && path === '/api/battle/wild')
          setChainBoth(chainRef.current && !chainRef.current.stoppedReason
            ? chainRef.current
            : freshChain(body.zone || zone, body.levelLow ?? levelLow));
      } else if (holdRef.current?.gen === gen) {
        holdRef.current.swapped = true;
        setChainWaiting(false);
        if (chainRef.current) setChainBoth({ ...chainRef.current, pending: false });
        clearHold();
      }
      setBusy(false); setSearching(false);
      return true;
    } catch (e: any) {
      // A battle is already live server-side (audit item 5): it was
      // NOT overwritten — resync the arena to it instead of erroring.
      if (e.code === 'BATTLE_IN_PROGRESS' && e.data?.battle) {
        setTab(battleNeedsSwitch(e.data.battle) ? 'switch' : 'moves');
        setBattle(e.data.battle);
        setResult(null); setChainWaiting(false);
        setBusy(false); setSearching(false);
        return true;
      }
      if (fromChain && gen !== chainGen.current) { setBusy(false); return false; }
      // A transient failure (network blip / server waking) must not kill
      // the chain and dump the player on the result panel: retry twice
      // in-arena. Real refusals (400/403: team fainted, zone locked) stop.
      if (fromChain && attempt < 2 && (!e.status || e.status >= 500)) {
        await new Promise(res => setTimeout(res, 400));
        if (gen === chainGen.current && mountedRef.current)
          return start(path, body, true, gen, attempt + 1);
        setBusy(false); return false;
      }
      say(e.message, 'error');
      setChainWaiting(false);
      // Exits the arena to the result panel with the stopped reason.
      if (fromChain) stopChain('השרשרת נעצרה: ' + e.message);
      setBusy(false); setSearching(false);
      return false;
    }
  };
  startRef.current = start;
  const act = async (body: any) => {
    if (busyRef.current || !battle || introLockedRef.current) return;
    const battleId = battle.id;
    const scrollY = window.scrollY;
    let rolling = false; // chain takes over busy; don't clear it below
    let flightEnd = 0; // optimistic FX: projectile lands at this time
    setBusy(true); setTip(null);
    const prevOppHp = battle.opponent.hp, prevMyHp = battle.active.hp, prevOppId = battle.opponent.speciesId;
    if (body.action === 'move') {
      setAnim('lunge-player');
      const md = (battle.moveDetails || []).find((m: any) => m.name === body.move);
      clearFx();
      setFx({ id: Date.now(), side: 'player', type: md?.type || battle.active.types?.[0] || 'normal',
        cls: md?.cls || 'special', stage: 'charge' });
    }
    if (body.action === 'catch') {
      const ball = [...(battle.inventory || []), ...(boot.inventory || [])]
        .find((i: any) => i.itemId === body.itemId);
      setThrownBall(ball || { itemId: body.itemId });
      setCatchSeq(n => n + 1);
      setAnim('catching');
    }
    try {
      // Capture sequence runs on its own timeline in parallel with the
      // request: throw + suck-in, then 3 visible wiggles, then success
      // click / breakout. A slow API can no longer leave the ball frozen
      // mid-sequence or skip the wiggles; the result is applied only
      // after the sequence, so HP/log never spoil it.
      let r: any; let apiError: any = null;
      const apiPromise = api('/api/battle/action', { body: { ...body, battleId,
        ...(fast && (battle.kind === 'wild' || battle.kind === 'field-trainer')
          ? { chainNext: { zone: battle.zone?.id || zone, levelLow: battle.levelLow ?? levelLow } } : {}) } })
        .then((v: any) => { r = v; }).catch((e: any) => { apiError = e; });
      if (body.action === 'move' && effFxMode === 'off') {
        // Fast/off: the hit lands on screen ~90ms after the click,
        // without waiting for the server round trip. The real damage
        // number/HP replace this optimistic flash when the reply lands.
        const md0 = (battle.moveDetails || []).find((m: any) => m.name === body.move);
        fxLater(90, () => {
          setFx({ id: Date.now(), side: 'player', type: md0?.type || 'normal',
            cls: md0?.cls || 'special', stage: 'hit', landed: true, optimistic: true });
          setAnim('hurt-opp');
        });
      }
      if (body.action === 'move' && effFxMode !== 'off') {
        // Decouple the effect from the network: after a fixed short
        // charge the projectile/slash flies immediately, without
        // waiting for the server. Damage/HP/crit sync to the landing
        // moment below (or apply at once if the reply is later).
        const md0 = (battle.moveDetails || []).find((m: any) => m.name === body.move);
        const chargeMs = 250 / battleSpeed;
        const flightMs = (md0?.cls === 'status' ? 620 : md0?.cls === 'physical' ? 340 : 300)
          * (effFxMode === 'cinematic' ? 2.1 : 1) / battleSpeed;
        flightEnd = Date.now() + chargeMs + flightMs;
        fxLater(chargeMs, () => setFx({ id: Date.now(), side: 'player',
          type: md0?.type || battle.active.types?.[0] || 'normal',
          cls: md0?.cls || 'special', stage: 'flight' }));
      }
      if (body.action === 'catch') {
        const wait = (ms: number) => new Promise(res => setTimeout(res, ms));
        await wait(catchMs.throw);
        setAnim('catch-wiggle');
        await wait(catchMs.wiggle);
        await apiPromise;
        if (apiError) {
          setAnim('catch-fail');
          await wait(catchMs.fail);
          setThrownBall(null);
          throw apiError;
        }
        setAnim(r.result === 'caught' ? 'catch-success' : 'catch-fail');
        await wait(r.result === 'caught' ? catchMs.success : catchMs.fail);
        setThrownBall(null);
      } else {
        await apiPromise;
        if (apiError) throw apiError;
        // Land the hit exactly when the projectile arrives: if the
        // reply beat the flight, hold HP/damage until impact; if the
        // reply is later, apply immediately on arrival.
        const remain = flightEnd - Date.now();
        if (remain > 0) await new Promise(res => setTimeout(res, remain));
      }
      if (r.battle) {
        if (body.action === 'move') {
          const lines = (r.battle.log || []).slice((battle.log || []).length);
          const md = (battle.moveDetails || []).find((m: any) => m.name === body.move);
          const hit = parseHit(lines, battle.active.name) || parseHit(lines, '');
          const newAil = (r.battle.opponent.ailments || []).map((a: any) => a.type)
            .find((t: string) => !(battle.opponent.ailments || []).some((a: any) => a.type === t));
          const soundOn = boot.user.settings?.music !== false;
          setFx({ id: Date.now(), side: 'player', type: md?.type || 'normal', cls: md?.cls || 'special',
            stage: 'hit', landed: effFxMode !== 'off', dmg: hit?.dmg, crit: hit?.crit, effText: hit?.effText,
            missed: hit?.missed, ailment: newAil });
          playFxSound(md?.type || 'normal', !!hit?.crit, soundOn && effFxMode !== 'off');
          fxLater(fxTiming.hit / battleSpeed, () => setFx(null));
          // Opponent counterattack gets its own juicy beat right after
          const counter = parseHit(lines, battle.opponent.name);
          if (counter && counter.dmg > 0 && r.battle.active.hp < prevMyHp) {
            fxLater(fxTiming.counterAt / battleSpeed, () => {
              setFx({ id: Date.now() + 1, side: 'opponent', type: battle.opponent.types?.[0] || 'normal',
                cls: 'special', stage: 'hit', dmg: counter.dmg, crit: counter.crit, effText: counter.effText });
              playFxSound(battle.opponent.types?.[0] || 'normal', !!counter.crit, soundOn && effFxMode !== 'off');
            });
            fxLater(fxTiming.total / battleSpeed, () => setFx(null));
          }
        }
        setBattle(r.battle);
        // Panel closes after a switch / chosen replacement; a fresh faint
        // that still needs a replacement keeps/opens it.
        if (body.action === 'switch' || battleNeedsSwitch(r.battle))
          setTab(battleNeedsSwitch(r.battle) ? 'switch' : 'moves');
        if (['catch', 'item', 'switch'].includes(body.action)) refresh();
        if (r.battle.opponent.hp < prevOppHp && r.battle.opponent.speciesId === prevOppId) setAnim('hurt-opp');
        else if (r.battle.active.hp < prevMyHp) setAnim('hurt-player');
        else setAnim('');
      } else {
        setAnim('');
        if (body.action === 'move') {
          const lines = r.log || [];
          const md = (battle.moveDetails || []).find((m: any) => m.name === body.move);
          const hit = parseHit(lines, battle.active.name) || parseHit(lines, '');
          if (hit && (hit.dmg > 0 || hit.missed)) {
            setFx({ id: Date.now(), side: 'player', type: md?.type || 'normal', cls: md?.cls || 'special',
              stage: 'hit', landed: effFxMode !== 'off', dmg: hit.dmg, crit: hit.crit, effText: hit.effText, missed: hit.missed });
            playFxSound(md?.type || 'normal', !!hit.crit, boot.user.settings?.music !== false && effFxMode !== 'off');
            fxLater(fxTiming.hit / battleSpeed, () => setFx(null));
          } else clearFx();
        }
        const res = { ...r, zone: battle.zone?.id || zone, _chainKey: battleId };
        // Counters/bag/team update from the response immediately —
        // no stale totals until the background bootstrap (16/N16).
        patchBoot?.({
          ...(r.fieldBattles ? { fieldBattles: r.fieldBattles } : {}),
          ...(r.inventory ? { inventory: r.inventory } : {}),
          ...(r.team ? { team: r.team } : {}),
        });
        if (r.result === 'caught') loadZoneSpecies(battle.zone?.id || zone);
        if (r.result === 'fled')
          fieldSay(r.fleeCost > 0
            ? `ברחת בשלום — שילמת ${fmt(r.fleeCost)} כסף (${r.fleeCostPct}% מהכסף שלך)`
            : 'ברחת בשלום', 'warn', { key: 'flee', image: itemSprite('poke-ball') });
        // Field drops (mega stone / plate / form item / apricorn): a
        // prominent toast with the item picture — the log line alone
        // was easy to miss, especially in fast chain mode.
        for (const d of (r.drops || []))
          fieldSay(`מצאת ${d.he}${d.qty > 1 ? ` ×${d.qty}` : ''}! נוסף לתיק`, 'success',
            { key: `drop-${d.itemId}`, duration: 7000,
              image: d.sprite || itemImage(null, d.itemId), imageAlt: d.en || d.he });
        if (r.result === 'lost' && r.timeoutForfeit)
          fieldSay(r.lossPenalty > 0
            ? `⏰ הפסדת בקרב בגלל חוסר פעולה — שילמת ${fmt(r.lossPenalty)} כסף`
            : '⏰ הפסדת בקרב בגלל חוסר פעולה', 'error',
            { key: 'loss-penalty', image: itemSprite('poke-ball') });
        else if (r.result === 'lost' && r.lossPenalty > 0)
          fieldSay(`הפסדת בקרב — שילמת ${fmt(r.lossPenalty)} כסף`, 'error',
            { key: 'loss-penalty', image: itemSprite('poke-ball') });
        // מהיר chain: advance even if no chain was armed (fast toggled
        // mid-battle / view remounted) — advanceChain synthesizes one.
        // Lost / fled / out of balls come back not-pending and stop below.
        const next = fast && (battle.kind === 'wild' || battle.kind === 'field-trainer') && !r.activeAfter?.pendingEvo && !r.activeAfter?.pendingMoves?.length
          ? advanceChain(chainRef.current, r,
              battle.zone?.id || zone, battle.levelLow ?? levelLow,
              ballsLeftNow(r.result === 'caught', r.inventory), battleId)
          : null;
        if (next?.pending && r.nextBattle) {
          // Server already started the next battle in this response:
          // swap arenas instantly, no searching screen, no second trip.
          rolling = true;
          setChainBoth({ ...next, pending: false });
          setResult(null);
          skipIntroRef.current = r.nextBattle.kind !== 'field-trainer';
          setTab(battleNeedsSwitch(r.nextBattle) ? 'switch' : 'moves');
          setBattle(r.nextBattle);
          refresh();
          setBusy(false);
        } else if (next?.pending) {
          // Fast mode skips the result panel, so the toast carries the
          // picture: caught Pokemon artwork / evolution / badge.
          if (r.result === 'caught' && r.caught)
            fieldSay(`תפסת את ${pname(r.caught)}! רמה ${r.caught.level} · IV ${r.caught.ivPercent}%`,
              'success', { key: 'catch', image: pokemonImage(r.caught), imageAlt: pname(r.caught) });
          else if ((r.xpEvents || []).some((e: string) => e.startsWith('evolved:')))
            fieldSay('הפוקימון שלך התפתח!', 'success',
              { key: 'evolve', image: pokemonImage(r.activeAfter) });
          // Stay in the arena: keep the finished battle on screen under the
          // summary overlay and request the next encounter right now.
          // Refresh runs in parallel instead of blocking the transition.
          rolling = true;
          setResult(res);
          setChainBoth(next);
          refresh();
          rollChain(next, res);
        } else {
          // Show the result now; bootstrap refresh runs in background
          // instead of blocking the result panel on a full payload.
          refresh();
          setTab('moves');
          setBattle(null);
          setResult(res);
          if (next) setChainBoth(next);
          else if (chainRef.current && battle.kind !== 'wild' && battle.kind !== 'field-trainer') stopChain('');
          // Battle end preserves the scroll position — no jump.
          restoreScroll(scrollY);
        }
      }
    } catch (e: any) {
      setAnim(''); setThrownBall(null); clearFx();
      if (body.timeout && e.data?.battle) {
        // Timer auto-action was rejected (e.g. tormented repeat): resync
        // from the server view and re-arm the expiry effect so it retries
        // with a usable move instead of freezing at 0.
        timerFiredRef.current = { key: '', at: 0 };
        setBattle(e.data.battle);
      } else if (e.code === 'STALE_BATTLE') {
        // Double-click / chain roll-over: this action belonged to a battle
        // that already ended. Ignore silently — never toast, never touch
        // the battle now on screen.
      } else if (e.code === 'NO_BATTLE') {
        // Server lost the battle (restart/deploy) while the client still
        // shows it: resync quietly instead of a scary error toast.
        if (!battleRef.current || battleRef.current.id === battleId) {
          setBattle(null); stopChain(''); refresh();
          say('הקרב הסתיים בשרת — אפשר להתחיל קרב חדש', 'warn');
        }
      } else if (/כמעט מלא|HP מלא/.test(e.message || '')) {
        const a = battle.active;
        say(a.hp >= a.maxHp
          ? `ה־HP של ${pname(a)} כבר מלא: ${a.hp}/${a.maxHp} — הפריט לא נוצל`
          : `ה־HP של ${pname(a)} לא מלא: ${a.hp}/${a.maxHp} (חסרים ${a.maxHp - a.hp}) — הפריט לא נוצל כדי לא לבזבז אותו`,
          'error');
      } else say(e.message, 'error');
    }
    setTimeout(() => setAnim(''), 650 / battleSpeed);
    if (!rolling) setBusy(false);
  };

  // Turn timer: visible countdown in the arena; on expiry a safe
  // automatic action plays (random usable move, or first healthy
  // replacement when a switch is owed). Admin sets seconds / off.
  const [timerNow, setTimerNow] = useState(Date.now());
  const turnTimer = battle?.turnTimer;
  // Clock skew: deadlines are server timestamps, so all countdown /
  // expiry math runs on server time (offset from turnTimer.serverTime).
  const serverOffsetRef = useRef(0);
  useEffect(() => {
    if (turnTimer?.serverTime)
      serverOffsetRef.current = turnTimer.serverTime - Date.now();
  }, [turnTimer?.serverTime, battle?.id]);
  const serverNow = () => Date.now() + serverOffsetRef.current;
  useEffect(() => {
    if (!turnTimer?.enabled || (!turnTimer?.deadline && !turnTimer?.paused)) return;
    const t = setInterval(() => setTimerNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [turnTimer?.enabled, turnTimer?.deadline, turnTimer?.paused]);
  const timerRemain = !turnTimer?.enabled ? null
    : turnTimer.paused
      ? Math.max(0, Math.ceil((turnTimer.remainingMs || 0) / 1000))
      : turnTimer.deadline
        ? Math.max(0, Math.ceil((turnTimer.deadline - (timerNow + serverOffsetRef.current)) / 1000))
        : null;
  // Pause the server turn timer while a window locks input: flee
  // confirm, pinned move-info, or the intro/animation lock. The
  // server caps total pause per decision and resumes on its own if
  // this client vanishes.
  const timerPauseWanted = !!battle
    && (fleeConfirmOpen || !!tip?.pinned || introLocked);
  const timerPausedSentRef = useRef(false);
  useEffect(() => {
    if (!battle?.id) { timerPausedSentRef.current = false; return; }
    if (timerPauseWanted === timerPausedSentRef.current) return;
    timerPausedSentRef.current = timerPauseWanted;
    const battleId = battle.id;
    api('/api/battle/timer-pause', { body: { battleId,
      paused: timerPauseWanted,
      reason: fleeConfirmOpen ? 'flee-confirm' : tip?.pinned ? 'move-info' : 'intro' } })
      .then((r: any) => {
        if (battleRef.current?.id !== battleId) return;
        setBattle((prev: any) => prev && prev.id === battleId ? { ...prev,
          turnTimer: { ...prev.turnTimer, paused: !!r.paused,
            remainingMs: r.remainingMs,
            deadline: r.paused ? 0 : (r.deadline || prev.turnTimer?.deadline || 0),
            serverTime: r.serverTime } } : prev);
      })
      .catch(() => { timerPausedSentRef.current = false; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerPauseWanted, battle?.id]);
  // Screen-reader announcements for timer state (not every second).
  const [timerAnnounce, setTimerAnnounce] = useState('');
  const announcedRef = useRef('');
  useEffect(() => {
    const needSwitch = battleNeedsSwitch(battle);
    const note = !battle ? ''
      : needSwitch ? 'הפוקימון שלך התעלף — בחר מחליף. בחירת מחליף לא נספרת כהפסד זמן.'
      : turnTimer?.paused ? 'הטיימר מושהה בזמן שהחלון פתוח.'
      : timerRemain === 10 ? 'נשארו 10 שניות לתור.'
      : timerRemain === 5 ? 'נשארו 5 שניות לתור.' : '';
    if (note && note !== announcedRef.current) {
      announcedRef.current = note; setTimerAnnounce(note);
    }
    if (!note) announcedRef.current = '';
  }, [battle, turnTimer?.paused, timerRemain]);
  useEffect(() => {
    if (introLocked) return; // VS intro: timer must not auto-act
    // NOTE: no `result` guard — in fast chain mode a stale result from
    // the previous battle used to block this effect forever, freezing
    // the countdown at 0. Only an open decision modal pauses expiry.
    const key = battle ? `${battle.id}|${turnTimer?.deadline || 0}` : '';
    if (!timerShouldFire({
      hasBattle: !!battle, busy, searching, hasStaleResult: !!result,
      decisionPending: !!(movePokemon || evoPokemon),
      enabled: !!turnTimer?.enabled && !turnTimer?.paused,
      deadline: turnTimer?.deadline || 0,
      now: serverNow(), firedKey: timerFiredRef.current.key,
      firedAt: timerFiredRef.current.at, key,
    })) return;
    timerFiredRef.current = { key, at: Date.now() };
    const streak = (turnTimer.timeoutStreak || 0) + 1;
    const limit = turnTimer.timeoutsToForfeit ?? 2;
    const fieldBattle = battle.kind === 'wild' || battle.kind === 'field-trainer';
    // Replacement choice expiry: auto-pick only, no streak/forfeit.
    if (battleNeedsSwitch(battle)) {
      say('⏰ הזמן לבחירת מחליף נגמר — נבחר מחליף אוטומטית, בלי עונש.',
        'warn', { key: 'turn-timer' });
      const teamNow = battle.team?.length ? battle.team : boot.team;
      const sub = teamNow.find((p: any) => p.hp > 0 && p.id !== battle.active.id);
      if (sub) act({ action: 'switch', switchTo: sub.id, timeout: true });
      return;
    }
    say(limit > 0 && streak >= limit
      ? '⏰ הזמן נגמר שוב ברצף — הפוקימון שלך מתעלף והקרב נגמר!'
      : fieldBattle && !battleNeedsSwitch(battle)
        ? '⏰ הזמן נגמר — התור עבר ליריב. עוד פעם אחת ברצף והפוקימון שלך יתעלף והקרב ייגמר!'
        : limit > 0
          ? `⏰ הזמן נגמר — פעולה אוטומטית (אזהרה ${streak}/${limit})`
          : '⏰ הזמן נגמר — פעולה אוטומטית',
      'warn', { key: 'turn-timer' });
    // Field battles: expiry skips the player's move — the server lets
    // the opponent attack (2nd in a row faints the active, battle over).
    if (fieldBattle) { act({ action: 'timeout', timeout: true }); return; }
    // Never auto-pick a selection-blocked move (torment repeat, disable,
    // taunt, silence, heal-block, fake-out, sleep-only): the server
    // rejects it without consuming the turn and the timer would freeze.
    const vol = battle.active?.volatile || battle.playerVolatile || {};
    const SOUND = ['growl', 'sing', 'supersonic', 'screech', 'snore', 'uproar', 'hyper-voice',
      'bug-buzz', 'perish-song', 'metal-sound', 'grass-whistle', 'round', 'echoed-voice',
      'disarming-voice', 'boomburst', 'sparkling-aria', 'overdrive', 'clanging-scales'];
    const blocked = (m: any) =>
      (vol.disableTurns > 0 && vol.disableMove === m.name) ||
      (vol.tauntTurns > 0 && (!m.power || m.cls === 'status')) ||
      (vol.torment && vol.lastMove === m.name) ||
      (vol.silenceTurns > 0 && SOUND.includes(m.name)) ||
      (vol.healBlockTurns > 0 && m.healing) ||
      ((m.name === 'snore' || m.name === 'sleep-talk') && battle.active?.status !== 'sleep') ||
      (m.name === 'fake-out' && vol.activeTurns > 0);
    let pool = (battle.moveDetails || []).filter((m: any) =>
      (m.ppInfinite || (m.pp ?? m.currentPp ?? 1) > 0) && !blocked(m));
    if (vol.encoreTurns > 0 && vol.encoreMove)
      pool = pool.filter((m: any) => m.name === vol.encoreMove);
    // Nothing usable: still send a move — the server substitutes
    // Struggle on expiry, so the battle always advances.
    const pickFrom = pool.length ? pool : (battle.moveDetails || []);
    // Always send something: even with no move details the server
    // substitutes a usable move/Struggle on expiry. Sending nothing
    // after marking the expiry fired was another freeze-at-0 path.
    act({ action: 'move',
      move: pickFrom.length ? pickFrom[Math.floor(Math.random() * pickFrom.length)].name : 'struggle',
      timeout: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerNow, busy, searching, battle?.id, turnTimer?.deadline, introLocked,
    movePokemon?.id, evoPokemon?.id]);

  // Resync watchdog (client side): if the deadline passed a while ago
  // and this arena still shows the same battle/turn, the server
  // watchdog has advanced or finished it without us (frozen tab, lost
  // request). Poll the current battle and adopt whatever the server
  // says instead of sitting frozen at 0.
  const resyncRef = useRef(0);
  useEffect(() => {
    if (!battle || busy || searching || movePokemon || evoPokemon || introLocked) return;
    if (!turnTimer?.enabled || !turnTimer?.deadline || turnTimer?.paused) return;
    if (serverNow() < turnTimer.deadline + 4000) return;
    if (Date.now() - resyncRef.current < 2000) return;
    resyncRef.current = Date.now();
    const battleId = battle.id;
    api(`/api/battle/current?battleId=${encodeURIComponent(battleId)}`).then((r: any) => {
      if (battleRef.current?.id !== battleId) return;
      if (r.battle && (r.battle.id !== battleId
        || r.battle.turnTimer?.deadline !== turnTimer.deadline
        || r.battle.turn !== battle.turn)) {
        timerFiredRef.current = { key: '', at: 0 };
        setBattle(r.battle);
      } else if (!r.battle && r.result) {
        // Watchdog finished it (forfeit/win): show the real result.
        timerFiredRef.current = { key: '', at: 0 };
        setBattle(null);
        setResult({ ...r.result, _chainKey: battleId });
        if (r.result.result === 'lost' && r.result.timeoutForfeit)
          say(r.result.lossPenalty > 0
            ? `⏰ הפסדת בקרב בגלל חוסר פעולה — שילמת ${fmt(r.result.lossPenalty)} כסף`
            : '⏰ הפסדת בקרב בגלל חוסר פעולה', 'error', { key: 'loss-penalty' });
        refresh();
      }
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerNow, busy, searching, battle?.id, turnTimer?.deadline, introLocked]);

  if (!battle) {
    const badges = boot.user.badges.length;
    const sel = boot.zones.find((z: any) => z.id === zone) || boot.zones[0];
    const selIdx = boot.zones.findIndex((z: any) => z.id === sel.id);
    const isVip = !!(boot.user.isVip || boot.user.isAdmin || boot.user.level >= 10);
    const zoneLocked = (z: any, i: number) => z.premium ? !isVip : badges < Math.max(0, i - 2);
    const selLocked = zoneLocked(sel, selIdx);
    const healthy = boot.team.filter((p: any) => p.hp > 0).length;
    const ballsQty = boot.inventory.filter((i: any) => i.kind === 'ball').reduce((s: number, i: any) => s + i.qty, 0);
    const difficulty = (z: any, i = 0) => z?.premium ? 5 : Math.max(1, Math.min(5, 1 + Math.floor(i / 2)));
    return (
      <div className="field-wrap battle-speed-scope" style={{ ['--battle-speed' as any]: battleSpeed }}>
        <section className="field-hero" style={{ backgroundImage: `linear-gradient(100deg, rgba(10,22,64,.82) 20%, rgba(10,22,64,.35) 60%, rgba(10,22,64,.08)), url("${ZONE_ART[sel.id]?.[1] || ASSETS.bgField}")` }}>
          <div className="field-hero-text">
            <span className="field-kicker"><Icon name="grass" size={16} /> מפת ההרפתקה</span>
            <PageHead theme="battle" title="קרבות שדה" sub="בחר אזור, צא לשדה ותפוס פוקימונים פראיים" />
            <p>צא אל הטבע, פגוש פוקימונים פראיים באזורים חיים, הילחם, החלש ותפוס. כל אזור — עולם אחר, טיפוסים אחרים, הפתעות אחרות.</p>
            <div className="field-hero-chips">
              <span><Icon name="paw" size={15} /> <bdi dir="ltr">{boot.zones.length}</bdi> אזורים</span>
              <span><Icon name="sparkle" size={15} /> שייני <bdi dir="ltr">1/256</bdi></span>
              {boot.weather && <span>{boot.weather.he} · {TYPE_HE[boot.weather.bonusType || boot.weather.type]} <bdi dir="ltr">+{weatherBonusPct(boot.weather)}%</bdi></span>}
              <span><Icon name="heart" size={15} /> <bdi dir="ltr">{healthy}/{boot.team.length}</bdi> כשירים לקרב</span>
              <span><img src={itemSprite('poke-ball')} alt="" width={17} height={17} /> <bdi dir="ltr">{ballsQty}</bdi> כדורים בתיק</span>
              <span><Icon name="trophy" size={15} /> קרבות שדה מצטבר: <bdi dir="ltr">{fmt(boot.fieldBattles?.total || 0)}</bdi>
                {' '}· ניצחונות <bdi dir="ltr">{fmt(boot.fieldBattles?.wins || 0)}</bdi>
                {' '}· תפיסות <bdi dir="ltr">{fmt(boot.fieldBattles?.caught || 0)}</bdi></span>
              {boot.battleCosts && <span title="מהקונפיג החי של המשחק"><Icon name="info" size={15} /> הפסד: −<bdi dir="ltr">{fmt(boot.battleCosts.lossSilver)}</bdi> כסף · בריחה: <bdi dir="ltr">{boot.battleCosts.fleeCostPct}%</bdi> מהכסף · מאמן שדה: <bdi dir="ltr">{boot.battleCosts.trainerChancePct}%</bdi> מהקרבות, הפסד −<bdi dir="ltr">{boot.battleCosts.trainerLossPct}%</bdi></span>}
              <span><Icon name="sun" size={15} /> היום: <bdi dir="ltr">{fmt(boot.fieldBattles?.todayTotal || 0)}</bdi> קרבות
                {' '}· <bdi dir="ltr">{fmt(boot.fieldBattles?.todayWins || 0)}</bdi> ניצחונות
                {' '}· <bdi dir="ltr">{fmt(boot.fieldBattles?.todayCaught || 0)}</bdi> תפיסות</span>
            </div>
          </div>
          <div className="field-hero-cta">
            <small>האזור הנבחר</small>
            <b>{sel.he} · {boot.user.region}</b>
            {speedButton('in-field')}
              <div className="field-level-picker">
              <small>רמת הפוקימונים בשדה</small>
              <div className="field-level-row" dir="ltr">
                <button type="button" className="jump" aria-label="הורד טווח רמות ב־10" disabled={levelLow <= fl.startLevel}
                  onClick={() => setLevelLow(v => clampLow(v - 10))}>−10</button>
                <button type="button" aria-label="הורד טווח רמות" disabled={levelLow <= fl.startLevel}
                  onClick={() => setLevelLow(v => clampLow(v - 1))}>−</button>
                <b>{levelLow}–{levelHigh}</b>
                <button type="button" aria-label="העלה טווח רמות" disabled={levelLow >= fl.maxLow}
                  onClick={() => setLevelLow(v => clampLow(v + 1))}>+</button>
                <button type="button" className="jump" aria-label="העלה טווח רמות ב־10" disabled={levelLow >= fl.maxLow}
                  onClick={() => setLevelLow(v => clampLow(v + 10))}>+10</button>
              </div>
              <input type="range" className="field-level-slider" dir="ltr"
                min={fl.startLevel} max={fl.maxLow} step={1} value={levelLow}
                aria-label="בחירת טווח רמות"
                onChange={e => setLevelLow(clampLow(Number(e.target.value)))} />
              <small className="field-level-hint">
                מאמן רמה {fl.trainerLevel} · פתוח עד רמה {fl.unlockedMax}
                {fl.nextTrainerLevel
                  ? <> · ברמת מאמן {fl.nextTrainerLevel} ייפתח עד {fl.nextUnlockedMax}</>
                  : <> · טווח הרמות פתוח עד המקסימום</>}
              </small>
              <div className="field-level-bar" aria-hidden>
                <i style={{ width: `${Math.min(100, (fl.unlockedMax / fl.maxLevel) * 100)}%` }} />
              </div>
            </div>
            <button className="btn field-enter" disabled={busy || selLocked || healthy === 0}
              onClick={() => start('/api/battle/wild', { zone, levelLow })}>
              {busy ? 'מחפש מפגש…' : selLocked ? (sel.premium ? 'נעול — רק ל־VIP' : 'האזור נעול') : healthy === 0 ? 'הצוות מעולף' : <>היכנס לקרב <Icon name="grass" size={18} /></>}
            </button>
          </div>
          {(sel.examples || []).slice(0, 3).map((ex: any, i: number) => (
            <PokeImg key={ex.id} p={ex} className={`field-hero-mon mon-${i}`} alt="" loading="lazy" />
          ))}
        </section>

        <LuckPanel luck={boot.luck} />

        {searching && (
          <div className="battle-searching" role="status">
            <Pokeball size={52} spinning />
            <b>מחפש מפגש ב{sel.he}…</b>
            <small>הדשא מרשרש, משהו מתקרב</small>
          </div>
        )}
        {result && !searching && !chain?.pending && (
          <BattleResult result={result} busy={busy} chain={chain} fast={fast}
            onStopChain={() => stopChain('השרשרת נעצרה')}
            onNext={() => { stopChain(''); start('/api/battle/wild', { zone: result.zone || zone, levelLow }); }}
            onHome={() => { stopChain(''); setResult(null); go('home'); }}
            onCenter={() => { stopChain(''); go('center'); }} onTeam={() => { stopChain(''); go('team'); }} />
        )}
        {movePokemon && <PendingMovePrompt pokemon={movePokemon} busy={moveBusy} onDecide={decideMove} chainNote={fast} />}
        {evoPokemon && <EvolutionPrompt pokemon={evoPokemon} busy={evoBusy} onDecide={decideEvolution} />}

        <div className="zone-grid field-grid">
          {boot.zones.map((z: any, i: number) => {
            const needBadges = Math.max(0, i - 2);
            const locked = zoneLocked(z, i);
            const [icon, , accent, tagline] = ZONE_ART[z.id] || ['grass', '', '#3ddc84', ''];
            const diff = difficulty(z, i);
            return (
              <button key={z.id} className={`zone-card field-card ${z.premium ? 'premium-zone' : ''} ${zone === z.id ? 'selected' : ''} ${locked ? 'locked' : ''}`}
                style={{ ...zoneBgStyle(z.id), ['--zone' as any]: accent,
                  // Premium card carries extra tags/pills: give it room so the
                  // peek sprites sit in their own band above the text block.
                  ...(z.premium ? { minHeight: 312 } : null) }}
                onClick={() => setZone(z.id)} aria-pressed={zone === z.id}>
                <span className="field-card-shade" aria-hidden />
                {(z.examples || []).slice(0, 3).map((ex: any, j: number) => (
                  <PokeImg key={ex.id} p={ex} className={`field-peek peek-${j}`}
                    alt="" title={capName(ex.name)} loading="lazy"
                    style={z.premium ? [
                      { width: 80, height: 80, top: 60, insetInlineEnd: 14 },
                      { width: 58, height: 58, top: 84, insetInlineEnd: 92 },
                      { width: 46, height: 46, top: 58, insetInlineEnd: 124 },
                    ][j] : undefined} />
                ))}
                <span className="field-card-top">
                  <span className="zone-icon"><Icon name={locked ? 'lock' : icon} size={21} /></span>
                  <span className="field-diff" title={`קושי ${diff}/5`}>
                    {Array.from({ length: 5 }).map((_, d) => <i key={d} className={d < diff ? 'on' : ''} />)}
                  </span>
                  {z.premium && <span className="field-vip-tag"><Icon name="star" size={13} /> VIP</span>}
                  {zone === z.id && !locked && <span className="field-selected-tag"><Icon name="check" size={13} /> נבחר</span>}
                </span>
                <span className="field-card-body"
                  style={z.premium ? {
                    gap: 7, padding: '26px 16px 16px', lineHeight: 1.45,
                    background: 'linear-gradient(180deg, transparent, rgba(40,24,0,.58) 30%)',
                    textShadow: '0 1px 6px rgba(0,0,0,.55)',
                  } : undefined}>
                  <b>{z.he}</b>
                  <small className="field-tagline" style={{ lineHeight: 1.5 }}>{tagline}</small>
                  <span className="field-meta" style={{ rowGap: 4, lineHeight: 1.45 }}>
                    <span>{z.premium ? (locked ? 'רק למאמני VIP' : 'כל מיני המחוז · פתוח לך') : locked ? <>נפתח עם <bdi dir="ltr">{needBadges}</bdi> תגים</> : 'פתוח לקרב'}</span>
                    <span>{z.premium ? 'כל הטיפוסים' : locked ? <>יש לך <bdi dir="ltr">{badges}</bdi> תגים</> : (() => { const zw = zoneWeather(boot, z); return zw ? <>{zw.he} · {TYPE_HE[zw.bonusType || zw.type]} <bdi dir="ltr">+{weatherBonusPct(zw)}%</bdi></> : 'מזג אוויר יומי'; })()}</span>
                  </span>
                  {z.premium
                    ? <span className="types"><span className="type premium-type">כל הטיפוסים · כל המחוז</span></span>
                    : <TypeBadges types={z.types} />}
                  {(z.examples || []).length > 0 && (
                    <small className="field-examples-names" style={{ fontSize: 13, lineHeight: 1.55 }}>
                      נמצאים כאן: <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                        {(z.examples || []).slice(0, 3).map((ex: any) => capName(ex.name)).join(' · ')}
                      </span>
                    </small>
                  )}
                </span>
                {locked && <span className="field-lock"><Icon name="lock" size={26} /><small>{z.premium ? 'אזור פרימיום — רק ל־VIP' : `צריך ${needBadges} תגי מכון`}</small></span>}
              </button>
            );
          })}
        </div>

        <section className="card field-brief">
          <div className="field-brief-main" style={{ flex: '1 1 340px', minWidth: 0 }}>
            <h3 style={{ flexWrap: 'wrap', lineHeight: 1.35 }}><span className="zone-icon big"><Icon name={ZONE_ART[sel.id]?.[0] || 'grass'} size={22} /></span> {sel.he} · {boot.user.region}</h3>
            <p className="muted" style={{ fontSize: 15.5, lineHeight: 1.75, maxWidth: '64ch', margin: '8px 0 4px', overflowWrap: 'break-word' }}>
              {ZONE_ART[sel.id]?.[3]}. הורד <bdi dir="ltr">HP</bdi> וגרום לסטטוס כדי לתפוס בקלות, ושמור כדורים לרגע הנכון.
            </p>
            <div className="field-brief-stats">
              <span><small>טווח רמות נבחר</small><b><bdi dir="ltr">{levelLow}–{levelHigh}</bdi></b></span>
              <span><small>קושי</small><b><bdi dir="ltr">{difficulty(sel, selIdx)}/5</bdi></b></span>
              <span><small>{sel.premium ? 'מי נמצא כאן' : 'בונוס מזג אוויר'}</small><b>{sel.premium ? 'כל מיני המחוז' : (() => { const zw = zoneWeather(boot, sel); return zw ? <>{zw.he} · {TYPE_HE[zw.bonusType || zw.type]} <bdi dir="ltr">+{weatherBonusPct(zw)}%</bdi></> : 'מזג אוויר יומי'; })()}</b></span>
              <span><small>שייני</small><b><bdi dir="ltr">1/256</bdi></b></span>
              <span><small>אגדי</small><b>{sel.premium ? 'כל אגדיי המחוז' : 'סיכוי קטן'}</b></span>
            </div>
          </div>
          <div className="zone-species">
            <div className="zone-species-head">
              <b>מי אפשר לפגוש ב{sel.he} · {zoneSpecies?.region || boot.user.region}?</b>
              {zoneSpecies
                ? <span><bdi dir="ltr">{zoneSpecies.caughtCount}/{zoneSpecies.species.length}</bdi> נתפסו</span>
                : <span>טוען רשימה…</span>}
              {zoneSpecies && zoneSpecies.species.length > 0 && (
                <span className="zone-species-progress" aria-hidden>
                  <i style={{ width: Math.min(100, zoneSpecies.species.length
                    ? zoneSpecies.caughtCount / zoneSpecies.species.length * 100 : 0) + '%' }} />
                </span>)}
            </div>
            {!zoneSpecies && (
              <p className="muted" style={{ margin: '6px 0 2px', lineHeight: 1.6 }}>
                טוען את רשימת הפוקימונים של האזור…
              </p>)}
            {zoneSpecies && zoneSpecies.species.length === 0 && (
              <Empty icon="grass" text="עדיין אין רשימת מפגשים לאזור הזה. נסה אזור אחר, או חזור לכאן עוד מעט." />)}
            {zoneSpecies && zoneSpecies.species.length > 0 && (
              <>
              <div className="zone-species-grid"
                style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(204px, 1fr))', gap: 10 }}>
                {zoneSpecies.species.slice((Math.min(speciesPage, Math.max(1, Math.ceil(zoneSpecies.species.length / 24))) - 1) * 24,
                  Math.min(speciesPage, Math.max(1, Math.ceil(zoneSpecies.species.length / 24))) * 24).map((sp: any) => (
                  <span key={sp.id} className={`zone-species-chip ${sp.caught ? 'caught' : ''} rarity-${sp.rarity}`}
                    style={{ gap: 8, padding: '7px 10px', minHeight: 54 }}
                    title={`${capName(sp.name)} · ${sp.rarityHe}${sp.caught ? ' · נתפס' : ' · טרם נתפס'}`}>
                    <PokeImg p={sp} alt="" loading="lazy"
                      style={{ width: 40, height: 40, flex: 'none', objectFit: 'contain' }} />
                    {/* dir=ltr + left align: English names ellipsis only at the end,
                        never clipped from both sides inside the RTL chip. */}
                    <span className="zs-name" dir="ltr" title={capName(sp.name)}
                      style={{ flex: '1 1 auto', minWidth: 0, textAlign: 'left', fontSize: 13.5, lineHeight: 1.3 }}>
                      {capName(sp.name)}
                    </span>
                    <small style={{
                      flex: 'none', fontSize: 12.5, fontWeight: 800, lineHeight: 1.35,
                      padding: '3px 9px', borderRadius: 999, whiteSpace: 'nowrap',
                      color: '#3d4a68', background: 'rgba(16,32,74,.09)',
                    }}>{sp.rarityHe}</small>
                    <i style={{ flex: 'none', fontSize: 15 }}>{sp.caught ? '✓' : '·'}</i>
                  </span>
                ))}
              </div>
              <GuidePager page={Math.min(speciesPage, Math.max(1, Math.ceil(zoneSpecies.species.length / 24)))}
                pages={Math.max(1, Math.ceil(zoneSpecies.species.length / 24))}
                total={zoneSpecies.species.length} perPage={24} setPage={setSpeciesPage} color="#3ddc84" />
              </>)}
          </div>
          <button className="btn primary big-btn field-enter-2" disabled={busy || selLocked || healthy === 0}
            onClick={() => start('/api/battle/wild', { zone, levelLow })}>
            {busy ? 'מחפש מפגש…' : selLocked && sel.premium ? 'אזור פרימיום — פתוח רק ל־VIP'
              : <>צא לקרב שדה ב{sel.he} · {boot.user.region}</>}
          </button>
        </section>

        <section className="card">
          <SectionTitle icon="team">הצוות שיוצא לשדה</SectionTitle>
          {boot.team.length === 0 ? (
            <Empty icon="team" text="עוד אין לך צוות שיוצא לשדה. בחר פוקימונים לשישייה, ואז חזור לכאן לצאת לקרב.">
              <button className="btn primary" onClick={() => go('team')}>לבחירת הצוות</button>
            </Empty>
          ) : (
            <div className="poke-grid">{boot.team.map((p: any) => <PokeCard key={p.id} p={cappedXp(p)} dim={p.hp <= 0} />)}</div>
          )}
          {boot.team.length > 0 && healthy === 0 && (
            <div className="row"><span className="warn">כל הצוות מעולף!</span>
              <button className="btn" onClick={() => go('center')}>רפא בפוקי־סנטר</button></div>
          )}
        </section>
      </div>
    );
  }

  const opp = battle.opponent, active = battle.active;
  // Render guard: a banner from a previous battle never shows over this
  // opponent, even for the frame before the clearing effect runs.
  const shownAlertBanner = visibleAlertBanner(alertBanner, battle);
  const invNow = battle.inventory?.length ? battle.inventory : boot.inventory;
  const balls = invNow.filter((i: any) => i.kind === 'ball');
  const items = invNow.filter((i: any) => ['heal', 'cure', 'revive'].includes(i.kind));
  const teamNow = battle.team?.length ? battle.team : boot.team;
  const trapTurns = Number(active.volatile?.trapTurns || 0);
  const trapped = trapTurns > 0 || !!active.volatile?.ingrain || !!active.volatile?.trappedBy;
  const trapReason = active.volatile?.ingrain ? 'מושרש (Ingrain) — אי אפשר להחליף או לברוח'
    : active.volatile?.trappedBy ? 'לכוד — אי אפשר להחליף או לברוח'
    : trapTurns > 0 ? `לכוד ב־Fire Spin/מלכודת (${trapTurns} תורים) — אי אפשר להחליף או לברוח` : '';
  const zoneBg = zoneBgStyle(battle.zone?.id || 'meadow');
  const needSwitch = needSwitchNow;
  const logNames = [pname(active), pname(opp), active.name, opp.name,
    ...teamNow.map((x: any) => x.name)].filter(Boolean);
  return (
    <div className={`battle-speed-scope battle-v3 ${introLocked ? 'intro-locked' : ''}`} style={{ ['--battle-speed' as any]: battleSpeed }}>
      {movePokemon && <PendingMovePrompt pokemon={movePokemon} busy={moveBusy} onDecide={decideMove} chainNote={fast} />}
      {evoPokemon && <EvolutionPrompt pokemon={evoPokemon} busy={evoBusy} onDecide={decideEvolution} />}
      <div className="row-between wrap battle-head">
        <h2>{battle.label}</h2>
        <div className="chips">
          {battle.opponentsTotal > 1 && <span className="chip">יריבים שנותרו: {battle.opponentsLeft}/{battle.opponentsTotal}</span>}
          {battle.weather && <span className="chip">{battle.weather.icon} {battle.weather.he} · {TYPE_HE[battle.weather.bonusType || battle.weather.type]} <bdi dir="ltr">+{weatherBonusPct(battle.weather)}%</bdi></span>}
          {battle.rewardSilver > 0 && <span className="chip">פרס: {fmt(battle.rewardSilver)} כסף</span>}
          {battle.fieldTrainer && <span className="chip legendary-chip">{battle.fieldTrainer.joker ? '🃏 ג׳וקר · ' : 'מאמן שדה · '}צוות {battle.fieldTrainer.teamSpeciesIds.length} ברמה {battle.fieldTrainer.level} · שלל לפי חוזק · הפסד = −{battle.fieldTrainer.lossSilverPct}% כסף</span>}
          {battle.fieldBattleNumber && <span className="chip">⚔️ קרב שדה #{fmt(battle.fieldBattleNumber)}</span>}
          {battle.costs && <span className="chip" title="מהקונפיג החי של המשחק">הפסד −{fmt(battle.costs.lossSilver)} כסף · בריחה {battle.costs.fleeCostPct}%</span>}
          {battle.alert && <span className="chip legendary-chip">👑 {battle.alert.tierHe}{battle.alert.shiny && battle.alert.tier !== 'shiny' ? ' שייני' : ''}</span>}
          {(battle.clock || boot.clock) && clock.enabled && <span className="chip">{clock.isNight ? '🌙 לילה' : '☀️ יום'} <bdi dir="ltr">{clock.label}</bdi> · תור {(battle.turn || 0) + 1}</span>}
        </div>
      </div>
      {!battle.fieldTrainer && battle.opponentsPreview?.length > 1 && (
        <div className="opp-preview">
          {battle.opponentsPreview.map((o: any, i: number) => (
            <span key={i} className={`opp-slot ${o.fainted ? 'fainted' : ''} ${o.current ? 'current' : ''}`} title={`${speciesName(o)} רמה ${o.level}`}>
              <PokeImg p={o} alt="" />
            </span>
          ))}
        </div>
      )}
      <section className={`battle-arena ${battle.fieldTrainer ? 'has-field-trainer' : ''} ${battle.fieldTrainer?.joker ? 'joker-encounter' : ''} ${introLocked ? 'intro-locked' : ''} ${pokemonReveal ? 'pokemon-reveal' : ''}`} style={zoneBg} dir="ltr" onClick={() => { if (fx) clearFx(); }}>
        <div className="arena-rays" aria-hidden />
        <div className="arena-horizon" aria-hidden />
        <div className="arena-particles" aria-hidden>
          {Array.from({ length: 20 }).map((_, i) => <i key={i} style={{ ['--i' as any]: i }} />)}
        </div>
        <div className="arena-floor" aria-hidden />
        {fast && chainWaiting && (
          <div className="chain-waiting" dir="rtl" role="status" aria-label="מחפש את הקרב הבא">
            <Pokeball size={54} spinning />
            <b>מחפש את הקרב הבא…</b>
            {chain?.count > 0 && <span>שרשרת מהירה · {chain.count} קרבות · {chain.wins} ניצחונות</span>}
            <span className="chain-waiting-dots" aria-hidden><i /><i /><i /></span>
          </div>
        )}
        {intro && battle.fieldTrainer ? (
          <TrainerVsIntro boot={boot} trainer={battle.fieldTrainer} onSkip={() => finishIntro(true, trainerIntroKey)} />
        ) : intro && legendaryIntroKey && finishedIntroKey !== legendaryIntroKey ? (
          <LegendaryIntro battle={battle} onSkip={() => finishIntro(true, legendaryIntroKey)} />
        ) : intro && (
          <div className="battle-intro" dir="rtl" role="status">
            <span className="battle-intro-flash" aria-hidden />
            <Pokeball size={58} spinning />
            <b>{intro}</b>
          </div>
        )}
        {shownAlertBanner && !(legendaryIntroKey && finishedIntroKey !== legendaryIntroKey) && (
          <div className={`legendary-alert tier-${shownAlertBanner.tier}`} dir="rtl" role="alert">
            <span className="legendary-alert-rays" aria-hidden />
            <img src={shownAlertBanner.image} alt={shownAlertBanner.name} />
            <span className="legendary-alert-txt">
              <small>{shownAlertBanner.tier === 'shiny' ? '✨ שייני נדיר!' : shownAlertBanner.tier === 'veryRare' ? '🌟 כמעט־אגדי הופיע!' : shownAlertBanner.tier === 'rare' ? '💎 נדיר מאוד הופיע!' : `👑 ${shownAlertBanner.tierHe} הופיע!`}</small>
              <b dir="ltr">{shownAlertBanner.name}{shownAlertBanner.shiny && shownAlertBanner.tier !== 'shiny' ? ' ✨' : ''}</b>
              <span>רמה {shownAlertBanner.level}
                {shownAlertBanner.ivGrade ? <> · דרגה <bdi dir="ltr">{shownAlertBanner.ivGrade}</bdi> · IV <bdi dir="ltr">{shownAlertBanner.ivPercent}%</bdi></> : null}
                {shownAlertBanner.zone ? ` · ${shownAlertBanner.zone}` : ''} — אל תיתן לו לברוח!</span>
            </span>
            <button type="button" aria-label="סגור התראה" onClick={() => setAlertBanner(null)}>✕</button>
          </div>
        )}
        <BattleFx fx={fx} speed={battleSpeed} mode={effFxMode} />
        <div className="battle-log-pill" dir="rtl">{cleanBattleLog((battle.log || []).slice(-1)[0], logNames) || 'תורך לתקוף!'}</div>
        <div aria-live="polite" role="status"
          style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden',
            clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}>{timerAnnounce}</div>
        {timerRemain != null && (
          <div className={`battle-turn-timer ${timerRemain <= 10 && !turnTimer.paused ? 'urgent' : ''}`} dir="rtl" role="timer"
            aria-label={turnTimer.paused
              ? `הטיימר מושהה, נשארו ${timerRemain} שניות לתור`
              : `נשארו ${timerRemain} שניות לתור`}>
            <span className="battle-turn-timer-num" dir="ltr">{timerRemain}</span>
            <span className="battle-turn-timer-bar" aria-hidden>
              <i style={{ width: `${Math.max(0, Math.min(100, timerRemain / Math.max(1, turnTimer.seconds) * 100))}%` }} />
            </span>
            <small>{turnTimer.paused ? 'מושהה' : 'שנ׳ לתור'}</small>
          </div>
        )}
        <div className="battle-arena-controls">
          {speedButton('in-arena')}
          <button type="button" className={`battle-fx-btn fx-${fxMode}`} onClick={cycleFxMode}
            title="מהירות אפקטי קרב: מהיר / קולנועי / ללא אפקטים">
            ✨ אפקטים: {fxMode === 'fast' ? 'מהיר' : fxMode === 'cinematic' ? 'קולנועי' : 'ללא'}
          </button>
        </div>
        <div className={`fighter player ${active.hp / active.maxHp <= .25 ? 'low-hp' : ''}`} dir="rtl" style={{ ['--fighter' as any]: TYPE_COLOR[active.types?.[0]] || '#3ca9ff' }}>
          <div className="fighter-info">
            <div className="row-between"><b>{pname(active)} <GenderBadge gender={active.gender} />{active.shiny ? ' · שייני' : ''}</b><span className="poke-lvl">Lv.{active.level}</span></div>
            <div className="row wrap tight"><TypeBadges types={active.types} />
              <RarityTag p={active} />
              <AilmentChips fighter={active} battle={battle} side="player" />
            </div>
            <HpBar hp={active.hp} max={active.maxHp} big />
            <ExpBar p={active} hideMaxTag />
          </div>
          <div className={`sprite-wrap ${anim === 'lunge-player' ? 'lunge' : ''} ${anim === 'hurt-player' ? 'hurt' : ''}`}>
            {anim === 'hurt-player' && <span className="impact-burst" aria-hidden />}
            <AilmentAura fighter={active} battle={battle} side="player" />
            {(active.volatile?.reflectTurns > 0 || active.volatile?.lightScreenTurns > 0) && (
              <span className={`screen-shield ${active.volatile?.reflectTurns > 0 ? 'reflect' : ''} ${active.volatile?.lightScreenTurns > 0 ? 'light' : ''}`}
                title="מסך מגן פעיל" aria-hidden />)}
            <PlayerBattleSprite p={active} className="battle-sprite battle-sprite-back" alt={pname(active)} />
            <div className="platform" aria-hidden />
          </div>
        </div>
        <div className={`fighter opponent ${opp.hp / opp.maxHp <= .25 ? 'low-hp' : ''}`} dir="rtl" style={{ ['--fighter' as any]: TYPE_COLOR[opp.types?.[0]] || '#f26430' }}>
          <div className="fighter-info">
            <div className="row-between"><b>{pname(opp)} <GenderBadge gender={opp.gender} />{opp.shiny ? ' · שייני' : ''}</b><span className="poke-lvl">Lv.{opp.level}</span></div>
            <div className="row wrap tight"><TypeBadges types={opp.types} />
              <RarityTag p={opp} />
              <GradeBadge grade={opp.ivGrade} pct={opp.ivPercent} />
              {opp.ability && <span className="chip ability-chip" title="יכולת היריב — יכולה לחסום מהלכים מסוימים">יכולת: <bdi dir="ltr">{capName(opp.ability)}</bdi></span>}
              <AilmentChips fighter={opp} battle={battle} side="opponent" />
            </div>
            <HpBar hp={opp.hp} max={opp.maxHp} big />
            {battle.fieldTrainer && (
              <div className="trainer-balls in-card" dir="ltr" aria-label={`צוות המאמן: ${battle.opponentsLeft} מתוך ${battle.opponentsTotal} בחיים`}>
                {(battle.opponentsPreview?.length ? battle.opponentsPreview : battle.fieldTrainer.teamSpeciesIds.map((id: number) => ({ speciesId: id, fainted: false }))).map((o: any, i: number) => (
                  <span key={i} className={`trainer-ball ${o.fainted ? 'fainted' : 'alive'} ${o.current ? 'current' : ''}`}
                    title={o.fainted ? 'הובס' : 'בחיים'}>
                    <Pokeball size={18} />
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className={`sprite-wrap ${anim === 'hurt-opp' ? 'hurt' : ''} ${anim === 'hurt-player' ? 'lunge-opp' : ''}`}>
            {anim === 'hurt-opp' && <span className="impact-burst foe" aria-hidden />}
            {thrownBall && anim.startsWith('catch') && (
              <span key={`${catchSeq}-${anim}`} className={`throw-ball phase-${anim}`} role="img"
                aria-label={thrownBall.en || capName(thrownBall.itemId)}
                style={{ width: 96, height: 96, marginLeft: -21,
                  animationDuration: `${anim === 'catching' ? catchMs.throw
                    : anim === 'catch-wiggle' ? catchMs.wiggle
                    : anim === 'catch-success' ? catchMs.success : catchMs.fail}ms` }}>
                <img src={itemImage(thrownBall, thrownBall.itemId)}
                  style={{ width: 96, height: 96 }}
                  alt={thrownBall.en || capName(thrownBall.itemId)}
                  onError={(e: any) => { e.currentTarget.src = itemSprite('poke-ball'); }} />
                {anim === 'catch-success' && <><i className="catch-star s1" aria-hidden style={{ animationDuration: `${catchMs.success}ms` }}>✦</i>
                  <i className="catch-star s2" aria-hidden style={{ animationDuration: `${catchMs.success}ms` }}>✦</i>
                  <i className="catch-star s3" aria-hidden style={{ animationDuration: `${catchMs.success}ms` }}>✦</i></>}
              </span>)}
            <AilmentAura fighter={opp} battle={battle} side="opponent" />
            {(opp.volatile?.reflectTurns > 0 || opp.volatile?.lightScreenTurns > 0) && (
              <span className={`screen-shield ${opp.volatile?.reflectTurns > 0 ? 'reflect' : ''} ${opp.volatile?.lightScreenTurns > 0 ? 'light' : ''}`}
                title="מסך מגן פעיל" aria-hidden />)}
            {battle.fieldTrainer && <FieldTrainerFigure trainer={battle.fieldTrainer} />}
            <PokeImg p={opp} className={`battle-sprite ${opp.ivPercent >= 85 ? 'aura' : ''} ${battle.alert ? 'legendary-glow' : ''} ${['catching', 'catch-wiggle', 'catch-success'].includes(anim) ? 'sucked' : ''} ${anim === 'catch-fail' ? 'breakout' : ''}`}
              style={anim === 'catching' ? { animationDuration: `${catchMs.throw}ms` }
                : anim === 'catch-fail' ? { animationDuration: `${catchMs.fail}ms` } : undefined}
              alt={pname(opp)} />
            <div className="platform foe" aria-hidden />
          </div>
        </div>
      </section>

      <section className="card battle-controls battle-ui-v5" aria-disabled={introLocked || undefined}>
        <div className="battle-tabs" role="tablist" aria-label="פעולות קרב">
          <button role="tab" aria-selected={tab === 'moves'} disabled={needSwitch || introLocked} className={tab === 'moves' ? 'active' : ''} onClick={() => setTab('moves')}>
            <span className="tab-ico moves"><Icon name="sword" size={19} /></span>
            <span className="tab-txt"><b>מהלכים</b><small>בחר מתקפה</small></span>
          </button>
          {battle.canCatch && (
            <button role="tab" aria-selected={tab === 'balls'} disabled={needSwitch || introLocked} className={tab === 'balls' ? 'active' : ''} onClick={() => setTab('balls')}>
              <span className="tab-ico balls"><img src={itemSprite('poke-ball')} alt="" /></span>
              <span className="tab-txt"><b>כדורים</b><small>נסה לתפוס</small></span>
              <span className="tab-count" dir="ltr">×{balls.reduce((s: number, b: any) => s + (b.qty || 0), 0)}</span>
            </button>)}
          <button role="tab" aria-selected={tab === 'items'} disabled={needSwitch || introLocked} className={tab === 'items' ? 'active' : ''} onClick={() => setTab('items')}>
            <span className="tab-ico items"><Icon name="bag" size={19} /></span>
            <span className="tab-txt"><b>פריטים</b><small>ריפוי ותמיכה</small></span>
            <span className="tab-count" dir="ltr">×{items.reduce((s: number, b: any) => s + (b.qty || 0), 0)}</span>
          </button>
          <button role="tab" aria-selected={tab === 'switch'} disabled={introLocked} className={tab === 'switch' ? 'active' : ''} onClick={() => setTab('switch')}>
            <span className="tab-ico switch"><Icon name="swap" size={19} /></span>
            <span className="tab-txt"><b>החלפה</b><small>{needSwitch ? 'בחר מחליף!' : 'החלף לוחם'}</small></span>
          </button>
          {(battle.canCatch || battle.flee) && (
            <button className="run-btn" disabled={busy || needSwitch || introLocked || trapped}
              title={trapped ? trapReason : undefined} onClick={async () => {
              const f = battle.flee;
              setFleeConfirmOpen(true); // pauses the turn timer
              const ok = await confirmDialog(f
                ? `לברוח מהקרב?\nסיכויי בריחה: ${f.chance}% (לפי מהירות ורמה${f.attempts ? `, אחרי ${f.attempts} ניסיונות` : ''}).\nעלות בריחה מוצלחת: ${fmt(f.costSilver)} כסף (${f.costPct}% מה־${fmt(f.silver)} כסף שיש לך).\nאם הבריחה תיכשל — התור יאבד והיריב יתקוף.`
                : 'לברוח מהקרב?', { title: 'בריחה מהקרב', confirmText: 'כן, לברוח', danger: true,
                  image: pokeImgUrl(opp) });
              setFleeConfirmOpen(false);
              if (ok) act({ action: 'run' });
            }}>
              <span className="tab-ico run"><Icon name="compass" size={19} /></span>
              <span className="tab-txt"><b>ברח</b><small>{trapped ? 'לכוד — אי אפשר לברוח' : 'סיים קרב'}</small></span>
            </button>)}
        </div>
        {tab === 'moves' && (<>
          <p className="battle-panel-hint"><Icon name="info" size={16} /> {(battle.moveDetails || []).some((m: any) => m.ppInfinite)
            ? 'בקרבות שדה ה־PP אינסופי (∞) — לא נגמר ולא נשמר.'
            : 'במכון/ליגה/מאמן/PvP ה־PP סופי ונשמר בין קרבות — מתחדש בפוקי־סנטר.'}</p>
          <div className="move-grid">
            {(battle.moveDetails?.length ? battle.moveDetails : active.moves.map((m: string) => ({ name: m }))).map((m: any) => (
              <div key={m.name} className="move-wrap">
                <button className={`move-btn ${m.pp === 0 ? 'pp-empty' : ''}`} disabled={busy || needSwitch || introLocked || m.pp === 0}
                  style={{ ['--move' as any]: TYPE_COLOR[m.type] || '#888',
                    background: `linear-gradient(120deg, ${(TYPE_COLOR[m.type] || '#888')}38, #ffffff 55%, ${(TYPE_COLOR[m.type] || '#888')}22)` }}
                  onMouseEnter={(e: any) => { if (!tip?.pinned) showTip(e, m); }}
                  onMouseLeave={() => { if (!tip?.pinned) setTip(null); }}
                  onFocus={(e: any) => showTip(e, m)}
                  onBlur={() => { if (!tip?.pinned) setTip(null); }}
                  onTouchStart={(e: any) => {
                    const el = e.currentTarget;
                    pressTimer.current = setTimeout(() => { suppressClick.current = true; showTip({ currentTarget: el }, m, true); }, Math.max(180, 450 / battleSpeed));
                  }}
                  onTouchEnd={() => clearTimeout(pressTimer.current)}
                  onTouchMove={() => clearTimeout(pressTimer.current)}
                  onClick={() => {
                    if (suppressClick.current) { suppressClick.current = false; return; }
                    act({ action: 'move', move: m.name });
                  }}>
                  <span className="move-top">
                    <span className="move-orb" aria-hidden><Icon name={CLS_ICON[m.cls] || 'sword'} size={20} /></span>
                    <span className="move-title">
                      <span className="move-name" dir="ltr">{moveHe(m.name)}</span>
                      <span className="move-sub">
                        {m.type && <span className="type" style={{ background: TYPE_COLOR[m.type] }}>{TYPE_HE[m.type] || m.type}</span>}
                        <span className="move-cls">{CLS_HE[m.cls] || 'מהלך'}</span>
                        {m.stab && !isStatusMove(m) && <span className="stab"><Icon name="star" size={12} /> STAB ×1.5</span>}
                      </span>
                    </span>
                    {!isStatusMove(m) && m.eff > 1 && <span className="eff-tag good" dir="ltr">×{m.eff}</span>}
                    {!isStatusMove(m) && m.eff != null && m.eff > 0 && m.eff < 1 && <span className="eff-tag bad" dir="ltr">×{m.eff}</span>}
                    {!isStatusMove(m) && m.eff === 0 && <span className="eff-tag bad" dir="ltr"
                      title={m.abilityImmune ? `חסין בגלל יכולת ${capName(opp.ability || '')}` : 'אין השפעה'}>×0{m.abilityImmune ? ' 🛡️' : ''}</span>}
                  </span>
                  <span className="move-stats">
                    <span className="move-stat">
                      <small>עוצמה</small>
                      <b dir="ltr">{m.power || '—'}</b>
                      <span className="move-meter"><i style={{ width: `${Math.min(100, ((m.power || 0) / 150) * 100)}%` }} /></span>
                    </span>
                    <span className="move-stat">
                      <small>דיוק</small>
                      <b dir="ltr">{m.accuracy ? `${m.accuracy}%` : 'תמיד'}</b>
                      <span className="move-meter acc"><i style={{ width: `${m.accuracy || 100}%` }} /></span>
                    </span>
                    <span className={`move-stat pp ${m.pp != null && m.maxPp && m.pp / m.maxPp <= .25 ? 'low' : ''}`}>
                      <small>PP</small>
                      <b dir="ltr">{m.ppInfinite ? '∞' : m.pp != null ? `${m.pp}/${m.maxPp || m.pp}` : '—'}</b>
                      <span className="move-meter pp-meter"><i style={{ width: `${m.ppInfinite ? 100 : m.maxPp ? (m.pp / m.maxPp) * 100 : 100}%` }} /></span>
                    </span>
                  </span>
                </button>
                <button type="button" disabled={introLocked} className="move-info" aria-label={`מידע על ${moveHe(m.name)}`}
                  onClick={(e: any) => {
                    e.stopPropagation();
                    if (tip?.pinned && tip.m.name === m.name) setTip(null);
                    else showTip({ currentTarget: e.currentTarget.closest('.move-wrap') }, m, true);
                  }}>i</button>
              </div>
            ))}
          </div>
        </>)}
        {tab === 'balls' && (
          <div className="battle-panel">
            <div className="battle-item-grid">
              {balls.map((b: any) => (
                <button key={b.itemId} className="battle-item-card ball" disabled={busy || needSwitch || introLocked} onClick={() => act({ action: 'catch', itemId: b.itemId })}>
                  <span className="battle-item-disc"><ItemIcon item={b} size={46} /></span>
                  <span className="battle-item-txt"><b>{b.he}</b><small dir="ltr">{b.en}</small>
                    <small className="ball-desc">{b.desc}</small></span>
                  <span className="battle-item-qty" dir="ltr">×{b.qty}</span>
                </button>
              ))}
            </div>
            {balls.length === 0 && <Empty icon="bag" text="אין כדורים בתיק — קנה בפוקי־מארט" />}
          </div>
        )}
        {tab === 'items' && (
          <div className="battle-panel">
            <p className="battle-panel-hint"><Icon name="heart" size={16} /> שימוש בפריט צורך תור — היריב יתקוף אחריך.</p>
            <div className="battle-item-grid">
              {items.map((b: any) => (
                <button key={b.itemId} className="battle-item-card item" disabled={busy || needSwitch || introLocked || b.kind === 'revive'} onClick={() => act({ action: 'item', itemId: b.itemId })}>
                  <span className="battle-item-disc"><ItemIcon item={b} size={46} /></span>
                  <span className="battle-item-txt"><b>{b.he}</b><small>{b.desc || b.en}</small></span>
                  <span className="battle-item-qty" dir="ltr">×{b.qty}</span>
                </button>
              ))}
            </div>
            {items.length === 0 && <Empty icon="heart" text="אין פריטי ריפוי בתיק" />}
          </div>
        )}
        {tab === 'switch' && (
          <div className="battle-panel">
            <p className="battle-panel-hint"><Icon name="swap" size={16} /> {needSwitch
              ? `${pname(active)} התעלף — בחר מחליף כדי להמשיך בקרב.`
              : trapped ? `🔒 ${pname(active)} ${trapReason}.`
              : 'החלפת לוחם צורכת תור. בלבול מתנקה בהחלפה, סטטוס קבוע נשאר.'}</p>
            <div className="poke-grid small-grid battle-switch-grid">
              {teamNow.map((p0: any) => {
                const p = p0.id === active.id
                  ? { ...p0, hp: active.hp, maxHp: active.maxHp, level: active.level,
                      xp: active.xp, xpNext: active.xpNext, status: active.status,
                      volatileStatus: active.volatileStatus, confused: active.confused }
                  : p0;
                return (
                  <div key={p.id} aria-disabled={(busy || introLocked) && p.hp > 0 && p.id !== active.id ? true : undefined}
                    className={`battle-switch-slot ${p.id === active.id ? 'is-active' : ''} ${p.hp <= 0 ? 'is-fainted' : ''} ${(busy || introLocked) && p.hp > 0 && p.id !== active.id ? 'is-disabled' : ''}`}>
                    {p.id === active.id && <span className="battle-switch-tag active-tag">בזירה עכשיו</span>}
                    {p.hp <= 0 && <span className="battle-switch-tag fainted-tag">מעולף</span>}
                    {trapped && !needSwitch && p.id !== active.id && p.hp > 0 &&
                      <span className="battle-switch-tag fainted-tag" title={trapReason}>🔒 לכוד</span>}
                    {(busy || introLocked) && p.hp > 0 && p.id !== active.id && !(trapped && !needSwitch) &&
                      <span className="battle-switch-tag wait-tag">ממתין…</span>}
                    <PokeCard p={cappedXp(p)} noHover
                      dim={p.hp <= 0 || p.id === active.id || (trapped && !needSwitch) || busy || introLocked}
                      onClick={p.hp > 0 && p.id !== active.id && !busy && !introLocked && !(trapped && !needSwitch) ? () => act({ action: 'switch', switchTo: p.id }) : undefined} />
                  </div>
                );
              })}
            </div>
          </div>
        )}
        <div className="battle-log-wrap">
          <div className="battle-log-head">
            <span><Icon name="list" size={16} /> יומן קרב</span>
            <small dir="ltr">{(battle.log || []).length}</small>
          </div>
          <div className="battle-log" ref={logRef} aria-live="polite"
            onScroll={e => { const el = e.currentTarget;
              logStickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; }}>
            {(battle.log || []).length === 0 && <div className="log-empty">הקרב התחיל — בחר מהלך!</div>}
            {(battle.log || []).map((l: string, i: number) => {
              const kind = logKindOf(l);
              const last = i === battle.log.length - 1;
              return (
                <div key={i} className={`log-line log-${kind} ${last ? 'last' : ''}`}>
                  <span className="log-ico" aria-hidden><Icon name={LOG_ICON[kind] || 'info'} size={15} /></span>
                  <span className="log-txt">
                    <LogText text={l} names={logNames} />
                  </span>
                  {last && <span className="log-now">עכשיו</span>}
                </div>
              );
            })}
          </div>
        </div>
      </section>
      {tip && <MoveTip tip={tip} opp={opp} active={active} onClose={() => setTip(null)} />}
    </div>
  );
}

// ---------------- Team / PC ----------------
// Release toast copy for the catch ball(s) handed back to the bag. The
// toast shows the first returned ball's sprite; the text lists every type
// with its count (e.g. "הוחזרו לתיק: אולטרה־בול ×3 · מאסטר־בול ×1").
function returnedBallsToast(boot: any, returnedBalls: any[]) {
  const balls = (returnedBalls || []).filter((b: any) => b?.itemId && Number(b.qty) > 0);
  if (!balls.length) return null;
  const label = (b: any) => boot?.items?.[b.itemId]?.he || b.he || b.en || capName(b.itemId);
  const text = balls.map((b: any) => `${label(b)} ×${fmt(Number(b.qty))}`).join(' · ');
  const first = balls[0];
  return {
    text: balls.length === 1 && Number(first.qty) === 1
      ? `הוחזר לתיק: ${text}` : `הוחזרו לתיק: ${text}`,
    image: itemImage(boot?.items?.[first.itemId] || first, first.itemId),
    imageAlt: label(first),
  };
}
export function TeamView({ ctx }: any) {
  const { say, refresh, boot, go } = ctx;
  // Seed the team from bootstrap (single source) so the screen never
  // blanks; PC still loads from the API (not in bootstrap by design).
  const [data, setData] = useState<any>(() => boot.team?.length
    ? { team: boot.team, pc: [], pcCapacity: boot.services?.pc } : null);
  const [search, setSearch] = useState('');
  const [pcTab, setPcTab] = useState('all'); // all | shiny
  const [genderFilter, setGenderFilter] = useState('all');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('caught');
  const [selected, setSelected] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [pcPage, setPcPage] = useState(1);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  useEffect(() => { setPcPage(1); }, [search, pcTab, genderFilter, filter, sort]);
  const load = () => api('/api/pokemon').then(setData).catch((e: any) => say(e.message, 'error'));
  useEffect(() => { load(); }, []);
  // Keep the team in sync with bootstrap updates (battle HP/XP, heal…)
  // without refetching the PC.
  const bootTeamKey = (boot.team || []).map((p: any) => `${p.id}:${p.hp}:${p.level}:${p.xp}`).join(',');
  useEffect(() => {
    setData((d: any) => d && boot.team?.length ? { ...d, team: boot.team } : d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bootTeamKey]);
  if (!data) return <p className="muted">טוען צוות…</p>;
  const act = async (fn: () => Promise<any>, msg?: string) => {
    try {
      const r = await fn();
      if (r?.evolvedTo) say(`הפוקימון התפתח ל־${r.pokemon ? pname(r.pokemon) : 'צורה חדשה'}!`,
        'success', { image: artwork(Number(r.evolvedTo)) });
      else if (msg) say(msg);
      await load(); await refresh();
      return r;
    } catch (e: any) { say(e.message, 'error'); }
  };
  // Team order (slot 0 = lead): optimistic locally, saved on the server.
  const reorderTeam = async (team: any[]) => {
    setData((d: any) => ({ ...d, team }));
    try {
      const r = await api('/api/pokemon/team-order', { body: { ids: team.map((p: any) => p.id) } });
      if (r?.team) setData((d: any) => ({ ...d, team: r.team }));
      await refresh();
    } catch (e: any) { say(e.message, 'error'); await load(); }
  };
  const moveInTeam = (i: number, dir: number) => {
    const j = i + dir;
    if (j < 0 || j >= data.team.length) return;
    const team = [...data.team];
    [team[i], team[j]] = [team[j], team[i]];
    reorderTeam(team);
  };
  const dropOnTeam = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const team = [...data.team];
    const from = team.findIndex((p: any) => p.id === dragId);
    const to = team.findIndex((p: any) => p.id === targetId);
    if (from < 0 || to < 0) return;
    const [moved] = team.splice(from, 1);
    team.splice(to, 0, moved);
    reorderTeam(team);
  };
  const sortFn = (a: any, b: any) =>
    sort === 'level' ? b.level - a.level : sort === 'iv' ? b.ivPercent - a.ivPercent
    : sort === 'name' ? pname(a).localeCompare(pname(b)) : (b.caughtAt || 0) - (a.caughtAt || 0);
  const pcCap = data.pcCapacity || boot.services?.pc || { used: data.pc.length, capacity: 300 };
  const pc = data.pc.filter((p: any) =>
    (pcTab !== 'shiny' || p.shiny) &&
    (genderFilter === 'all' || p.gender === genderFilter) &&
    (pname(p).includes(search) || p.name.includes(search.toLowerCase()) || String(p.speciesId) === search) &&
    (filter === 'all' || (filter === 'shiny' ? p.shiny : filter === 'fainted' ? p.hp <= 0 : p.types.includes(filter))))
    .sort(sortFn);
  const detail = selected ? [...data.team, ...data.pc].find((p: any) => p.id === selected) : null;
  const toggleCheck = (id: string) => setChecked(prev => {
    const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n;
  });
  const bulk = async (to: string) => {
    const r = await act(() => api('/api/pokemon/bulk-move', { body: { ids: [...checked], to } }));
    if (r) { say(r.message || `הועברו ${r.moved} פוקימונים`, r.pcFull ? 'warn' : undefined);
      setChecked(new Set()); }
  };
  // Release selected PC pokemon (also used for a single card). Always
  // confirms with the full roster — bulk release is irreversible.
  const releaseMany = async (list: any[]) => {
    if (!list.length) return;
    const shiny = list.filter((p: any) => p.shiny);
    const expectedBalls = new Map<string, number>();
    for (const p of list)
      if (p.origin && boot.items?.[p.origin]?.kind === 'ball')
        expectedBalls.set(p.origin, (expectedBalls.get(p.origin) || 0) + 1);
    const expectedText = [...expectedBalls.entries()]
      .map(([itemId, qty]) => `${boot.items[itemId]?.he || capName(itemId)} ×${qty}`).join(' · ');
    const ok = await confirmDialog(
      `לשחרר ${list.length === 1 ? `את ${pname(list[0])}` : `${list.length} פוקימונים`} לטבע?\n` +
      'אי אפשר לבטל — הם יימחקו לצמיתות מהחשבון.' +
      (expectedText ? `\nהכדורים שיוחזרו לתיק: ${expectedText}` : '') +
      (shiny.length ? `\nשים לב: ${shiny.length === 1 ? 'אחד מהם שייני' : `${shiny.length} מהם שייני`}!` : ''),
      { title: 'שחרור לטבע', confirmText: list.length === 1 ? 'שחרר לטבע' : `שחרר ${list.length} לטבע`,
        danger: true, image: pokemonImage(list[0]),
        images: list.map((p: any) => ({ src: pokemonImage(p),
          label: pname(p) + (p.shiny ? ' ✦' : ''), sub: `רמה ${p.level} · IV ${p.ivPercent}%` })) });
    if (!ok) return;
    const r = await act(() => api('/api/pokemon/bulk-release', { body: { ids: list.map((p: any) => p.id) } }));
    if (!r) return;
    const gone = new Set((r.released || []).map((x: any) => x.id));
    setChecked(prev => new Set([...prev].filter(id => !gone.has(id))));
    if (selected && gone.has(selected)) setSelected(null);
    if (r.releasedCount) {
      const first = list.find((p: any) => gone.has(p.id)) || list[0];
      const returned = returnedBallsToast(boot, r.returnedBalls);
      const releasedText = r.releasedCount === 1
        ? `${pname(first)} שוחרר לטבע` : `${r.releasedCount} פוקימונים שוחררו לטבע`;
      say(returned ? `${releasedText} · ${returned.text}` : releasedText, 'success',
        returned
          ? { image: returned.image, imageAlt: returned.imageAlt }
          : { image: pokemonImage(first), imageAlt: pname(first) });
    }
    if (r.skipped?.length)
      say(`${r.skipped.length} לא שוחררו: ${r.skipped[0].reason}`, 'warn');
  };
  const teamPower = data.team.reduce((s: number, p: any) => s + (Object.values(p.stats || {}) as any[]).reduce((a: number, v: any) => a + Number(v || 0), 0), 0);
  const readyCount = data.team.filter((p: any) => p.hp > 0).length;
  const shinyCount = [...data.team, ...data.pc].filter((p: any) => p.shiny).length;
  const avgIv = data.team.length ? Math.round(data.team.reduce((s: number, p: any) => s + p.ivPercent, 0) / data.team.length) : 0;
  const PC_PER_PAGE = 18;
  const pcPages = Math.max(1, Math.ceil(pc.length / PC_PER_PAGE));
  const safePcPage = Math.min(pcPage, pcPages);
  const pcPageItems = pc.slice((safePcPage - 1) * PC_PER_PAGE, safePcPage * PC_PER_PAGE);
  const ace = [...data.team].sort((a: any, b: any) => b.level - a.level || b.ivPercent - a.ivPercent)[0];
  return (
    <div className="team-page r3-page">
      <PageHero theme="team" color="#f7d02c" kicker="הצוות שלי"
        title="צוות ו-PC"
        sub="השישייה שלך, IV, מצב, אושר והתפתחויות — לחץ על פוקימון לפרטים מלאים"
        art={ace ? (ace.artwork || ace.sprite) : undefined}>
        <HeroChip icon="team" hot>שישייה <b dir="ltr">{data.team.length}/6</b></HeroChip>
        <HeroChip icon="bag">PC · <bdi dir="ltr">{pcCap.used}/{pcCap.capacity}</bdi></HeroChip>
        <HeroChip icon="heart">מוכנים לקרב <b dir="ltr">{readyCount}/{data.team.length}</b></HeroChip>
        <HeroChip icon="bolt">כוח צוות <b dir="ltr">{fmt(teamPower)}</b></HeroChip>
        {shinyCount > 0 && <HeroChip icon="sparkle" hot>{shinyCount} שייני</HeroChip>}
      </PageHero>

      <section className="card team-section">
        <div className="team-section-head">
          <SectionTitle icon="star">השישייה ({data.team.length}/6)</SectionTitle>
          <div className="team-summary">
            <span><small>מוכנים לקרב</small><b>{readyCount}/{data.team.length || 0}</b></span>
            <span><small>כוח צוות</small><b dir="ltr">{fmt(teamPower)}</b></span>
            <span><small>IV ממוצע</small><b dir="ltr">{avgIv}%</b></span>
          </div>
        </div>
        <p className="team-hint"><Icon name="target" size={15} /> לחץ על פוקימון לפרטים מלאים — IV, EV, מצב, מהלכים והתפתחות · גרור כרטיס או השתמש בחצים כדי לשנות את סדר השישייה (הראשון הוא המוביל)</p>
        <div className="poke-grid team-grid">
          {data.team.map((p: any, i: number) => (
            <div key={p.id}
              className={`team-order-wrap ${dragId === p.id ? 'dragging' : ''} ${overId === p.id && dragId !== p.id ? 'drag-over' : ''}`}
              draggable
              onDragStart={e => { setDragId(p.id); e.dataTransfer.effectAllowed = 'move';
                try { e.dataTransfer.setData('text/plain', p.id); } catch { /* noop */ } }}
              onDragEnd={() => { setDragId(null); setOverId(null); }}
              onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setOverId(p.id); }}
              onDragLeave={() => setOverId((o: string | null) => o === p.id ? null : o)}
              onDrop={e => { e.preventDefault(); dropOnTeam(p.id); setDragId(null); setOverId(null); }}>
              <PokeCard p={cappedXp(p)} onClick={() => setSelected(p.id)}>
                {i === 0 && <span className="lead-tag"><Icon name="crown" size={12} /> מוביל</span>}
                <div className="team-order-actions">
                  <button className="btn small team-order-btn" disabled={i === 0}
                    title="הקדם בסדר" aria-label={`הקדם את ${pname(p)} בסדר השישייה`}
                    onClick={e => { e.stopPropagation(); moveInTeam(i, -1); }}>▶</button>
                  <button className="btn small poke-move-btn" onClick={e => { e.stopPropagation(); act(() => api(`/api/pokemon/${p.id}/move`, { body: { to: 'pc' } }), 'הועבר ל-PC'); }}>
                    <Icon name="swap" size={14} /> ל־PC</button>
                  <button className="btn small team-order-btn" disabled={i === data.team.length - 1}
                    title="אחר בסדר" aria-label={`אחר את ${pname(p)} בסדר השישייה`}
                    onClick={e => { e.stopPropagation(); moveInTeam(i, 1); }}>◀</button>
                </div>
              </PokeCard>
            </div>
          ))}
          {Array.from({ length: 6 - data.team.length }).map((_, i) => (
            <EmptySlot key={i} onClick={() => go('battle')} />
          ))}
        </div>
      </section>

      <section className="card pc-section">
        <div className="team-section-head">
          <SectionTitle icon="bag">תיבת PC (<bdi dir="ltr">{pcCap.used}/{pcCap.capacity}</bdi>)</SectionTitle>
          <div className="team-summary pc-summary">
            <span><small>בתיבה</small><b>{data.pc.length}</b></span>
            <span><small>שייני</small><b>{data.pc.filter((p: any) => p.shiny).length}</b></span>
            <span><small>מקום פנוי</small><b>{Math.max(0, pcCap.capacity - pcCap.used)}</b></span>
            <span><small>מוצגים</small><b>{pc.length}</b></span>
          </div>
        </div>
        <div className="pc-capacity" role="meter" aria-label={`מקום ב-PC: ${pcCap.used} מתוך ${pcCap.capacity}`}>
          <div className="progress pc-capacity-bar">
            <i style={{ width: Math.min(100, pcCap.capacity ? pcCap.used / pcCap.capacity * 100 : 100) + '%' }} />
          </div>
          <small>{pcCap.used >= pcCap.capacity && !pcCap.isAdmin
            ? 'ה־PC מלא! הרחב אותו בחנות (שדרוגים) כדי לתפוס עוד.'
            : `נשאר מקום ל־${Math.max(0, pcCap.capacity - pcCap.used)} פוקימונים ב־PC`}</small>
        </div>
        <div className="tabs pc-tabs" role="tablist" aria-label="לשוניות PC">
          <button role="tab" aria-selected={pcTab === 'all'} className={pcTab === 'all' ? 'active' : ''}
            onClick={() => setPcTab('all')}>כל הפוקימונים ({data.pc.length})</button>
          <button role="tab" aria-selected={pcTab === 'shiny'} className={pcTab === 'shiny' ? 'active' : ''}
            onClick={() => setPcTab('shiny')}><Icon name="sparkle" size={15} /> שייני ({data.pc.filter((p: any) => p.shiny).length})</button>
        </div>
        <div className="pc-toolbar">
          <div className="pc-toolbar-top">
            <SearchBox value={search} onChange={setSearch} placeholder="חיפוש שם / מספר…" />
            <FancySelect label="מיון" icon="target" value={sort} onChange={setSort} options={[
              { value: 'caught', label: 'נתפס לאחרונה' }, { value: 'level', label: 'רמה' },
              { value: 'iv', label: 'IV' }, { value: 'name', label: 'שם' }]} />
          </div>
          <div className="pc-type-chips" role="group" aria-label="סינון לפי טיפוס">
            {[['all', 'הכול', '#2f7fe0'], ['shiny', 'שייני', '#e6a700'], ['fainted', 'מעולפים', '#d63a2a']]
              .map(([id, label, color]: any) => (
                <button key={id} className={`pc-type-chip ${filter === id ? 'active' : ''}`}
                  style={{ ['--type' as any]: color }} onClick={() => setFilter(id)}>
                  <i aria-hidden />{label}</button>
              ))}
            {[['male', '♂ זכרים', '#2f7fe0'], ['female', '♀ נקבות', '#ef4d7a'], ['genderless', '⚲ חסרי־מין', '#7b8db0']]
              .map(([id, label, color]: any) => (
                <button key={id} className={`pc-type-chip ${genderFilter === id ? 'active' : ''}`}
                  style={{ ['--type' as any]: color }}
                  onClick={() => setGenderFilter(genderFilter === id ? 'all' : id)}>
                  <i aria-hidden />{label}</button>
              ))}
            {Object.keys(TYPE_HE).map(t => (
              <button key={t} className={`pc-type-chip ${filter === t ? 'active' : ''}`}
                style={{ ['--type' as any]: TYPE_COLOR[t] }}
                onClick={() => setFilter(filter === t ? 'all' : t)}>
                <i aria-hidden />{TYPE_HE[t]}</button>
            ))}
          </div>
        </div>
        {checked.size > 0 && (
          <div className="pc-bulk-bar">
            <span className="pc-bulk-count"><Icon name="check" size={15} /> נבחרו {checked.size}</span>
            <button className="btn small primary" onClick={() => bulk('team')}><Icon name="swap" size={14} /> העבר לצוות</button>
            <button className="btn small ghost danger pc-bulk-release"
              onClick={() => releaseMany(data.pc.filter((p: any) => checked.has(p.id)))}>
              <Icon name="alert" size={14} /> שחרר נבחרים ({checked.size})</button>
            <button className="btn small ghost" onClick={() => setChecked(new Set())}>נקה בחירה</button>
          </div>
        )}
        <div className="poke-grid pc-grid">
          {pcPageItems.map((p: any) => (
            <div key={p.id} className={`pc-wrap ${checked.has(p.id) ? 'checked' : ''}`}>
              <PokeCard p={cappedXp(p)} selected={checked.has(p.id)} onClick={() => setSelected(p.id)}>
                <div className="pc-card-actions">
                  {/* Selection lives in the bottom action row, in the corner
                      beside the move button — floating over the art it
                      covered the sprite. */}
                  <label className="pc-check" onClick={e => e.stopPropagation()} title="בחר להעברה מרובה">
                    <input type="checkbox" checked={checked.has(p.id)} onChange={() => toggleCheck(p.id)} />
                    <span className="pc-check-box"><Icon name="check" size={16} /></span>
                  </label>
                  <button className="btn small poke-move-btn" disabled={data.team.length >= 6}
                    onClick={e => { e.stopPropagation(); act(() => api(`/api/pokemon/${p.id}/move`, { body: { to: 'team' } }), 'הצטרף לצוות!'); }}>
                    <Icon name="swap" size={14} /> {data.team.length >= 6 ? 'השישייה מלאה' : 'לצוות'}</button>
                </div>
              </PokeCard>
            </div>
          ))}
        </div>
        {pc.length === 0 && <Empty icon="bag" text={pcTab === 'shiny' && !data.pc.some((p: any) => p.shiny)
          ? 'אין עדיין פוקימוני שייני ב־PC — הם נדירים, בהצלחה בציד!'
          : data.pc.length ? 'אין תוצאות לסינון הזה' : 'התיבה ריקה — צא לתפוס פוקימונים!'}
          ><button className="btn primary" onClick={() => go('battle')}>לקרבות שדה</button></Empty>}
        {pc.length > 0 && (
          <GuidePager page={safePcPage} pages={pcPages} total={pc.length} perPage={PC_PER_PAGE}
            setPage={setPcPage} color="#2f7fe0" />)}
      </section>

      {detail && (
        <PokemonDetail p={detail} boot={boot} act={act} say={say} close={() => setSelected(null)}
          onRelease={async () => {
            const r = await act(() => api(`/api/pokemon/${detail.id}/release`, { body: {} }));
            if (r) {
              const returned = returnedBallsToast(boot, r.returnedBalls);
              say(returned
                ? `${pname(detail)} שוחרר לטבע · ${returned.text}`
                : `${pname(detail)} שוחרר לטבע`, 'success',
                returned
                  ? { image: returned.image, imageAlt: returned.imageAlt }
                  : { image: pokemonImage(detail), imageAlt: pname(detail) });
              setSelected(null);
            }
          }} />
      )}
    </div>
  );
}

export function PokemonDetail({ p, boot, act, say, close, onRelease }: any) {
  const [moveBusy, setMoveBusy] = useState(false);
  const moveBusyRef = useRef(false);
  const decideMove = async (approve: boolean, replaceMove?: string) => {
    if (moveBusyRef.current) return;
    moveBusyRef.current = true; setMoveBusy(true);
    const r = await act(() => api(`/api/pokemon/${p.id}/move-decision`, { body: { approve, replaceMove } })
      .catch((e: any) => {
        // Already decided elsewhere: not an error worth a toast.
        if (/אין מהלך ממתין/.test(e.message || '')) return { stale: true };
        throw e;
      }));
    if (r && !r.stale) say(r.learned ? `⚔️ ${pname(r.pokemon)} למד את ${moveHe(r.learned)}!`
      : `${moveHe(r.refused)} לא נלמד — זמין במאסטר המהלכים`, r.learned ? 'success' : 'warn',
      { image: pokemonImage(r.pokemon) });
    moveBusyRef.current = false; setMoveBusy(false);
  };
  const [nickname, setNickname] = useState(p.nickname || '');
  const [chain, setChain] = useState<any[]>([]);
  const [moveDetails, setMoveDetails] = useState<any[]>([]);
  const [evoOptions, setEvoOptions] = useState<any[]>([]);
  useEffect(() => {
    api('/api/species/' + p.speciesId).then(r => setChain(r.chain || [])).catch(() => {});
    // Known moves may come from TM/move-master/egg — details from the
    // full catalog, never a "status" fallback (audit N8).
    if (p.moves?.length)
      api('/api/moves?names=' + p.moves.map(encodeURIComponent).join(','))
        .then(r => setMoveDetails(r.moves || [])).catch(() => {});
  }, [p.speciesId, (p.moves || []).join(',')]);
  useEffect(() => {
    api(`/api/pokemon/${p.id}/evolution`).then(r => setEvoOptions(r.options || []))
      .catch(() => setEvoOptions([]));
  }, [p.id, p.speciesId, p.happiness, p.level, (p.moves || []).join(',')]);
  const mood = moodOf(p);
  const bond = p.happiness >= 200 ? 'קשר מקסימלי' : p.happiness >= 140 ? 'קשר חזק' : p.happiness >= 80 ? 'ידידותי' : 'עוד מתרגלים זה לזה';
  const mainType = (p.types || [])[0];
  const secondType = (p.types || [])[1];
  const c = TYPE_COLOR[mainType] || '#4da3ff';
  const c2 = TYPE_COLOR[secondType] || c;
  const totalStats = (Object.values(p.stats || {}) as any[]).reduce((a: number, v: any) => a + Number(v || 0), 0);
  const clsHe: any = { physical: 'פיזי', special: 'מיוחד', status: 'סטטוס' };
  return (
    <Modal title={`${pname(p)}${p.shiny ? ' · שייני' : ''} · רמה ${p.level}`} onClose={close} wide className={`poke-detail-modal ${legendTier(p) ? `legend-frame tier-${legendTier(p)}` : ''}`}>
      {p.pendingMoves?.length > 0 && <PendingMovePrompt pokemon={p} busy={moveBusy} onDecide={decideMove} />}
      <div className="pd-hero" style={{ ['--type' as any]: c, ['--type2' as any]: c2 }}>
        <OriginBadge p={p} className="pd-origin" />
        <LegendCrown p={p} className="pd-legend-crown" />
        <span className="pd-hero-ring" aria-hidden />
        {p.shiny && <span className="poke-sparkles pd-sparkles" aria-hidden><i /><i /><i /><i /></span>}
        <div className="pd-hero-art">
          <PokeImg p={p} alt={pname(p)} />
          <span className="pd-hero-shadow" aria-hidden />
        </div>
        <div className="pd-hero-info">
          <div className="pd-hero-top">
            <span className="pd-dex" dir="ltr">#{String(p.speciesId).padStart(4, '0')}</span>
            <GradeBadge grade={p.ivGrade} pct={p.ivPercent} />
            <RarityTag p={p} hideLegend />
            <LegendTag p={p} />
            {p.shiny && <span className="shiny-tag"><Icon name="sparkle" size={13} /> שייני</span>}
          </div>
          <h3 className="pd-name">{pname(p)}{p.nickname && <small> · {capName(p.name)}</small>}</h3>
          <TypeBadges types={p.types} />
          <div className="pd-facts">
            <span><Icon name="sparkle" size={14} /> מצב <bdi dir="ltr">{p.natureEn || p.natureHe}</bdi>{p.natureUp ? ` (+${STAT_HE[p.natureUp]} / −${STAT_HE[p.natureDown]})` : ' (ניטרלי)'}</span>
            <span><Icon name="heart" size={14} /> מצב רוח {mood.label}</span>
            {p.gender && <span>מין <GenderBadge gender={p.gender} withLabel /></span>}
            <span><Icon name="target" size={14} /> נתפס: {p.caughtAt ? fmtDate(p.caughtAt) : '—'}</span>
            <span><Icon name="bolt" size={14} /> סך סטטים <b dir="ltr">{fmt(totalStats)}</b></span>
          </div>
          <div className="pd-hero-bars">
            <HpBar hp={p.hp} max={p.maxHp} big />
            <ExpBar p={cappedXp(p)} />
            <small>EXP {p.level >= 100 || p.xp >= p.xpNext
              ? <bdi dir="ltr">{fmt(Math.min(p.xp, p.xpNext))} · MAX</bdi>
              : <bdi dir="ltr">{fmt(p.xp)} / {fmt(p.xpNext)}</bdi>}</small>
          </div>
          <div className="pd-nickname">
            <input placeholder="כינוי…" value={nickname} maxLength={24} onChange={e => setNickname(e.target.value)} />
            <button className="btn small" onClick={() => act(() => api(`/api/pokemon/${p.id}/nickname`, { body: { nickname } }), 'הכינוי נשמר!')}>שמור כינוי</button>
          </div>
        </div>
      </div>

      <div className="pd-grid">
        <section className="pd-panel">
          <div className="pd-panel-head">
            <h4><Icon name="star" size={17} /> IV — פוטנציאל</h4>
            <GradeBadge grade={p.ivGrade} pct={p.ivPercent} />
          </div>
          <p className="nature-note"><b>מצב: <bdi dir="ltr">{p.natureEn || p.natureHe}</bdi></b>{p.natureUp
            ? <> — מגביר את <b className="stat-up">{STAT_HE[p.natureUp]} ב־10% ▲</b> ומפחית את <b className="stat-down">{STAT_HE[p.natureDown]} ב־10% ▼</b>. המצב נקבע בלידה/תפיסה ומשפיע על הסטטים הסופיים.</>
            : ' — מצב ניטרלי, בלי בונוס או קנס לסטטים.'}</p>
          <div className="iv-bars">
            {Object.keys(STAT_HE).map(k => (
              <div key={k} className="iv-row">
                <span className={k === p.natureUp ? 'stat-up' : k === p.natureDown ? 'stat-down' : ''}>
                  {STAT_HE[k]}{k === p.natureUp ? ' ▲' : k === p.natureDown ? ' ▼' : ''}</span>
                <div className="progress iv-bar"><i style={{ width: (p.ivs[k] / 31 * 100) + '%',
                  background: p.ivs[k] === 31 ? 'linear-gradient(90deg,#ffb020,#ffd75e)'
                    : p.ivs[k] >= 26 ? 'linear-gradient(90deg,#2fbf71,#3ddc84)'
                    : p.ivs[k] >= 15 ? 'linear-gradient(90deg,#2f7fe0,#57b6ff)'
                    : 'linear-gradient(90deg,#f26430,#ff8a3c)' }} /></div>
                <b dir="ltr">{p.ivs[k]}/31</b>
                <span className="muted">{ivJudge(p.ivs[k])} · סטט {p.stats[k]}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="pd-panel">
          <div className="pd-panel-head">
            <h4><Icon name="bolt" size={17} /> EV — אימון</h4>
            <span className="pd-panel-chip" dir="ltr">{p.evTotal || 0}/510</span>
          </div>
          <EvBars p={p} compact />
          <div className="pd-bond">
            <div className="pd-panel-head">
              <h4><Icon name="heart" size={17} /> אושר וקשר</h4>
              <span className="pd-panel-chip pink" dir="ltr">{p.happiness}/255</span>
            </div>
            <div className="progress heart pd-heart-bar"><i style={{ width: (p.happiness / 255 * 100) + '%' }} /></div>
            <p className="muted pd-bond-label">{bond}</p>
            {p.hp <= 0 && <p className="muted">מעולף — רפא בפוקי־סנטר לפני ליטוף, משחק או האכלה.</p>}
            <div className="row wrap pd-care">
              <button className="btn small" disabled={p.hp <= 0} onClick={() => act(() => api(`/api/pokemon/${p.id}/care`, { body: { action: 'pet' } }), 'ליטפת! +5 אושר')}><Icon name="heart" size={14} /> לטף</button>
              <button className="btn small" disabled={p.hp <= 0} onClick={() => act(() => api(`/api/pokemon/${p.id}/care`, { body: { action: 'play' } }), 'שיחקתם! +8 אושר')}><Icon name="sparkle" size={14} /> שחק</button>
              <button className="btn small" disabled={p.hp <= 0} onClick={() => act(() => api(`/api/pokemon/${p.id}/care`, { body: { action: 'feed' } }), 'טעים! +12 אושר')}>
                <img className="pd-berry-icon" src={itemSprite('oran-berry')} alt="" /> האכל פרי</button>
            </div>
          </div>
        </section>
      </div>

      <section className="pd-panel">
        <div className="pd-panel-head">
          <h4><Icon name="sword" size={17} /> מהלכים</h4>
          <span className="pd-panel-chip">{p.moves.length}/4</span>
        </div>
        <div className="pd-moves">
          {p.moves.map((m: string) => {
            const d = moveDetails.find((x: any) => x.move === m);
            const mc = TYPE_COLOR[d?.type] || '#7b8db0';
            const stab = d?.type && d?.power > 0 && (p.types || []).includes(d.type);
            return (
              <div key={m} className="pd-move" style={{ ['--move' as any]: mc }}>
                <div className="pd-move-top">
                  <b>{moveHe(m)}</b>
                  {d?.type && <span className="type" style={{ background: mc }}>{TYPE_HE[d.type]}</span>}
                </div>
                <div className="pd-move-meta">
                  <span>{d?.power ? <>עוצמה <b dir="ltr">{d.power}</b></> : 'סטטוס'}</span>
                  <span>דיוק <b dir="ltr">{d?.accuracy ? d.accuracy + '%' : '—'}</b></span>
                  <span>PP <b dir="ltr">{d?.pp || '—'}</b></span>
                  {(d?.cls || d?.damage_class) && <span>{clsHe[d.cls || d.damage_class] || ''}</span>}
                  {stab && <span className="pd-stab">STAB ×1.5</span>}
                </div>
                {d?.power > 0 && <div className="pd-move-power"><i style={{ width: Math.min(100, d.power / 1.5) + '%' }} /></div>}
              </div>
            );
          })}
          {Array.from({ length: Math.max(0, 4 - p.moves.length) }).map((_, i) => (
            <div key={'empty' + i} className="pd-move empty"><b>משבצת פנויה</b><small>למד מהלך במאסטר המהלכים או עם TM</small></div>
          ))}
        </div>
      </section>

      {((p.evolutions || []).length > 0 || chain.length > 1) && (
        <section className="pd-panel">
          <div className="pd-panel-head"><h4><Icon name="sparkle" size={17} /> התפתחות</h4></div>
          {p.pendingEvo?.to && (
            <div className="evo-row" style={{ borderColor: '#ffd166' }}>
              <span className="evo-art"><img src={artwork(p.pendingEvo.to)} alt="" /></span>
              <div style={{ flex: 1 }}><b>{pname(p)} רוצה להתפתח ל־{capName(p.pendingEvo.toName || '')}!</b>
                <small className="muted"> סירוב = ההתפתחות לא תוצע שוב לעולם.</small></div>
              <button className="btn small primary" onClick={() => act(() => api(`/api/pokemon/${p.id}/evolution-decision`, { body: { approve: true } }))}>פתח ✨</button>
              <button className="btn small ghost danger" onClick={() => act(() => api(`/api/pokemon/${p.id}/evolution-decision`, { body: { approve: false } }))}>לא</button>
            </div>
          )}
          {(p.evolutions || []).filter((e: any, i: number, arr: any[]) =>
            arr.findIndex(x => x.to === e.to && x.item === e.item && x.method === e.method) === i)
            .map((e: any, i: number) => {
            const target = chain.find((s: any) => s.id === e.to);
            const progress = e.level ? Math.min(100, p.level / e.level * 100)
              : (e.happiness || e.method === 'happiness')
                ? Math.min(100, p.happiness / Math.max(220, e.happiness || 0) * 100) : null;
            return (
              <div key={i} className="evo-row">
                <span className="evo-art">{target ? <PokeImg p={target} alt="" /> : <img src={sprite(e.to)} alt="" />}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b>{target ? speciesName(target) : '#' + e.to}</b>
                  <small className="muted"> {evoText(e, boot.items)}
                    {e.level ? ` (אתה ברמה ${p.level})` : ''}{(e.happiness || e.method === 'happiness') ? ` (חברות ${p.happiness}/220)` : ''}</small>
                  {progress != null && <div className="progress evo-progress"><i style={{ width: progress + '%' }} /></div>}
                </div>
                {(() => {
                  const opt = evoOptions.find((o: any) => o.to === e.to);
                  return <>
                    {opt && <small className={`evo-status ${opt.ready ? 'ready' : ''}`}>{opt.reasonHe}</small>}
                    {opt?.ready && (opt.kind === 'happiness' || opt.kind === 'level') && (
                      <button className="btn small primary evo-now-btn"
                        onClick={() => act(() => api(`/api/pokemon/${p.id}/evolve-now`, { body: { to: e.to } }))}>
                        <Icon name="sparkle" size={14} /> פתח עכשיו</button>
                    )}
                  </>;
                })()}
                {e.item && boot.items[e.item] && (e.method === 'use-item' || e.method === 'stone') && !(p.evoRefused || []).includes(e.to) && (
                  <button className="btn small" onClick={() => act(() => api(`/api/pokemon/${p.id}/evolve-stone`, { body: { itemId: e.item } }))}>
                    פתח עם {boot.items[e.item].he}</button>
                )}
              </div>
            );
          })}
          {chain.length > 1 && (
            <div className="chain-row">
              {chain.map((s: any, i: number) => (
                <React.Fragment key={s.id}>
                  {i > 0 && <span className="chain-arrow" aria-hidden>←</span>}
                  <span className={`chain-item ${s.id === p.speciesId ? 'current' : ''}`}>
                    <PokeImg p={s} alt="" />{speciesName(s)}
                    {(s.evolutions || []).filter((e: any, j: number, a: any[]) => a.findIndex(x => x.to === e.to) === j).map((e: any, j: number) => <small key={j}>{evoText(e, boot.items)}</small>)}
                  </span>
                </React.Fragment>
              ))}
            </div>
          )}
        </section>
      )}

      {(p.formOptions || []).length > 0 && (
        <section className="pd-panel">
          <div className="pd-panel-head"><h4><Icon name="sparkle" size={17} /> צורות מיוחדות</h4></div>
          {p.formName && <small className="muted">צורה נוכחית: {capName(p.formName)} (קבועה)</small>}
          {(p.formOptions || []).map((f: any, i: number) => {
            const qty = (boot.inventory || []).find((x: any) => x.itemId === f.itemId)?.qty || 0;
            const genericQty = (boot.inventory || [])
              .find((x: any) => x.itemId === GENERIC_MEGA_STONE_ID)?.qty || 0;
            const current = p.formId === f.formId;
            return (
              <div key={i} className="evo-row">
                <span className="evo-art"><img src={itemSprite(f.itemId)} alt="" /></span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b>{capName(f.formName)}</b>
                  <small className="muted"> {f.itemHe} · בתיק: {qty}
                    {f.kind === 'mega'
                      ? ` · אבן מגה כללית בתיק: ${genericQty} (נמצאת בקרבות שדה, מומרת לאבן הזו)`
                      : ' · נמצא בקרבות שדה'}</small>
                </div>
                {f.kind === 'mega' && !current && genericQty > 0 && (
                  <button className="btn small"
                    onClick={async () => {
                      if (await convertMegaStone(say, null, f)) await act(async () => ({}));
                    }}>
                    המר אבן כללית ל{f.itemHe}</button>
                )}
                <button className="btn small primary" disabled={!qty || current}
                  onClick={() => act(() => api(`/api/pokemon/${p.id}/use-form-item`,
                    { body: { itemId: f.itemId, formId: f.formId } }))}>
                  {current ? 'הצורה הנוכחית' : 'שנה צורה לצמיתות'}</button>
              </div>
            );
          })}
        </section>
      )}

      <div className="row wrap danger-row">
        <button className="btn small ghost danger" onClick={async () => {
          if (boot?.user?.settings?.confirmIrreversible === false
            || await confirmDialog(`לשחרר את ${pname(p)} לטבע? אי אפשר לבטל.`, { confirmText: 'שחרר לטבע', danger: true })) onRelease();
        }}>שחרר לטבע</button>
      </div>
    </Modal>
  );
}

// ---------------- EV training ----------------
export const EV_COLORS: any = { hp:'#ff6b6b', atk:'#f26430', def:'#ffb020', spa:'#b06ee8', spd:'#4da3ff', spe:'#3ddc84' };
const VITAMIN_OF: any = { hp:'hp-up', atk:'protein', def:'iron', spa:'calcium', spd:'zinc', spe:'carbos' };
export function EvBars({ p, compact = false }: any) {
  const evs = p.evs || {};
  const total = p.evTotal ?? Object.values(evs).reduce((s: number, v: any) => s + Number(v || 0), 0);
  return (
    <div className="ev-bars">
      <div className="ev-total-row">
        <span>סך EV</span>
        <div className="progress ev-total"><i style={{ width: Math.min(100, total / 510 * 100) + '%' }} /></div>
        <b dir="ltr">{total}/510</b>
      </div>
      {Object.keys(STAT_HE).map(k => (
        <div key={k} className="ev-row">
          <span>{STAT_HE[k]}</span>
          <div className="progress ev-bar"><i style={{ width: Math.min(100, (evs[k] || 0) / 252 * 100) + '%',
            background: `linear-gradient(90deg, ${EV_COLORS[k]}, ${EV_COLORS[k]}cc)` }} /></div>
          <b dir="ltr">{evs[k] || 0}/252</b>
          {!compact && <span className="muted"><bdi dir="ltr">+{Math.floor((evs[k] || 0) / 4)}</bdi> לסטט · עכשיו <bdi dir="ltr">{p.stats?.[k]}</bdi></span>}
        </div>
      ))}
    </div>
  );
}

export function EvTrainingView({ ctx }: any) {
  const { say, refresh, boot, go } = ctx;
  const [data, setData] = useState<any>(null);
  const [selected, setSelected] = useState<string>('');
  const [busy, setBusy] = useState('');
  const [pickPage, setPickPage] = useState(1);
  const load = () => api('/api/pokemon').then((d: any) => {
    setData(d);
    setSelected(prev => prev && [...d.team, ...d.pc].some((p: any) => p.id === prev) ? prev : (d.team[0]?.id || d.pc[0]?.id || ''));
  }).catch((e: any) => say(e.message, 'error'));
  useEffect(() => { load(); }, []);
  if (!data) return <p className="muted">טוען אימון EV…</p>;
  const all = [...data.team, ...data.pc];
  const p = all.find((x: any) => x.id === selected) || all[0];
  const owned = (id: string) => boot.inventory.find((i: any) => i.itemId === id)?.qty || 0;
  const act = async (key: string, fn: () => Promise<any>, done: (r: any) => string) => {
    setBusy(key);
    try {
      const r = await fn();
      say(done(r), 'success', { key: 'ev', image: pokemonImage(p), imageAlt: pname(p) });
      await load(); await refresh();
    } catch (e: any) { say(e.message, 'error'); }
    setBusy('');
  };
  const train = (stat: string, sessions: number) => act(stat + sessions,
    () => api(`/api/pokemon/${p.id}/ev-train`, { body: { stat, sessions } }),
    r => `${pname(p)} צבר \u2066+${r.evGained[stat]} EV\u2069 ב${STAT_HE[stat]}! (\u2066${fmt(r.cost)}\u2069 כסף)`);
  const vitamin = (stat: string) => act('vit' + stat,
    () => api(`/api/pokemon/${p.id}/use-item`, { body: { itemId: VITAMIN_OF[stat] } }),
    r => `${pname(p)} צבר \u2066+${r.evGained[stat]} EV\u2069 ב${STAT_HE[stat]} מהוויטמין!`);
  const reset = async (stat?: string) => {
    if (!await confirmDialog(stat ? `לאפס את EV ה${STAT_HE[stat]} של ${pname(p)} תמורת 5 זהב?`
      : `לאפס את כל ה-EV של ${pname(p)} תמורת 15 זהב?`, { confirmText: 'אפס EV' })) return;
    act('reset' + (stat || 'all'), () => api(`/api/pokemon/${p.id}/ev-reset`, { body: stat ? { stat } : {} }),
      () => 'ה-EV אופס — אפשר לאמן מחדש!');
  };
  const PICK_PER_PAGE = 18;
  const pickPages = Math.max(1, Math.ceil(all.length / PICK_PER_PAGE));
  const safePickPage = Math.min(pickPage, pickPages);
  const pickItems = all.slice((safePickPage - 1) * PICK_PER_PAGE, safePickPage * PICK_PER_PAGE);
  return (
    <div className="r3-page">
      <PageHero theme="evtraining" color="#e64980" kicker="חדר הכושר"
        title="אימון EV"
        sub="חזק את הסטטים: עד 252 לסטט ו-510 בסך הכול · כל 4 EV מוסיפים נקודה אחת לסטט"
        art={p ? pokeImgUrl(p) : undefined}>
        {p && <HeroChip icon="bolt" hot>{pname(p)} · EV <b dir="ltr">{p.evTotal || 0}/510</b></HeroChip>}
        <HeroChip img={itemSprite('nugget')}>יתרה {fmt(boot.user.silver)} כסף</HeroChip>
        <HeroChip img={itemSprite('star-piece')}>יתרה {fmt(boot.user.gold)} זהב</HeroChip>
        <HeroChip icon="team">{all.length} פוקימונים לאימון</HeroChip>
      </PageHero>
      {!p ? <section className="card"><Empty icon="team" text="אין פוקימונים לאמן עדיין.">
        <button className="btn primary" onClick={() => go('battle')}>לקרבות שדה</button></Empty></section> : <>
      <section className="card ev-picker-card">
        <SectionTitle icon="team">בחר פוקימון לאימון</SectionTitle>
        <div className="ev-picker">
          {pickItems.map((x: any) => (
            <button key={x.id} className={`ev-pick ${x.id === p.id ? 'active' : ''}`} onClick={() => setSelected(x.id)}
              style={{ ['--cat' as any]: TYPE_COLOR[(x.types || [])[0]] || '#e64980' }}>
              <PokeImg p={x} alt="" />
              <b>{pname(x)}</b><small><bdi dir="ltr">Lv.{x.level} · EV {x.evTotal || 0}/510</bdi></small>
              <span className="ev-pick-bar" aria-hidden>
                <i style={{ width: Math.min(100, (x.evTotal || 0) / 510 * 100) + '%' }} /></span>
              {x.id === p.id && <span className="r3-pick-check"><Icon name="check" size={12} /></span>}
            </button>
          ))}
        </div>
        {all.length > PICK_PER_PAGE && (
          <GuidePager page={safePickPage} pages={pickPages} total={all.length} perPage={PICK_PER_PAGE}
            setPage={setPickPage} color="#e64980" />)}
      </section>
      <section className="card ev-main-card r3-ev-main">
        <div className="ev-hero r3-ev-hero"
          style={{ ['--cat' as any]: TYPE_COLOR[(p.types || [])[0]] || '#e64980' }}>
          <span className="r3-calc-ring" aria-hidden />
          <PokeImg p={p} className="ev-hero-img" alt={pname(p)} />
          <div>
            <h3>{pname(p)} · רמה {p.level}</h3>
            <TypeBadges types={p.types} />
            <div className="r3-hero-chips dark-chips">
              <span className="r3-chip light"><Icon name="sparkle" size={14} /> מצב <bdi dir="ltr">{p.natureEn || p.natureHe}</bdi></span>
              <span className="r3-chip light"><Icon name="target" size={14} /> <bdi dir="ltr">IV {p.ivPercent}% ({p.ivGrade})</bdi></span>
              <span className="r3-chip light"><CurrencyIcon kind="silver" size={16} /> אימון <bdi dir="ltr">{boot.evTrain?.silverPerSession ?? 160}</bdi> כסף ל־<bdi dir="ltr">+{boot.evTrain?.gainPerSession ?? 4} EV</bdi></span>
              <span className="r3-chip light"><Icon name="bolt" size={14} /> EV <bdi dir="ltr">{p.evTotal || 0}/510</bdi></span>
            </div>
          </div>
          <span className="r3-pct big" dir="ltr">{Math.round((p.evTotal || 0) / 510 * 100)}%</span>
        </div>
        <EvBars p={p} />
        <div className="ev-train-grid">
          {Object.keys(STAT_HE).map(k => {
            const cur = p.evs?.[k] || 0;
            const full = cur >= 252 || (p.evTotal || 0) >= 510;
            const vit = owned(VITAMIN_OF[k]);
            return (
              <div key={k} className={`ev-train-cell r3-living ${full ? 'is-full' : ''}`} style={{ ['--ev' as any]: EV_COLORS[k], ['--cat' as any]: EV_COLORS[k] }}>
                {full && <span className="r3-ribbon done">מלא</span>}
                <b>{STAT_HE[k]}</b>
                <small className="muted" dir="ltr">{cur}/252 · +{Math.floor(cur / 4)}</small>
                <div className="progress r3-bar ev-cell-bar" aria-hidden>
                  <i style={{ width: Math.min(100, cur / 252 * 100) + '%',
                    background: `linear-gradient(90deg, ${EV_COLORS[k]}, #ffd97a)` }} /></div>
                <div className="row wrap">
                  <button className="btn small" disabled={full || !!busy} onClick={() => train(k, 1)}>אמן <bdi dir="ltr">+4</bdi></button>
                  <button className="btn small" disabled={full || !!busy} onClick={() => train(k, 5)}><bdi dir="ltr">+20</bdi></button>
                  <button className="btn small" disabled={full || !!busy} onClick={() => train(k, 10)}><bdi dir="ltr">+40</bdi></button>
                </div>
                <button className="btn small ghost" disabled={full || !!busy || vit < 1} onClick={() => vitamin(k)}
                  title={vit ? 'ויטמין מהתיק: +10 EV' : 'אין ויטמין כזה בתיק — קנה בחנות'}>
                  <img className="ev-vit-icon" src={itemSprite(VITAMIN_OF[k])} alt="" /> ויטמין <bdi dir="ltr">+10</bdi> (<bdi dir="ltr">{vit}</bdi>)</button>
                {cur > 0 && <button className="btn small ghost danger" disabled={!!busy} onClick={() => reset(k)}>אפס סטט · <bdi dir="ltr">5</bdi> זהב</button>}
              </div>
            );
          })}
        </div>
        <div className="row wrap ev-foot">
          <button className="btn ghost danger" disabled={!!busy || !(p.evTotal > 0)} onClick={() => reset()}>אפס את כל ה-EV · <bdi dir="ltr">15</bdi> זהב</button>
          <button className="btn" onClick={() => go('shop')}>קנה ויטמינים בחנות</button>
          <span className="muted">טיפ: ניצחונות בקרבות שדה מעניקים EV לפי הפוקימון שהובס — בדוק בפוקיפדיה מה כל מין נותן.</span>
        </div>
      </section></>}
    </div>
  );
}

// ---------------- Center ----------------
export function CenterView({ ctx }: any) {
  const { boot, say, refresh, go } = ctx;
  const [healing, setHealing] = useState(false);
  const [healedTeam, setHealedTeam] = useState<any[] | null>(null);
  const needHeal = boot.team.some((p: any) => p.hp < p.maxHp);
  const ppStored = boot.team.some((p: any) => Object.keys(p.movePp || {}).length > 0);
  const teamFull = boot.team.length > 0 && !needHeal && !ppStored;
  const heal = async () => {
    const beforeHp = boot.team.reduce((n: number, p: any) => n + Math.max(0, p.hp), 0);
    const beforeMax = boot.team.reduce((n: number, p: any) => n + Math.max(1, p.maxHp), 0);
    setHealing(true); setHealedTeam(null);
    await new Promise(r => setTimeout(r, 1600));
    try {
      const r = await api('/api/heal', { body: {} });
      if (r.alreadyFull) { setHealedTeam(r.team || boot.team);
        say('הצוות כבר מלא — HP ו־PP מלאים, לא היה מה לרפא', 'success',
          { key: 'heal', image: itemSprite('full-restore') });
        setHealing(false); return; }
      const data = await refresh();
      const team = r.team || data?.team || boot.team;
      setHealedTeam(team);
      const afterHp = team.reduce((n: number, p: any) => n + Math.max(0, p.hp), 0);
      const afterMax = team.reduce((n: number, p: any) => n + Math.max(1, p.maxHp), 0);
      // Exact numbers: "מלא" only when HP really is full after healing.
      say(afterHp >= afterMax
        ? (beforeHp >= beforeMax
          ? `הצוות כבר היה ב־HP מלא: ${fmt(afterHp)}/${fmt(afterMax)}`
          : `הצוות רופא ל־HP מלא: ${fmt(afterHp)}/${fmt(afterMax)} (+${fmt(afterHp - beforeHp)})`)
        : `הצוות רופא חלקית: HP ${fmt(afterHp)}/${fmt(afterMax)} (+${fmt(Math.max(0, afterHp - beforeHp))})`,
        'success', { key: 'heal', image: itemSprite('full-restore') });
    } catch (e: any) { say(e.message, 'error'); }
    setHealing(false);
  };
  const healed = !!healedTeam && healedTeam.every((p: any) => p.hp >= p.maxHp);
  const displayTeam = healedTeam || boot.team;
  const teamHp = displayTeam.reduce((n: number, p: any) => n + Math.max(0, p.hp), 0);
  const teamMaxHp = displayTeam.reduce((n: number, p: any) => n + Math.max(1, p.maxHp), 0);
  const fainted = displayTeam.filter((p: any) => p.hp <= 0).length;
  return (
    <div className="r3-page">
      <PageHero theme="center" color="#ff6eb4" kicker="פוקי־סנטר"
        title="ריפוי מלא לצוות — חינם, תמיד"
        sub="אחות ג׳וי ו-Chansey מחכות לך כאן אחרי כל קרב קשה">
        <HeroChip icon="heart" hot>HP של הצוות <b dir="ltr">{fmt(teamHp)}/{fmt(teamMaxHp)}</b></HeroChip>
        <HeroChip icon="team">בצוות {boot.team.length}/6</HeroChip>
        {fainted > 0
          ? <HeroChip icon="alert" hot>{fainted} מעולפים — לרפא עכשיו</HeroChip>
          : <HeroChip icon="check">{needHeal ? 'יש פצועים קלות' : 'כולם בריאים'}</HeroChip>}
      </PageHero>
      <section className="card center-scene" style={{ backgroundImage: `linear-gradient(180deg, rgba(255,255,255,.72), rgba(255,255,255,.9)), url("${ASSETS.bgCenter}")` }} onError={undefined}>
        <div className="center-roof">POKÉMON CENTER</div>
        <div className="nurse-row">
          <img className="nurse-sprite" src={trainerSprite('nurse')} alt="אחות ג׳וי" onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
          <div className="speech">
            {healing ? 'רגע אחד… מרפאים את הצוות שלך'
              : healed ? 'הצוות שלך בריא ומלא אנרגיה! בהצלחה בחוץ'
              : needHeal ? 'ברוכים הבאים! הפוקימונים שלך נראים עייפים מהקרבות. לרפא אותם?'
              : teamFull ? 'הצוות מלא — HP ו־PP מלאים, אין מה לרפא.'
              : 'ה־HP מלא, אבל ה־PP לא — אפשר לשחזר PP.'}
          </div>
          <img className="chansey-sprite" src={artwork(113)} alt="Chansey" />
        </div>
        <div className="heal-machine">
          {displayTeam.map((p: any) => (
            <div key={p.id} className={`heal-slot r3-heal-slot ${healing ? 'healing' : ''} ${p.hp <= 0 && !healed ? 'fainted' : ''}`}
              style={{ ['--cat' as any]: TYPE_COLOR[(p.types || [])[0]] || '#ff6eb4' }}>
              <Pokeball size={40} spinning={healing} />
              <PokeImg p={p} alt={pname(p)} />
              <small>{pname(p)} · Lv.{p.level}</small>
              <HpBar hp={p.hp} max={p.maxHp} />
              <span className={`r3-heal-state ${healed || p.hp >= p.maxHp ? 'ok' : p.hp <= 0 ? 'bad' : 'hurt'}`}>
                {healing ? 'מרפא…' : p.hp >= p.maxHp ? `בריא מלא ${p.hp}/${p.maxHp}` : p.hp <= 0 ? 'מעולף' : `פצוע ${p.hp}/${p.maxHp}`}</span>
            </div>
          ))}
          {Array.from({ length: Math.max(0, 6 - boot.team.length) }).map((_, i) => (
            <div key={'empty' + i} className="heal-slot r3-heal-slot empty">
              <Pokeball size={40} />
              <small>משבצת פנויה</small>
            </div>
          ))}
        </div>
        <div className="r3-center-hp">
          <span><Icon name="heart" size={15} /> HP כולל של הצוות</span>
          <div className="progress r3-bar" aria-hidden>
            <i style={{ width: Math.min(100, teamMaxHp ? teamHp / teamMaxHp * 100 : 100) + '%' }} /></div>
          <b dir="ltr">{Math.round(teamMaxHp ? teamHp / teamMaxHp * 100 : 100)}% · {fmt(teamHp)}/{fmt(teamMaxHp)}</b>
        </div>
        <button className="btn primary big-btn r3-heal-cta" disabled={healing || teamFull} onClick={heal}
          title={teamFull ? 'הצוות כבר מלא — HP ו־PP מלאים' : undefined}>
          <Icon name="heart" size={18} /> {healing ? 'מרפא…' : teamFull ? 'הצוות מלא ✓ אין מה לרפא'
            : !needHeal && ppStored ? 'שחזר PP לצוות (HP מלא)' : 'רפא את כל הצוות (חינם)'}
        </button>
        <div className="row wrap center r3-center-links">
          <button className="btn ghost" onClick={() => go('shop')}><Icon name="cart" size={15} /> לפוקי־מארט</button>
          <button className="btn ghost" onClick={() => go('team')}><Icon name="team" size={15} /> לצוות שלי</button>
          <button className="btn ghost" onClick={() => go('battle')}><Icon name="grass" size={15} /> חזרה לקרבות שדה</button>
        </div>
      </section>
    </div>
  );
}
