// New-player tutorial: Professor Oak walks a fresh trainer through the
// game in storyline order. Every step spotlights the real element it
// talks about (dimmed screen, glowing pulsing ring, bouncing pointer),
// scrolls it into view, and on action steps the player clicks the
// highlighted element itself to move on ("הבא" always works as a
// fallback, skip on every step). If a target is missing the step
// gracefully falls back to a plain bottom bubble — never blocks.
// Progress/skip/finish/free-summon persist server-side (/api/tutorial/*).
import { useEffect, useRef, useState } from 'react';
import { api, artwork, trainerSprite, Icon, Pokeball } from './lib';

// A target is a list of fallback selectors; the first visible match wins.
// Selector extras: ":nth(N)" picks the Nth match, "|text" requires the
// element's text to contain the given substring.
type Target = string[];
type Step = { view?: string; title: string; text: string; tip?: string;
  art?: number; action?: 'free-summon'; targets?: Target[];
  click?: 'advance' | 'pass' | 'finish'; hint?: string };

export const TUTORIAL_STEPS: Step[] = [
  { view: 'home', art: 133, title: 'ברוך הבא לעולם, מאמן!',
    text: 'אני פרופסור אוק, ואלווה אותך יד ביד בצעדים הראשונים. זו הדמות שלך, ולצידה השותף שבחרת — עכשיו נלמד איך העולם הזה עובד, בלי לחץ ובלי קפיצות.',
    tip: 'אפשר לדלג על המדריך בכל רגע, ולפתוח אותו שוב מההגדרות.',
    targets: [['.stage-trainer'], ['.stage-buddy']],
    click: 'advance', hint: 'לחץ על הדמות שלך כדי להתחיל' },
  { view: 'regions', title: 'מחוזות ואזורי ציד',
    text: 'המשחק מחולק למחוזות, ובכל מחוז אזורי ציד שמארחים פוקימונים אחרים. מזג האוויר באזור מחזק מהלכים מסוג מסוים. המחוז המודגש הוא המקום שבו אתה נמצא עכשיו.',
    tip: 'מתחילים בקנטו. ככל שתתקדם ותאסוף תגים, ייפתחו אזורים ומחוזות חדשים.',
    targets: [['.region-card.current', '.region-card']],
    click: 'advance', hint: 'לחץ על המחוז שלך' },
  { view: 'home', art: 25, title: 'קרב שדה — הלב של המשחק',
    text: 'מהכפתור המודגש נכנסים לקרב שדה מול פוקימון פראי. בכל תור בוחרים מהלך: שים לב לסוג המהלך מול סוג היריב, ולמד ה־HP של שני הצדדים. ניצחון נותן ניסיון, כסף ולפעמים דרופים.',
    tip: 'מהלך מאותו סוג כמו הפוקימון שלך מקבל בונוס.',
    targets: [['.cta-arena']],
    click: 'advance', hint: 'לחץ על "היכנס לקרב שדה"' },
  { view: 'bag', title: 'לכידה ופוקדורים',
    text: 'רוצה את הפוקימון שמולך? החלש אותו קודם — ככל שה־HP שלו נמוך יותר, סיכוי הלכידה גבוה יותר. אז זרוק פוקדור מהתיק, כמו זה שמודגש כאן. כדורים חזקים יותר, כמו Great Ball ו־Ultra Ball, לוכדים טוב יותר.',
    tip: 'פוקימון ישן או משותק קל יותר ללכידה.',
    targets: [['.shop-card|פוקדור', '.shop-card|Ball', '.shop-card']],
    click: 'advance', hint: 'לחץ על הפוקדור בתיק' },
  { view: 'home', title: 'כסף וזהב — מה ההבדל?',
    text: 'אלה היתרות שלך, מודגשות עכשיו: כסף (Silver) הוא מטבע היומיום — קונים בו פוקדורים, שיקויים וציוד, ומרוויחים אותו מקרבות. זהב (Gold) נדיר יותר ומשמש לדברים מיוחדים כמו קוסמטיקס, הרחבות ושירותים.',
    tip: 'את היתרות רואים תמיד למעלה במסך.',
    targets: [['.pill.money.silver', '.stage-pills .pill.money:nth(0)'],
              ['.pill.money.gold', '.stage-pills .pill.money.gold']],
    click: 'advance', hint: 'לחץ על היתרות שלך' },
  { view: 'shop', title: 'החנות: פוקדורים ומתקפות',
    text: 'בחנות קונים פוקדורים, שיקויים ופריטים, וגם מתקפות TM שמלמדות את הפוקימון מהלך חדש. לפני קרב קשה, שווה להצטייד.',
    tip: 'TM נלמד פעם אחת — בחר פוקימון שמתאים לסוג המהלך.',
    targets: [['.shop-grid .shop-card'], ['.shop-tabs']],
    click: 'advance', hint: 'לחץ על פריט בחנות' },
  { view: 'team', title: 'הצוות וה־PC',
    text: 'למעלה הצוות שלך — עד 6 פוקימונים שיוצאים איתך לקרב. כל השאר מחכים ב־PC שמתחת. כאן מסדרים את סדר הצוות, בודקים מהלכים ומחליפים בין הצוות ל־PC.',
    tip: 'הפוקימון הראשון בצוות הוא זה שפותח כל קרב שדה.',
    targets: [['.team-section'], ['.pc-section']],
    click: 'advance', hint: 'לחץ על הצוות שלך' },
  { view: 'team', art: 150, title: 'IV — האיכות המולדת',
    text: 'שים לב לתג המודגש על הפוקימון שלך: לכל פוקימון יש IV — ערכים מולדים מ־0 עד 31 בכל סטטיסטיקה. אחוז ה־IV מסכם אותם, והציון נע מ־D עד S. IV גבוה = פוקימון חזק יותר באותה רמה.',
    tip: 'בזימון, ה־TIER של הפוקימון נקבע לפי ה־IV שלו.',
    targets: [['.team-grid .grade', '.team-summary']],
    click: 'advance', hint: 'לחץ על תג ה־IV' },
  { view: 'evtraining', title: 'אימון EV — החיזוק שאתה בוחר',
    text: 'EV הם נקודות אימון שנצברות מקרבות ומאימון ייעודי כאן, בפאנל המודגש: עד 252 לסטטיסטיקה ו־510 בסך הכול, וכל 4 EV מוסיפים נקודה לסטטיסטיקה. כך בונים פוקימון מהיר, חזק או עמיד — לפי הטעם שלך.',
    tip: 'IV זה מה שנולדת איתו, EV זה מה שאתה משקיע.',
    targets: [['.ev-train-grid', '.ev-main-card']],
    click: 'advance', hint: 'לחץ על פאנל האימון' },
  { view: 'home', title: 'מאמני שדה ודרופים',
    text: 'עכשיו כשאתה יודע להילחם: לפעמים במקום פוקימון פראי יופיע מאמן שדה עם צוות משלו — ניצחון נותן שלל גדול יותר, והפסד עולה כסף. מדרופים בקרבות נופלים פריטים וכרטיסי זימון. שורת הסטטוס המודגשת מראה מזג אוויר ושחקנים מחוברים.',
    tip: 'אפשר לכבות מאמני שדה בפרופיל אם מעדיפים שקט.',
    targets: [['.stage-status'], ['.cta-arena']],
    click: 'advance', hint: 'לחץ על שורת הסטטוס' },
  { view: 'summoning', art: 151, title: 'זימון — והניסיון הראשון עליי',
    text: 'בבאנרי הזימון משתמשים בכרטיסי זימון כדי לקבל פוקימונים ופריטים, עם TIER לפי IV, רחמים (pity) אחרי הרבה ניסיונות וסיכויים גלויים בכפתור המידע. קח כרטיס חינם לבאנר ההתחלתיים ונסה זימון אחד אמיתי!',
    action: 'free-summon',
    targets: [['.summon-cine-pull']],
    click: 'pass', hint: 'לחץ על כפתור הזימון המודגש' },
  { view: 'wardrobe', title: 'ארון וקוסמטיקס',
    text: 'הדמות שלך היא אתה — והיא עומדת כאן על הבמה המודגשת. בארון מלבישים בגדים ואביזרים, וחלק מהפריטים גם נותנים בונוסים קטנים למשחק. פריטים נפתחים בקריטריונים ונרכשים בכסף או בזהב.',
    tip: 'מה שתלבש יופיע בבית, בפרופיל ובכל מקום.',
    targets: [['.wardrobe-stage']],
    click: 'advance', hint: 'לחץ על הדמות בארון' },
  { view: 'town', title: 'בונוס יומי וגלגל מזל',
    text: 'בעירייה מחכה גלגל מזל יומי, ומתחתיו פרס יומי שגדל עם רצף הימים. שווה להיכנס כל יום, אפילו לדקה.',
    tip: 'היום מתאפס בשעה קבועה — שעון המשחק למעלה מראה כמה נשאר.',
    targets: [['.wheel-stage'], ['.daily-stage']],
    click: 'advance', hint: 'לחץ על גלגל המזל' },
  { view: 'store', title: 'פרימיום וחנות הרכישה',
    text: 'פרימיום פותח אזור ציד בלעדי, בונוס יומי ומסגרת זהב — ההטבות מודגשות כאן. בעמוד הרכישה אפשר לקנות חבילות פרימיום, זהב, כסף וכרטיסי זימון ב־PayPal, והכול מוענק מיד אחרי התשלום.',
    tip: 'לא חובה לשלם כדי ליהנות — המשחק מלא גם בחינם.',
    targets: [['.store-benefits', '.store-banner']],
    click: 'advance', hint: 'לחץ על הטבות הפרימיום' },
  { view: 'guilds', title: 'קהילה: צ׳אט, קבוצות ו־PvP',
    text: 'אתה לא לבד כאן: צ׳אט חי עם כל השחקנים מהכפתור המודגש, קבוצות (גילדות) עם חברים, קרבות PvP מול מאמנים אמיתיים, שוק ומסחר. תגיד שלום בצ׳אט!',
    tip: 'שחקנים מחוברים רואים למעלה במסך.',
    targets: [['.chat-fab']],
    click: 'advance', hint: 'לחץ על כפתור הצ׳אט' },
  { view: 'home', art: 6, title: 'אתה מוכן, מאמן!',
    text: 'זהו — אתה מכיר את הבית, מחוזות, קרבות, לכידה, כסף וזהב, חנות, IV ו־EV, זימון וקהילה. קח מתנת סיום קטנה: 5,000 כסף ו־5 פוקדורים. עכשיו לחץ על כפתור הקרב וצא לקרב השדה הראשון שלך!',
    tip: 'המדריך מחכה לך בהגדרות אם תרצה לחזור עליו.',
    targets: [['.cta-arena']],
    click: 'finish', hint: 'לחץ כדי לצאת לקרב הראשון!' },
];

type Rect = { x: number; y: number; w: number; h: number };

function findTarget(fallbacks: Target): HTMLElement | null {
  for (const raw of fallbacks) {
    const [selPart, text] = raw.split('|');
    let sel = selPart, nth = 0;
    const m = sel.match(/:nth\((\d+)\)$/);
    if (m) { nth = Number(m[1]); sel = sel.slice(0, -m[0].length); }
    let els: HTMLElement[] = [];
    try { els = [...document.querySelectorAll<HTMLElement>(sel)]; } catch { continue; }
    els = els.filter(el => {
      const r = el.getBoundingClientRect();
      return r.width > 4 && r.height > 4 && !el.closest('.tut-wrap')
        && (!text || (el.textContent || '').includes(text));
    });
    if (els[nth]) return els[nth];
    if (els[0] && nth === 0) return els[0];
  }
  return null;
}

const padRect = (el: HTMLElement, pad = 8): Rect => {
  const r = el.getBoundingClientRect();
  return { x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
};

export function TutorialOverlay({ ctx, onClose }: any) {
  const [step, setStep] = useState(() =>
    Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, ctx.boot.user.tutorialStep || 0)));
  const [busy, setBusy] = useState(false);
  const [summonClaimed, setSummonClaimed] = useState(!!ctx.boot.user.tutorialFreeSummon);
  const [msg, setMsg] = useState('');
  const [rects, setRects] = useState<Rect[]>([]);
  const [peek, setPeek] = useState(false); // overlay hidden while a real summon plays
  const [cardH, setCardH] = useState(240);
  const cardRef = useRef<HTMLDivElement>(null);
  const elsRef = useRef<HTMLElement[]>([]);
  const s = TUTORIAL_STEPS[step];
  const last = step === TUTORIAL_STEPS.length - 1;
  const clickArmed = !!s.click && (s.action !== 'free-summon' || summonClaimed);

  const saveStep = (n: number) =>
    api('/api/tutorial/step', { body: { step: n } }).catch(() => {});
  const move = (n: number) => {
    setMsg(''); setPeek(false); setRects([]); elsRef.current = [];
    setStep(n); saveStep(n);
  };
  const finish = async (skipped: boolean, thenBattle = false) => {
    setBusy(true);
    try {
      const r = await api('/api/tutorial/complete', { body: { skipped } });
      if (r.reward) ctx.say('קיבלת 5,000 כסף ו־5 פוקדורים. בהצלחה!');
      await ctx.refresh();
    } catch { /* closing locally is fine; server state retries next login */ }
    onClose();
    if (thenBattle) ctx.go('battle');
  };
  const claimSummon = async () => {
    setBusy(true);
    try {
      await api('/api/tutorial/free-summon', { body: {} });
      setSummonClaimed(true);
      setMsg('הכרטיס שלך! עכשיו לחץ על כפתור הזימון המודגש.');
      // Select the banner that actually holds tickets (the starters
      // banner for a fresh player) so the highlighted pull is enabled.
      setTimeout(() => {
        const thumbs = [...document.querySelectorAll<HTMLElement>('.summon-cine-thumb')];
        const withTickets = thumbs.find(t =>
          /×\s*[1-9]/.test(t.textContent || '') && !t.classList.contains('active'));
        withTickets?.click();
      }, 350);
      ctx.refresh();
    } catch (e: any) { setMsg(e.message || 'הזימון החינם כבר נוצל'); setSummonClaimed(true); }
    setBusy(false);
  };

  // Navigate, then hunt for the step's real elements (page chunks load
  // async), scroll the primary one into the clear zone, and keep the
  // spotlight glued to it through scroll/resize/layout shifts.
  useEffect(() => {
    if (s.view) ctx.go(s.view);
    let dead = false, tries = 0, scrolled = false;
    const measure = () => {
      if (dead) return;
      const els = (s.targets || []).map(findTarget).filter(Boolean) as HTMLElement[];
      elsRef.current = els;
      setRects(els.map(el => padRect(el)));
      return els;
    };
    const hunt = () => {
      if (dead) return;
      const els = measure() || [];
      if (els.length && !scrolled) {
        scrolled = true;
        const r = els[0].getBoundingClientRect();
        const vh = window.innerHeight;
        // Instant scroll (smooth scrolling leaves the spotlight hole
        // trailing behind the ring) — and only when the target is not
        // already in the clear zone (e.g. fixed topbar currency pills).
        if (r.top < 0 || r.bottom > vh * 0.6) {
          window.scrollTo(0, window.scrollY + r.top - vh * 0.15);
          measure();
        }
      }
      if (++tries < 40) timer = setTimeout(hunt, els.length ? 600 : 150);
    };
    let timer = setTimeout(hunt, 60);
    const onMove = () => requestAnimationFrame(measure);
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => { dead = true; clearTimeout(timer);
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true); };
  }, [step]); // eslint-disable-line

  // Clicking the highlighted element itself advances (or, for the real
  // summon pull, lets the click through and hides the overlay while the
  // reveal plays). Capture phase so page handlers don't also fire.
  useEffect(() => {
    if (!clickArmed || peek) return;
    const onClick = (e: MouseEvent) => {
      const hit = elsRef.current.some(el => el.contains(e.target as Node));
      if (!hit) return;
      if (s.click === 'pass') { setPeek(true); return; }
      e.preventDefault(); e.stopPropagation();
      if (s.click === 'finish') finish(false, true);
      else if (!last) move(step + 1);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [step, clickArmed, peek, last]); // eslint-disable-line

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish(true);
      else if ((e.key === 'ArrowLeft' || e.key === 'Enter') && !last && !peek)
        move(step + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, last, peek]); // eslint-disable-line

  useEffect(() => {
    if (cardRef.current) setCardH(cardRef.current.offsetHeight);
  }, [step, msg, rects.length]);

  if (peek) return (
    <button className="tut-peek-chip" onClick={() => move(step + 1)}>
      <Pokeball size={18} /> המשך במדריך ←</button>);

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const primary = rects[0];
  // Bubble placement: below the target when there is room, above when
  // not, bottom sheet on narrow screens / when no target was found.
  const union = rects.length ? {
    x: Math.min(...rects.map(r => r.x)), y: Math.min(...rects.map(r => r.y)),
    w: Math.max(...rects.map(r => r.x + r.w)) - Math.min(...rects.map(r => r.x)),
    h: Math.max(...rects.map(r => r.y + r.h)) - Math.min(...rects.map(r => r.y)),
  } : null;
  let cardStyle: any = undefined;
  if (union && vw > 640 && union.h < vh * 0.6) {
    const w = Math.min(680, vw - 24);
    const x = Math.max(12, Math.min(vw - w - 12,
      union.x + union.w / 2 - w / 2));
    const gap = clickArmed && s.hint ? 56 : 18; // room for the hint chip
    const below = union.y + union.h + gap;
    const top = below + cardH < vh - 10 ? below
      : Math.max(10, union.y - cardH - gap);
    cardStyle = { left: x, top, width: w };
  }
  const holes = rects.map(r => {
    const rad = Math.min(18, r.h / 2, r.w / 2);
    return `M ${r.x + rad} ${r.y} H ${r.x + r.w - rad} Q ${r.x + r.w} ${r.y} ${r.x + r.w} ${r.y + rad} V ${r.y + r.h - rad} Q ${r.x + r.w} ${r.y + r.h} ${r.x + r.w - rad} ${r.y + r.h} H ${r.x + rad} Q ${r.x} ${r.y + r.h} ${r.x} ${r.y + r.h - rad} V ${r.y + rad} Q ${r.x} ${r.y} ${r.x + rad} ${r.y} Z`;
  }).join(' ');

  return (
    <div className="tut-wrap" role="dialog" aria-label="מדריך למשתמש חדש">
      <svg className="tut-dim" key={`dim-${step}`} aria-hidden
        viewBox={`0 0 ${vw} ${vh}`} preserveAspectRatio="none">
        <path fillRule="evenodd"
          d={`M0 0 H${vw} V${vh} H0 Z ${holes}`} />
      </svg>
      {rects.map((r, i) => (
        <span key={i} className={`tut-ring ${i === 0 ? 'primary' : ''}`}
          aria-hidden style={{ left: r.x, top: r.y, width: r.w, height: r.h }} />))}
      {primary && clickArmed && (
        <span className="tut-pointer" aria-hidden style={{
          left: primary.x + primary.w / 2,
          top: Math.max(6, primary.y - 44) }}>▼</span>)}
      {primary && clickArmed && s.hint && (
        <span className="tut-hint-chip" style={{
          left: Math.max(8, Math.min(vw - 8, primary.x + primary.w / 2)),
          top: (union ? union.y + union.h : primary.y + primary.h) + 12 }}>{s.hint}</span>)}
      <div className="tut-sparkles" aria-hidden><i /><i /><i /><i /><i /><i /></div>
      <div className={`tut-card ${cardStyle ? 'floating' : ''}`}
        key={`card-${step}`} ref={cardRef} style={cardStyle}>
        <button className="tut-skip" onClick={() => finish(true)} disabled={busy}>
          דלג על המדריך</button>
        <div className="tut-progress">
          <span>שלב {step + 1} מתוך {TUTORIAL_STEPS.length}</span>
          <span className="tut-bar"><i style={{ width: `${((step + 1) / TUTORIAL_STEPS.length) * 100}%` }} /></span>
          <span className="tut-dots" aria-hidden>
            {TUTORIAL_STEPS.map((_, i) =>
              <i key={i} className={i === step ? 'on' : i < step ? 'done' : ''} />)}
          </span>
        </div>
        <div className="tut-body">
          <div className="tut-guide">
            <img src={trainerSprite('oak')} alt="פרופסור אוק"
              onError={(e: any) => { e.currentTarget.src = artwork(151); }} />
            <span className="tut-guide-name">פרופסור אוק</span>
            {s.art && <img className="tut-art" src={artwork(s.art)} alt="" />}
          </div>
          <div className="tut-bubble">
            <h3>{s.title}</h3>
            <p>{s.text}</p>
            {s.tip && <p className="tut-tip"><Icon name="sparkle" size={14} /> {s.tip}</p>}
            {msg && <p className="tut-msg">{msg}</p>}
            {s.action === 'free-summon' && !summonClaimed && (
              <button className="btn primary tut-action" disabled={busy} onClick={claimSummon}>
                <Pokeball size={17} /> קבל כרטיס זימון חינם</button>)}
            {s.action === 'free-summon' && summonClaimed && !msg && (
              <p className="tut-msg">הכרטיס כבר אצלך — לחץ על כפתור הזימון המודגש!</p>)}
          </div>
        </div>
        <div className="tut-nav">
          <button className="btn ghost" disabled={step === 0 || busy}
            onClick={() => move(step - 1)}>חזרה</button>
          {clickArmed && s.hint && <span className="tut-nav-hint">{s.hint}</span>}
          {last
            ? <button className="btn primary" disabled={busy} onClick={() => finish(false)}>
                להתחיל לשחק!</button>
            : <button className="btn primary" disabled={busy}
                onClick={() => move(step + 1)}>הבא</button>}
        </div>
      </div>
    </div>
  );
}
