// New-player tutorial: Professor Oak walks a fresh trainer through the
// game in storyline order. Each step navigates to the real page it talks
// about; progress/skip/finish persist server-side (see /api/tutorial/*).
import { useEffect, useState } from 'react';
import { api, artwork, trainerSprite, Icon, Pokeball } from './lib';

type Step = { view?: string; title: string; text: string; tip?: string;
  art?: number; action?: 'free-summon' };

export const TUTORIAL_STEPS: Step[] = [
  { view: 'home', art: 133, title: 'ברוך הבא לעולם, מאמן!',
    text: 'אני פרופסור אוק, ואלווה אותך יד ביד בצעדים הראשונים. בחרת שותף — עכשיו נלמד איך העולם הזה עובד, בלי לחץ ובלי קפיצות.',
    tip: 'אפשר לדלג על המדריך בכל רגע, ולפתוח אותו שוב מההגדרות.' },
  { view: 'home', title: 'זה הבית שלך',
    text: 'כאן רואים את הדמות, הצוות והאזור שאתה נמצא בו. המשחק מחולק למחוזות ולאזורי ציד — כל אזור מארח פוקימונים אחרים, ומזג האוויר באזור מחזק מהלכים מסוג מסוים.',
    tip: 'מתחילים בקנטו. ככל שתתקדם ותאסוף תגים, ייפתחו אזורים ומחוזות חדשים.' },
  { view: 'home', art: 25, title: 'קרב שדה — הלב של המשחק',
    text: 'מהבית נכנסים לקרב שדה מול פוקימון פראי. בכל תור בוחרים מהלך: שים לב לסוג המהלך מול סוג היריב, ולמד ה־HP של שני הצדדים. ניצחון נותן ניסיון, כסף ולפעמים דרופים.',
    tip: 'מהלך מאותו סוג כמו הפוקימון שלך מקבל בונוס. נסה קרב אחד אחרי המדריך!' },
  { view: 'bag', title: 'לכידה ופוקדורים',
    text: 'רוצה את הפוקימון שמולך? החלש אותו קודם — ככל שה־HP שלו נמוך יותר, סיכוי הלכידה גבוה יותר. אז זרוק פוקדור מהתיק. כדורים חזקים יותר, כמו Great Ball ו־Ultra Ball, לוכדים טוב יותר.',
    tip: 'פוקימון ישן או משותק קל יותר ללכידה.' },
  { view: 'shop', title: 'כסף וזהב — מה ההבדל?',
    text: 'כסף (Silver) הוא מטבע היומיום: קונים בו פוקדורים, שיקויים וציוד, ומרוויחים אותו מקרבות. זהב (Gold) נדיר יותר ומשמש לדברים מיוחדים כמו קוסמטיקס, הרחבות ושירותים.',
    tip: 'את היתרות רואים תמיד למעלה במסך.' },
  { view: 'shop', title: 'החנות: פוקדורים ומתקפות',
    text: 'בחנות קונים פוקדורים, שיקויים ופריטים, וגם מתקפות TM שמלמדות את הפוקימון מהלך חדש. לפני קרב קשה, שווה להצטייד.',
    tip: 'TM נלמד פעם אחת — בחר פוקימון שמתאים לסוג המהלך.' },
  { view: 'team', title: 'הצוות וה־PC',
    text: 'בצוות יש עד 6 פוקימונים שיוצאים איתך לקרב. כל השאר מחכים ב־PC. כאן מסדרים את סדר הצוות, בודקים מהלכים ומחליפים בין הצוות ל־PC.',
    tip: 'הפוקימון הראשון בצוות הוא זה שפותח כל קרב שדה.' },
  { view: 'team', art: 150, title: 'IV — האיכות המולדת',
    text: 'לכל פוקימון יש IV: ערכים מולדים מ־0 עד 31 בכל סטטיסטיקה. אחוז ה־IV מסכם אותם, והציון נע מ־D עד S. IV גבוה = פוקימון חזק יותר באותה רמה.',
    tip: 'בזימון, ה־TIER של הפוקימון נקבע לפי ה־IV שלו.' },
  { view: 'evtraining', title: 'אימון EV — החיזוק שאתה בוחר',
    text: 'EV הם נקודות אימון שנצברות מקרבות ומאימון ייעודי כאן: עד 252 לסטטיסטיקה ו־510 בסך הכול, וכל 4 EV מוסיפים נקודה לסטטיסטיקה. כך בונים פוקימון מהיר, חזק או עמיד — לפי הטעם שלך.',
    tip: 'IV זה מה שנולדת איתו, EV זה מה שאתה משקיע.' },
  { view: 'home', title: 'מאמני שדה ודרופים',
    text: 'עכשיו כשאתה יודע להילחם: לפעמים במקום פוקימון פראי יופיע מאמן שדה עם צוות משלו — ניצחון נותן שלל גדול יותר, והפסד עולה כסף. מדרופים בקרבות נופלים פריטים וכרטיסי זימון.',
    tip: 'אפשר לכבות מאמני שדה בפרופיל אם מעדיפים שקט.' },
  { view: 'summoning', art: 151, title: 'זימון — והניסיון הראשון עליי',
    text: 'בבאנרי הזימון משתמשים בכרטיסי זימון כדי לקבל פוקימונים ופריטים, עם TIER לפי IV, רחמים (pity) אחרי הרבה ניסיונות וסיכויים גלויים בכפתור המידע. קח כרטיס חינם לבאנר ההתחלתיים ונסה זימון אחד אמיתי!',
    action: 'free-summon' },
  { view: 'wardrobe', title: 'ארון וקוסמטיקס',
    text: 'הדמות שלך היא אתה. בארון מלבישים בגדים ואביזרים, וחלק מהפריטים גם נותנים בונוסים קטנים למשחק. פריטים נפתחים בקריטריונים ונרכשים בכסף או בזהב.',
    tip: 'מה שתלבש יופיע בבית, בפרופיל ובכל מקום.' },
  { view: 'town', title: 'בונוס יומי וגלגל מזל',
    text: 'בעירייה מחכה פרס יומי שגדל עם רצף הימים, וגלגל מזל יומי עם פרסים. שווה להיכנס כל יום, אפילו לדקה.',
    tip: 'היום מתאפס בשעה קבועה — שעון המשחק למעלה מראה כמה נשאר.' },
  { view: 'store', title: 'פרימיום וחנות הרכישה',
    text: 'פרימיום פותח אזור ציד בלעדי, בונוס יומי ומסגרת זהב. בעמוד הרכישה אפשר לקנות חבילות פרימיום, זהב, כסף וכרטיסי זימון ב־PayPal — הכול מוענק מיד אחרי התשלום.',
    tip: 'לא חובה לשלם כדי ליהנות — המשחק מלא גם בחינם.' },
  { view: 'guilds', title: 'קהילה: צ׳אט, קבוצות ו־PvP',
    text: 'אתה לא לבד כאן: צ׳אט חי עם כל השחקנים, קבוצות (גילדות) עם חברים, קרבות PvP מול מאמנים אמיתיים, שוק ומסחר. תגיד שלום בצ׳אט!',
    tip: 'שחקנים מחוברים רואים למעלה במסך.' },
  { view: 'home', art: 6, title: 'אתה מוכן, מאמן!',
    text: 'זהו — אתה מכיר את הבית, קרבות, לכידה, חנות, IV ו־EV, זימון וקהילה. קח מתנת סיום קטנה: 5,000 כסף ו־5 פוקדורים. עכשיו צא לקרב השדה הראשון שלך!',
    tip: 'המדריך מחכה לך בהגדרות אם תרצה לחזור עליו.' },
];

export function TutorialOverlay({ ctx, onClose }: any) {
  const [step, setStep] = useState(() =>
    Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, ctx.boot.user.tutorialStep || 0)));
  const [busy, setBusy] = useState(false);
  const [summonClaimed, setSummonClaimed] = useState(!!ctx.boot.user.tutorialFreeSummon);
  const [msg, setMsg] = useState('');
  const s = TUTORIAL_STEPS[step];
  const last = step === TUTORIAL_STEPS.length - 1;

  useEffect(() => { if (s.view) ctx.go(s.view); }, [step]); // eslint-disable-line
  const saveStep = (n: number) =>
    api('/api/tutorial/step', { body: { step: n } }).catch(() => {});
  const move = (n: number) => { setMsg(''); setStep(n); saveStep(n); };
  const finish = async (skipped: boolean) => {
    setBusy(true);
    try {
      const r = await api('/api/tutorial/complete', { body: { skipped } });
      if (r.reward) ctx.say('קיבלת 5,000 כסף ו־5 פוקדורים. בהצלחה!');
      await ctx.refresh();
    } catch { /* closing locally is fine; server state retries next login */ }
    onClose();
  };
  const claimSummon = async () => {
    setBusy(true);
    try {
      await api('/api/tutorial/free-summon', { body: {} });
      setSummonClaimed(true);
      setMsg('הכרטיס שלך! לחץ על זימון ×1 בבאנר ההתחלתיים שמאחוריי, ואז המשך.');
      ctx.refresh();
    } catch (e: any) { setMsg(e.message || 'הזימון החינם כבר נוצל'); setSummonClaimed(true); }
    setBusy(false);
  };

  return (
    <div className="tut-wrap" role="dialog" aria-label="מדריך למשתמש חדש">
      <div className="tut-sparkles" aria-hidden><i /><i /><i /><i /><i /><i /></div>
      <div className="tut-card" key={step}>
        <button className="tut-skip" onClick={() => finish(true)} disabled={busy}>
          דלג על המדריך</button>
        <div className="tut-progress">
          <span>שלב {step + 1} מתוך {TUTORIAL_STEPS.length}</span>
          <span className="tut-bar"><i style={{ width: `${((step + 1) / TUTORIAL_STEPS.length) * 100}%` }} /></span>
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
              <p className="tut-msg">הכרטיס כבר אצלך — זמן בבאנר ההתחלתיים!</p>)}
          </div>
        </div>
        <div className="tut-nav">
          <button className="btn ghost" disabled={step === 0 || busy}
            onClick={() => move(step - 1)}>חזרה</button>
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
