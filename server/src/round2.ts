// Round-2 expansion: onboarding, bug reports, guide articles, news
// categories, user settings, achievements/titles, notification kinds,
// legal pages. Pure definitions + sanitizers; index.ts wires DB + routes.

// ---------- notification kinds ----------
export const NOTIF_KINDS = [
  { id: 'system', he: 'מערכת', icon: '🛡️' },
  { id: 'events', he: 'אירועים וחברים', icon: '🎉' },
  { id: 'trade', he: 'מסחר ושוק', icon: '🔁' },
  { id: 'pvp', he: 'PvP', icon: '⚔️' },
  { id: 'forum', he: 'פורום והודעות', icon: '💬' },
  { id: 'mentions', he: 'תיוגים', icon: '📣' },
  { id: 'achievements', he: 'הישגים', icon: '🏆' },
  { id: 'drops', he: 'דרופים מקרבות שדה', icon: '💎' },
  { id: 'admin', he: 'התראות הנהלה', icon: '🚨' },
] as const;
export const NOTIF_KIND_IDS = NOTIF_KINDS.map(k => k.id) as unknown as string[];
export const sanitizeNotifKind = (k: any) => NOTIF_KIND_IDS.includes(k) ? k : 'system';

// ---------- news categories ----------
export const NEWS_CATEGORIES = [
  { id: 'news', he: 'חדשות', icon: '📰' },
  { id: 'changelog', he: 'יומן שינויים', icon: '🛠️' },
  { id: 'daily', he: 'יומיות', icon: '📅' },
] as const;
export const sanitizeNewsCategory = (c: any) =>
  NEWS_CATEGORIES.some(x => x.id === c) ? c : 'news';

// ---------- bug reports ----------
export const BUG_CATEGORIES = [
  { id: 'battle', he: 'קרב' }, { id: 'catch', he: 'תפיסה' },
  { id: 'shop', he: 'חנות / כסף' }, { id: 'ui', he: 'ממשק / עיצוב' },
  { id: 'account', he: 'חשבון / התחברות' }, { id: 'community', he: 'צ׳אט / פורום / מסחר' },
  { id: 'other', he: 'אחר' },
] as const;
export const BUG_STATUSES = [
  { id: 'open', he: 'פתוח' }, { id: 'in_progress', he: 'בטיפול' },
  { id: 'resolved', he: 'טופל' }, { id: 'wontfix', he: 'לא יתוקן' },
  { id: 'duplicate', he: 'כפול' },
] as const;

// ---------- admin round-2 config (inside game config) ----------
export interface Round2Config {
  usernameChangeGold: number; // price of changing the login username
  snowEnabled: boolean;       // seasonal snow effect, site-wide
  musicEnabled: boolean;      // background music allowed site-wide
}
export const DEFAULT_ROUND2: Round2Config = {
  usernameChangeGold: 50, snowEnabled: true, musicEnabled: true,
};
export function sanitizeRound2(input: any): Round2Config {
  const n = Number(input?.usernameChangeGold);
  return {
    usernameChangeGold: Number.isFinite(n)
      ? Math.max(0, Math.min(100000, Math.round(n))) : DEFAULT_ROUND2.usernameChangeGold,
    snowEnabled: input?.snowEnabled !== false,
    musicEnabled: input?.musicEnabled !== false,
  };
}

// ---------- per-user settings (users.settings JSON) ----------
export interface UserSettings {
  notifPrefs: Record<string, boolean>; // kind -> enabled (default true)
  music: boolean; snow: boolean; effects: boolean;
  confirmIrreversible: boolean; // warn before release/delete
  messageFrom: 'all' | 'friends' | 'none'; // round-4: who may DM me
  // Personal encounter-alert opt-outs. Legendary/mythical has its own
  // toggle (default ON), independent of field-battle popups.
  alertLegendary: boolean; alertVeryRare: boolean; alertRare: boolean; alertShiny: boolean;
  fieldTrainers: boolean; // random field trainer bots may ambush (default on)
  fieldBattlePopups: boolean; // opt-in popups from field battles (default OFF)
  battleFxSpeed: 'off' | 'fast' | 'cinematic'; // battle effect pace (default cinematic; explicit choice preserved)
}
export const DEFAULT_SETTINGS: UserSettings = {
  notifPrefs: {}, music: true, snow: true, effects: true, confirmIrreversible: true,
  messageFrom: 'all', alertLegendary: true, alertVeryRare: true, alertRare: true, alertShiny: true, fieldTrainers: true,
  fieldBattlePopups: false, battleFxSpeed: 'cinematic',
};
export function sanitizeSettings(input: any): UserSettings {
  const prefs: Record<string, boolean> = {};
  if (input?.notifPrefs && typeof input.notifPrefs === 'object')
    for (const k of NOTIF_KIND_IDS)
      if (input.notifPrefs[k] !== undefined) prefs[k] = input.notifPrefs[k] !== false;
  const bool = (v: any, fb: boolean) => v === undefined ? fb : v !== false;
  return {
    notifPrefs: prefs,
    music: bool(input?.music, true), snow: bool(input?.snow, true),
    effects: bool(input?.effects, true),
    confirmIrreversible: bool(input?.confirmIrreversible, true),
    messageFrom: input?.messageFrom === 'friends' || input?.messageFrom === 'none'
      ? input.messageFrom : 'all',
    alertLegendary: bool(input?.alertLegendary, true),
    alertVeryRare: bool(input?.alertVeryRare, true),
    alertRare: bool(input?.alertRare, true),
    alertShiny: bool(input?.alertShiny, true),
    fieldTrainers: bool(input?.fieldTrainers, true),
    // Opt-in only: anything but explicit true stays off (new users too).
    fieldBattlePopups: input?.fieldBattlePopups === true,
    battleFxSpeed: input?.battleFxSpeed === 'off' || input?.battleFxSpeed === 'fast' ? input.battleFxSpeed : 'cinematic',
  };
}
export const notifEnabled = (settings: UserSettings, kind: string) =>
  settings.notifPrefs[sanitizeNotifKind(kind)] !== false;

// ---------- onboarding: "צעדים ראשונים" ----------
// progress is derived from real user metrics (see userMetrics in index.ts);
// each step pays a one-time reward on claim.
export interface OnboardingStep {
  id: string; he: string; desc: string; view: string; icon: string;
  metric: string; silver: number; gold: number;
}
export const ONBOARDING: OnboardingStep[] = [
  { id: 'starter', he: 'בחר פוקימון התחלתי', desc: 'השותף הראשון שלך למסע', view: 'team', icon: '🔴', metric: 'teamSize', silver: 200, gold: 0 },
  { id: 'battle', he: 'צא לקרב ראשון', desc: 'קרב שדה מול פוקימון פראי', view: 'battle', icon: '🌿', metric: 'battles', silver: 300, gold: 0 },
  { id: 'catch', he: 'תפוס פוקימון', desc: 'החלש אותו וזרוק כדור', view: 'battle', icon: '🎯', metric: 'catches', silver: 300, gold: 0 },
  { id: 'buy', he: 'קנה פריט בחנות', desc: 'כדורים ושיקויים בפוקי־מארט', view: 'shop', icon: '🛒', metric: 'purchasesOrTrades', silver: 200, gold: 0 },
  { id: 'heal', he: 'רפא את הצוות', desc: 'ביקור בפוקי־סנטר מרפא הכול בחינם', view: 'center', icon: '💗', metric: 'heals', silver: 200, gold: 0 },
  { id: 'gym', he: 'התמודד מול מכון', desc: 'נצח מנהיג מכון וזכה בתג', view: 'gyms', icon: '🏅', metric: 'badges', silver: 500, gold: 2 },
  { id: 'social', he: 'כתוב בצ׳אט או בפורום', desc: 'הקהילה היא הלב של העולם', view: 'forum', icon: '💬', metric: 'social', silver: 200, gold: 0 },
  { id: 'farm', he: 'שתול בחווה', desc: 'פירות יער וביצים בוקעות', view: 'farm', icon: '🌱', metric: 'farmPlants', silver: 200, gold: 0 },
  { id: 'fly', he: 'טוס למחוז אחר', desc: '9 מחוזות מחכים במסוף הטיסות', view: 'regions', icon: '✈️', metric: 'flights', silver: 300, gold: 1 },
  { id: 'daily', he: 'אסוף פרס יומי', desc: 'בעירייה, בכל יום מחדש', view: 'town', icon: '🎁', metric: 'dailyClaims', silver: 200, gold: 0 },
];

// ---------- achievements & titles ----------
// metric = key in userMetrics; goal = target; title = equippable title
// unlocked by claiming. Reward is paid once, on claim.
export interface Achievement {
  id: string; he: string; desc: string; category: string; icon: string;
  metric: string; goal: number; silver: number; gold: number; title: string;
}
const A = (id: string, he: string, category: string, icon: string, metric: string,
  goal: number, silver: number, gold: number, title: string, desc = ''): Achievement =>
  ({ id, he, desc: desc || he, category, icon, metric, goal, silver, gold, title });
export const ACHIEVEMENTS: Achievement[] = [
  // קרבות
  A('battle-1', 'קרב ראשון', 'קרבות', '🌿', 'battles', 1, 200, 0, 'מאמן מתחיל'),
  A('battle-50', '50 קרבות', 'קרבות', '⚔️', 'battles', 50, 1000, 2, 'לוחם שדה'),
  A('battle-250', '250 קרבות', 'קרבות', '🗡️', 'battles', 250, 3000, 5, 'וותיק הקרבות'),
  A('wins-10', '10 ניצחונות', 'קרבות', '🏆', 'wins', 10, 500, 1, 'מנצח'),
  A('wins-100', '100 ניצחונות', 'קרבות', '👑', 'wins', 100, 2500, 5, 'אלוף הזירה'),
  A('pvp-1', 'ניצחון PvP ראשון', 'קרבות', '🆚', 'pvpWins', 1, 500, 2, 'מתמודד'),
  A('pvp-25', '25 ניצחונות PvP', 'קרבות', '🔥', 'pvpWins', 25, 2500, 8, 'אימת השחקנים'),
  // תפיסות
  A('catch-1', 'תפיסה ראשונה', 'תפיסות', '🔴', 'catches', 1, 200, 0, 'צייד מתחיל'),
  A('catch-25', '25 תפיסות', 'תפיסות', '🎯', 'catches', 25, 1000, 2, 'צייד מיומן'),
  A('catch-100', '100 תפיסות', 'תפיסות', '🧲', 'catches', 100, 3000, 6, 'אומן התפיסה'),
  A('shiny-1', 'שייני ראשון', 'תפיסות', '✨', 'shiny', 1, 1000, 10, 'בר־מזל נוצץ'),
  A('shiny-5', '5 שייני', 'תפיסות', '🌟', 'shiny', 5, 5000, 25, 'צייד הנוצצים'),
  A('dex-25', '25 מינים בפוקידקס', 'פוקידקס', '📖', 'dex', 25, 800, 2, 'אספן'),
  A('dex-100', '100 מינים בפוקידקס', 'פוקידקס', '📚', 'dex', 100, 2500, 6, 'חוקר מינים'),
  A('dex-300', '300 מינים בפוקידקס', 'פוקידקס', '🔬', 'dex', 300, 6000, 15, 'פרופסור פוקימון'),
  A('dex-1025', 'הפוקידקס המלא', 'פוקידקס', '🌍', 'dex', 1025, 50000, 200, 'תפס את כולם'),
  A('team-30', '30 פוקימונים באוסף', 'פוקידקס', '🎒', 'totalPokemon', 30, 1000, 2, 'בעל אוסף'),
  // מכונים ומחוזות
  A('badge-1', 'תג ראשון', 'מכונים ומחוזות', '🏅', 'badges', 1, 500, 1, 'בעל תג'),
  A('badge-8', '8 תגים — מחוז שלם', 'מכונים ומחוזות', '🎖️', 'badges', 8, 2000, 5, 'כובש מחוז'),
  A('badge-24', '24 תגים', 'מכונים ומחוזות', '🥇', 'badges', 24, 5000, 12, 'סייר המכונים'),
  A('badge-72', 'כל 72 התגים', 'מכונים ומחוזות', '👑', 'badges', 72, 25000, 100, 'אגדת המכונים'),
  A('fly-1', 'טיסה ראשונה', 'מכונים ומחוזות', '✈️', 'flights', 1, 300, 0, 'נוסע'),
  A('fly-20', '20 טיסות', 'מכונים ומחוזות', '🛫', 'flights', 20, 2000, 5, 'נווד העולם'),
  // עושר ורמה
  A('rich-silver', '50,000 כסף', 'עושר', '🪙', 'silver', 50000, 0, 5, 'עשיר', 'החזק 50,000 כסף בארנק'),
  A('rich-gold', '200 זהב', 'עושר', '⭐', 'gold', 200, 2000, 0, 'מיליונר הזהב', 'החזק 200 זהב בארנק'),
  A('level-10', 'דרגת מאמן 10', 'עושר', '📈', 'level', 10, 1000, 3, 'מאמן מנוסה'),
  A('level-30', 'דרגת מאמן 30', 'עושר', '🚀', 'level', 30, 4000, 10, 'מאמן בכיר'),
  // חברתי ושוק
  A('chat-10', '10 הודעות צ׳אט', 'חברתי', '💬', 'chat', 10, 300, 0, 'דברן'),
  A('forum-5', '5 פוסטים בפורום', 'חברתי', '🗣️', 'forum', 5, 500, 1, 'קול הקהילה'),
  A('followers-5', '5 עוקבים', 'חברתי', '👀', 'followers', 5, 500, 2, 'כוכב עולה'),
  A('trade-1', 'עסקה ראשונה', 'שוק ומסחר', '🔁', 'trades', 1, 300, 0, 'סוחר מתחיל'),
  A('trade-25', '25 עסקאות', 'שוק ומסחר', '💱', 'trades', 25, 2000, 5, 'סוחר ממולח'),
  A('market-10', '10 מכירות בשוק', 'שוק ומסחר', '🏪', 'marketSales', 10, 2000, 5, 'בעל דוכן'),
  A('gift-5', '5 מתנות לחברים', 'חברתי', '🎁', 'giftsSent', 5, 500, 2, 'לב רחב'),
  // חווה וטיפוח
  A('farm-10', '10 שתילות בחווה', 'חווה וטיפוח', '🌱', 'farmPlants', 10, 500, 1, 'חקלאי'),
  A('harvest-25', '25 קצירים', 'חווה וטיפוח', '🍇', 'harvests', 25, 1000, 3, 'אומן החווה'),
  A('pets-50', '50 ליטופים לצוות', 'חווה וטיפוח', '💗', 'pets', 50, 500, 2, 'חבר אמת'),
  A('evo-5', '5 התפתחויות', 'חווה וטיפוח', '🦋', 'evolutions', 5, 1000, 3, 'מטפח'),
  A('heal-25', '25 ריפויים במרכז', 'חווה וטיפוח', '🏥', 'heals', 25, 500, 1, 'דואג לצוות'),
  A('streak-7', 'רצף יומי של 7', 'חווה וטיפוח', '📅', 'dailyStreak', 7, 700, 3, 'מתמיד'),
];
export const achievementById = (id: string) => ACHIEVEMENTS.find(a => a.id === id) || null;
export const titleOfAchievement = (id: string) => achievementById(id)?.title || '';

// ---------- guide articles (Hebrew help) ----------
export interface GuideArticle { id: string; he: string; icon: string; body: string[] }
export const GUIDE_ARTICLES: GuideArticle[] = [
  { id: 'start', he: 'התחלה: הצעדים הראשונים', icon: '🔴', body: [
    'ברוך הבא לעולם! אחרי ההרשמה בוחרים פוקימון התחלתי מאחד מ־9 הדורות ומקבלים חבילת מתחיל: 10 פוקדורים, 5 שיקויים ו־3 פירות.',
    'בבית מחכה רשימת "צעדים ראשונים" — 10 משימות היכרות עם פרס חד־פעמי לכל שלב: קרב, תפיסה, קנייה, ריפוי, מכון, צ׳אט, חווה וטיסה.',
    'דרגת המאמן עולה מקרבות וממשימות; דרגה גבוהה פותחת רמות גבוהות יותר בקרבות השדה ואזור פרימיום ל־VIP.'] },
  { id: 'battle', he: 'קרבות: איך מנצחים', icon: '⚔️', body: [
    'בקרב בוחרים מהלך בכל תור. מהירות (SPD) קובעת מי תוקף ראשון, וטיפוס המהלך מול טיפוס היריב יכול להכפיל נזק או לאפס אותו — בדקו את טבלת הטיפוסים במדריך.',
    'מהלך מאותו טיפוס כמו הפוקימון מקבל בונוס STAB של 50%. מהלכי סטטוס מורידים סטטיסטיקות או מטילים מצבים כמו שיתוק ושריפה.',
    'אפשר להחליף פוקימון באמצע קרב, להשתמש בפריט, לנסות לתפוס (בקרב פראי) או לברוח. PP מתרוקן עם השימוש ומתמלא בפוקי־סנטר.'] },
  { id: 'catch', he: 'תפיסה: כדורים וסיכויים', icon: '🎯', body: [
    'ככל שהפוקימון הפראי חלש יותר (HP נמוך) ומושפע מסטטוס (שינה והקפאה הכי חזקים), סיכוי התפיסה עולה.',
    'כדורים מיוחדים מכפילים את הסיכוי בתנאים מסוימים: Dusk Ball בלילה ובמערות, Quick Ball בתור הראשון, Net Ball מול מים וחרקים, Repeat Ball מול מין שכבר תפסתם, ועוד.',
    'לכל מין יש שיעור תפיסה בסיסי — אגדיים כמעט בלתי אפשריים בלי הכנה. Master Ball תופס תמיד.'] },
  { id: 'rarity', he: 'נדירות ושייני', icon: '✨', body: [
    'המפגשים בשדה מתחלקים לדרגות: נפוץ, נדיר, נדיר מאוד, כמעט אגדי ואגדי/מיתולוגי. האחוזים נקבעים על ידי ההנהלה ומוצגים בקרבות השדה.',
    'בונוס המזל היומי מכפיל את סיכויי הדרגות הנדירות בתחילת היום ויורד ככל שצוברים מפגשים.',
    'שייני הוא גרסת צבע נדירה של אותו מין — סיכוי קטן בכל מפגש, שווי גבוה בשוק וגאווה גדולה באוסף.'] },
  { id: 'status', he: 'סטטוסים ומצבים בקרב', icon: '🌀', body: [
    'מצבים עיקריים: שריפה (נזק כל תור + התקפה פיזית חצי), שיתוק (מהירות נחתכת ולפעמים לא זזים), הרעלה, שינה, הקפאה ובלבול.',
    'יש גם מצבים נדירים יותר: קללה, זרעי יניקה, לכידה, פחד ועוד — כל אחד עם אפקט וחוקי יציאה משלו.',
    'טיפוסים חסינים לחלק מהמצבים (למשל אש לא נשרפת, חשמל לא משותק). פריטי ריפוי ופוקי־סנטר מנקים הכול.'] },
  { id: 'regions', he: 'מחוזות, טיסה ושעון המשחק', icon: '✈️', body: [
    'העולם מחולק ל־9 מחוזות — מ־Kanto ועד Paldea — ובכל מחוז מופיעים פוקימוני הדור שלו. טיסה בין מחוזות עולה כסף במסוף הטיסות.',
    'שעון המשחק: יום שלם = שעתיים אמיתיות. בלילה Dusk Ball חזק פי 3 ופוקימוני רוח ואופל נפוצים יותר; ביום עשב ומעופף.',
    'מזג האוויר היומי מחזק טיפוס אחד ב־20% בכל האזורים.'] },
  { id: 'gyms', he: 'מכונים, תגים וליגות', icon: '🏅', body: [
    'בכל מחוז 8 מכונים עם מנהיג וטיפוס מוביל — סך הכול 72 תגים. ניצחון במכון נותן תג, כסף ויוקרה.',
    'אחרי מכוני המחוז מחכה הליגה האזורית: רביעיית עלית ואלוף. הכינו צוות מאוזן ורפאו בין קרבות.',
    'התגים מוצגים בפרופיל ופותחים הישגים ותארים.'] },
  { id: 'iv-ev', he: 'IV, EV ומצב (Nature)', icon: '🧬', body: [
    'IV הם "גנים" של 0–31 בכל סטטיסטיקה; אחוז IV גבוה = פוקימון חזק יותר באותה רמה. דרגה S היא מעל 90%.',
    'EV נצברים מקרבות ומאימון ייעודי: עד 252 לסטטיסטיקה ו־510 בסך הכול; כל 4 EV מוסיפים נקודה לסטטיסטיקה.',
    'המצב (Nature) מחזק סטטיסטיקה אחת ב־10% ומחליש אחרת ב־10% — 25 מצבים, כולם במדריך. בחרו מצב שמתאים לתפקיד הפוקימון.'] },
  { id: 'money', he: 'כסף, חנות, בוסטים ופרמיום', icon: '🪙', body: [
    'כסף (Silver) מרוויחים מקרבות, משימות, מכירות ופרסים יומיים. זהב (Gold) נדיר יותר וקונה שירותים מיוחדים.',
    'בפוקי־מארט קונים כדורים, שיקויים, אבני התפתחות ו־TM. בלשונית השדרוגים מרחיבים PC/תיק/שוק ומפעילים בוסטים ל־24 שעות (XP, כסף, מזל, חברות).',
    'פרמיום בזהב פותח אזור פרימיום, בונוס יומי ומסגרת זהב. המרת כסף↔זהב זמינה בשער קבוע.'] },
  { id: 'farm', he: 'חווה, פירות וביצים', icon: '🌱', body: [
    'בחווה שותלים זרעים או פירות בערוגות (אפשר לשדרג: עוד ערוגות, גדילה מהירה, תפוקה כפולה); השקיה מקצרת את זמן הגדילה, והקציר מחזיר כמה פירות — או נמכר ישירות בכסף.',
    'עוזר חווה שכור משקה וקוצר אוטומטית ומוסיף בונוס תפוקה. עצי אפריקורן מניבים חומר גלם לכדורים המיוחדים בסדנה (Fast/Lure/Level/Love/Friend/Moon/Heavy), והייצור בסדנה לוקח זמן ועובר בתור.',
    'ביצה במדגרה בוקעת אחרי כ־10 דקות לפוקימון חדש ברמה 1 עם אושר גבוה. לכל פוקימון יש מין (♂/♀/חסר־מין) — הוא משפיע על Attract ועל Love Ball, והתפתחות חברות דורשת חברות 220+ (ביום/בלילה לפי שעון המשחק, ול־Sylveon גם מהלך פיה).'] },
  { id: 'community', he: 'קהילה: צ׳אט, פורום, מסחר, קבוצות ו־PvP', icon: '💬', body: [
    'הצ׳אט הוא הלב החברתי של האתר: תיוג ב־@שם־מאמן שולח התראה, לשונית החברים מראה עוקבים ועוקב־אחרי עם אייקון מכשיר, והפרופסור מפרסם טיפים תקופתיים. הפורום מחולק לקטגוריות (כללי/עזרה/מסחר/קבוצות/באגים/אירועים) עם מוני צפיות וסימון לא־נקרא.',
    'בשוק לכל שחקן יש בסטה אישית (שם/תיאור/באנר) עם מודעות פוקימונים ופריטים בכסף או בזהב, חיפוש ומיון לפי מחיר/נדירות/רמה/IV ועמלת שוק קטנה. במסחר מחליפים הצעה מרובת רכיבים — פוקימון + כסף + זהב + פריטים — באישור שני הצדדים. שליחת כסף בין שחקנים כוללת מס קטן ומינימום שליחה.',
    'PvP חי הוא קרב סינכרוני מול שחקן מחובר בהזמנה, עם חוקים לבחירה: רמה מנורמלת 50/100 או חופשית, 3v3 או 6v6, בלי אגדיים ובלי פריטים. שני השחקנים בוחרים פעולה בכל תור והשרת פותר. נשאר גם PvP אסינכרוני מול צוות שמור.',
    'קבוצות (גילדות): ייסוד בזהב, שם/תג/באנר, הצטרפות חופשית/בבקשה/בהזמנה, תפקידי מנהיג/קצין/חבר, לוח הודעות ותרומות לקופה משותפת. בהגדרות אפשר לקבוע מי יכול לכתוב הודעות פרטיות (כולם/חברים/אף אחד) ולחסום משתמשים.'] },
  { id: 'achievements', he: 'הישגים ותארים', icon: '🏆', body: [
    'למעלה מ־35 הישגים עם התקדמות אמיתית: קרבות, תפיסות, שייני, תגים, עושר, פוקידקס, חברתי, חווה ושוק.',
    'כשמשלימים הישג אוספים פרס כסף/זהב חד־פעמי ופותחים תואר שאפשר להציג בפרופיל ובצ׳אט.',
    'ההתקדמות נגזרת מהנתונים האמיתיים של החשבון — אין צורך "להפעיל" כלום.'] },
  { id: 'rules-admin', he: 'חוקים, אדמין ודיווח באגים', icon: '🛡️', body: [
    'החוקים המלאים בעמוד החוקים: כבוד הדדי, בלי ספאם, בלי רמאות או ניצול באגים, ובלי שיתוף סיסמאות.',
    'נתקלתם בבאג? כפתור הדיווח זמין מכל מקום באתר — בחרו קטגוריה, תארו מה קרה, וההנהלה תקבל אותו לתור הטיפול ותעדכן אתכם בהתראה.',
    'ההנהלה יכולה לאפס או להעניק הישגים, לטפל בדיווחים, לקבוע מחירים ואחוזים ולפרסם חדשות.'] },
];

// ---------- legal / info pages ----------
export interface LegalPage { id: string; he: string; icon: string; body: string[] }
export const LEGAL_PAGES: LegalPage[] = [
  { id: 'rules', he: 'חוקי המשחק', icon: '📜', body: [
    '1. כבוד הדדי: אין להעליב, להטריד או לאיים על שחקנים אחרים בצ׳אט, בפורום או בהודעות פרטיות.',
    '2. אין ספאם, פרסום או קישורים חשודים. הודעות חוזרות יימחקו והחשבון עלול להיות מושתק.',
    '3. אין רמאות: ניצול באגים, בוטים, חשבונות כפולים ליתרון או מסחר בכסף אמיתי אסורים. באג שמצאתם — דווחו בכפתור הדיווח.',
    '4. אין התחזות לאדמין או לשחקן אחר, ואין לשתף סיסמאות — ההנהלה לעולם לא תבקש את הסיסמה שלכם.',
    '5. תוכן לא הולם (שפה, תמונות, שמות) יוסר; הפרות חוזרות יובילו להשתקה או חסימה.',
    '6. החלטות ההנהלה בנושאי מודרציה הן סופיות, אך אפשר לערער בנימוס דרך דיווח באג או הודעה לאדמין.'] },
  { id: 'terms', he: 'תנאי שימוש', icon: '⚖️', body: [
    'המשחק הוא פרויקט מעריצים לא־מסחרי, חינמי, ומסופק "כפי שהוא" ללא אחריות לזמינות או לשמירת נתונים.',
    'החשבון אישי ואינו ניתן להעברה. אתם אחראים לשמירת הסיסמה ולכל פעולה שמתבצעת בחשבון.',
    'מטבעות ופריטים במשחק הם וירטואליים בלבד, ללא ערך כספי, ולא ניתן לפדות אותם.',
    'ההנהלה רשאית לשנות איזון, מחירים ותוכן, ולהשהות או לסגור חשבון שמפר את החוקים.',
    'Pokémon, שמות הפוקימונים והארטוורק הם סימני מסחר של Nintendo / Game Freak / Creatures Inc. אין קשר רשמי אליהם.'] },
  { id: 'privacy', he: 'פרטיות', icon: '🔒', body: [
    'אנחנו שומרים רק מה שצריך למשחק: שם משתמש, סיסמה מוצפנת (hash), שם מאמן, התקדמות, צוות, הודעות והגדרות.',
    'לא אוספים כתובת מייל, לא מוכרים נתונים ולא משתפים אותם עם צד שלישי. עוגיית החיבור משמשת רק כדי לזהות אתכם מחוברים.',
    'בהגדרות אפשר להסתיר צוות, סטטיסטיקות וסטטוס מחובר משחקנים אחרים, ולחסום משתמשים.',
    'מחיקת חשבון מההגדרות מוחקת את החשבון והנתונים המשויכים אליו לצמיתות ואינה ניתנת לביטול.'] },
  { id: 'accessibility', he: 'נגישות', icon: '♿', body: [
    'האתר בעברית עם כיוון RTL מלא, ניגודיות גבוהה על רקע נייבי/זהב וטקסט קריא בגדלים נוחים.',
    'אפשר לכבות מוזיקת רקע, אפקט שלג ואפקטים חזותיים בהגדרות המשתמש בכל רגע.',
    'הניווט זמין בסרגל צד, בסרגל עליון ובמזח תחתון; כפתורים נושאים תוויות טקסט ולא רק אייקונים.',
    'נתקלתם בבעיית נגישות? דווחו דרך כפתור דיווח הבאגים ונשתדל לתקן.'] },
  { id: 'about', he: 'אודות', icon: 'ℹ️', body: [
    'PokeNerds הוא משחק מעריצים בעברית בדפדפן: 9 מחוזות, 72 מכונים, כל 1,025 המינים, קרבות, תפיסה, שוק, מסחר, חווה, צ׳אט ופורום — עם חשבונות אמיתיים.',
    'נתוני מינים ומהלכים מגיעים מ־PokeAPI. מוזיקת הרקע נוצרת בקוד (סינתזת WebAudio מקורית) ואינה כוללת קבצים מוגנים.',
    'המשחק נבנה ומתוחזק באהבה על ידי ההנהלה והקהילה. רעיונות ובאגים — דרך כפתור הדיווח או הפורום.'] },
];
