import { TM_CATALOG } from './tm-catalog.js';
import { FORM_CHANGES, GENERIC_MEGA_STONE_ID } from './form-changes.js';

// Static game data: type chart, natures, items, moves, zones, gyms and a
// local species seed (fallback until the full PokeAPI sync completes).

export const TYPE_CHART: Record<string, Record<string, number>> = {
  normal: { rock: .5, ghost: 0, steel: .5 },
  fire: { fire: .5, water: .5, grass: 2, ice: 2, bug: 2, rock: .5, dragon: .5, steel: 2 },
  water: { fire: 2, water: .5, grass: .5, ground: 2, rock: 2, dragon: .5 },
  electric: { water: 2, electric: .5, grass: .5, ground: 0, flying: 2, dragon: .5 },
  grass: { fire: .5, water: 2, grass: .5, poison: .5, ground: 2, flying: .5, bug: .5, rock: 2, dragon: .5, steel: .5 },
  ice: { fire: .5, water: .5, grass: 2, ice: .5, ground: 2, flying: 2, dragon: 2, steel: .5 },
  fighting: { normal: 2, ice: 2, poison: .5, flying: .5, psychic: .5, bug: .5, rock: 2, ghost: 0, dark: 2, steel: 2, fairy: .5 },
  poison: { grass: 2, poison: .5, ground: .5, rock: .5, ghost: .5, steel: 0, fairy: 2 },
  ground: { fire: 2, electric: 2, grass: .5, poison: 2, flying: 0, bug: .5, rock: 2, steel: 2 },
  flying: { electric: .5, grass: 2, fighting: 2, bug: 2, rock: .5, steel: .5 },
  psychic: { fighting: 2, poison: 2, psychic: .5, dark: 0, steel: .5 },
  bug: { fire: .5, grass: 2, fighting: .5, poison: .5, flying: .5, psychic: 2, ghost: .5, dark: 2, steel: .5, fairy: .5 },
  rock: { fire: 2, ice: 2, fighting: .5, ground: .5, flying: 2, bug: 2, steel: .5 },
  ghost: { normal: 0, psychic: 2, ghost: 2, dark: .5 },
  dragon: { dragon: 2, steel: .5, fairy: 0 },
  dark: { fighting: .5, psychic: 2, ghost: 2, dark: .5, fairy: .5 },
  steel: { fire: .5, water: .5, electric: .5, ice: 2, rock: 2, steel: .5, fairy: 2 },
  fairy: { fire: .5, fighting: 2, poison: .5, dragon: 2, dark: 2, steel: .5 },
};
export const typeEffectiveness = (moveType: string, defenderTypes: string[]) =>
  defenderTypes.reduce((m, t) => m * (TYPE_CHART[moveType]?.[t] ?? 1), 1);

export const NATURES: Record<string, { he: string; up?: string; down?: string }> = {
  hardy: { he: 'קשוח' }, lonely: { he: 'בודד', up: 'atk', down: 'def' }, brave: { he: 'אמיץ', up: 'atk', down: 'spe' },
  adamant: { he: 'נחוש', up: 'atk', down: 'spa' }, naughty: { he: 'שובב', up: 'atk', down: 'spd' },
  bold: { he: 'נועז', up: 'def', down: 'atk' }, docile: { he: 'צייתן' }, relaxed: { he: 'רגוע', up: 'def', down: 'spe' },
  impish: { he: 'שדון', up: 'def', down: 'spa' }, lax: { he: 'רפוי', up: 'def', down: 'spd' },
  timid: { he: 'ביישן', up: 'spe', down: 'atk' }, hasty: { he: 'חפוז', up: 'spe', down: 'def' }, serious: { he: 'רציני' },
  jolly: { he: 'עליז', up: 'spe', down: 'spa' }, naive: { he: 'תמים', up: 'spe', down: 'spd' },
  modest: { he: 'צנוע', up: 'spa', down: 'atk' }, mild: { he: 'עדין', up: 'spa', down: 'def' },
  quiet: { he: 'שקט', up: 'spa', down: 'spe' }, bashful: { he: 'מבויש' }, rash: { he: 'פזיז', up: 'spa', down: 'spd' },
  calm: { he: 'שליו', up: 'spd', down: 'atk' }, gentle: { he: 'רך', up: 'spd', down: 'def' },
  sassy: { he: 'חצוף', up: 'spd', down: 'spe' }, careful: { he: 'זהיר', up: 'spd', down: 'spa' }, quirky: { he: 'מוזר' },
};

export interface MoveDef { name: string; type: string; power: number | null; accuracy: number | null; pp: number; cls: string; ailment?: string; ailmentChance?: number; flinchChance?: number; statChance?: number; statChanges?: { stat: string; change: number }[]; target?: string; priority?: number; drain?: number; healing?: number }
const M = (name: string, type: string, power: number | null, accuracy: number | null, cls = 'physical', extra: any = {}): MoveDef =>
  ({ name, type, power, accuracy, pp: 20, cls, ...extra });
export const MOVES: Record<string, MoveDef> = Object.fromEntries([
  M('tackle','normal',40,100), M('scratch','normal',40,100), M('quick-attack','normal',40,100,'physical',{priority:1}), M('body-slam','normal',85,100,'physical',{ailment:'paralysis',ailmentChance:30}),
  M('hyper-beam','normal',150,90,'special'), M('growl','normal',null,100,'status',{statChanges:[{stat:'attack',change:-1}]}), M('tail-whip','normal',null,100,'status',{statChanges:[{stat:'defense',change:-1}]}),
  M('ember','fire',40,100,'special',{ailment:'burn',ailmentChance:10}), M('flamethrower','fire',90,100,'special',{ailment:'burn',ailmentChance:10}),
  M('fire-blast','fire',110,85,'special',{ailment:'burn',ailmentChance:10}), M('flame-wheel','fire',60,100,'physical',{ailment:'burn',ailmentChance:10}),
  M('water-gun','water',40,100,'special'), M('surf','water',90,100,'special'), M('hydro-pump','water',110,80,'special'),
  M('bubble-beam','water',65,100,'special',{statChance:10,statChanges:[{stat:'speed',change:-1}]}), M('aqua-tail','water',90,90),
  M('thunder-shock','electric',40,100,'special',{ailment:'paralysis',ailmentChance:10}), M('thunderbolt','electric',90,100,'special',{ailment:'paralysis',ailmentChance:10}),
  M('thunder','electric',110,70,'special',{ailment:'paralysis',ailmentChance:30}), M('spark','electric',65,100,'physical',{ailment:'paralysis',ailmentChance:30}),
  M('vine-whip','grass',45,100), M('razor-leaf','grass',55,95), M('solar-beam','grass',120,100,'special'),
  M('giga-drain','grass',75,100,'special',{drain:50}), M('sleep-powder','grass',null,75,'status',{ailment:'sleep'}),
  M('poison-powder','poison',null,75,'status',{ailment:'poison'}), M('stun-spore','grass',null,75,'status',{ailment:'paralysis'}),
  M('ice-beam','ice',90,100,'special',{ailment:'freeze',ailmentChance:10}), M('blizzard','ice',110,70,'special',{ailment:'freeze',ailmentChance:10}),
  M('powder-snow','ice',40,100,'special',{ailment:'freeze',ailmentChance:10}),
  M('karate-chop','fighting',50,100), M('brick-break','fighting',75,100), M('close-combat','fighting',120,100,'physical',{target:'user',statChanges:[{stat:'defense',change:-1},{stat:'special-defense',change:-1}]}),
  M('poison-sting','poison',15,100,'physical',{ailment:'poison',ailmentChance:30}), M('sludge-bomb','poison',90,100,'special',{ailment:'poison',ailmentChance:30}),
  M('acid','poison',40,100,'special',{statChance:10,statChanges:[{stat:'special-defense',change:-1}]}),
  M('earthquake','ground',100,100), M('dig','ground',80,100), M('mud-shot','ground',55,95,'special',{statChance:100,statChanges:[{stat:'speed',change:-1}]}),
  M('gust','flying',40,100,'special'), M('wing-attack','flying',60,100), M('aerial-ace','flying',60,null), M('brave-bird','flying',120,100),
  M('confusion','psychic',50,100,'special',{ailment:'confusion',ailmentChance:10}), M('psychic','psychic',90,100,'special',{statChance:10,statChanges:[{stat:'special-defense',change:-1}]}), M('psybeam','psychic',65,100,'special',{ailment:'confusion',ailmentChance:10}),
  M('bug-bite','bug',60,100), M('x-scissor','bug',80,100), M('signal-beam','bug',75,100,'special',{ailment:'confusion',ailmentChance:10}),
  M('rock-throw','rock',50,90), M('rock-slide','rock',75,90,'physical',{flinchChance:30}), M('stone-edge','rock',100,80),
  M('lick','ghost',30,100,'physical',{ailment:'paralysis',ailmentChance:30}), M('shadow-ball','ghost',80,100,'special',{statChance:20,statChanges:[{stat:'special-defense',change:-1}]}), M('night-shade','ghost',60,100,'special'),
  M('dragon-breath','dragon',60,100,'special',{ailment:'paralysis',ailmentChance:30}), M('dragon-claw','dragon',80,100), M('outrage','dragon',120,100),
  M('bite','dark',60,100,'physical',{flinchChance:30}), M('crunch','dark',80,100,'physical',{statChance:20,statChanges:[{stat:'defense',change:-1}]}), M('dark-pulse','dark',80,100,'special',{flinchChance:20}),
  M('metal-claw','steel',50,95,'physical',{target:'user',statChance:10,statChanges:[{stat:'attack',change:1}]}), M('iron-tail','steel',100,75,'physical',{statChance:30,statChanges:[{stat:'defense',change:-1}]}), M('flash-cannon','steel',80,100,'special',{statChance:10,statChanges:[{stat:'special-defense',change:-1}]}),
  M('fairy-wind','fairy',40,100,'special'), M('moonblast','fairy',95,100,'special',{statChance:30,statChanges:[{stat:'special-attack',change:-1}]}), M('play-rough','fairy',90,90,'physical',{statChance:10,statChanges:[{stat:'attack',change:-1}]}),
  M('recover','normal',null,null,'status',{healing:50}), M('hypnosis','psychic',null,60,'status',{ailment:'sleep'}),
  M('thunder-wave','electric',null,90,'status',{ailment:'paralysis'}), M('toxic','poison',null,90,'status',{ailment:'poison'}),
  M('will-o-wisp','fire',null,85,'status',{ailment:'burn'}),
  M('fly','flying',90,95), M('strength','normal',80,100), M('waterfall','water',80,100),
  M('rock-smash','fighting',40,100,'physical',{statChance:50,statChanges:[{stat:'defense',change:-1}]}), M('cut','normal',50,95), M('flash','normal',null,100,'status',{statChanges:[{stat:'accuracy',change:-1}]}),
  M('protect','normal',null,null,'status'), M('energy-ball','grass',90,100,'special',{statChance:10,statChanges:[{stat:'special-defense',change:-1}]}),
  M('focus-blast','fighting',120,70,'special',{statChance:10,statChanges:[{stat:'special-defense',change:-1}]}), M('poison-jab','poison',80,100,'physical',{ailment:'poison',ailmentChance:30}),
  M('grass-knot','grass',60,100,'special'), M('u-turn','bug',70,100), M('volt-switch','electric',70,100,'special'),
  M('scald','water',80,100,'special',{ailment:'burn',ailmentChance:30}), M('wild-charge','electric',90,100,'physical'),
  M('acrobatics','flying',55,100), M('dazzling-gleam','fairy',80,100,'special'),
].map(m => [m.name, m]));

export const TYPE_MOVES: Record<string, string[]> = {
  normal: ['tackle','quick-attack','body-slam','hyper-beam'], fire: ['ember','flame-wheel','flamethrower','fire-blast'],
  water: ['water-gun','bubble-beam','surf','hydro-pump'], electric: ['thunder-shock','spark','thunderbolt','thunder'],
  grass: ['vine-whip','razor-leaf','giga-drain','solar-beam'], ice: ['powder-snow','ice-beam','blizzard'],
  fighting: ['karate-chop','brick-break','close-combat'], poison: ['poison-sting','acid','sludge-bomb'],
  ground: ['mud-shot','dig','earthquake'], flying: ['gust','wing-attack','aerial-ace','brave-bird'],
  psychic: ['confusion','psybeam','psychic'], bug: ['bug-bite','signal-beam','x-scissor'],
  rock: ['rock-throw','rock-slide','stone-edge'], ghost: ['lick','night-shade','shadow-ball'],
  dragon: ['dragon-breath','dragon-claw','outrage'], dark: ['bite','crunch','dark-pulse'],
  steel: ['metal-claw','flash-cannon','iron-tail'], fairy: ['fairy-wind','play-rough','moonblast'],
};

export interface ItemDef { he: string; en: string; sprite: string; price: number; gold?: number; kind: string; power?: number; desc: string; cure?: string; move?: string; reusable?: boolean; evStat?: string; machine?: string; hidden?: boolean }
const itemSprite = (slug: string) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${slug}.png`;
const I = (he: string, en: string, slug: string, price: number, kind: string, desc: string, extra: any = {}): ItemDef =>
  ({ he, en, sprite: itemSprite(slug), price, kind, desc, ...extra });
export const ITEMS: Record<string, ItemDef> = {
  'poke-ball': I('פוקדור','Poké Ball','poke-ball',200,'ball','כדור תפיסה בסיסי',{power:1}),
  'great-ball': I('גרייט־בול','Great Ball','great-ball',600,'ball','סיכוי תפיסה גבוה יותר (×1.5)',{power:1.5}),
  'ultra-ball': I('אולטרה־בול','Ultra Ball','ultra-ball',1200,'ball','סיכוי תפיסה גבוה מאוד (×2)',{power:2}),
  'master-ball': I('מאסטר־בול','Master Ball','master-ball',0,'ball','תופס תמיד, בלי יוצא מן הכלל',{power:255,gold:50}),
  // Special balls: conditional multipliers are computed server-side in
  // expansion.ts ballMultiplier(); power here is the plain fallback.
  'dusk-ball': I('דאסק־בול','Dusk Ball','dusk-ball',1000,'ball','×3 בלילה או במערה/בית רוחות, ×1 ביום',{power:1}),
  'quick-ball': I('קוויק־בול','Quick Ball','quick-ball',1000,'ball','×5 בתור הראשון של הקרב, אחר כך ×1',{power:1}),
  'timer-ball': I('טיימר־בול','Timer Ball','timer-ball',1000,'ball','מתחזק עם התורות: ×1 ועוד 0.3 לכל תור, עד ×4',{power:1}),
  'repeat-ball': I('ריפיט־בול','Repeat Ball','repeat-ball',1000,'ball','×3.5 על מין שכבר תפסת בעבר',{power:1}),
  'nest-ball': I('נסט־בול','Nest Ball','nest-ball',1000,'ball','חזק על פוקימונים ברמה נמוכה (עד ×3.9)',{power:1}),
  'net-ball': I('נט־בול','Net Ball','net-ball',1000,'ball','×3.5 על פוקימוני מים וחרק',{power:1}),
  'dive-ball': I('דייב־בול','Dive Ball','dive-ball',1000,'ball','×3.5 על פוקימוני מים ובאזורי מים',{power:1}),
  'luxury-ball': I('לאקשרי־בול','Luxury Ball','luxury-ball',1500,'ball','תפיסה רגילה, אבל החברות מתחילה גבוהה (150)',{power:1}),
  'premier-ball': I('פרמייר־בול','Premier Ball','premier-ball',600,'ball','כדור חגיגי לבן — תפיסה כמו פוקדור רגיל',{power:1}),
  'heal-ball': I('היל־בול','Heal Ball','heal-ball',1000,'ball','הפוקימון הנתפס מתרפא לגמרי בתפיסה',{power:1}),
  'cherish-ball': I('צ׳ריש־בול','Cherish Ball','cherish-ball',0,'ball','כדור אירועים נדיר — ניתן על ידי המנהל בלבד',{power:1,hidden:true}),
  'friend-ball': I('פרנד־בול','Friend Ball','friend-ball',1200,'ball','החברות של הנתפס מתחילה ב־200',{power:1}),
  'love-ball': I('לאב־בול','Love Ball','love-ball',1200,'ball','×8 כשהפוקימון הפעיל שלך מאותו מין ומהמין הנגדי ליעד',{power:1}),
  'level-ball': I('לבל־בול','Level Ball','level-ball',1200,'ball','חזק כשהפוקימון שלך ברמה גבוהה מהיעד (עד ×8)',{power:1}),
  'lure-ball': I('לור־בול','Lure Ball','lure-ball',1200,'ball','×4 באזורי מים וחוף (דיג)',{power:1}),
  'moon-ball': I('מון־בול','Moon Ball','moon-ball',1200,'ball','×4 על מינים שמתפתחים באבן ירח',{power:1}),
  'fast-ball': I('פאסט־בול','Fast Ball','fast-ball',1200,'ball','×4 על פוקימונים מהירים במיוחד (מהירות בסיס 100+)',{power:1}),
  'heavy-ball': I('הבי־בול','Heavy Ball','heavy-ball',1200,'ball','חזק על פוקימונים כבדים (עד ×4 מ־300 ק״ג)',{power:1}),
  'sport-ball': I('ספורט־בול','Sport Ball','sport-ball',1000,'ball','כדור תחרויות — ×1.5',{power:1.5}),
  'safari-ball': I('ספארי־בול','Safari Ball','safari-ball',1000,'ball','כדור ספארי קלאסי — ×1.5',{power:1.5}),
  'park-ball': I('פארק־בול','Park Ball','park-ball',1000,'ball','כדור פארק — ×1.5',{power:1.5}),
  'dream-ball': I('דרים־בול','Dream Ball','dream-ball',1500,'ball','×4 על פוקימון ישן',{power:1}),
  'beast-ball': I('ביסט־בול','Beast Ball','beast-ball',0,'ball','×5 על Ultra Beasts, כמעט חסר תועלת על אחרים (×0.1)',{power:1,gold:25}),
  'potion': I('שיקוי','Potion','potion',300,'heal','מרפא 20 HP',{power:20}),
  'super-potion': I('שיקוי־על','Super Potion','super-potion',700,'heal','מרפא 50 HP',{power:50}),
  'hyper-potion': I('היפר־שיקוי','Hyper Potion','hyper-potion',1500,'heal','מרפא 200 HP',{power:200}),
  'max-potion': I('שיקוי מקסימלי','Max Potion','max-potion',2500,'heal','מרפא את כל ה־HP',{power:9999}),
  'revive': I('החייאה','Revive','revive',1500,'revive','מחזיר פוקימון מעולף עם חצי HP',{power:50}),
  'max-revive': I('החייאה מלאה','Max Revive','max-revive',4000,'revive','מחזיר פוקימון מעולף עם HP מלא',{power:100}),
  'antidote': I('נוגד רעל','Antidote','antidote',200,'cure','מרפא הרעלה בלבד',{cure:'poison'}),
  'awakening': I('מעורר','Awakening','awakening',250,'cure','מעיר פוקימון ישן',{cure:'sleep'}),
  'burn-heal': I('מרפא כוויה','Burn Heal','burn-heal',250,'cure','מרפא כוויה',{cure:'burn'}),
  'ice-heal': I('מפשיר','Ice Heal','ice-heal',250,'cure','מפשיר פוקימון קפוא',{cure:'freeze'}),
  'paralyze-heal': I('מרפא שיתוק','Paralyze Heal','paralyze-heal',250,'cure','מרפא שיתוק',{cure:'paralysis'}),
  'full-heal': I('ריפוי מלא','Full Heal','full-heal',600,'cure','מרפא כל סטטוס',{cure:'all'}),
  'rare-candy': I('סוכרייה נדירה','Rare Candy','rare-candy',0,'candy','מעלה רמה אחת',{gold:10}),
  'fire-stone': I('אבן אש','Fire Stone','fire-stone',3000,'stone','מפתחת פוקימוני אש מסוימים'),
  'water-stone': I('אבן מים','Water Stone','water-stone',3000,'stone','מפתחת פוקימוני מים מסוימים'),
  'thunder-stone': I('אבן רעם','Thunder Stone','thunder-stone',3000,'stone','מפתחת פוקימוני חשמל מסוימים'),
  'leaf-stone': I('אבן עלה','Leaf Stone','leaf-stone',3000,'stone','מפתחת פוקימוני עשב מסוימים'),
  'moon-stone': I('אבן ירח','Moon Stone','moon-stone',3000,'stone','אבן התפתחות מסתורית'),
  'sun-stone': I('אבן שמש','Sun Stone','sun-stone',3000,'stone','מפתחת פוקימונים מסוימים באור שמש'),
  'shiny-stone': I('אבן נוצצת','Shiny Stone','shiny-stone',3000,'stone','אבן התפתחות נוצצת'),
  'dusk-stone': I('אבן דמדומים','Dusk Stone','dusk-stone',3000,'stone','אבן התפתחות אפלה'),
  'dawn-stone': I('אבן שחר','Dawn Stone','dawn-stone',3000,'stone','אבן התפתחות של שחר'),
  'ice-stone': I('אבן קרח','Ice Stone','ice-stone',3000,'stone','מפתחת פוקימוני קרח מסוימים'),
  'oran-berry': I('פרי אורן','Oran Berry','oran-berry',150,'food','מרפא 10 HP ואושר +10 · ניתן לשתילה בחווה',{power:10}),
  'sitrus-berry': I('פרי סיטרוס','Sitrus Berry','sitrus-berry',300,'food','מרפא רבע HP ואושר +15 · ניתן לשתילה',{power:25}),
  'pecha-berry': I('פרי פצ׳ה','Pecha Berry','pecha-berry',200,'food','מרפא הרעלה · ניתן לשתילה',{power:5,cure:'poison'}),
  'cheri-berry': I('פרי צ׳רי','Cheri Berry','cheri-berry',200,'food','מרפא שיתוק · ניתן לשתילה',{power:5,cure:'paralysis'}),
  'rawst-berry': I('פרי רוסט','Rawst Berry','rawst-berry',200,'food','מרפא כוויה · ניתן לשתילה',{power:5,cure:'burn'}),
  'aspear-berry': I('פרי אספיר','Aspear Berry','aspear-berry',200,'food','מפשיר קיפאון · ניתן לשתילה',{power:5,cure:'freeze'}),
  'leppa-berry': I('פרי לפה','Leppa Berry','leppa-berry',250,'food','משיב PP ואושר · ניתן לשתילה',{power:10}),
  'lum-berry': I('פרי לאם','Lum Berry','lum-berry',500,'food','מרפא כל סטטוס · ניתן לשתילה',{power:10,cure:'all'}),
  'berry': I('פרי אורן','Oran Berry','oran-berry',150,'food','מרפא 10 HP ואושר +10',{power:10}),
  'berry-seed': I('זרעי פרי אורן','Oran Berry Seeds','oran-berry',100,'seed','לשתילת פרי אורן בחווה'),
  'sitrus-seed': I('זרעי פרי סיטרוס','Sitrus Berry Seeds','sitrus-berry',200,'seed','לשתילת פרי סיטרוס בחווה'),
  'pecha-seed': I('זרעי פרי פצ׳ה','Pecha Berry Seeds','pecha-berry',130,'seed','לשתילת פרי פצ׳ה בחווה'),
  'cheri-seed': I('זרעי פרי צ׳רי','Cheri Berry Seeds','cheri-berry',130,'seed','לשתילת פרי צ׳רי בחווה'),
  'rawst-seed': I('זרעי פרי רוסט','Rawst Berry Seeds','rawst-berry',130,'seed','לשתילת פרי רוסט בחווה'),
  'aspear-seed': I('זרעי פרי אספיר','Aspear Berry Seeds','aspear-berry',130,'seed','לשתילת פרי אספיר בחווה'),
  'leppa-seed': I('זרעי פרי לפה','Leppa Berry Seeds','leppa-berry',170,'seed','לשתילת פרי לפה בחווה'),
  'lum-seed': I('זרעי פרי לאם','Lum Berry Seeds','lum-berry',340,'seed','לשתילת פרי לאם בחווה'),
  'miracle-seed': I('זרע פלא','Miracle Seed','miracle-seed',1000,'seed','זרע מסתורי שמחזק מהלכי עשב'),
  'fresh-water': I('מים צלולים','Fresh Water','fresh-water',200,'heal','מרפא 30 HP',{power:30}),
  'lemonade': I('לימונדה','Lemonade','lemonade',350,'heal','מרפא 70 HP',{power:70}),
  'moomoo-milk': I('חלב מומו','Moomoo Milk','moomoo-milk',500,'heal','מרפא 100 HP',{power:100}),
  'juice': I('לימונדה','Lemonade','lemonade',350,'heal','מרפא 70 HP',{power:70}),
  'honey': I('דבש','Honey','honey',300,'food','אושר +25, מתוק במיוחד',{power:25}),
  'egg': I('ביצת פוקימון','Pokémon Egg','lucky-egg',2000,'egg','בקיעה במדגרה לפוקימון אקראי'),
  'winter-cookie': I('עוגיית חורף','Winter Cookie','casteliacone',250,'food','מעדן מאירוע החורף, אושר +30',{power:30}),
  'hp-up': I('ויטמין HP','HP Up','hp-up',2500,'vitamin','אימון EV: +10 ל-HP',{evStat:'hp'}),
  'protein': I('חלבון','Protein','protein',2500,'vitamin','אימון EV: +10 להתקפה',{evStat:'atk'}),
  'iron': I('ברזל','Iron','iron',2500,'vitamin','אימון EV: +10 להגנה',{evStat:'def'}),
  'calcium': I('סידן','Calcium','calcium',2500,'vitamin','אימון EV: +10 להתקפה מיוחדת',{evStat:'spa'}),
  'zinc': I('אבץ','Zinc','zinc',2500,'vitamin','אימון EV: +10 להגנה מיוחדת',{evStat:'spd'}),
  'carbos': I('קרבוס','Carbos','carbos',2500,'vitamin','אימון EV: +10 למהירות',{evStat:'spe'}),
  // Round-3: Apricorns (workshop material; also grown on farm trees).
  'red-apricorn': I('אפריקורן אדום','Red Apricorn','red-apricorn',400,'material','חומר גלם בסדנה: Level Ball · גדל בעצי חווה'),
  'blue-apricorn': I('אפריקורן כחול','Blue Apricorn','blue-apricorn',400,'material','חומר גלם בסדנה: Lure Ball · גדל בעצי חווה'),
  'yellow-apricorn': I('אפריקורן צהוב','Yellow Apricorn','yellow-apricorn',400,'material','חומר גלם בסדנה: Moon Ball · גדל בעצי חווה'),
  'green-apricorn': I('אפריקורן ירוק','Green Apricorn','green-apricorn',400,'material','חומר גלם בסדנה: Friend Ball · גדל בעצי חווה'),
  'pink-apricorn': I('אפריקורן ורוד','Pink Apricorn','pink-apricorn',400,'material','חומר גלם בסדנה: Love Ball · גדל בעצי חווה'),
  'white-apricorn': I('אפריקורן לבן','White Apricorn','white-apricorn',400,'material','חומר גלם בסדנה: Fast Ball · גדל בעצי חווה'),
  'black-apricorn': I('אפריקורן שחור','Black Apricorn','black-apricorn',400,'material','חומר גלם בסדנה: Heavy Ball · גדל בעצי חווה'),
  // Round-3: held items for trade evolutions (consumed on evolution).
  'metal-coat': I('מעיל מתכת','Metal Coat','metal-coat',3000,'held','החזקה בהחלפה: Onix→Steelix, Scyther→Scizor'),
  'dragon-scale': I('קשקש דרקון','Dragon Scale','dragon-scale',3000,'held','החזקה בהחלפה: Seadra→Kingdra'),
  'kings-rock': I('סלע המלך','King\'s Rock','kings-rock',3000,'held','החזקה בהחלפה: Poliwhirl→Politoed, Slowpoke→Slowking'),
  'up-grade': I('שדרוג','Up-Grade','up-grade',3000,'held','החזקה בהחלפה: Porygon→Porygon2'),
  'dubious-disc': I('דיסק מפוקפק','Dubious Disc','dubious-disc',3000,'held','החזקה בהחלפה: Porygon2→Porygon-Z'),
  'electirizer': I('מחשמל','Electirizer','electirizer',3000,'held','החזקה בהחלפה: Electabuzz→Electivire'),
  'magmarizer': I('ממגמר','Magmarizer','magmarizer',3000,'held','החזקה בהחלפה: Magmar→Magmortar'),
  'protector': I('מגן','Protector','protector',3000,'held','החזקה בהחלפה: Rhydon→Rhyperior'),
  'reaper-cloth': I('בד הקוצר','Reaper Cloth','reaper-cloth',3000,'held','החזקה בהחלפה: Dusclops→Dusknoir'),
  'prism-scale': I('קשקש פריזמה','Prism Scale','prism-scale',3000,'held','החזקה בהחלפה: Feebas→Milotic'),
  'sachet': I('שקית ריח','Sachet','sachet',3000,'held','החזקה בהחלפה: Spritzee→Aromatisse'),
  'whipped-dream': I('חלום מוקצף','Whipped Dream','whipped-dream',3000,'held','החזקה בהחלפה: Swirlix→Slurpuff'),
  'oval-stone': I('אבן סגלגלה','Oval Stone','oval-stone',3000,'held','החזקה ביום: Happiny→Chansey'),
  'razor-claw': I('טופר חד','Razor Claw','razor-claw',3000,'held','החזקה בלילה: Sneasel→Weavile'),
  'razor-fang': I('ניב חד','Razor Fang','razor-fang',3000,'held','החזקה בלילה: Gligar→Gliscor'),
  // Evolution items (use-item / held) — every canonical one from the audit.
  'sweet-apple': I('תפוח מתוק','Sweet Apple','sweet-apple',3000,'stone','Applin→Appletun'),
  'tart-apple': I('תפוח חמצמץ','Tart Apple','tart-apple',3000,'stone','Applin→Flapple'),
  'syrupy-apple': I('תפוח סירופי','Syrupy Apple','syrupy-apple',3000,'stone','Applin→Dipplin'),
  'galarica-cuff': I('אזיק גלריקה','Galarica Cuff','galarica-cuff',3000,'stone','Slowpoke (Galar)→Slowbro'),
  'galarica-wreath': I('זר גלריקה','Galarica Wreath','galarica-wreath',3000,'stone','Slowpoke (Galar)→Slowking'),
  'auspicious-armor': I('שריון מבורך','Auspicious Armor','auspicious-armor',3000,'stone','Charcadet→Armarouge'),
  'malicious-armor': I('שריון זדוני','Malicious Armor','malicious-armor',3000,'stone','Charcadet→Ceruledge'),
  'scroll-of-darkness': I('מגילת החושך','Scroll of Darkness','scroll-of-darkness',5000,'stone','Kubfu→Urshifu (מכה אחת)'),
  'scroll-of-waters': I('מגילת המים','Scroll of Waters','scroll-of-waters',5000,'stone','Kubfu→Urshifu (מכות רצופות)'),
  'unremarkable-teacup': I('ספל פשוט','Unremarkable Teacup','unremarkable-teacup',3000,'stone','Poltchageist→Sinistcha'),
  'masterpiece-teacup': I('ספל מופת','Masterpiece Teacup','masterpiece-teacup',5000,'stone','Poltchageist→Sinistcha (מופת)'),
  'chipped-pot': I('קומקום סדוק','Chipped Pot','chipped-pot',3000,'stone','Sinistea→Polteageist'),
  'cracked-pot': I('קומקום שבור','Cracked Pot','cracked-pot',3000,'stone','Sinistea→Polteageist'),
  'black-augurite': I('אוגוריט שחור','Black Augurite','black-augurite',3000,'stone','Scyther→Kleavor'),
  'peat-block': I('גוש כבול','Peat Block','peat-block',3000,'stone','Ursaring→Ursaluna (ירח מלא)'),
  'metal-alloy': I('סגסוגת מתכת','Metal Alloy','metal-alloy',3000,'stone','Duraludon→Archaludon'),
  'linking-cord': I('חוט קישור','Linking Cord','linking-cord',3000,'stone','מפתח פוקימוני החלפה בלי החלפה'),
  'deep-sea-tooth': I('שן מעמקים','Deep Sea Tooth','deep-sea-tooth',3000,'held','החזקה בהחלפה: Clamperl→Huntail'),
  'deep-sea-scale': I('קשקש מעמקים','Deep Sea Scale','deep-sea-scale',3000,'held','החזקה בהחלפה: Clamperl→Gorebyss'),
  'strawberry-sweet': I('ממתק תות','Strawberry Sweet','strawberry-sweet',1500,'stone','Milcery→Alcremie'),
  'love-sweet': I('ממתק אהבה','Love Sweet','love-sweet',1500,'stone','Milcery→Alcremie'),
  'berry-sweet': I('ממתק פרי','Berry Sweet','berry-sweet',1500,'stone','Milcery→Alcremie'),
  'clover-sweet': I('ממתק תלתן','Clover Sweet','clover-sweet',1500,'stone','Milcery→Alcremie'),
  'flower-sweet': I('ממתק פרח','Flower Sweet','flower-sweet',1500,'stone','Milcery→Alcremie'),
  'star-sweet': I('ממתק כוכב','Star Sweet','star-sweet',1500,'stone','Milcery→Alcremie'),
  'ribbon-sweet': I('ממתק סרט','Ribbon Sweet','ribbon-sweet',1500,'stone','Milcery→Alcremie'),
};

// Canonical Generation IX TMs (TM001–TM229, Scarlet/Violet + DLC; Gen IX
// has no HMs). Legacy HM/TM inventory rows are migrated in catalog.ts:
// moves that exist in Gen IX merge into the numbered TM, the rest stay
// usable from the bag but leave the shop.
const capMove = (move: string) => move.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
export const TM_ITEMS: Record<string, ItemDef> = Object.fromEntries(TM_CATALOG.map(t => [
  `tm${String(t.n).padStart(3, '0')}-${t.move}`,
  {
    he: `${t.machine} · ${t.he}`, en: `${t.machine} · ${capMove(t.move)}`,
    sprite: itemSprite(`tm-${t.type}`), price: t.price, kind: 'tm', move: t.move,
    reusable: false, machine: t.machine, desc: t.desc,
  } satisfies ItemDef,
]));
Object.assign(ITEMS, TM_ITEMS);
// Form-change items (mega stones, primal orbs, Arceus plates, masks…):
// found in field battles, never sold in the shop (hidden).
// The generic mega stone is the only mega drop; convert it in the bag
// into the specific stone of the pokemon you want to mega-evolve.
ITEMS[GENERIC_MEGA_STONE_ID] = {
  he: 'אבן מגה כללית', en: 'Mega Stone', sprite: itemSprite('key-stone'),
  price: 0, kind: 'form', hidden: true,
  desc: 'אבן מגה גולמית — המר אותה בתיק לאבן המגה של הפוקימון שתרצה לפתח',
};
for (const fc of FORM_CHANGES) {
  if (!ITEMS[fc.itemId]) ITEMS[fc.itemId] = {
    he: fc.itemHe, en: fc.itemEn, sprite: itemSprite(fc.itemId),
    price: 0, kind: 'form', hidden: true,
    desc: `משנה צורה לצמיתות: ${fc.formName.replace(/-/g, ' ')}`,
  };
}
export const BERRIES = ['oran-berry','sitrus-berry','pecha-berry','cheri-berry','rawst-berry','aspear-berry','leppa-berry','lum-berry'];

export const ZONES: any[] = [
  { id: 'meadow', he: 'דשא', types: ['grass','normal','bug','electric','fairy'], min: 2, max: 8, weather: 'grass' },
  { id: 'lake', he: 'מים', types: ['water','ice'], min: 5, max: 14, weather: 'water' },
  { id: 'beach', he: 'חוף ים', types: ['water','flying','ice'], min: 8, max: 18, weather: 'water' },
  { id: 'cave', he: 'מערה', types: ['rock','ground','poison'], min: 10, max: 22, weather: 'rock' },
  { id: 'haunted', he: 'בית רוחות', types: ['ghost','dark','psychic'], min: 14, max: 28, weather: 'ghost' },
  { id: 'volcano', he: 'הר געש', types: ['fire','dragon'], min: 18, max: 34, weather: 'fire' },
  { id: 'dojo', he: 'בית לחימה', types: ['fighting','steel'], min: 16, max: 30, weather: 'fighting' },
  { id: 'premium', he: 'אזור פרימיום', types: Object.keys(TYPE_CHART), min: 20, max: 38, weather: 'ice', premium: true },
];

export const REGIONS: Record<number, string> = {
  1: 'Kanto', 2: 'Johto', 3: 'Hoenn', 4: 'Sinnoh', 5: 'Unova',
  6: 'Kalos', 7: 'Alola', 8: 'Galar', 9: 'Paldea',
};
// Single source of truth for species -> zone mapping; the wild encounter
// engine and the Pokedex display both use this exact rule. Admin overrides
// (sp.zoneIds explicit location list, sp.wild availability, sp.active
// visibility) take precedence over the type/habitat rule.
export const speciesWildAvailable = (sp: any) => sp.active !== false && sp.wild !== false;
export function speciesInZone(sp: any, zone: any): boolean {
  // Guide alignment: location is by type/habitat (Pikachu lives in the
  // grass, Venusaur too) — scarcity comes from the rarity weights, zone
  // access from badges, and level from the player's chosen range.
  if (!speciesWildAvailable(sp)) return false;
  if (sp.legendary || sp.mythical) return false;
  // Premium zone: every regular species of the region lives here — the one
  // place that gathers them all (VIP access enforced by the server).
  if (zone.premium) return true;
  if (Array.isArray(sp.zoneIds)) return sp.zoneIds.includes(zone.id);
  return sp.types.some((t: string) => zone.types.includes(t));
}
// Legendary/mythical pool membership for a zone: by type fit, or by the
// admin's explicit location list when one is set. Premium gathers them all.
export function legendaryInZone(sp: any, zone: any): boolean {
  if (!speciesWildAvailable(sp)) return false;
  if (!(sp.legendary || sp.mythical)) return false;
  if (zone.premium) return true;
  if (Array.isArray(sp.zoneIds)) return sp.zoneIds.includes(zone.id);
  return sp.types.some((t: string) => zone.types.includes(t));
}
export function speciesZones(sp: any): string[] {
  if (!speciesWildAvailable(sp)) return [];
  return ZONES.filter(z => speciesInZone(sp, z) || legendaryInZone(sp, z)).map(z => z.id);
}
// A player's current region decides which species they can meet in the
// field: Kanto players only meet generation-1 species, in every zone.
export function regionGen(region: string): number {
  const gen = Number(Object.keys(REGIONS).find(g => REGIONS[Number(g)] === region));
  return gen >= 1 && gen <= 9 ? gen : 1;
}
export function speciesInRegion(sp: any, region: string): boolean {
  return sp.generation === regionGen(region);
}

export const GYMS = [
  { id: 'brock', he: 'ברוק', type: 'rock', badge: 'תג סלע', badgeSlug: 'boulder-badge', leader: 'brock', team: [[74,12],[95,14]] },
  { id: 'misty', he: 'מיסטי', type: 'water', badge: 'תג מפל', badgeSlug: 'cascade-badge', leader: 'misty', team: [[120,18],[121,21]] },
  { id: 'surge', he: 'סרג׳', type: 'electric', badge: 'תג רעם', badgeSlug: 'thunder-badge', leader: 'lt-surge', team: [[25,22],[26,24]] },
  { id: 'erika', he: 'אריקה', type: 'grass', badge: 'תג קשת', badgeSlug: 'rainbow-badge', leader: 'erika', team: [[71,26],[45,28]] },
  { id: 'koga', he: 'קוגה', type: 'poison', badge: 'תג לב', badgeSlug: 'soul-badge', leader: 'koga', team: [[109,30],[110,32]] },
  { id: 'sabrina', he: 'סברינה', type: 'psychic', badge: 'תג ביצה', badgeSlug: 'marsh-badge', leader: 'sabrina', team: [[64,34],[65,37]] },
  { id: 'blaine', he: 'בליין', type: 'fire', badge: 'תג געש', badgeSlug: 'volcano-badge', leader: 'blaine', team: [[58,38],[6,42]] },
  { id: 'giovanni', he: 'ג׳ובאני', type: 'ground', badge: 'תג אדמה', badgeSlug: 'earth-badge', leader: 'giovanni', team: [[31,44],[34,47]] },
];
export const LEAGUE = [
  { id: 'lorelei', he: 'לורליי', type: 'ice', team: [[131,50],[91,48]] },
  { id: 'bruno', he: 'ברונו', type: 'fighting', team: [[68,52],[95,50]] },
  { id: 'agatha', he: 'אגתה', type: 'ghost', team: [[94,54],[93,52]] },
  { id: 'lance', he: 'לאנס', type: 'dragon', team: [[149,56],[130,54]] },
  { id: 'champion', he: 'האלוף', type: 'normal', team: [[6,60],[9,60],[3,60]] },
];
export const TRAINERS = [
  { id: 'wandering', he: 'מאמן נודד', team: [[133,15],[39,15]] },
  { id: 'youngster', he: 'נער חובב', team: [[19,8],[16,8]] },
  { id: 'lass', he: 'נערה חובבת', team: [[35,12],[37,12]] },
  { id: 'hiker', he: 'מטייל הרים', team: [[74,18],[66,18]] },
  { id: 'ace', he: 'מאמן מומחה', team: [[59,35],[65,35]] },
];
export const STARTERS: Record<string, number[]> = {
  'דור 1': [1,4,7], 'דור 2': [152,155,158], 'דור 3': [252,255,258], 'דור 4': [387,390,393],
  'דור 5': [495,498,501], 'דור 6': [650,653,656], 'דור 7': [722,725,728], 'דור 8': [810,813,816], 'דור 9': [906,909,912],
};
export const QUESTS = [
  { id: 'battle3', he: 'נצח 3 קרבות', goal: 3, reward: 500, counter: 'wins' },
  { id: 'catch2', he: 'תפוס 2 פוקימונים', goal: 2, reward: 700, counter: 'catches' },
  { id: 'pet3', he: 'לטף/שחק עם הצוות 3 פעמים', goal: 3, reward: 300, counter: 'pets' },
  { id: 'evolve1', he: 'פתח פוקימון אחד', goal: 1, reward: 1000, counter: 'evolutions' },
  { id: 'market1', he: 'קנה או מכור בשוק/חנות', goal: 1, reward: 400, counter: 'trades' },
];

// [id, name, hebrew, types, [hp,atk,def,spa,spd,spe], capture, gen, legendary, evolutions]
type SeedRow = [number,string,string,string[],number[],number,number,number,any[]];
export const SPECIES_SEED: SeedRow[] = [
[1,'bulbasaur','בולבזאור',['grass','poison'],[45,49,49,65,65,45],45,1,0,[{to:2,method:'level',level:16}]],
[2,'ivysaur','אייביזאור',['grass','poison'],[60,62,63,80,80,60],45,1,0,[{to:3,method:'level',level:32}]],
[3,'venusaur','וינוזאור',['grass','poison'],[80,82,83,100,100,80],45,1,0,[]],
[4,'charmander','צ׳רמנדר',['fire'],[39,52,43,60,50,65],45,1,0,[{to:5,method:'level',level:16}]],
[5,'charmeleon','צ׳רמיליאון',['fire'],[58,64,58,80,65,80],45,1,0,[{to:6,method:'level',level:36}]],
[6,'charizard','צ׳ריזארד',['fire','flying'],[78,84,78,109,85,100],45,1,0,[]],
[7,'squirtle','סקווירטל',['water'],[44,48,65,50,64,43],45,1,0,[{to:8,method:'level',level:16}]],
[8,'wartortle','וורטורטל',['water'],[59,63,80,65,80,58],45,1,0,[{to:9,method:'level',level:36}]],
[9,'blastoise','בלסטויז',['water'],[79,83,100,85,105,78],45,1,0,[]],
[10,'caterpie','קטרפי',['bug'],[45,30,35,20,20,45],255,1,0,[{to:11,method:'level',level:7}]],
[11,'metapod','מטאפוד',['bug'],[50,20,55,25,25,30],120,1,0,[{to:12,method:'level',level:10}]],
[12,'butterfree','באטרפרי',['bug','flying'],[60,45,50,90,80,70],45,1,0,[]],
[16,'pidgey','פידג׳י',['normal','flying'],[40,45,40,35,35,56],255,1,0,[{to:17,method:'level',level:18}]],
[17,'pidgeotto','פידג׳אוטו',['normal','flying'],[63,60,55,50,50,71],120,1,0,[{to:18,method:'level',level:36}]],
[18,'pidgeot','פידג׳אוט',['normal','flying'],[83,80,75,70,70,101],45,1,0,[]],
[19,'rattata','רטטה',['normal'],[30,56,35,25,35,72],255,1,0,[{to:20,method:'level',level:20}]],
[20,'raticate','רטיקייט',['normal'],[55,81,60,50,70,97],127,1,0,[]],
[25,'pikachu','פיקאצ׳ו',['electric'],[35,55,40,50,50,90],190,1,0,[{to:26,method:'stone',item:'thunder-stone'}]],
[26,'raichu','רייצ׳ו',['electric'],[60,90,55,90,80,110],75,1,0,[]],
[27,'sandshrew','סנדשרו',['ground'],[50,75,85,20,30,40],255,1,0,[{to:28,method:'level',level:22}]],
[28,'sandslash','סנדסלאש',['ground'],[75,100,110,45,55,65],90,1,0,[]],
[31,'nidoqueen','נידוקווין',['poison','ground'],[90,92,87,75,85,76],45,1,0,[]],
[34,'nidoking','נידוקינג',['poison','ground'],[81,102,77,85,75,85],45,1,0,[]],
[35,'clefairy','קלפירי',['fairy'],[70,45,48,60,65,35],150,1,0,[{to:36,method:'stone',item:'moon-stone'}]],
[36,'clefable','קלפייבל',['fairy'],[95,70,73,95,90,60],25,1,0,[]],
[37,'vulpix','וולפיקס',['fire'],[38,41,40,50,65,65],190,1,0,[{to:38,method:'stone',item:'fire-stone'}]],
[38,'ninetales','ניינטיילס',['fire'],[73,76,75,81,100,100],75,1,0,[]],
[39,'jigglypuff','ג׳יגליפאף',['normal','fairy'],[115,45,20,45,25,20],170,1,0,[{to:40,method:'stone',item:'moon-stone'}]],
[40,'wigglytuff','ויגליטאף',['normal','fairy'],[140,70,45,85,50,45],50,1,0,[]],
[43,'oddish','אודיש',['grass','poison'],[45,50,55,75,65,30],255,1,0,[{to:44,method:'level',level:21}]],
[44,'gloom','גלום',['grass','poison'],[60,65,70,85,75,40],120,1,0,[{to:45,method:'stone',item:'leaf-stone'}]],
[45,'vileplume','ויילפלום',['grass','poison'],[75,80,85,110,90,50],45,1,0,[]],
[54,'psyduck','סיידאק',['water'],[50,52,48,65,50,55],190,1,0,[{to:55,method:'level',level:33}]],
[55,'golduck','גולדאק',['water'],[80,82,78,95,80,85],75,1,0,[]],
[58,'growlithe','גרולית',['fire'],[55,70,45,70,50,60],190,1,0,[{to:59,method:'stone',item:'fire-stone'}]],
[59,'arcanine','ארקניין',['fire'],[90,110,80,100,80,95],75,1,0,[]],
[63,'abra','אברה',['psychic'],[25,20,15,105,55,90],200,1,0,[{to:64,method:'level',level:16}]],
[64,'kadabra','קדברה',['psychic'],[40,35,30,120,70,105],100,1,0,[{to:65,method:'trade'}]],
[65,'alakazam','אלקזם',['psychic'],[55,50,45,135,95,120],50,1,0,[]],
[66,'machop','מצ׳ופ',['fighting'],[70,80,50,35,35,35],180,1,0,[{to:67,method:'level',level:28}]],
[67,'machoke','מצ׳וק',['fighting'],[80,100,70,50,60,45],90,1,0,[{to:68,method:'trade'}]],
[68,'machamp','מצ׳אמפ',['fighting'],[90,130,80,65,85,55],45,1,0,[]],
[71,'victreebel','ויקטיבל',['grass','poison'],[80,105,65,100,70,70],45,1,0,[]],
[72,'tentacool','טנטקול',['water','poison'],[40,40,35,50,100,70],190,1,0,[{to:73,method:'level',level:30}]],
[73,'tentacruel','טנטקרואל',['water','poison'],[80,70,65,80,120,100],60,1,0,[]],
[74,'geodude','ג׳יאודוד',['rock','ground'],[40,80,100,30,30,20],255,1,0,[{to:75,method:'level',level:25}]],
[75,'graveler','גרבלר',['rock','ground'],[55,95,115,45,45,35],120,1,0,[{to:76,method:'trade'}]],
[76,'golem','גולם',['rock','ground'],[80,120,130,55,65,45],45,1,0,[]],
[92,'gastly','גסטלי',['ghost','poison'],[30,35,30,100,35,80],190,1,0,[{to:93,method:'level',level:25}]],
[93,'haunter','האונטר',['ghost','poison'],[45,50,45,115,55,95],90,1,0,[{to:94,method:'trade'}]],
[94,'gengar','גנגר',['ghost','poison'],[60,65,60,130,75,110],45,1,0,[]],
[95,'onix','אוניקס',['rock','ground'],[35,45,160,30,45,70],45,1,0,[]],
[109,'koffing','קופינג',['poison'],[40,65,95,60,45,35],190,1,0,[{to:110,method:'level',level:35}]],
[110,'weezing','וויזינג',['poison'],[65,90,120,85,70,60],60,1,0,[]],
[120,'staryu','סטאריו',['water'],[30,45,55,70,55,85],225,1,0,[{to:121,method:'stone',item:'water-stone'}]],
[121,'starmie','סטארמי',['water','psychic'],[60,75,85,100,85,115],60,1,0,[]],
[129,'magikarp','מג׳יקארפ',['water'],[20,10,55,15,20,80],255,1,0,[{to:130,method:'level',level:20}]],
[130,'gyarados','גיארדוס',['water','flying'],[95,125,79,60,100,81],45,1,0,[]],
[131,'lapras','לפרס',['water','ice'],[130,85,80,85,95,60],45,1,0,[]],
[133,'eevee','איבי',['normal'],[55,55,50,45,65,55],45,1,0,[
  {to:134,method:'stone',item:'water-stone'},{to:135,method:'stone',item:'thunder-stone'},{to:136,method:'stone',item:'fire-stone'},
  {to:196,method:'happiness',time:'day'},{to:197,method:'happiness',time:'night'},{to:470,method:'stone',item:'leaf-stone'},
  {to:471,method:'stone',item:'ice-stone'},{to:700,method:'happiness',moveType:'fairy'}]],
[134,'vaporeon','ופוריאון',['water'],[130,65,60,110,95,65],45,1,0,[]],
[135,'jolteon','ג׳ולטיאון',['electric'],[65,65,60,110,95,130],45,1,0,[]],
[136,'flareon','פלריאון',['fire'],[65,130,60,95,110,65],45,1,0,[]],
[143,'snorlax','סנורלקס',['normal'],[160,110,65,65,110,30],25,1,0,[]],
[147,'dratini','דרטיני',['dragon'],[41,64,45,50,50,50],45,1,0,[{to:148,method:'level',level:30}]],
[148,'dragonair','דרגונאייר',['dragon'],[61,84,65,70,70,70],45,1,0,[{to:149,method:'level',level:55}]],
[149,'dragonite','דרגונייט',['dragon','flying'],[91,134,95,100,100,80],45,1,0,[]],
[150,'mewtwo','מיוטו',['psychic'],[106,110,90,154,90,130],3,1,1,[]],
[151,'mew','מיו',['psychic'],[100,100,100,100,100,100],45,1,1,[]],
[152,'chikorita','צ׳יקוריטה',['grass'],[45,49,65,49,65,45],45,2,0,[{to:153,method:'level',level:16}]],
[153,'bayleef','בייליף',['grass'],[60,62,80,63,80,60],45,2,0,[{to:154,method:'level',level:32}]],
[154,'meganium','מגאניום',['grass'],[80,82,100,83,100,80],45,2,0,[]],
[155,'cyndaquil','סינדקוויל',['fire'],[39,52,43,60,50,65],45,2,0,[{to:156,method:'level',level:14}]],
[156,'quilava','קווילאבה',['fire'],[58,64,58,80,65,80],45,2,0,[{to:157,method:'level',level:36}]],
[157,'typhlosion','טייפלוז׳ן',['fire'],[78,84,78,109,85,100],45,2,0,[]],
[158,'totodile','טוטודייל',['water'],[50,65,64,44,48,43],45,2,0,[{to:159,method:'level',level:18}]],
[159,'croconaw','קרוקונאו',['water'],[65,80,80,59,63,58],45,2,0,[{to:160,method:'level',level:30}]],
[160,'feraligatr','פרליגאטר',['water'],[85,105,100,79,83,78],45,2,0,[]],
[196,'espeon','אספיאון',['psychic'],[65,65,60,130,95,110],45,2,0,[]],
[197,'umbreon','אמבריאון',['dark'],[95,65,110,60,130,65],45,2,0,[]],
[248,'tyranitar','טיירניטאר',['rock','dark'],[100,134,110,95,100,61],45,2,0,[]],
[252,'treecko','טריקו',['grass'],[40,45,35,65,55,70],45,3,0,[{to:253,method:'level',level:16}]],
[253,'grovyle','גרובייל',['grass'],[50,65,45,85,65,95],45,3,0,[{to:254,method:'level',level:36}]],
[254,'sceptile','סקפטייל',['grass'],[70,85,65,105,85,120],45,3,0,[]],
[255,'torchic','טורצ׳יק',['fire'],[45,60,40,70,50,45],45,3,0,[{to:256,method:'level',level:16}]],
[256,'combusken','קומבסקן',['fire','fighting'],[60,85,60,85,60,55],45,3,0,[{to:257,method:'level',level:36}]],
[257,'blaziken','בלייזיקן',['fire','fighting'],[80,120,70,110,70,80],45,3,0,[]],
[258,'mudkip','מאדקיפ',['water'],[50,70,50,50,50,40],45,3,0,[{to:259,method:'level',level:16}]],
[259,'marshtomp','מרשטומפ',['water','ground'],[70,85,70,60,70,50],45,3,0,[{to:260,method:'level',level:36}]],
[260,'swampert','סוואמפרט',['water','ground'],[100,110,90,85,90,60],45,3,0,[]],
[282,'gardevoir','גרדבואר',['psychic','fairy'],[68,65,65,125,115,80],45,3,0,[]],
[387,'turtwig','טרטוויג',['grass'],[55,68,64,45,55,31],45,4,0,[{to:388,method:'level',level:18}]],
[388,'grotle','גרוטל',['grass'],[75,89,85,55,65,36],45,4,0,[{to:389,method:'level',level:32}]],
[389,'torterra','טורטרה',['grass','ground'],[95,109,105,75,85,56],45,4,0,[]],
[390,'chimchar','צ׳ימצ׳אר',['fire'],[44,58,44,58,44,61],45,4,0,[{to:391,method:'level',level:14}]],
[391,'monferno','מונפרנו',['fire','fighting'],[64,78,52,78,52,81],45,4,0,[{to:392,method:'level',level:36}]],
[392,'infernape','אינפרנייפ',['fire','fighting'],[76,104,71,104,71,108],45,4,0,[]],
[393,'piplup','פיפלאפ',['water'],[53,51,53,61,56,40],45,4,0,[{to:394,method:'level',level:16}]],
[394,'prinplup','פרינפלאפ',['water'],[64,66,68,81,76,50],45,4,0,[{to:395,method:'level',level:36}]],
[395,'empoleon','אמפוליאון',['water','steel'],[84,86,88,111,101,60],45,4,0,[]],
[445,'garchomp','גרצ׳ומפ',['dragon','ground'],[108,130,95,80,85,102],45,4,0,[]],
[448,'lucario','לוקאריו',['fighting','steel'],[70,110,70,115,70,90],45,4,0,[]],
[470,'leafeon','ליפיאון',['grass'],[65,110,130,60,65,95],45,4,0,[]],
[471,'glaceon','גלייסיאון',['ice'],[65,60,110,130,95,65],45,4,0,[]],
[495,'snivy','סנייבי',['grass'],[45,45,55,45,55,63],45,5,0,[{to:496,method:'level',level:17}]],
[496,'servine','סרביין',['grass'],[60,60,75,60,75,83],45,5,0,[{to:497,method:'level',level:36}]],
[497,'serperior','סרפיריור',['grass'],[75,75,95,75,95,113],45,5,0,[]],
[498,'tepig','טפיג',['fire'],[65,63,45,45,45,45],45,5,0,[{to:499,method:'level',level:17}]],
[499,'pignite','פיגנייט',['fire','fighting'],[90,93,55,70,55,55],45,5,0,[{to:500,method:'level',level:36}]],
[500,'emboar','אמבואר',['fire','fighting'],[110,123,65,100,65,65],45,5,0,[]],
[501,'oshawott','אושאווט',['water'],[55,55,45,63,45,45],45,5,0,[{to:502,method:'level',level:17}]],
[502,'dewott','דיווט',['water'],[75,75,60,83,60,60],45,5,0,[{to:503,method:'level',level:36}]],
[503,'samurott','סמורוט',['water'],[95,100,85,108,70,70],45,5,0,[]],
[650,'chespin','צ׳ספין',['grass'],[56,61,65,48,45,38],45,6,0,[{to:651,method:'level',level:16}]],
[651,'quilladin','קווילאדין',['grass'],[61,78,95,56,58,57],45,6,0,[{to:652,method:'level',level:36}]],
[652,'chesnaught','צ׳סנאוט',['grass','fighting'],[88,107,122,74,75,64],45,6,0,[]],
[653,'fennekin','פנקין',['fire'],[40,45,40,62,60,60],45,6,0,[{to:654,method:'level',level:16}]],
[654,'braixen','ברייקסן',['fire'],[59,59,58,90,70,73],45,6,0,[{to:655,method:'level',level:36}]],
[655,'delphox','דלפוקס',['fire','psychic'],[75,69,72,114,100,104],45,6,0,[]],
[656,'froakie','פרוקי',['water'],[41,56,40,62,44,71],45,6,0,[{to:657,method:'level',level:16}]],
[657,'frogadier','פרוגדייר',['water'],[54,63,52,83,56,97],45,6,0,[{to:658,method:'level',level:36}]],
[658,'greninja','גרנינג׳ה',['water','dark'],[72,95,67,103,71,122],45,6,0,[]],
[700,'sylveon','סילביאון',['fairy'],[95,65,65,110,130,60],45,6,0,[]],
[722,'rowlet','רולט',['grass','flying'],[68,55,55,50,50,42],45,7,0,[{to:723,method:'level',level:17}]],
[723,'dartrix','דארטריקס',['grass','flying'],[78,75,75,70,70,52],45,7,0,[{to:724,method:'level',level:34}]],
[724,'decidueye','דסידיואי',['grass','ghost'],[78,107,75,100,100,70],45,7,0,[]],
[725,'litten','ליטן',['fire'],[45,65,40,60,40,70],45,7,0,[{to:726,method:'level',level:17}]],
[726,'torracat','טוראקאט',['fire'],[65,85,50,80,50,90],45,7,0,[{to:727,method:'level',level:34}]],
[727,'incineroar','אינסינרואר',['fire','dark'],[95,115,90,80,90,60],45,7,0,[]],
[728,'popplio','פופליו',['water'],[50,54,54,66,56,40],45,7,0,[{to:729,method:'level',level:17}]],
[729,'brionne','בריאון',['water'],[60,69,69,91,81,50],45,7,0,[{to:730,method:'level',level:34}]],
[730,'primarina','פרימארינה',['water','fairy'],[80,74,74,126,116,60],45,7,0,[]],
[810,'grookey','גרוקי',['grass'],[50,65,50,40,40,65],45,8,0,[{to:811,method:'level',level:16}]],
[811,'thwackey','תווקי',['grass'],[70,85,70,55,60,80],45,8,0,[{to:812,method:'level',level:35}]],
[812,'rillaboom','רילאבום',['grass'],[100,125,90,60,70,85],45,8,0,[]],
[813,'scorbunny','סקורבאני',['fire'],[50,71,40,40,40,69],45,8,0,[{to:814,method:'level',level:16}]],
[814,'raboot','ראבוט',['fire'],[65,86,60,55,60,94],45,8,0,[{to:815,method:'level',level:35}]],
[815,'cinderace','סינדרייס',['fire'],[80,116,75,65,75,119],45,8,0,[]],
[816,'sobble','סובל',['water'],[50,40,40,70,40,70],45,8,0,[{to:817,method:'level',level:16}]],
[817,'drizzile','דריזייל',['water'],[65,60,55,95,55,90],45,8,0,[{to:818,method:'level',level:35}]],
[818,'inteleon','אינטליאון',['water'],[70,85,65,125,65,120],45,8,0,[]],
[906,'sprigatito','ספריגטיטו',['grass'],[40,61,54,45,45,65],45,9,0,[{to:907,method:'level',level:16}]],
[907,'floragato','פלורגאטו',['grass'],[61,80,63,60,63,83],45,9,0,[{to:908,method:'level',level:36}]],
[908,'meowscarada','מיאוסקראדה',['grass','dark'],[76,110,70,81,70,123],45,9,0,[]],
[909,'fuecoco','פואקוקו',['fire'],[67,45,59,63,40,36],45,9,0,[{to:910,method:'level',level:16}]],
[910,'crocalor','קרוקאלור',['fire'],[81,55,78,90,58,49],45,9,0,[{to:911,method:'level',level:36}]],
[911,'skeledirge','סקלדירג׳',['fire','ghost'],[104,75,100,110,75,66],45,9,0,[]],
[912,'quaxly','קוואקסלי',['water'],[55,65,45,50,45,50],45,9,0,[{to:913,method:'level',level:16}]],
[913,'quaxwell','קוואקסוול',['water'],[70,85,65,65,60,65],45,9,0,[{to:914,method:'level',level:36}]],
[914,'quaquaval','קוואקוואל',['water','fighting'],[85,120,80,85,75,85],45,9,0,[]],
[91,'cloyster','קלויסטר',['water','ice'],[50,95,180,85,45,70],60,1,0,[]],
[213,'shuckle','שאקל',['bug','rock'],[20,10,230,10,230,5],190,2,0,[]],
[894,'regieleki','רג׳יאלקי',['electric'],[80,100,50,100,50,200],3,8,1,[]],
[493,'arceus','ארקאוס',['normal'],[120,120,120,120,120,120],3,4,1,[]],
];

export function learnsetFor(types: string[]): { level: number; move: string }[] {
  const pool: string[] = ['tackle'];
  for (const t of types) pool.push(...(TYPE_MOVES[t] || []));
  const levels = [1, 1, 5, 9, 13, 18, 24, 30, 36, 42];
  return [...new Set(pool)].slice(0, 10).map((move, i) => ({ level: levels[i] ?? 45, move }));
}
export const spriteUrl = (id: number, shiny = false) =>
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${shiny ? 'shiny/' : ''}${id}.png`;
export const artworkUrl = (id: number, shiny = false) =>
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${shiny ? 'shiny/' : ''}${id}.png`;
