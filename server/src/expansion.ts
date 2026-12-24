// Round-1 expansion: 9 regions + flights, 72 gyms + regional leagues,
// game clock (day/night), special-ball mechanics, shop services/boosts/
// premium/exchange. Pure data + pure helpers; index.ts wires DB + routes.
import { GYMS as KANTO_GYMS, LEAGUE as KANTO_LEAGUE, REGIONS } from './data.js';

export interface RegionDef {
  id: string; gen: number; he: string; color: string; starter: number;
  landmark: string; desc: string;
}
export const REGION_DEFS: RegionDef[] = [
  { id: 'Kanto', gen: 1, he: 'קנטו', color: '#e63946', starter: 25, landmark: 'הר הירח', desc: 'המחוז שבו הכול התחיל — שמונה מכונים קלאסיים וליגת האינדיגו.' },
  { id: 'Johto', gen: 2, he: 'ג׳וטו', color: '#e6a700', starter: 152, landmark: 'מגדל הפעמון', desc: 'מסורת, מגדלים עתיקים ופוקימוני דור 2 בין יערות לאגמים.' },
  { id: 'Hoenn', gen: 3, he: 'הוון', color: '#1b9aaa', starter: 252, landmark: 'הר הארובה', desc: 'איים, ים והר געש — ביתם של פוקימוני דור 3.' },
  { id: 'Sinnoh', gen: 4, he: 'סינו', color: '#7b5ea7', starter: 387, landmark: 'הר קורונט', desc: 'פסגות מושלגות ואגדות זמן ומרחב של דור 4.' },
  { id: 'Unova', gen: 5, he: 'יונובה', color: '#4da3ff', starter: 495, landmark: 'עיר קסטליה', desc: 'מטרופולין ענק וגשרים — פוקימוני דור 5 בלבד.' },
  { id: 'Kalos', gen: 6, he: 'קלוס', color: '#ff6eb4', starter: 650, landmark: 'מגדל פריזמה', desc: 'אלגנטיות ומגה־אבולוציה במחוז של דור 6.' },
  { id: 'Alola', gen: 7, he: 'אלולה', color: '#f4841c', starter: 722, landmark: 'הר לנקילה', desc: 'איים טרופיים, אתגרי קפטנים וקאהונות של דור 7.' },
  { id: 'Galar', gen: 8, he: 'גאלר', color: '#c22e28', starter: 810, landmark: 'אזור הפרא', desc: 'אצטדיוני ענק וגביע האלופים של דור 8.' },
  { id: 'Paldea', gen: 9, he: 'פלדיאה', color: '#7ac74c', starter: 906, landmark: 'המכתש הגדול', desc: 'עולם פתוח, אקדמיה ודרך האלופים של דור 9.' },
];
export const regionDef = (id: string) => REGION_DEFS.find(r => r.id === id) || REGION_DEFS[0];

export interface GymDef {
  id: string; region: string; gen: number; en: string; he: string; type: string;
  badge: string; badgeEn: string; badgeSlug: string; leader: string;
  team: [number, number][];
}
export interface LeagueDef {
  id: string; region: string; gen: number; en: string; he: string; type: string;
  leader: string; champion?: boolean; team: [number, number][];
}

// [slug, en, he, type, badgeHe, badgeEn, badgeSlug, teamSpeciesIds, leaderSprite?]
// Levels are graded by position (gym 1 ≈ Lv.12 … gym 8 ≈ Lv.47).
type GymRow = [string, string, string, string, string, string, string, number[], string?];
const GYM_ROWS: Record<string, GymRow[]> = {
  Johto: [
    ['falkner', 'Falkner', 'פלקנר', 'flying', 'תג זפיר', 'Zephyr Badge', 'zephyr-badge', [163, 164]],
    ['bugsy', 'Bugsy', 'באגסי', 'bug', 'תג כוורת', 'Hive Badge', 'hive-badge', [165, 167, 212]],
    ['whitney', 'Whitney', 'ויטני', 'normal', 'תג רגיל', 'Plain Badge', 'plain-badge', [209, 241]],
    ['morty', 'Morty', 'מורטי', 'ghost', 'תג ערפל', 'Fog Badge', 'fog-badge', [200, 215, 197]],
    ['chuck', 'Chuck', 'צ׳אק', 'fighting', 'תג סערה', 'Storm Badge', 'storm-badge', [237, 214]],
    ['jasmine', 'Jasmine', 'ג׳סמין', 'steel', 'תג מינרל', 'Mineral Badge', 'mineral-badge', [227, 208, 205]],
    ['pryce', 'Pryce', 'פרייס', 'ice', 'תג קרחון', 'Glacier Badge', 'glacier-badge', [220, 221, 215]],
    ['clair', 'Clair', 'קלייר', 'dragon', 'תג עולה', 'Rising Badge', 'rising-badge', [230, 248, 149]],
  ],
  Hoenn: [
    ['roxanne', 'Roxanne', 'רוקסן', 'rock', 'תג אבן', 'Stone Badge', 'stone-badge', [299, 304]],
    ['brawly', 'Brawly', 'ברולי', 'fighting', 'תג פרק', 'Knuckle Badge', 'knuckle-badge', [296, 307]],
    ['wattson', 'Wattson', 'ווטסון', 'electric', 'תג דינמו', 'Dynamo Badge', 'dynamo-badge', [309, 310, 82]],
    ['flannery', 'Flannery', 'פלנרי', 'fire', 'תג חום', 'Heat Badge', 'heat-badge', [322, 324, 323]],
    ['norman', 'Norman', 'נורמן', 'normal', 'תג איזון', 'Balance Badge', 'balance-badge', [288, 289]],
    ['winona', 'Winona', 'וינונה', 'flying', 'תג נוצה', 'Feather Badge', 'feather-badge', [277, 279, 334]],
    ['tate-liza', 'Tate & Liza', 'טייט וליזה', 'psychic', 'תג מוח', 'Mind Badge', 'mind-badge', [337, 338, 282]],
    ['wallace', 'Wallace', 'וולאס', 'water', 'תג גשם', 'Rain Badge', 'rain-badge', [350, 340, 365]],
  ],
  Sinnoh: [
    ['roark', 'Roark', 'רורק', 'rock', 'תג פחם', 'Coal Badge', 'coal-badge', [408, 410]],
    ['gardenia', 'Gardenia', 'גארדניה', 'grass', 'תג יער', 'Forest Badge', 'forest-badge', [406, 407, 421]],
    ['maylene', 'Maylene', 'מיילין', 'fighting', 'תג אבן־דרך', 'Cobble Badge', 'cobble-badge', [447, 448]],
    ['crasher-wake', 'Crasher Wake', 'קראשר ווייק', 'water', 'תג ביצה', 'Fen Badge', 'fen-badge', [419, 457, 423]],
    ['fantina', 'Fantina', 'פנטינה', 'ghost', 'תג שריד', 'Relic Badge', 'relic-badge', [425, 429, 478]],
    ['byron', 'Byron', 'ביירון', 'steel', 'תג מכרה', 'Mine Badge', 'mine-badge', [436, 411, 437]],
    ['candice', 'Candice', 'קנדיס', 'ice', 'תג נטיף', 'Icicle Badge', 'icicle-badge', [459, 460, 478]],
    ['volkner', 'Volkner', 'וולקנר', 'electric', 'תג משואה', 'Beacon Badge', 'beacon-badge', [405, 466, 479]],
  ],
  Unova: [
    ['cilan', 'Cilan', 'סילאן', 'grass', 'תג שלישייה', 'Trio Badge', 'trio-badge', [511, 512]],
    ['lenora', 'Lenora', 'לנורה', 'normal', 'תג בסיס', 'Basic Badge', 'basic-badge', [504, 505]],
    ['burgh', 'Burgh', 'ברג', 'bug', 'תג חרק', 'Insect Badge', 'insect-badge', [540, 542, 596]],
    ['elesa', 'Elesa', 'אלסה', 'electric', 'תג בריח', 'Bolt Badge', 'bolt-badge', [587, 523, 604]],
    ['clay', 'Clay', 'קליי', 'ground', 'תג רעש', 'Quake Badge', 'quake-badge', [551, 530, 623]],
    ['skyla', 'Skyla', 'סקיילה', 'flying', 'תג סילון', 'Jet Badge', 'jet-badge', [528, 521, 581]],
    ['brycen', 'Brycen', 'ברייסן', 'ice', 'תג הקפאה', 'Freeze Badge', 'freeze-badge', [615, 583, 614]],
    ['drayden', 'Drayden', 'דריידן', 'dragon', 'תג אגדה', 'Legend Badge', 'legend-badge', [611, 612, 621]],
  ],
  Kalos: [
    ['viola', 'Viola', 'ויולה', 'bug', 'תג חרק', 'Bug Badge', 'bug-badge', [664, 666]],
    ['grant', 'Grant', 'גרנט', 'rock', 'תג צוק', 'Cliff Badge', 'cliff-badge', [698, 696]],
    ['korrina', 'Korrina', 'קורינה', 'fighting', 'תג רעידה', 'Rumble Badge', 'rumble-badge', [674, 701, 448]],
    ['ramos', 'Ramos', 'רמוס', 'grass', 'תג צמח', 'Plant Badge', 'plant-badge', [672, 673, 652]],
    ['clemont', 'Clemont', 'קלמונט', 'electric', 'תג מתח', 'Voltage Badge', 'voltage-badge', [702, 695, 694]],
    ['valerie', 'Valerie', 'ולריה', 'fairy', 'תג פיה', 'Fairy Badge', 'fairy-badge', [684, 685, 700]],
    ['olympia', 'Olympia', 'אולימפיה', 'psychic', 'תג על־חושי', 'Psychic Badge', 'psychic-badge', [678, 677, 687]],
    ['wulfric', 'Wulfric', 'וולפריק', 'ice', 'תג קרחון', 'Iceberg Badge', 'iceberg-badge', [713, 712, 699]],
  ],
  Alola: [
    ['ilima', 'Ilima', 'אילימה', 'normal', 'נורמליום Z', 'Normalium Z', 'normalium-z', [734, 735]],
    ['lana', 'Lana', 'לנה', 'water', 'ווטריום Z', 'Waterium Z', 'waterium-z', [746, 752]],
    ['kiawe', 'Kiawe', 'קיאווה', 'fire', 'פייריום Z', 'Firium Z', 'firium-z', [757, 758, 776]],
    ['mallow', 'Mallow', 'מאלו', 'grass', 'גרסיום Z', 'Grassium Z', 'grassium-z', [761, 763, 754]],
    ['sophocles', 'Sophocles', 'סופוקלס', 'electric', 'אלקטריום Z', 'Electrium Z', 'electrium-z', [738, 777, 738]],
    ['acerola', 'Acerola', 'אסרולה', 'ghost', 'גוסטיום Z', 'Ghostium Z', 'ghostium-z', [778, 770]],
    ['mina', 'Mina', 'מינה', 'fairy', 'פייריום Z', 'Fairium Z', 'fairium-z', [743, 764, 700]],
    ['hapu', 'Hapu', 'האפו', 'ground', 'גרונדיום Z', 'Groundium Z', 'groundium-z', [750, 751, 784]],
  ],
  Galar: [
    ['milo', 'Milo', 'מיילו', 'grass', 'תג עשב', 'Grass Badge', 'grass-badge', [829, 830]],
    ['nessa', 'Nessa', 'נסה', 'water', 'תג מים', 'Water Badge', 'water-badge', [846, 834]],
    ['kabu', 'Kabu', 'קאבו', 'fire', 'תג אש', 'Fire Badge', 'fire-badge', [838, 851, 839]],
    ['bea', 'Bea', 'ביאה', 'fighting', 'תג לחימה', 'Fighting Badge', 'fighting-badge', [852, 870, 865]],
    ['opal', 'Opal', 'אופאל', 'fairy', 'תג פיה', 'Fairy Badge', 'fairy-badge', [869, 858, 876]],
    ['gordie', 'Gordie', 'גורדי', 'rock', 'תג סלע', 'Rock Badge', 'rock-badge', [837, 839, 874]],
    ['piers', 'Piers', 'פירס', 'dark', 'תג אופל', 'Dark Badge', 'dark-badge', [862, 861, 877]],
    ['raihan', 'Raihan', 'רייהאן', 'dragon', 'תג דרקון', 'Dragon Badge', 'dragon-badge', [884, 841, 843]],
  ],
  Paldea: [
    ['katy', 'Katy', 'קייטי', 'bug', 'תג חרק', 'Bug Badge', 'bug-badge', [917, 918]],
    ['brassius', 'Brassius', 'בראסיוס', 'grass', 'תג עשב', 'Grass Badge', 'grass-badge', [928, 930, 952]],
    ['iono', 'Iono', 'איונו', 'electric', 'תג חשמל', 'Electric Badge', 'electric-badge', [940, 939, 939]],
    ['kofu', 'Kofu', 'קופו', 'water', 'תג מים', 'Water Badge', 'water-badge', [960, 961]],
    ['larry', 'Larry', 'לארי', 'normal', 'תג רגיל', 'Normal Badge', 'normal-badge', [964, 981]],
    ['ryme', 'Ryme', 'ריימ', 'ghost', 'תג רוח', 'Ghost Badge', 'ghost-badge', [971, 972, 979]],
    ['tulip', 'Tulip', 'טוליפ', 'psychic', 'תג על־חושי', 'Psychic Badge', 'psychic-badge', [959, 956, 964]],
    ['grusha', 'Grusha', 'גרושה', 'ice', 'תג קרח', 'Ice Badge', 'ice-badge', [997, 998]],
  ],
};
// Species whose canonical team member is from another generation were
// swapped for a same-type species of the region's generation (task rule).
const GEN_RANGE: Record<number, [number, number]> = {
  1: [1, 151], 2: [152, 251], 3: [252, 386], 4: [387, 493], 5: [494, 649],
  6: [650, 721], 7: [722, 809], 8: [810, 905], 9: [906, 1025],
};
export const inGen = (id: number, gen: number) => {
  const [lo, hi] = GEN_RANGE[gen] || [1, 1025];
  return id >= lo && id <= hi;
};

function buildGyms(): GymDef[] {
  const out: GymDef[] = KANTO_GYMS.map((g: any) => ({
    id: g.id, region: 'Kanto', gen: 1, en: g.leader === 'lt-surge' ? 'Lt. Surge' : g.id[0].toUpperCase() + g.id.slice(1),
    he: g.he, type: g.type, badge: g.badge, badgeEn: g.badgeSlug.replace(/-/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()),
    badgeSlug: g.badgeSlug, leader: g.leader, team: g.team,
  }));
  for (const region of REGION_DEFS.slice(1)) {
    GYM_ROWS[region.id].forEach((row, i) => {
      const [slug, en, he, type, badge, badgeEn, badgeSlug, species, sprite] = row;
      const base = 11 + i * 5;
      // Keep only species of this generation; a duplicate filler is
      // replaced by the ace at a higher level rather than a wrong-gen mon.
      const ids = [...new Set(species.filter(id => inGen(id, region.gen)))];
      while (ids.length < 2) ids.push(ids[0]);
      out.push({
        id: `${region.id.toLowerCase()}-${slug}`, region: region.id, gen: region.gen,
        en, he, type, badge, badgeEn, badgeSlug, leader: sprite || slug,
        team: ids.slice(0, 3).map((id, j) => [id, base + j * 2] as [number, number]),
      });
    });
  }
  return out;
}
export const ALL_GYMS: GymDef[] = buildGyms();
export const gymsOfRegion = (region: string) => ALL_GYMS.filter(g => g.region === region);

// [slug, en, he, type, teamSpeciesIds, champion?]
type LeagueRow = [string, string, string, string, number[], boolean?];
const LEAGUE_ROWS: Record<string, LeagueRow[]> = {
  Johto: [
    ['will', 'Will', 'ויל', 'psychic', [178, 196, 199]],
    ['koga', 'Koga', 'קוגה', 'poison', [168, 169, 205]],
    ['bruno', 'Bruno', 'ברונו', 'fighting', [237, 214, 208]],
    ['karen', 'Karen', 'קארן', 'dark', [197, 229, 248]],
    ['lance', 'Lance', 'לאנס', 'dragon', [230, 248, 149], true],
  ],
  Hoenn: [
    ['sidney', 'Sidney', 'סידני', 'dark', [359, 275, 342]],
    ['phoebe', 'Phoebe', 'פיבי', 'ghost', [354, 356, 292]],
    ['glacia', 'Glacia', 'גלייסיה', 'ice', [362, 365, 364]],
    ['drake', 'Drake', 'דרייק', 'dragon', [373, 330, 334]],
    ['steven', 'Steven', 'סטיבן', 'steel', [376, 306, 348], true],
  ],
  Sinnoh: [
    ['aaron', 'Aaron', 'אהרון', 'bug', [416, 452, 469]],
    ['bertha', 'Bertha', 'ברתה', 'ground', [450, 464, 472]],
    ['flint', 'Flint', 'פלינט', 'fire', [467, 392, 426]],
    ['lucian', 'Lucian', 'לושיאן', 'psychic', [475, 437, 442]],
    ['cynthia', 'Cynthia', 'סינתיה', 'dragon', [445, 448, 442], true],
  ],
  Unova: [
    ['shauntal', 'Shauntal', 'שונטל', 'ghost', [609, 563, 593]],
    ['grimsley', 'Grimsley', 'גרימסלי', 'dark', [625, 560, 571]],
    ['caitlin', 'Caitlin', 'קייטלין', 'psychic', [579, 518, 561]],
    ['marshal', 'Marshal', 'מרשל', 'fighting', [534, 538, 539]],
    ['iris', 'Iris', 'אייריס', 'dragon', [612, 635, 621], true],
  ],
  Kalos: [
    ['malva', 'Malva', 'מלווה', 'fire', [663, 668, 655]],
    ['siebold', 'Siebold', 'סיבולד', 'water', [693, 689, 691]],
    ['wikstrom', 'Wikstrom', 'ויקסטרום', 'steel', [681, 707, 476]],
    ['drasna', 'Drasna', 'דרסנה', 'dragon', [691, 715, 706]],
    ['diantha', 'Diantha', 'דיאנתה', 'fairy', [282, 701, 706], true],
  ],
  Alola: [
    ['hala', 'Hala', 'האלה', 'fighting', [740, 766, 784]],
    ['olivia', 'Olivia', 'אוליביה', 'rock', [745, 774]],
    ['kahili', 'Kahili', 'קהילי', 'flying', [741, 733]],
    ['molayne', 'Molayne', 'מוליין', 'steel', [777, 462, 754]],
    ['kukui', 'Professor Kukui', 'פרופסור קוקוי', 'normal', [724, 727, 730], true],
  ],
  Galar: [
    ['marnie', 'Marnie', 'מארני', 'dark', [861, 877, 862]],
    ['hop', 'Hop', 'הופ', 'normal', [832, 823, 812]],
    ['bede', 'Bede', 'ביד', 'fairy', [858, 876, 869]],
    ['leon', 'Leon', 'לאון', 'fire', [815, 887, 812], true],
  ],
  Paldea: [
    ['rika', 'Rika', 'ריקה', 'ground', [980, 968, 950]],
    ['poppy', 'Poppy', 'פופי', 'steel', [968, 823, 959]],
    ['larry-elite', 'Larry', 'לארי', 'flying', [931, 964]],
    ['hassel', 'Hassel', 'האסל', 'dragon', [997, 998, 969]],
    ['geeta', 'Geeta', 'גיטה', 'normal', [970, 959, 981], true],
  ],
};
function buildLeagues(): Record<string, LeagueDef[]> {
  const out: Record<string, LeagueDef[]> = {
    Kanto: KANTO_LEAGUE.map((l: any) => ({
      id: l.id, region: 'Kanto', gen: 1,
      en: l.id === 'champion' ? 'Champion' : l.id[0].toUpperCase() + l.id.slice(1),
      he: l.he, type: l.type, leader: l.id, champion: l.id === 'champion', team: l.team,
    })),
  };
  for (const region of REGION_DEFS.slice(1)) {
    out[region.id] = LEAGUE_ROWS[region.id].map((row, i) => {
      const [slug, en, he, type, species, champion] = row;
      const ids = [...new Set(species.filter(id => inGen(id, region.gen)))];
      while (ids.length < 2) ids.push(ids[0]);
      const base = 50 + i * 3;
      return {
        id: `${region.id.toLowerCase()}-${slug}`, region: region.id, gen: region.gen,
        en, he, type, leader: slug.replace(/-elite$/, ''), champion: !!champion,
        team: ids.slice(0, 3).map((id, j) => [id, base + j * 2] as [number, number]),
      };
    });
  }
  return out;
}
export const LEAGUES: Record<string, LeagueDef[]> = buildLeagues();
export const ALL_LEAGUE: LeagueDef[] = Object.values(LEAGUES).flat();
export const badgesOfRegion = (badges: string[], region: string) =>
  gymsOfRegion(region).filter(g => badges.includes(g.id) || badges.includes(g.badgeSlug)).length;

// ---------- game clock: one game day = two real hours ----------
export const CLOCK_CYCLE_MS = 2 * 3600 * 1000;
export interface GameClock {
  enabled: boolean; nightEffects: boolean; hour: number; minute: number;
  label: string; phase: 'day' | 'night'; isNight: boolean; cycleMs: number; serverTime: number;
}
export function gameClock(at = Date.now(), enabled = true, nightEffects = true): GameClock {
  const phaseMs = ((at % CLOCK_CYCLE_MS) + CLOCK_CYCLE_MS) % CLOCK_CYCLE_MS;
  const gameMinutes = Math.floor((phaseMs / CLOCK_CYCLE_MS) * 24 * 60);
  const hour = Math.floor(gameMinutes / 60), minute = gameMinutes % 60;
  const isNight = enabled && (hour < 6 || hour >= 18);
  return {
    enabled, nightEffects, hour, minute,
    label: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    phase: isNight ? 'night' : 'day', isNight,
    cycleMs: CLOCK_CYCLE_MS, serverTime: at,
  };
}
// Night effects apply only when both toggles are on.
export const nightActive = (c: GameClock) => c.enabled && c.nightEffects && c.isNight;
// Gentle encounter weighting by time of day (within the rolled rarity tier).
export function encounterTimeWeight(types: string[], night: boolean): number {
  if (night) return types.some(t => t === 'ghost' || t === 'dark') ? 1.8 : 1;
  return types.some(t => t === 'grass' || t === 'flying') ? 1.5 : 1;
}

// ---------- special balls ----------
const MOON_STONE_EVOLVERS = new Set([35, 39, 300, 517]); // Clefairy, Jigglypuff, Skitty, Munna lines
const ULTRA_BEASTS = new Set([793, 794, 795, 796, 797, 798, 799, 803, 804, 805, 806]);
export interface BallContext {
  turn: number; // 0 = first turn of the battle
  isNight: boolean; zone?: string;
  targetTypes: string[]; targetLevel: number; playerLevel: number;
  targetSpeciesId: number; alreadyCaught: boolean;
  targetStatus?: string; targetWeightHg?: number; targetBaseSpeed?: number;
  sameSpeciesAsActive?: boolean;
  activeGender?: string; targetGender?: string;
}
// Real conditional multiplier per ball; `base` is the item's stored power
// (admin-editable) used for plain balls.
export function ballMultiplier(ballId: string, base: number, ctx: BallContext): number {
  const t = ctx.targetTypes || [];
  switch (ballId) {
    case 'dusk-ball': return (ctx.isNight || ctx.zone === 'cave' || ctx.zone === 'haunted') ? 3 : 1;
    case 'quick-ball': return ctx.turn === 0 ? 5 : 1;
    case 'timer-ball': return Math.min(4, 1 + ctx.turn * 0.3);
    case 'repeat-ball': return ctx.alreadyCaught ? 3.5 : 1;
    case 'nest-ball': return Math.max(1, (41 - ctx.targetLevel) / 10);
    case 'net-ball': return t.includes('water') || t.includes('bug') ? 3.5 : 1;
    case 'dive-ball': return t.includes('water') || ctx.zone === 'lake' || ctx.zone === 'beach' ? 3.5 : 1;
    case 'lure-ball': return ctx.zone === 'lake' || ctx.zone === 'beach' ? 4 : 1;
    case 'moon-ball': return MOON_STONE_EVOLVERS.has(ctx.targetSpeciesId) ? 4 : 1;
    case 'fast-ball': return (ctx.targetBaseSpeed || 0) >= 100 ? 4 : 1;
    case 'heavy-ball': {
      const kg = (ctx.targetWeightHg || 0) / 10;
      return kg >= 300 ? 4 : kg >= 200 ? 3 : kg >= 100 ? 2 : 1;
    }
    case 'level-ball': {
      if (ctx.playerLevel >= ctx.targetLevel * 4) return 8;
      if (ctx.playerLevel >= ctx.targetLevel * 2) return 4;
      if (ctx.playerLevel > ctx.targetLevel) return 2;
      return 1;
    }
    case 'love-ball': {
      // Canonical: same species AND opposite genders.
      const opposite = (ctx.activeGender === 'male' && ctx.targetGender === 'female')
        || (ctx.activeGender === 'female' && ctx.targetGender === 'male');
      return ctx.sameSpeciesAsActive && opposite ? 8 : 1;
    }
    case 'dream-ball': return ctx.targetStatus === 'sleep' ? 4 : 1;
    case 'beast-ball': return ULTRA_BEASTS.has(ctx.targetSpeciesId) ? 5 : 0.1;
    case 'sport-ball': case 'safari-ball': case 'park-ball': return 1.5;
    case 'luxury-ball': case 'friend-ball': case 'heal-ball':
    case 'premier-ball': case 'cherish-ball': return 1;
    default: return base || 1;
  }
}
// Happiness a freshly caught pokemon starts with, by ball.
export function ballHappiness(ballId: string): number | null {
  if (ballId === 'friend-ball') return 200;
  if (ballId === 'luxury-ball') return 150;
  return null;
}

// ---------- shop services / boosts / premium / exchange ----------
export interface ExpansionConfig {
  flightPrice: number;
  exchangeSilverPerGold: number;
  clockEnabled: boolean;
  nightEffectsEnabled: boolean;
  pcExpansionPrice: number; pcExpansionSlots: number; pcBaseSlots: number;
  bagExpansionPrice: number; bagExpansionSlots: number; bagBaseSlots: number;
  marketExpansionPrice: number; marketExpansionSlots: number; marketBaseSlots: number;
  boostXpPrice: number; boostMoneyPrice: number; boostLuckPrice: number; boostFriendshipPrice: number;
  boostMultiplier: number;
  premium7Gold: number; premium30Gold: number;
  premiumDailySilver: number; premiumDailyGold: number;
}
export const DEFAULT_EXPANSION: ExpansionConfig = {
  flightPrice: 200,
  exchangeSilverPerGold: 1000,
  clockEnabled: true,
  nightEffectsEnabled: true,
  pcExpansionPrice: 5000, pcExpansionSlots: 60, pcBaseSlots: 300,
  bagExpansionPrice: 3000, bagExpansionSlots: 200, bagBaseSlots: 999,
  marketExpansionPrice: 4000, marketExpansionSlots: 5, marketBaseSlots: 10,
  boostXpPrice: 2500, boostMoneyPrice: 2500, boostLuckPrice: 3000, boostFriendshipPrice: 1500,
  boostMultiplier: 2,
  premium7Gold: 50, premium30Gold: 150,
  premiumDailySilver: 1000, premiumDailyGold: 2,
};
export function sanitizeExpansion(input: any): ExpansionConfig {
  const out: any = { ...DEFAULT_EXPANSION };
  for (const k of Object.keys(DEFAULT_EXPANSION) as (keyof ExpansionConfig)[]) {
    const v = input?.[k];
    if (typeof DEFAULT_EXPANSION[k] === 'boolean') { if (v !== undefined) out[k] = v !== false; continue; }
    const n = Number(v);
    if (Number.isFinite(n)) out[k] = k === 'boostMultiplier'
      ? Math.max(1, Math.min(10, Math.round(n * 100) / 100))
      : Math.max(0, Math.min(1000000, Math.round(n)));
  }
  if (out.exchangeSilverPerGold < 1) out.exchangeSilverPerGold = 1;
  return out;
}
export const BOOST_KINDS = ['xp', 'money', 'luck', 'friendship'] as const;
export type BoostKind = typeof BOOST_KINDS[number];
export const BOOST_HE: Record<string, string> = {
  xp: 'בוסט XP', money: 'בוסט כסף', luck: 'בוסט מזל ונדירות', friendship: 'בוסט חברות',
};
export const boostPrice = (cfg: ExpansionConfig, kind: string) =>
  kind === 'xp' ? cfg.boostXpPrice : kind === 'money' ? cfg.boostMoneyPrice
    : kind === 'luck' ? cfg.boostLuckPrice : cfg.boostFriendshipPrice;
export { REGIONS };
