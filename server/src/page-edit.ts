// In-page admin editing (owner request): a small edit button on every
// page, ADMIN ONLY (not manager/moderator — enforced server-side with
// the 'critical' capability), opening the prices / availability /
// content knobs that belong to the page the admin is standing on.
//
// This module is the pure registry + sanitizer (no DB), unit-tested
// directly. Field paths point into a root object assembled in index.ts:
//   config.*    the game config blob (expansion/round2/3/4, rewards…)
//   turnTimer.* battle turn timer (own game_settings row)
//   flee.*      flee cost, lossPenalty.* battle loss penalty
// Only fields registered for the view are ever applied — a crafted
// request cannot reach other settings through this endpoint.
export interface PageField {
  path: string;
  label: string;
  group: string;
  type: 'number' | 'bool';
  min?: number; max?: number; step?: number;
  suffix?: string;
  hint?: string;
}
const n = (path: string, label: string, group: string, suffix = '',
  min = 0, max = 1000000, step = 1, hint?: string): PageField =>
  ({ path, label, group, type: 'number', suffix, min, max, step, hint });
const b = (path: string, label: string, group: string, hint?: string): PageField =>
  ({ path, label, group, type: 'bool', hint });

// Turn timer + loss penalty apply to every battle page; fleeing only
// exists in field battles, so its cost lives on the battle page only.
const TIMER_RULES: PageField[] = [
  n('turnTimer.seconds', 'טיימר תור', 'חוקי קרב', 'שניות', 5, 600, 1,
    'זמן ההחלטה בכל תור. ברירת המחדל: 20 שניות.'),
  b('turnTimer.enabled', 'טיימר תור פעיל', 'חוקי קרב'),
  n('turnTimer.timeoutsToForfeit', 'תפוגות רצופות להפסד', 'חוקי קרב', '', 0, 10, 1,
    '0 מבטל הפסד מחוסר פעולה.'),
  n('lossPenalty.silver', 'קנס הפסד קרב', 'חוקי קרב', 'כסף', 0, 1000000),
];
const BATTLE_RULES: PageField[] = [
  ...TIMER_RULES,
  n('flee.costPct', 'עלות בריחה מקרב שדה', 'חוקי קרב', '% מהכסף', 0, 50, 0.5),
];
const EXPANSION_PRICES: PageField[] = [
  n('config.expansion.pcExpansionPrice', 'הרחבת PC — מחיר', 'שדרוגים והרחבות', 'כסף'),
  n('config.expansion.pcExpansionSlots', 'הרחבת PC — מקומות', 'שדרוגים והרחבות'),
  n('config.expansion.pcBaseSlots', 'PC — מקומות בסיס', 'שדרוגים והרחבות'),
  n('config.expansion.bagExpansionPrice', 'הרחבת תיק — מחיר', 'שדרוגים והרחבות', 'כסף'),
  n('config.expansion.bagExpansionSlots', 'הרחבת תיק — מקומות', 'שדרוגים והרחבות'),
  n('config.expansion.bagBaseSlots', 'תיק — מקומות בסיס', 'שדרוגים והרחבות'),
  n('config.expansion.marketExpansionPrice', 'הרחבת בסטה — מחיר', 'שדרוגים והרחבות', 'כסף'),
  n('config.expansion.marketExpansionSlots', 'הרחבת בסטה — מקומות', 'שדרוגים והרחבות'),
  n('config.expansion.marketBaseSlots', 'בסטה — מקומות בסיס', 'שדרוגים והרחבות'),
];
const BOOST_PRICES: PageField[] = [
  n('config.expansion.boostXpPrice', 'בוסט XP — מחיר', 'בוסטים (24 שעות)', 'כסף'),
  n('config.expansion.boostMoneyPrice', 'בוסט כסף — מחיר', 'בוסטים (24 שעות)', 'כסף'),
  n('config.expansion.boostLuckPrice', 'בוסט מזל — מחיר', 'בוסטים (24 שעות)', 'כסף'),
  n('config.expansion.boostFriendshipPrice', 'בוסט חברות — מחיר', 'בוסטים (24 שעות)', 'כסף'),
  n('config.expansion.boostMultiplier', 'מכפיל בוסט', 'בוסטים (24 שעות)', '×', 1, 10, 0.25),
];
const PREMIUM_PRICES: PageField[] = [
  n('config.expansion.premium7Gold', 'פרמיום 7 ימים', 'פרמיום', 'זהב', 0, 100000),
  n('config.expansion.premium30Gold', 'פרמיום 30 יום', 'פרמיום', 'זהב', 0, 100000),
  n('config.expansion.premiumDailySilver', 'בונוס פרמיום יומי — כסף', 'פרמיום', 'כסף'),
  n('config.expansion.premiumDailyGold', 'בונוס פרמיום יומי — זהב', 'פרמיום', 'זהב', 0, 100000),
];
const EXCHANGE: PageField[] = [
  n('config.expansion.exchangeSilverPerGold', 'שער המרה: כסף לזהב אחד', 'המרות', 'כסף', 1, 1000000),
];
// Full field-battle drops (same knobs as the admin "דרופים" tab),
// editable from the battle page itself. Custom item drops ride along
// as a list (pageHasDrops), not as scalar fields.
const pctQty = (pctPath: string, qtyPath: string, label: string,
  group: string, hint?: string): PageField[] => [
  n(pctPath, `${label} — סיכוי`, group, '%', 0, 100, 0.5, hint),
  n(qtyPath, `${label} — כמות`, group, 'יחידות', 1, 99),
];
const DROP_FIELDS: PageField[] = [
  n('config.drops.wildSilverPerLevel', 'כסף לכל רמת יריב', 'דרופים — כסף ומטבעות', 'כסף', 0, 10000, 0.5,
    'כסף נופל בניצחון לפי סיכוי הנפילה: רמת היריב × הערך הזה. בקרב פראי הכסף מובטח ב־100%.'),
  n('config.drops.wildSilverChancePct', 'כסף — סיכוי נפילה', 'דרופים — כסף ומטבעות', '%', 0, 100, 0.5,
    '100% = תמיד נופל כסף (כמו היום). פחות מזה = לפעמים לא נופל כסף בכלל.'),
  n('config.drops.wildSilverVariancePct', 'פיזור כסף', 'דרופים — כסף ומטבעות', '±%', 0, 100, 5),
  n('config.drops.goldChancePct', 'זהב — סיכוי', 'דרופים — כסף ומטבעות', '%', 0, 100, 0.5, '0% = כבוי.'),
  n('config.drops.goldMin', 'זהב — מינימום', 'דרופים — כסף ומטבעות', 'זהב', 0, 100000),
  n('config.drops.goldMax', 'זהב — מקסימום', 'דרופים — כסף ומטבעות', 'זהב', 0, 100000),
  n('config.drops.candiesChancePct', 'ממתקים — סיכוי', 'דרופים — כסף ומטבעות', '%', 0, 100, 0.5, '0% = כבוי.'),
  n('config.drops.candiesMin', 'ממתקים — מינימום', 'דרופים — כסף ומטבעות', 'ממתקים', 0, 100000),
  n('config.drops.candiesMax', 'ממתקים — מקסימום', 'דרופים — כסף ומטבעות', 'ממתקים', 0, 100000),
  ...pctQty('config.drops.megaStoneDropPct', 'config.drops.megaStoneQty',
    'אבן מגה כללית', 'דרופים — חפצים נדירים',
    'השחקן ממיר אותה בתיק לאבן המגה של הפוקימון שירצה.'),
  ...pctQty('config.drops.primalDropPct', 'config.drops.primalQty',
    'אבן פרימל', 'דרופים — חפצים נדירים'),
  ...pctQty('config.drops.plateDropPct', 'config.drops.plateQty',
    'לוח Arceus', 'דרופים — חפצים נדירים'),
  ...pctQty('config.drops.formItemDropPct', 'config.drops.formItemQty',
    'חפץ צורה', 'דרופים — חפצים נדירים'),
  ...pctQty('config.drops.evoItemDropPct', 'config.drops.evoItemQty',
    'חפץ התפתחות', 'דרופים — חפצים נדירים'),
  ...pctQty('config.drops.regularItemChancePct', 'config.drops.regularItemQty',
    'פריט רגיל', 'דרופים — פריטים ואפריקורן',
    'כדורים, שיקויים, פירות ו־Rare Candy — אקראי מהמאגר.'),
  ...pctQty('config.drops.apricornChancePct', 'config.drops.apricornQty',
    'אפריקורן', 'דרופים — פריטים ואפריקורן'),
  n('config.drops.pvpSilver', 'פרס ניצחון PvP אסינכרוני', 'דרופים — פרסים קבועים', 'כסף', 0, 1000000),
];
const FIELD_TRAINER_FIELDS: PageField[] = [
  b('config.fieldTrainers.enabled', 'מאמני שדה פעילים', 'מאמני שדה',
    'בוטים שקופצים מדי פעם בקרבות שדה. שחקן יכול לכבות לעצמו בפרופיל/הגדרות.'),
  n('config.fieldTrainers.encounterChancePct', 'סיכוי מאמן בכל קרב שדה', 'מאמני שדה', '%', 0, 100, 0.5),
  n('config.fieldTrainers.jokerChancePct', 'סיכוי ג׳וקר מתוך מפגשי מאמן', 'מאמני שדה', '%', 0, 100, 0.5,
    'הג׳וקר: צוות מלא באגדיים, ניצחון = כרטיס זימון אגדיים.'),
  n('config.fieldTrainers.lossSilverPct', 'הפסד למאמן — אחוז כסף שנלקח', 'מאמני שדה', '%', 0, 100, 1,
    'ברירת מחדל 10% מהכסף שברשות השחקן.'),
];
const DAILY: PageField[] = [
  n('config.dailyBase', 'פרס יומי — בסיס (יום 1)', 'פרס יומי', 'כסף'),
  n('config.dailyStep', 'פרס יומי — תוספת לכל יום רצף', 'פרס יומי', 'כסף'),
];

export const PAGE_LABELS: Record<string, string> = {
  home: 'עמוד ראשי', profile: 'הפרופיל שלי', wardrobe: 'ארון הבגדים', news: 'חדשות', wiki: 'מדריך ופוקיפדיה',
  achievements: 'הישגים ותארים', town: 'עירייה', winter: 'אירוע החורף',
  battle: 'קרבות שדה', regions: 'מסוף טיסות', gyms: 'מכונים וליגה',
  trainers: 'זירת מאמנים', team: 'צוות ו-PC', bag: 'תיק', shop: 'פוקי־מארט',
  premium: 'חנות הפרמיום', center: 'פוקי־סנטר', pokedex: 'פוקידקס',
  collections: 'ספר אוספים', movemaster: 'מאסטר המהלכים', powercalc: 'מחשבון עוצמה',
  evtraining: 'אימון EV', workshop: 'הסדנה', farm: 'החווה',
  leaderboard: 'לוחות מובילים', pvp: 'PvP', trade: 'מסחר', market: 'שוק ובסטות',
  guilds: 'קבוצות', messages: 'הודעות', forum: 'פורום', settings: 'הגדרות',
  admin: 'פאנל אדמין', notifications: 'התראות', credits: 'קרדיטים', summoning: 'זימון',
  store: 'עמוד רכישה',
  'public-profile': 'פרופיל שחקן',
};

// Which config knobs belong to which page — ONLY that page's knobs
// (owner request). Pages absent here have no page-edit button at all;
// their content is edited in place or from the admin panel settings
// tab (הגדרות משחק), which carries every global knob.
export const PAGE_FIELDS: Record<string, PageField[]> = {
  battle: [
    ...BATTLE_RULES,
    n('config.fieldLevels.multiplier', 'רמת שדה מקסימלית × דרגת מאמן', 'טווח רמות', '×', 0.5, 10, 0.5),
    n('config.fieldLevels.rangeWidth', 'רוחב טווח רמות', 'טווח רמות', 'רמות', 1, 20),
    n('config.fieldLevels.startLevel', 'רמת התחלה', 'טווח רמות', '', 1, 50),
    n('config.fieldLevels.maxLevel', 'רמה מקסימלית', 'טווח רמות', '', 10, 100),
    ...DROP_FIELDS, ...FIELD_TRAINER_FIELDS,
  ],
  gyms: [
    n('config.gymReward', 'פרס ניצחון מכון', 'פרסים', 'כסף'),
    n('config.leagueReward', 'פרס ניצחון ליגה/אלוף', 'פרסים', 'כסף'),
    ...TIMER_RULES,
  ],
  trainers: [
    n('config.trainerReward', 'פרס ניצחון מאמן', 'פרסים', 'כסף'),
    ...TIMER_RULES,
  ],
  pvp: [
    b('config.round4.pvpEnabled', 'PvP חי פעיל', 'PvP'),
    n('config.round4.pvpWinSilver', 'פרס ניצחון PvP — כסף', 'PvP', 'כסף'),
    n('config.round4.pvpWinGold', 'פרס ניצחון PvP — זהב', 'PvP', 'זהב', 0, 100000),
    n('config.round4.pvpLoseSilver', 'פרס ניחומים בהפסד', 'PvP', 'כסף'),
    n('config.round4.pvpInviteTimeoutSec', 'תוקף הזמנת PvP', 'PvP', 'שניות', 10, 3600),
    b('config.round4.pvpAllowLegendary', 'אגדיים מותרים ב-PvP', 'PvP'),
    b('config.round4.pvpAllowItems', 'פריטים מותרים ב-PvP', 'PvP'),
    n('config.round4.pvpTurnTimeoutSec', 'טיימר תור PvP', 'PvP', 'שניות', 10, 600),
    ...TIMER_RULES,
  ],
  shop: [...EXPANSION_PRICES, ...BOOST_PRICES, ...EXCHANGE],
  bag: [
    n('config.expansion.bagExpansionPrice', 'הרחבת תיק — מחיר', 'תיק', 'כסף'),
    n('config.expansion.bagExpansionSlots', 'הרחבת תיק — מקומות', 'תיק'),
    n('config.expansion.bagBaseSlots', 'תיק — מקומות בסיס', 'תיק'),
  ],
  team: [
    n('config.expansion.pcExpansionPrice', 'הרחבת PC — מחיר', 'PC', 'כסף'),
    n('config.expansion.pcExpansionSlots', 'הרחבת PC — מקומות', 'PC'),
    n('config.expansion.pcBaseSlots', 'PC — מקומות בסיס', 'PC'),
  ],
  premium: [...PREMIUM_PRICES, ...BOOST_PRICES, ...EXCHANGE],
  town: [...DAILY],
  home: [...DAILY],
  regions: [
    n('config.expansion.flightPrice', 'מחיר טיסה בין מחוזות', 'טיסות', 'כסף'),
    b('config.expansion.clockEnabled', 'שעון יום/לילה פעיל', 'שעון משחק'),
    b('config.expansion.nightEffectsEnabled', 'אפקטי לילה (Dusk Ball וכו׳)', 'שעון משחק'),
  ],
  movemaster: [
    n('config.round3.masterTeachPrice', 'לימוד מהלך', 'מאסטר המהלכים', 'כסף'),
    n('config.round3.masterForgetPrice', 'השכחת מהלך', 'מאסטר המהלכים', 'כסף'),
    n('config.round3.masterRelearnPrice', 'היזכרות במהלכים', 'מאסטר המהלכים', 'כסף'),
    n('config.round3.masterReorderPrice', 'סידור מהלכים', 'מאסטר המהלכים', 'כסף'),
  ],
  evtraining: [
    n('config.evTrain.silverPerSession', 'מחיר אימון EV', 'אימון EV', 'כסף'),
    n('config.evTrain.gainPerSession', 'EV לאימון', 'אימון EV', 'EV', 1, 252),
    n('config.evTrain.resetGold', 'איפוס EV מלא', 'אימון EV', 'זהב', 0, 100000),
    n('config.evTrain.resetStatGold', 'איפוס EV לסטט אחד', 'אימון EV', 'זהב', 0, 100000),
  ],
  workshop: [
    b('config.round3.workshopEnabled', 'הסדנה פתוחה', 'סדנה'),
    n('config.round3.workshopQueueMax', 'תור ייצור מקסימלי', 'סדנה', 'פריטים', 1, 20),
    n('config.round3.workshopUpgradeSilver', 'שדרוג סדנה', 'סדנה', 'כסף'),
    n('config.round3.workshopTimeMult', 'מכפיל זמן הכנה', 'סדנה', '×', 0, 10, 0.1),
  ],
  farm: [
    n('config.round3.farmBasePlots', 'ערוגות בסיס', 'חווה', '', 1, 24),
    n('config.round3.farmMaxPlots', 'ערוגות מקסימום', 'חווה', '', 1, 24),
    n('config.round3.farmPlotPrice', 'מחיר ערוגה', 'חווה', 'כסף'),
    n('config.round3.farmFastGrowthPrice', 'גידול מהיר — מחיר', 'חווה', 'כסף'),
    n('config.round3.farmFastGrowthMult', 'גידול מהיר — מכפיל זמן', 'חווה', '×', 0.1, 1, 0.05),
    n('config.round3.farmDoubleYieldPrice', 'יבול כפול — מחיר', 'חווה', 'כסף'),
    n('config.round3.farmHelperSilver', 'עוזר חווה — כסף', 'חווה', 'כסף'),
    n('config.round3.farmHelperGold', 'עוזר חווה — זהב', 'חווה', 'זהב', 0, 100000),
    n('config.round3.farmHelperDays', 'עוזר חווה — ימים', 'חווה', 'ימים', 0.01, 365, 0.5),
    n('config.round3.farmHelperYieldBonusPct', 'עוזר חווה — בונוס יבול', 'חווה', '%', 0, 500, 5),
    n('config.round3.cropSellMult', 'מכפיל מכירת יבול', 'חווה', '×', 0, 5, 0.05),
    n('config.round3.apricornGrowMinutes', 'גידול Apricorn', 'חווה', 'דקות', 0.1, 10080),
    n('config.round3.apricornYield', 'יבול Apricorn', 'חווה', '', 1, 99),
  ],
  market: [
    n('config.round4.marketFeePct', 'עמלת שוק', 'שוק', '%', 0, 50, 0.5),
    b('config.round4.marketGoldEnabled', 'מכירה בזהב מותרת', 'שוק'),
    n('config.expansion.marketExpansionPrice', 'הרחבת בסטה — מחיר', 'בסטה', 'כסף'),
    n('config.expansion.marketExpansionSlots', 'הרחבת בסטה — מקומות', 'בסטה'),
    n('config.expansion.marketBaseSlots', 'בסטה — מקומות בסיס', 'בסטה'),
  ],
  trade: [
    n('config.round4.transferTaxPct', 'מס שליחת כסף', 'העברות', '%', 0, 50, 0.5),
    n('config.round4.transferMinSilver', 'מינימום שליחה — כסף', 'העברות', 'כסף'),
    n('config.round4.transferMaxSilver', 'מקסימום שליחה — כסף', 'העברות', 'כסף'),
    n('config.round4.transferMinGold', 'מינימום שליחה — זהב', 'העברות', 'זהב', 0, 100000),
    n('config.round4.transferMaxGold', 'מקסימום שליחה — זהב', 'העברות', 'זהב', 0, 100000),
  ],
  guilds: [
    b('config.round4.guildsEnabled', 'קבוצות פעילות', 'קבוצות'),
    n('config.round4.guildCreateGold', 'פתיחת קבוצה', 'קבוצות', 'זהב', 0, 100000),
    n('config.round4.guildMaxMembers', 'חברים מקסימום בקבוצה', 'קבוצות', '', 1, 1000),
  ],
  forum: [
    b('config.round4.professorTipsEnabled', 'טיפי פרופסור בצ׳אט', 'קהילה'),
    n('config.round4.professorTipMinutes', 'מרווח טיפי פרופסור', 'קהילה', 'דקות', 1, 1440),
  ],
  profile: [
    n('config.profile.genderChangeGold', 'שינוי מגדר', 'פרופיל', 'זהב', 0, 100000),
  ],
  settings: [
    n('config.profile.genderChangeGold', 'שינוי מגדר', 'חשבון', 'זהב', 0, 100000),
    n('config.round2.usernameChangeGold', 'שינוי שם משתמש', 'חשבון', 'זהב', 0, 100000),
    b('config.round2.snowEnabled', 'שלג באתר', 'מראה'),
    b('config.round2.musicEnabled', 'מוזיקת רקע', 'מראה'),
  ],
  winter: [
    b('config.round2.snowEnabled', 'שלג באתר', 'אירוע החורף'),
  ],
  wardrobe: [
    n('config.profile.genderChangeGold', 'שינוי מגדר', 'ארון הבגדים', 'זהב', 0, 100000,
      1, 'הפריטים, הבונוסים וגופי המאמן נערכים בחלק הארון שלמעלה.'),
  ],
};

export const pageLabel = (view: string) =>
  PAGE_LABELS[view] || (view.startsWith('legal-') ? 'חוקים ומידע' : 'עמוד');
export const pageFields = (view: string): PageField[] =>
  PAGE_FIELDS[view] || [];
// Pages that show the edit button: any with fields, plus wardrobe and
// summoning (their editors are dedicated sections, not scalar fields).
export const pageEditable = (view: string) =>
  view === 'wardrobe' || view === 'summoning' || view === 'store'
  || pageFields(view).length > 0;
// Shop-like pages also edit the item catalog itself (price / gold /
// availability / name / description) from the page.
export const pageHasItems = (view: string) =>
  ['shop', 'premium', 'bag'].includes(view);
export const pageHasWheel = (view: string) => view === 'town';
// The battle page also edits the custom item-drop list (add/remove
// item + chance + qty); the server validates ids against the catalog.
export const pageHasDrops = (view: string) => view === 'battle';

const getPath = (root: any, path: string) =>
  path.split('.').reduce((o, k) => (o == null ? o : o[k]), root);
const setPath = (root: any, path: string, value: any) => {
  const parts = path.split('.');
  let o = root;
  for (const k of parts.slice(0, -1)) { if (!o[k] || typeof o[k] !== 'object') o[k] = {}; o = o[k]; }
  o[parts[parts.length - 1]] = value;
};

export interface PageFieldValue extends PageField { value: number | boolean }
export function pageFieldValues(view: string, root: any): PageFieldValue[] {
  return pageFields(view).map(f => {
    const v = getPath(root, f.path);
    return { ...f, value: f.type === 'bool' ? v !== false : Number(v) || 0 };
  });
}

export interface PageChange { path: string; label: string; from: any; to: any }
// Apply only this page's registered fields, clamped; returns the real
// changes (for the admin log). Unknown paths are ignored, junk numbers
// keep the current value.
export function applyPageFields(view: string, root: any, input: any): PageChange[] {
  const changes: PageChange[] = [];
  if (!input || typeof input !== 'object') return changes;
  for (const f of pageFields(view)) {
    if (!(f.path in input)) continue;
    const from = getPath(root, f.path);
    let to: any;
    if (f.type === 'bool') {
      to = input[f.path] !== false && input[f.path] !== 0;
      if ((from !== false) === to) continue;
    } else {
      const num = Number(input[f.path]);
      if (!Number.isFinite(num)) continue;
      const step = f.step || 1;
      to = Math.max(f.min ?? 0, Math.min(f.max ?? 1000000,
        Math.round(num / step) * step));
      to = Math.round(to * 1000) / 1000;
      if (Number(from) === to) continue;
    }
    setPath(root, f.path, to);
    changes.push({ path: f.path, label: f.label, from, to });
  }
  return changes;
}

// One catalog row edited from the shop page. Returns null for junk.
export function sanitizeItemEdit(input: any) {
  if (!input || typeof input !== 'object' || !String(input.id || '').trim()) return null;
  const clamp = (v: any, hi: number) => {
    const num = Number(v);
    return Number.isFinite(num) ? Math.max(0, Math.min(hi, Math.round(num))) : null;
  };
  const out: any = { id: String(input.id).trim().slice(0, 80) };
  if (input.price !== undefined) { const v = clamp(input.price, 1000000); if (v !== null) out.price = v; }
  if (input.gold !== undefined) { const v = clamp(input.gold, 100000); if (v !== null) out.gold = v; }
  if (input.active !== undefined) out.active = input.active !== false && input.active !== 0 ? 1 : 0;
  if (input.he !== undefined) {
    const he = String(input.he || '').trim().slice(0, 60);
    if (he) out.he = he;
  }
  if (input.description !== undefined)
    out.description = String(input.description || '').trim().slice(0, 300);
  return out;
}

// Wheel prizes edited from the town page (same shape the config PUT
// accepts: 2–12 slices).
export function sanitizeWheelEdit(input: any) {
  if (!Array.isArray(input) || input.length < 2 || input.length > 12) return null;
  return input.map((p: any) => ({
    label: String(p?.label || '').slice(0, 40) || 'פרס',
    kind: ['silver', 'gold', 'candies', 'item'].includes(p?.kind) ? p.kind : 'silver',
    amount: Math.max(0, Math.min(100000, Math.round(Number(p?.amount) || 0))),
    itemId: String(p?.itemId || '').slice(0, 60),
  }));
}
