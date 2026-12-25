// Permanent item-driven form changes: hold/use the item, the Pokemon takes
// the form (stats/types below) until the item is removed. Generated and
// verified against PokeAPI (2026-12-25): every form's types/base stats come
// from pokemon/{formName} (mega/primal cross-checked against forms.ts
// SPECIAL_FORMS — identical), and every item slug was checked against the
// PokeAPI item list, so mega-stone names are canonical, including the
// Legends: Z-A stones (clefablite, dragoninite, raichunite-x, absolite-z,
// ...). Exceptions, documented per entry in `note`:
//   - rayquazite does not exist in the games (Mega Rayquaza needs the move
//     Dragon Ascent); invented here so every mega comes from a stone.
//   - Rotom appliances are separate items here (rotom-heat, ...); the games
//     have one canonical Rotom Catalog item.
//   - One item can map to several entries (meteorite x3, dna-splicers x2,
//     reins-of-unity x2, reveal-glass x4, meowsticite/magearnite x2,
//     tatsugirinite x3) — FORM_CHANGES_BY_ITEM therefore returns arrays.
// Arceus plates / Silvally memories / Genesect drives: PokeAPI has these
// only as pokemon-form, not pokemon (stats identical to the base species;
// only the type changes — for Genesect not even that, just Techno Blast's
// type). Their formId is a pokemon-form id (formIdKind: 'pokemon-form'), a
// separate namespace that COLLIDES with pokemon ids (arceus-fire form 10046
// == scizor-mega pokemon 10046): never use it as a sprite/pokemon id. The
// type-coloured sprite (Arceus wheel, Silvally crest, Genesect drive) lives
// under a string key instead: sprites/pokemon/{speciesId}-{suffix}.png and
// other/showdown/{speciesId}-{suffix}.gif (verified 200 for all 38 forms,
// front/back/shiny + artwork) — see formSpriteKey().
// Not item-driven, deliberately absent (see NON_ITEM_FORMS): Terapagos
// (Terastal), Keldeo Resolute (Secret Sword), Meloetta Pirouette (Relic
// Song), Kubfu/Urshifu (evolution), and battle-only forms (Cramorant,
// Darmanitan Zen, Morpeko, Wishiwashi School, Minior, Castform, Cherrim,
// Aegislash, Mimikyu, Eiscue). Also out of scope: Dialga/Palkia Origin
// (adamant-crystal / lustrous-globe, PLA), Ogerpon's teal-mask (its base
// form, no change), legend-plate / blank-plate (not type plates).
export interface FormChange {
  itemId: string;
  itemEn: string;
  itemHe: string;
  speciesId: number;
  formId: number;
  formName: string;
  kind: 'mega' | 'primal' | 'plate' | 'form';
  types: string[];
  base: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
  /** 'pokemon-form' only for plates/memories/drives; absent = pokemon id. */
  formIdKind?: 'pokemon-form';
  note?: string;
}

// Forms whose ability differs from the base species in a way that
// matters on switch-in (weather setters / primal weather). Without
// this a Primal Kyogre kept plain Drizzle and Mega Charizard Y kept
// Blaze, so their entry weather never fired.
export const FORM_ABILITY_OVERRIDES: Record<string, string[]> = {
  'kyogre-primal': ['primordial-sea'],
  'groudon-primal': ['desolate-land'],
  'rayquaza-mega': ['delta-stream'],
  'charizard-mega-y': ['drought'],
  'tyranitar-mega': ['sand-stream'],
  'abomasnow-mega': ['snow-warning'],
  'manectric-mega': ['intimidate'],
  'alakazam-mega': ['trace'],
};
export const FORM_CHANGES: FormChange[] = [
  // --- Mega stones (one dedicated stone per mega form) ---
  { itemId: 'venusaurite', itemEn: 'Venusaurite', itemHe: 'אבן מגה Venusaur', speciesId: 3, formId: 10033, formName: 'venusaur-mega', kind: 'mega', types: ['grass', 'poison'], base: { hp: 80, atk: 100, def: 123, spa: 122, spd: 120, spe: 80 } },
  { itemId: 'charizardite-x', itemEn: 'Charizardite X', itemHe: 'אבן מגה Charizard X', speciesId: 6, formId: 10034, formName: 'charizard-mega-x', kind: 'mega', types: ['fire', 'dragon'], base: { hp: 78, atk: 130, def: 111, spa: 130, spd: 85, spe: 100 } },
  { itemId: 'charizardite-y', itemEn: 'Charizardite Y', itemHe: 'אבן מגה Charizard Y', speciesId: 6, formId: 10035, formName: 'charizard-mega-y', kind: 'mega', types: ['fire', 'flying'], base: { hp: 78, atk: 104, def: 78, spa: 159, spd: 115, spe: 100 } },
  { itemId: 'blastoisinite', itemEn: 'Blastoisinite', itemHe: 'אבן מגה Blastoise', speciesId: 9, formId: 10036, formName: 'blastoise-mega', kind: 'mega', types: ['water'], base: { hp: 79, atk: 103, def: 120, spa: 135, spd: 115, spe: 78 } },
  { itemId: 'alakazite', itemEn: 'Alakazite', itemHe: 'אבן מגה Alakazam', speciesId: 65, formId: 10037, formName: 'alakazam-mega', kind: 'mega', types: ['psychic'], base: { hp: 55, atk: 50, def: 65, spa: 175, spd: 105, spe: 150 } },
  { itemId: 'gengarite', itemEn: 'Gengarite', itemHe: 'אבן מגה Gengar', speciesId: 94, formId: 10038, formName: 'gengar-mega', kind: 'mega', types: ['ghost', 'poison'], base: { hp: 60, atk: 65, def: 80, spa: 170, spd: 95, spe: 130 } },
  { itemId: 'kangaskhanite', itemEn: 'Kangaskhanite', itemHe: 'אבן מגה Kangaskhan', speciesId: 115, formId: 10039, formName: 'kangaskhan-mega', kind: 'mega', types: ['normal'], base: { hp: 105, atk: 125, def: 100, spa: 60, spd: 100, spe: 100 } },
  { itemId: 'pinsirite', itemEn: 'Pinsirite', itemHe: 'אבן מגה Pinsir', speciesId: 127, formId: 10040, formName: 'pinsir-mega', kind: 'mega', types: ['bug', 'flying'], base: { hp: 65, atk: 155, def: 120, spa: 65, spd: 90, spe: 105 } },
  { itemId: 'gyaradosite', itemEn: 'Gyaradosite', itemHe: 'אבן מגה Gyarados', speciesId: 130, formId: 10041, formName: 'gyarados-mega', kind: 'mega', types: ['water', 'dark'], base: { hp: 95, atk: 155, def: 109, spa: 70, spd: 130, spe: 81 } },
  { itemId: 'aerodactylite', itemEn: 'Aerodactylite', itemHe: 'אבן מגה Aerodactyl', speciesId: 142, formId: 10042, formName: 'aerodactyl-mega', kind: 'mega', types: ['rock', 'flying'], base: { hp: 80, atk: 135, def: 85, spa: 70, spd: 95, spe: 150 } },
  { itemId: 'mewtwonite-x', itemEn: 'Mewtwonite X', itemHe: 'אבן מגה Mewtwo X', speciesId: 150, formId: 10043, formName: 'mewtwo-mega-x', kind: 'mega', types: ['psychic', 'fighting'], base: { hp: 106, atk: 190, def: 100, spa: 154, spd: 100, spe: 130 } },
  { itemId: 'mewtwonite-y', itemEn: 'Mewtwonite Y', itemHe: 'אבן מגה Mewtwo Y', speciesId: 150, formId: 10044, formName: 'mewtwo-mega-y', kind: 'mega', types: ['psychic'], base: { hp: 106, atk: 150, def: 70, spa: 194, spd: 120, spe: 140 } },
  { itemId: 'ampharosite', itemEn: 'Ampharosite', itemHe: 'אבן מגה Ampharos', speciesId: 181, formId: 10045, formName: 'ampharos-mega', kind: 'mega', types: ['electric', 'dragon'], base: { hp: 90, atk: 95, def: 105, spa: 165, spd: 110, spe: 45 } },
  { itemId: 'scizorite', itemEn: 'Scizorite', itemHe: 'אבן מגה Scizor', speciesId: 212, formId: 10046, formName: 'scizor-mega', kind: 'mega', types: ['bug', 'steel'], base: { hp: 70, atk: 150, def: 140, spa: 65, spd: 100, spe: 75 } },
  { itemId: 'heracronite', itemEn: 'Heracronite', itemHe: 'אבן מגה Heracross', speciesId: 214, formId: 10047, formName: 'heracross-mega', kind: 'mega', types: ['bug', 'fighting'], base: { hp: 80, atk: 185, def: 115, spa: 40, spd: 105, spe: 75 } },
  { itemId: 'houndoominite', itemEn: 'Houndoominite', itemHe: 'אבן מגה Houndoom', speciesId: 229, formId: 10048, formName: 'houndoom-mega', kind: 'mega', types: ['dark', 'fire'], base: { hp: 75, atk: 90, def: 90, spa: 140, spd: 90, spe: 115 } },
  { itemId: 'tyranitarite', itemEn: 'Tyranitarite', itemHe: 'אבן מגה Tyranitar', speciesId: 248, formId: 10049, formName: 'tyranitar-mega', kind: 'mega', types: ['rock', 'dark'], base: { hp: 100, atk: 164, def: 150, spa: 95, spd: 120, spe: 71 } },
  { itemId: 'blazikenite', itemEn: 'Blazikenite', itemHe: 'אבן מגה Blaziken', speciesId: 257, formId: 10050, formName: 'blaziken-mega', kind: 'mega', types: ['fire', 'fighting'], base: { hp: 80, atk: 160, def: 80, spa: 130, spd: 80, spe: 100 } },
  { itemId: 'gardevoirite', itemEn: 'Gardevoirite', itemHe: 'אבן מגה Gardevoir', speciesId: 282, formId: 10051, formName: 'gardevoir-mega', kind: 'mega', types: ['psychic', 'fairy'], base: { hp: 68, atk: 85, def: 65, spa: 165, spd: 135, spe: 100 } },
  { itemId: 'mawilite', itemEn: 'Mawilite', itemHe: 'אבן מגה Mawile', speciesId: 303, formId: 10052, formName: 'mawile-mega', kind: 'mega', types: ['steel', 'fairy'], base: { hp: 50, atk: 105, def: 125, spa: 55, spd: 95, spe: 50 } },
  { itemId: 'aggronite', itemEn: 'Aggronite', itemHe: 'אבן מגה Aggron', speciesId: 306, formId: 10053, formName: 'aggron-mega', kind: 'mega', types: ['steel'], base: { hp: 70, atk: 140, def: 230, spa: 60, spd: 80, spe: 50 } },
  { itemId: 'medichamite', itemEn: 'Medichamite', itemHe: 'אבן מגה Medicham', speciesId: 308, formId: 10054, formName: 'medicham-mega', kind: 'mega', types: ['fighting', 'psychic'], base: { hp: 60, atk: 100, def: 85, spa: 80, spd: 85, spe: 100 } },
  { itemId: 'manectite', itemEn: 'Manectite', itemHe: 'אבן מגה Manectric', speciesId: 310, formId: 10055, formName: 'manectric-mega', kind: 'mega', types: ['electric'], base: { hp: 70, atk: 75, def: 80, spa: 135, spd: 80, spe: 135 } },
  { itemId: 'banettite', itemEn: 'Banettite', itemHe: 'אבן מגה Banette', speciesId: 354, formId: 10056, formName: 'banette-mega', kind: 'mega', types: ['ghost'], base: { hp: 64, atk: 165, def: 75, spa: 93, spd: 83, spe: 75 } },
  { itemId: 'absolite', itemEn: 'Absolite', itemHe: 'אבן מגה Absol', speciesId: 359, formId: 10057, formName: 'absol-mega', kind: 'mega', types: ['dark'], base: { hp: 65, atk: 150, def: 60, spa: 115, spd: 60, spe: 115 } },
  { itemId: 'garchompite', itemEn: 'Garchompite', itemHe: 'אבן מגה Garchomp', speciesId: 445, formId: 10058, formName: 'garchomp-mega', kind: 'mega', types: ['dragon', 'ground'], base: { hp: 108, atk: 170, def: 115, spa: 120, spd: 95, spe: 92 } },
  { itemId: 'lucarionite', itemEn: 'Lucarionite', itemHe: 'אבן מגה Lucario', speciesId: 448, formId: 10059, formName: 'lucario-mega', kind: 'mega', types: ['fighting', 'steel'], base: { hp: 70, atk: 145, def: 88, spa: 140, spd: 70, spe: 112 } },
  { itemId: 'abomasite', itemEn: 'Abomasite', itemHe: 'אבן מגה Abomasnow', speciesId: 460, formId: 10060, formName: 'abomasnow-mega', kind: 'mega', types: ['grass', 'ice'], base: { hp: 90, atk: 132, def: 105, spa: 132, spd: 105, spe: 30 } },
  { itemId: 'latiasite', itemEn: 'Latiasite', itemHe: 'אבן מגה Latias', speciesId: 380, formId: 10062, formName: 'latias-mega', kind: 'mega', types: ['dragon', 'psychic'], base: { hp: 80, atk: 100, def: 120, spa: 140, spd: 150, spe: 110 } },
  { itemId: 'latiosite', itemEn: 'Latiosite', itemHe: 'אבן מגה Latios', speciesId: 381, formId: 10063, formName: 'latios-mega', kind: 'mega', types: ['dragon', 'psychic'], base: { hp: 80, atk: 130, def: 100, spa: 160, spd: 120, spe: 110 } },
  { itemId: 'swampertite', itemEn: 'Swampertite', itemHe: 'אבן מגה Swampert', speciesId: 260, formId: 10064, formName: 'swampert-mega', kind: 'mega', types: ['water', 'ground'], base: { hp: 100, atk: 150, def: 110, spa: 95, spd: 110, spe: 70 } },
  { itemId: 'sceptilite', itemEn: 'Sceptilite', itemHe: 'אבן מגה Sceptile', speciesId: 254, formId: 10065, formName: 'sceptile-mega', kind: 'mega', types: ['grass', 'dragon'], base: { hp: 70, atk: 110, def: 75, spa: 145, spd: 85, spe: 145 } },
  { itemId: 'sablenite', itemEn: 'Sablenite', itemHe: 'אבן מגה Sableye', speciesId: 302, formId: 10066, formName: 'sableye-mega', kind: 'mega', types: ['dark', 'ghost'], base: { hp: 50, atk: 85, def: 125, spa: 85, spd: 115, spe: 20 } },
  { itemId: 'altarianite', itemEn: 'Altarianite', itemHe: 'אבן מגה Altaria', speciesId: 334, formId: 10067, formName: 'altaria-mega', kind: 'mega', types: ['dragon', 'fairy'], base: { hp: 75, atk: 110, def: 110, spa: 110, spd: 105, spe: 80 } },
  { itemId: 'galladite', itemEn: 'Galladite', itemHe: 'אבן מגה Gallade', speciesId: 475, formId: 10068, formName: 'gallade-mega', kind: 'mega', types: ['psychic', 'fighting'], base: { hp: 68, atk: 165, def: 95, spa: 65, spd: 115, spe: 110 } },
  { itemId: 'audinite', itemEn: 'Audinite', itemHe: 'אבן מגה Audino', speciesId: 531, formId: 10069, formName: 'audino-mega', kind: 'mega', types: ['normal', 'fairy'], base: { hp: 103, atk: 60, def: 126, spa: 80, spd: 126, spe: 50 } },
  { itemId: 'sharpedonite', itemEn: 'Sharpedonite', itemHe: 'אבן מגה Sharpedo', speciesId: 319, formId: 10070, formName: 'sharpedo-mega', kind: 'mega', types: ['water', 'dark'], base: { hp: 70, atk: 140, def: 70, spa: 110, spd: 65, spe: 105 } },
  { itemId: 'slowbronite', itemEn: 'Slowbronite', itemHe: 'אבן מגה Slowbro', speciesId: 80, formId: 10071, formName: 'slowbro-mega', kind: 'mega', types: ['water', 'psychic'], base: { hp: 95, atk: 75, def: 180, spa: 130, spd: 80, spe: 30 } },
  { itemId: 'steelixite', itemEn: 'Steelixite', itemHe: 'אבן מגה Steelix', speciesId: 208, formId: 10072, formName: 'steelix-mega', kind: 'mega', types: ['steel', 'ground'], base: { hp: 75, atk: 125, def: 230, spa: 55, spd: 95, spe: 30 } },
  { itemId: 'pidgeotite', itemEn: 'Pidgeotite', itemHe: 'אבן מגה Pidgeot', speciesId: 18, formId: 10073, formName: 'pidgeot-mega', kind: 'mega', types: ['normal', 'flying'], base: { hp: 83, atk: 80, def: 80, spa: 135, spd: 80, spe: 121 } },
  { itemId: 'glalitite', itemEn: 'Glalitite', itemHe: 'אבן מגה Glalie', speciesId: 362, formId: 10074, formName: 'glalie-mega', kind: 'mega', types: ['ice'], base: { hp: 80, atk: 120, def: 80, spa: 120, spd: 80, spe: 100 } },
  { itemId: 'diancite', itemEn: 'Diancite', itemHe: 'אבן מגה Diancie', speciesId: 719, formId: 10075, formName: 'diancie-mega', kind: 'mega', types: ['rock', 'fairy'], base: { hp: 50, atk: 160, def: 110, spa: 160, spd: 110, spe: 110 } },
  { itemId: 'metagrossite', itemEn: 'Metagrossite', itemHe: 'אבן מגה Metagross', speciesId: 376, formId: 10076, formName: 'metagross-mega', kind: 'mega', types: ['steel', 'psychic'], base: { hp: 80, atk: 145, def: 150, spa: 105, spd: 110, spe: 110 } },
  { itemId: 'rayquazite', itemEn: 'Rayquazite', itemHe: 'אבן מגה Rayquaza', speciesId: 384, formId: 10079, formName: 'rayquaza-mega', kind: 'mega', types: ['dragon', 'flying'], base: { hp: 105, atk: 180, def: 100, spa: 180, spd: 100, spe: 115 }, note: 'אין אבן קנונית: במשחקים Rayquaza מתמגה עם המהלך Dragon Ascent; האבן הומצאה לפי הכלל שכל מגה מגיעה מאבן.' },
  { itemId: 'cameruptite', itemEn: 'Cameruptite', itemHe: 'אבן מגה Camerupt', speciesId: 323, formId: 10087, formName: 'camerupt-mega', kind: 'mega', types: ['fire', 'ground'], base: { hp: 70, atk: 120, def: 100, spa: 145, spd: 105, spe: 20 } },
  { itemId: 'lopunnite', itemEn: 'Lopunnite', itemHe: 'אבן מגה Lopunny', speciesId: 428, formId: 10088, formName: 'lopunny-mega', kind: 'mega', types: ['normal', 'fighting'], base: { hp: 65, atk: 136, def: 94, spa: 54, spd: 96, spe: 135 } },
  { itemId: 'salamencite', itemEn: 'Salamencite', itemHe: 'אבן מגה Salamence', speciesId: 373, formId: 10089, formName: 'salamence-mega', kind: 'mega', types: ['dragon', 'flying'], base: { hp: 95, atk: 145, def: 130, spa: 120, spd: 90, spe: 120 } },
  { itemId: 'beedrillite', itemEn: 'Beedrillite', itemHe: 'אבן מגה Beedrill', speciesId: 15, formId: 10090, formName: 'beedrill-mega', kind: 'mega', types: ['bug', 'poison'], base: { hp: 65, atk: 150, def: 40, spa: 15, spd: 80, spe: 145 } },
  { itemId: 'clefablite', itemEn: 'Clefablite', itemHe: 'אבן מגה Clefable', speciesId: 36, formId: 10278, formName: 'clefable-mega', kind: 'mega', types: ['fairy', 'flying'], base: { hp: 95, atk: 80, def: 93, spa: 135, spd: 110, spe: 70 } },
  { itemId: 'victreebelite', itemEn: 'Victreebelite', itemHe: 'אבן מגה Victreebel', speciesId: 71, formId: 10279, formName: 'victreebel-mega', kind: 'mega', types: ['grass', 'poison'], base: { hp: 80, atk: 125, def: 85, spa: 135, spd: 95, spe: 70 } },
  { itemId: 'starminite', itemEn: 'Starminite', itemHe: 'אבן מגה Starmie', speciesId: 121, formId: 10280, formName: 'starmie-mega', kind: 'mega', types: ['water', 'psychic'], base: { hp: 60, atk: 100, def: 105, spa: 130, spd: 105, spe: 120 } },
  { itemId: 'dragoninite', itemEn: 'Dragoninite', itemHe: 'אבן מגה Dragonite', speciesId: 149, formId: 10281, formName: 'dragonite-mega', kind: 'mega', types: ['dragon', 'flying'], base: { hp: 91, atk: 124, def: 115, spa: 145, spd: 125, spe: 100 } },
  { itemId: 'meganiumite', itemEn: 'Meganiumite', itemHe: 'אבן מגה Meganium', speciesId: 154, formId: 10282, formName: 'meganium-mega', kind: 'mega', types: ['grass', 'fairy'], base: { hp: 80, atk: 92, def: 115, spa: 143, spd: 115, spe: 80 } },
  { itemId: 'feraligite', itemEn: 'Feraligite', itemHe: 'אבן מגה Feraligatr', speciesId: 160, formId: 10283, formName: 'feraligatr-mega', kind: 'mega', types: ['water', 'dragon'], base: { hp: 85, atk: 160, def: 125, spa: 89, spd: 93, spe: 78 } },
  { itemId: 'skarmorite', itemEn: 'Skarmorite', itemHe: 'אבן מגה Skarmory', speciesId: 227, formId: 10284, formName: 'skarmory-mega', kind: 'mega', types: ['steel', 'flying'], base: { hp: 65, atk: 140, def: 110, spa: 40, spd: 100, spe: 110 } },
  { itemId: 'froslassite', itemEn: 'Froslassite', itemHe: 'אבן מגה Froslass', speciesId: 478, formId: 10285, formName: 'froslass-mega', kind: 'mega', types: ['ice', 'ghost'], base: { hp: 70, atk: 80, def: 70, spa: 140, spd: 100, spe: 120 } },
  { itemId: 'emboarite', itemEn: 'Emboarite', itemHe: 'אבן מגה Emboar', speciesId: 500, formId: 10286, formName: 'emboar-mega', kind: 'mega', types: ['fire', 'fighting'], base: { hp: 110, atk: 148, def: 75, spa: 110, spd: 110, spe: 75 } },
  { itemId: 'excadrite', itemEn: 'Excadrite', itemHe: 'אבן מגה Excadrill', speciesId: 530, formId: 10287, formName: 'excadrill-mega', kind: 'mega', types: ['ground', 'steel'], base: { hp: 110, atk: 165, def: 100, spa: 65, spd: 65, spe: 103 } },
  { itemId: 'scolipite', itemEn: 'Scolipite', itemHe: 'אבן מגה Scolipede', speciesId: 545, formId: 10288, formName: 'scolipede-mega', kind: 'mega', types: ['bug', 'poison'], base: { hp: 60, atk: 140, def: 149, spa: 75, spd: 99, spe: 62 } },
  { itemId: 'scraftinite', itemEn: 'Scraftinite', itemHe: 'אבן מגה Scrafty', speciesId: 560, formId: 10289, formName: 'scrafty-mega', kind: 'mega', types: ['dark', 'fighting'], base: { hp: 65, atk: 130, def: 135, spa: 55, spd: 135, spe: 68 } },
  { itemId: 'eelektrossite', itemEn: 'Eelektrossite', itemHe: 'אבן מגה Eelektross', speciesId: 604, formId: 10290, formName: 'eelektross-mega', kind: 'mega', types: ['electric'], base: { hp: 85, atk: 145, def: 80, spa: 135, spd: 90, spe: 80 } },
  { itemId: 'chandelurite', itemEn: 'Chandelurite', itemHe: 'אבן מגה Chandelure', speciesId: 609, formId: 10291, formName: 'chandelure-mega', kind: 'mega', types: ['ghost', 'fire'], base: { hp: 60, atk: 75, def: 110, spa: 175, spd: 110, spe: 90 } },
  { itemId: 'chesnaughtite', itemEn: 'Chesnaughtite', itemHe: 'אבן מגה Chesnaught', speciesId: 652, formId: 10292, formName: 'chesnaught-mega', kind: 'mega', types: ['grass', 'fighting'], base: { hp: 88, atk: 137, def: 172, spa: 74, spd: 115, spe: 44 } },
  { itemId: 'delphoxite', itemEn: 'Delphoxite', itemHe: 'אבן מגה Delphox', speciesId: 655, formId: 10293, formName: 'delphox-mega', kind: 'mega', types: ['fire', 'psychic'], base: { hp: 75, atk: 69, def: 72, spa: 159, spd: 125, spe: 134 } },
  { itemId: 'greninjite', itemEn: 'Greninjite', itemHe: 'אבן מגה Greninja', speciesId: 658, formId: 10294, formName: 'greninja-mega', kind: 'mega', types: ['water', 'dark'], base: { hp: 72, atk: 125, def: 77, spa: 133, spd: 81, spe: 142 } },
  { itemId: 'pyroarite', itemEn: 'Pyroarite', itemHe: 'אבן מגה Pyroar', speciesId: 668, formId: 10295, formName: 'pyroar-mega', kind: 'mega', types: ['fire', 'normal'], base: { hp: 86, atk: 88, def: 92, spa: 129, spd: 86, spe: 126 } },
  { itemId: 'floettite', itemEn: 'Floettite', itemHe: 'אבן מגה Floette', speciesId: 670, formId: 10296, formName: 'floette-mega', kind: 'mega', types: ['fairy'], base: { hp: 74, atk: 85, def: 87, spa: 155, spd: 148, spe: 102 } },
  { itemId: 'malamarite', itemEn: 'Malamarite', itemHe: 'אבן מגה Malamar', speciesId: 687, formId: 10297, formName: 'malamar-mega', kind: 'mega', types: ['dark', 'psychic'], base: { hp: 86, atk: 102, def: 88, spa: 98, spd: 120, spe: 88 } },
  { itemId: 'barbaracite', itemEn: 'Barbaracite', itemHe: 'אבן מגה Barbaracle', speciesId: 689, formId: 10298, formName: 'barbaracle-mega', kind: 'mega', types: ['rock', 'fighting'], base: { hp: 72, atk: 140, def: 130, spa: 64, spd: 106, spe: 88 } },
  { itemId: 'dragalgite', itemEn: 'Dragalgite', itemHe: 'אבן מגה Dragalge', speciesId: 691, formId: 10299, formName: 'dragalge-mega', kind: 'mega', types: ['poison', 'dragon'], base: { hp: 65, atk: 85, def: 105, spa: 132, spd: 163, spe: 44 } },
  { itemId: 'hawluchanite', itemEn: 'Hawluchanite', itemHe: 'אבן מגה Hawlucha', speciesId: 701, formId: 10300, formName: 'hawlucha-mega', kind: 'mega', types: ['fighting', 'flying'], base: { hp: 78, atk: 137, def: 100, spa: 74, spd: 93, spe: 118 } },
  { itemId: 'zygardite', itemEn: 'Zygardite', itemHe: 'אבן מגה Zygarde', speciesId: 718, formId: 10301, formName: 'zygarde-mega', kind: 'mega', types: ['dragon', 'ground'], base: { hp: 216, atk: 70, def: 91, spa: 216, spd: 85, spe: 100 } },
  { itemId: 'drampanite', itemEn: 'Drampanite', itemHe: 'אבן מגה Drampa', speciesId: 780, formId: 10302, formName: 'drampa-mega', kind: 'mega', types: ['normal', 'dragon'], base: { hp: 78, atk: 85, def: 110, spa: 160, spd: 116, spe: 36 } },
  { itemId: 'falinksite', itemEn: 'Falinksite', itemHe: 'אבן מגה Falinks', speciesId: 870, formId: 10303, formName: 'falinks-mega', kind: 'mega', types: ['fighting'], base: { hp: 65, atk: 135, def: 135, spa: 70, spd: 65, spe: 100 } },
  { itemId: 'raichunite-x', itemEn: 'Raichunite X', itemHe: 'אבן מגה Raichu X', speciesId: 26, formId: 10304, formName: 'raichu-mega-x', kind: 'mega', types: ['electric'], base: { hp: 60, atk: 135, def: 95, spa: 90, spd: 95, spe: 110 } },
  { itemId: 'raichunite-y', itemEn: 'Raichunite Y', itemHe: 'אבן מגה Raichu Y', speciesId: 26, formId: 10305, formName: 'raichu-mega-y', kind: 'mega', types: ['electric'], base: { hp: 60, atk: 100, def: 55, spa: 160, spd: 80, spe: 130 } },
  { itemId: 'chimechite', itemEn: 'Chimechite', itemHe: 'אבן מגה Chimecho', speciesId: 358, formId: 10306, formName: 'chimecho-mega', kind: 'mega', types: ['psychic', 'steel'], base: { hp: 75, atk: 50, def: 110, spa: 135, spd: 120, spe: 65 } },
  { itemId: 'absolite-z', itemEn: 'Absolite Z', itemHe: 'אבן מגה Absol Z', speciesId: 359, formId: 10307, formName: 'absol-mega-z', kind: 'mega', types: ['dark', 'ghost'], base: { hp: 65, atk: 154, def: 60, spa: 75, spd: 60, spe: 151 } },
  { itemId: 'staraptite', itemEn: 'Staraptite', itemHe: 'אבן מגה Staraptor', speciesId: 398, formId: 10308, formName: 'staraptor-mega', kind: 'mega', types: ['fighting', 'flying'], base: { hp: 85, atk: 140, def: 100, spa: 60, spd: 90, spe: 110 } },
  { itemId: 'garchompite-z', itemEn: 'Garchompite Z', itemHe: 'אבן מגה Garchomp Z', speciesId: 445, formId: 10309, formName: 'garchomp-mega-z', kind: 'mega', types: ['dragon'], base: { hp: 108, atk: 130, def: 85, spa: 141, spd: 85, spe: 151 } },
  { itemId: 'lucarionite-z', itemEn: 'Lucarionite Z', itemHe: 'אבן מגה Lucario Z', speciesId: 448, formId: 10310, formName: 'lucario-mega-z', kind: 'mega', types: ['fighting', 'steel'], base: { hp: 70, atk: 100, def: 70, spa: 164, spd: 70, spe: 151 } },
  { itemId: 'heatranite', itemEn: 'Heatranite', itemHe: 'אבן מגה Heatran', speciesId: 485, formId: 10311, formName: 'heatran-mega', kind: 'mega', types: ['fire', 'steel'], base: { hp: 91, atk: 120, def: 106, spa: 175, spd: 141, spe: 67 } },
  { itemId: 'darkranite', itemEn: 'Darkranite', itemHe: 'אבן מגה Darkrai', speciesId: 491, formId: 10312, formName: 'darkrai-mega', kind: 'mega', types: ['dark'], base: { hp: 70, atk: 120, def: 130, spa: 165, spd: 130, spe: 85 } },
  { itemId: 'golurkite', itemEn: 'Golurkite', itemHe: 'אבן מגה Golurk', speciesId: 623, formId: 10313, formName: 'golurk-mega', kind: 'mega', types: ['ground', 'ghost'], base: { hp: 89, atk: 159, def: 105, spa: 70, spd: 105, spe: 55 } },
  { itemId: 'meowsticite', itemEn: 'Meowsticite', itemHe: 'אבן מגה Meowstic', speciesId: 678, formId: 10314, formName: 'meowstic-male-mega', kind: 'mega', types: ['psychic'], base: { hp: 74, atk: 48, def: 76, spa: 143, spd: 101, spe: 124 }, note: 'אותה אבן לשתי צורות Meowstic (זכר/נקבה).' },
  { itemId: 'crabominite', itemEn: 'Crabominite', itemHe: 'אבן מגה Crabominable', speciesId: 740, formId: 10315, formName: 'crabominable-mega', kind: 'mega', types: ['fighting', 'ice'], base: { hp: 97, atk: 157, def: 122, spa: 62, spd: 107, spe: 33 } },
  { itemId: 'golisopite', itemEn: 'Golisopite', itemHe: 'אבן מגה Golisopod', speciesId: 768, formId: 10316, formName: 'golisopod-mega', kind: 'mega', types: ['bug', 'steel'], base: { hp: 75, atk: 150, def: 175, spa: 70, spd: 120, spe: 40 } },
  { itemId: 'magearnite', itemEn: 'Magearnite', itemHe: 'אבן מגה Magearna', speciesId: 801, formId: 10317, formName: 'magearna-mega', kind: 'mega', types: ['steel', 'fairy'], base: { hp: 80, atk: 125, def: 115, spa: 170, spd: 115, spe: 95 } },
  { itemId: 'magearnite', itemEn: 'Magearnite', itemHe: 'אבן מגה Magearna', speciesId: 801, formId: 10318, formName: 'magearna-original-mega', kind: 'mega', types: ['steel', 'fairy'], base: { hp: 80, atk: 125, def: 115, spa: 170, spd: 115, spe: 95 }, note: 'אותה אבן כמו Magearna הרגילה.' },
  { itemId: 'zeraorite', itemEn: 'Zeraorite', itemHe: 'אבן מגה Zeraora', speciesId: 807, formId: 10319, formName: 'zeraora-mega', kind: 'mega', types: ['electric'], base: { hp: 88, atk: 157, def: 75, spa: 147, spd: 80, spe: 153 } },
  { itemId: 'scovillainite', itemEn: 'Scovillainite', itemHe: 'אבן מגה Scovillain', speciesId: 952, formId: 10320, formName: 'scovillain-mega', kind: 'mega', types: ['grass', 'fire'], base: { hp: 65, atk: 138, def: 85, spa: 138, spd: 85, spe: 75 } },
  { itemId: 'glimmoranite', itemEn: 'Glimmoranite', itemHe: 'אבן מגה Glimmora', speciesId: 970, formId: 10321, formName: 'glimmora-mega', kind: 'mega', types: ['rock', 'poison'], base: { hp: 83, atk: 90, def: 105, spa: 150, spd: 96, spe: 101 } },
  { itemId: 'tatsugirinite', itemEn: 'Tatsugirinite', itemHe: 'אבן מגה Tatsugiri', speciesId: 978, formId: 10322, formName: 'tatsugiri-curly-mega', kind: 'mega', types: ['dragon', 'water'], base: { hp: 68, atk: 65, def: 90, spa: 135, spd: 125, spe: 92 }, note: 'אותה אבן לשלוש צורות Tatsugiri.' },
  { itemId: 'tatsugirinite', itemEn: 'Tatsugirinite', itemHe: 'אבן מגה Tatsugiri', speciesId: 978, formId: 10323, formName: 'tatsugiri-droopy-mega', kind: 'mega', types: ['dragon', 'water'], base: { hp: 68, atk: 65, def: 90, spa: 135, spd: 125, spe: 92 }, note: 'אותה אבן לשלוש צורות Tatsugiri.' },
  { itemId: 'tatsugirinite', itemEn: 'Tatsugirinite', itemHe: 'אבן מגה Tatsugiri', speciesId: 978, formId: 10324, formName: 'tatsugiri-stretchy-mega', kind: 'mega', types: ['dragon', 'water'], base: { hp: 68, atk: 65, def: 90, spa: 135, spd: 125, spe: 92 }, note: 'אותה אבן לשלוש צורות Tatsugiri.' },
  { itemId: 'baxcalibrite', itemEn: 'Baxcalibrite', itemHe: 'אבן מגה Baxcalibur', speciesId: 998, formId: 10325, formName: 'baxcalibur-mega', kind: 'mega', types: ['dragon', 'ice'], base: { hp: 115, atk: 175, def: 117, spa: 105, spd: 101, spe: 87 } },
  { itemId: 'meowsticite', itemEn: 'Meowsticite', itemHe: 'אבן מגה Meowstic', speciesId: 678, formId: 10326, formName: 'meowstic-female-mega', kind: 'mega', types: ['psychic'], base: { hp: 74, atk: 48, def: 76, spa: 143, spd: 101, spe: 124 }, note: 'אותה אבן לשתי צורות Meowstic (זכר/נקבה).' },
  // --- Primal Reversion orbs ---
  { itemId: 'blue-orb', itemEn: 'Blue Orb', itemHe: 'כדור כחול', speciesId: 382, formId: 10077, formName: 'kyogre-primal', kind: 'primal', types: ['water'], base: { hp: 100, atk: 150, def: 90, spa: 180, spd: 160, spe: 90 } },
  { itemId: 'red-orb', itemEn: 'Red Orb', itemHe: 'כדור אדום', speciesId: 383, formId: 10078, formName: 'groudon-primal', kind: 'primal', types: ['ground', 'fire'], base: { hp: 100, atk: 180, def: 160, spa: 150, spd: 90, spe: 90 } },
  // --- Arceus plates (17; formId is a pokemon-form id, see header) ---
  { itemId: 'flame-plate', itemEn: 'Flame Plate', itemHe: 'לוח להבה', speciesId: 493, formId: 10046, formName: 'arceus-fire', kind: 'plate', types: ['fire'], base: { hp: 120, atk: 120, def: 120, spa: 120, spd: 120, spe: 120 }, formIdKind: 'pokemon-form' },
  { itemId: 'splash-plate', itemEn: 'Splash Plate', itemHe: 'לוח התזה', speciesId: 493, formId: 10056, formName: 'arceus-water', kind: 'plate', types: ['water'], base: { hp: 120, atk: 120, def: 120, spa: 120, spd: 120, spe: 120 }, formIdKind: 'pokemon-form' },
  { itemId: 'zap-plate', itemEn: 'Zap Plate', itemHe: 'לוח חשמל', speciesId: 493, formId: 10044, formName: 'arceus-electric', kind: 'plate', types: ['electric'], base: { hp: 120, atk: 120, def: 120, spa: 120, spd: 120, spe: 120 }, formIdKind: 'pokemon-form' },
  { itemId: 'meadow-plate', itemEn: 'Meadow Plate', itemHe: 'לוח אחו', speciesId: 493, formId: 10049, formName: 'arceus-grass', kind: 'plate', types: ['grass'], base: { hp: 120, atk: 120, def: 120, spa: 120, spd: 120, spe: 120 }, formIdKind: 'pokemon-form' },
  { itemId: 'icicle-plate', itemEn: 'Icicle Plate', itemHe: 'לוח נטיף קרח', speciesId: 493, formId: 10051, formName: 'arceus-ice', kind: 'plate', types: ['ice'], base: { hp: 120, atk: 120, def: 120, spa: 120, spd: 120, spe: 120 }, formIdKind: 'pokemon-form' },
  { itemId: 'fist-plate', itemEn: 'Fist Plate', itemHe: 'לוח אגרוף', speciesId: 493, formId: 10045, formName: 'arceus-fighting', kind: 'plate', types: ['fighting'], base: { hp: 120, atk: 120, def: 120, spa: 120, spd: 120, spe: 120 }, formIdKind: 'pokemon-form' },
  { itemId: 'toxic-plate', itemEn: 'Toxic Plate', itemHe: 'לוח רעל', speciesId: 493, formId: 10052, formName: 'arceus-poison', kind: 'plate', types: ['poison'], base: { hp: 120, atk: 120, def: 120, spa: 120, spd: 120, spe: 120 }, formIdKind: 'pokemon-form' },
  { itemId: 'earth-plate', itemEn: 'Earth Plate', itemHe: 'לוח אדמה', speciesId: 493, formId: 10050, formName: 'arceus-ground', kind: 'plate', types: ['ground'], base: { hp: 120, atk: 120, def: 120, spa: 120, spd: 120, spe: 120 }, formIdKind: 'pokemon-form' },
  { itemId: 'sky-plate', itemEn: 'Sky Plate', itemHe: 'לוח שמיים', speciesId: 493, formId: 10047, formName: 'arceus-flying', kind: 'plate', types: ['flying'], base: { hp: 120, atk: 120, def: 120, spa: 120, spd: 120, spe: 120 }, formIdKind: 'pokemon-form' },
  { itemId: 'mind-plate', itemEn: 'Mind Plate', itemHe: 'לוח תודעה', speciesId: 493, formId: 10053, formName: 'arceus-psychic', kind: 'plate', types: ['psychic'], base: { hp: 120, atk: 120, def: 120, spa: 120, spd: 120, spe: 120 }, formIdKind: 'pokemon-form' },
  { itemId: 'insect-plate', itemEn: 'Insect Plate', itemHe: 'לוח חרק', speciesId: 493, formId: 10041, formName: 'arceus-bug', kind: 'plate', types: ['bug'], base: { hp: 120, atk: 120, def: 120, spa: 120, spd: 120, spe: 120 }, formIdKind: 'pokemon-form' },
  { itemId: 'stone-plate', itemEn: 'Stone Plate', itemHe: 'לוח אבן', speciesId: 493, formId: 10054, formName: 'arceus-rock', kind: 'plate', types: ['rock'], base: { hp: 120, atk: 120, def: 120, spa: 120, spd: 120, spe: 120 }, formIdKind: 'pokemon-form' },
  { itemId: 'spooky-plate', itemEn: 'Spooky Plate', itemHe: 'לוח רוחות', speciesId: 493, formId: 10048, formName: 'arceus-ghost', kind: 'plate', types: ['ghost'], base: { hp: 120, atk: 120, def: 120, spa: 120, spd: 120, spe: 120 }, formIdKind: 'pokemon-form' },
  { itemId: 'draco-plate', itemEn: 'Draco Plate', itemHe: 'לוח דרקון', speciesId: 493, formId: 10043, formName: 'arceus-dragon', kind: 'plate', types: ['dragon'], base: { hp: 120, atk: 120, def: 120, spa: 120, spd: 120, spe: 120 }, formIdKind: 'pokemon-form' },
  { itemId: 'dread-plate', itemEn: 'Dread Plate', itemHe: 'לוח אימה', speciesId: 493, formId: 10042, formName: 'arceus-dark', kind: 'plate', types: ['dark'], base: { hp: 120, atk: 120, def: 120, spa: 120, spd: 120, spe: 120 }, formIdKind: 'pokemon-form' },
  { itemId: 'iron-plate', itemEn: 'Iron Plate', itemHe: 'לוח ברזל', speciesId: 493, formId: 10055, formName: 'arceus-steel', kind: 'plate', types: ['steel'], base: { hp: 120, atk: 120, def: 120, spa: 120, spd: 120, spe: 120 }, formIdKind: 'pokemon-form' },
  { itemId: 'pixie-plate', itemEn: 'Pixie Plate', itemHe: 'לוח פיות', speciesId: 493, formId: 10085, formName: 'arceus-fairy', kind: 'plate', types: ['fairy'], base: { hp: 120, atk: 120, def: 120, spa: 120, spd: 120, spe: 120 }, formIdKind: 'pokemon-form' },
  // --- Other permanent item form changes ---
  { itemId: 'rusted-sword', itemEn: 'Rusted Sword', itemHe: 'חרב חלודה', speciesId: 888, formId: 10188, formName: 'zacian-crowned', kind: 'form', types: ['fairy', 'steel'], base: { hp: 92, atk: 150, def: 115, spa: 80, spd: 115, spe: 148 } },
  { itemId: 'rusted-shield', itemEn: 'Rusted Shield', itemHe: 'מגן חלוד', speciesId: 889, formId: 10189, formName: 'zamazenta-crowned', kind: 'form', types: ['fighting', 'steel'], base: { hp: 92, atk: 120, def: 140, spa: 80, spd: 140, spe: 128 } },
  { itemId: 'meteorite', itemEn: 'Meteorite', itemHe: 'מטאוריט', speciesId: 386, formId: 10001, formName: 'deoxys-attack', kind: 'form', types: ['psychic'], base: { hp: 50, atk: 180, def: 20, spa: 180, spd: 20, spe: 150 }, note: 'חפץ אחד לשלוש הצורות; במשחקים אינטראקציה עם מטאוריט מגלגלת צורה, כאן הקורא בוחר רשומה.' },
  { itemId: 'meteorite', itemEn: 'Meteorite', itemHe: 'מטאוריט', speciesId: 386, formId: 10002, formName: 'deoxys-defense', kind: 'form', types: ['psychic'], base: { hp: 50, atk: 70, def: 160, spa: 70, spd: 160, spe: 90 }, note: 'חפץ אחד לשלוש הצורות; במשחקים אינטראקציה עם מטאוריט מגלגלת צורה, כאן הקורא בוחר רשומה.' },
  { itemId: 'meteorite', itemEn: 'Meteorite', itemHe: 'מטאוריט', speciesId: 386, formId: 10003, formName: 'deoxys-speed', kind: 'form', types: ['psychic'], base: { hp: 50, atk: 95, def: 90, spa: 95, spd: 90, spe: 180 }, note: 'חפץ אחד לשלוש הצורות; במשחקים אינטראקציה עם מטאוריט מגלגלת צורה, כאן הקורא בוחר רשומה.' },
  { itemId: 'griseous-orb', itemEn: 'Griseous Orb', itemHe: 'כדור מעוות', speciesId: 487, formId: 10007, formName: 'giratina-origin', kind: 'form', types: ['ghost', 'dragon'], base: { hp: 150, atk: 120, def: 100, spa: 120, spd: 100, spe: 90 } },
  { itemId: 'adamant-crystal', itemEn: 'Adamant Crystal', itemHe: 'גביש אדמנט', speciesId: 483, formId: 10245, formName: 'dialga-origin', kind: 'form', types: ['steel', 'dragon'], base: { hp: 100, atk: 100, def: 120, spa: 150, spd: 120, spe: 90 } },
  { itemId: 'lustrous-globe', itemEn: 'Lustrous Globe', itemHe: 'גלובוס מבריק', speciesId: 484, formId: 10246, formName: 'palkia-origin', kind: 'form', types: ['water', 'dragon'], base: { hp: 90, atk: 100, def: 100, spa: 150, spd: 120, spe: 120 } },
  { itemId: 'gracidea', itemEn: 'Gracidea', itemHe: 'פרח גרסידאה', speciesId: 492, formId: 10006, formName: 'shaymin-sky', kind: 'form', types: ['grass', 'flying'], base: { hp: 100, atk: 103, def: 75, spa: 120, spd: 75, spe: 127 }, note: 'במשחקים Shaymin חוזר לצורת Land בלילה/בהקפאה; כאן שינוי קבוע.' },
  { itemId: 'rotom-heat', itemEn: 'Microwave Oven', itemHe: 'תנור רוטום', speciesId: 479, formId: 10008, formName: 'rotom-heat', kind: 'form', types: ['electric', 'fire'], base: { hp: 50, atk: 65, def: 107, spa: 105, spd: 107, spe: 86 }, note: 'במשחקים החפץ הקנוני הוא Rotom Catalog אחד; כאן מכשיר נפרד לכל צורה.' },
  { itemId: 'rotom-wash', itemEn: 'Washing Machine', itemHe: 'מכונת כביסה רוטום', speciesId: 479, formId: 10009, formName: 'rotom-wash', kind: 'form', types: ['electric', 'water'], base: { hp: 50, atk: 65, def: 107, spa: 105, spd: 107, spe: 86 }, note: 'במשחקים החפץ הקנוני הוא Rotom Catalog אחד; כאן מכשיר נפרד לכל צורה.' },
  { itemId: 'rotom-frost', itemEn: 'Refrigerator', itemHe: 'מקרר רוטום', speciesId: 479, formId: 10010, formName: 'rotom-frost', kind: 'form', types: ['electric', 'ice'], base: { hp: 50, atk: 65, def: 107, spa: 105, spd: 107, spe: 86 }, note: 'במשחקים החפץ הקנוני הוא Rotom Catalog אחד; כאן מכשיר נפרד לכל צורה.' },
  { itemId: 'rotom-fan', itemEn: 'Electric Fan', itemHe: 'מאוורר רוטום', speciesId: 479, formId: 10011, formName: 'rotom-fan', kind: 'form', types: ['electric', 'flying'], base: { hp: 50, atk: 65, def: 107, spa: 105, spd: 107, spe: 86 }, note: 'במשחקים החפץ הקנוני הוא Rotom Catalog אחד; כאן מכשיר נפרד לכל צורה.' },
  { itemId: 'rotom-mow', itemEn: 'Lawn Mower', itemHe: 'מכסחת רוטום', speciesId: 479, formId: 10012, formName: 'rotom-mow', kind: 'form', types: ['electric', 'grass'], base: { hp: 50, atk: 65, def: 107, spa: 105, spd: 107, spe: 86 }, note: 'במשחקים החפץ הקנוני הוא Rotom Catalog אחד; כאן מכשיר נפרד לכל צורה.' },
  { itemId: 'dna-splicers', itemEn: 'DNA Splicers', itemHe: 'מחברי DNA', speciesId: 646, formId: 10022, formName: 'kyurem-black', kind: 'form', types: ['dragon', 'ice'], base: { hp: 125, atk: 170, def: 100, spa: 120, spd: 90, spe: 95 }, note: 'במשחקים דורש מיזוג עם Zekrom; כאן חפץ אחד, שתי רשומות.' },
  { itemId: 'dna-splicers', itemEn: 'DNA Splicers', itemHe: 'מחברי DNA', speciesId: 646, formId: 10023, formName: 'kyurem-white', kind: 'form', types: ['dragon', 'ice'], base: { hp: 125, atk: 120, def: 90, spa: 170, spd: 100, spe: 95 }, note: 'במשחקים דורש מיזוג עם Reshiram; כאן חפץ אחד, שתי רשומות.' },
  { itemId: 'n-solarizer', itemEn: 'N-Solarizer', itemHe: 'סולרייזר N', speciesId: 800, formId: 10155, formName: 'necrozma-dusk', kind: 'form', types: ['psychic', 'steel'], base: { hp: 97, atk: 157, def: 127, spa: 113, spd: 109, spe: 77 }, note: 'במשחקים מיזוג עם Solgaleo.' },
  { itemId: 'n-lunarizer', itemEn: 'N-Lunarizer', itemHe: 'לונרייזר N', speciesId: 800, formId: 10156, formName: 'necrozma-dawn', kind: 'form', types: ['psychic', 'ghost'], base: { hp: 97, atk: 113, def: 109, spa: 157, spd: 127, spe: 77 }, note: 'במשחקים מיזוג עם Lunala.' },
  { itemId: 'reins-of-unity', itemEn: 'Reins of Unity', itemHe: 'מושכות האחדות', speciesId: 898, formId: 10193, formName: 'calyrex-ice', kind: 'form', types: ['psychic', 'ice'], base: { hp: 100, atk: 165, def: 150, spa: 85, spd: 130, spe: 50 }, note: 'במשחקים מיזוג עם Glastrier; כאן חפץ אחד, שתי רשומות.' },
  { itemId: 'reins-of-unity', itemEn: 'Reins of Unity', itemHe: 'מושכות האחדות', speciesId: 898, formId: 10194, formName: 'calyrex-shadow', kind: 'form', types: ['psychic', 'ghost'], base: { hp: 100, atk: 85, def: 80, spa: 165, spd: 100, spe: 150 }, note: 'במשחקים מיזוג עם Spectrier; כאן חפץ אחד, שתי רשומות.' },
  { itemId: 'wellspring-mask', itemEn: 'Wellspring Mask', itemHe: 'מסכת מעיין', speciesId: 1017, formId: 10273, formName: 'ogerpon-wellspring-mask', kind: 'form', types: ['grass', 'water'], base: { hp: 80, atk: 120, def: 84, spa: 60, spd: 96, spe: 110 } },
  { itemId: 'hearthflame-mask', itemEn: 'Hearthflame Mask', itemHe: 'מסכת להבת האח', speciesId: 1017, formId: 10274, formName: 'ogerpon-hearthflame-mask', kind: 'form', types: ['grass', 'fire'], base: { hp: 80, atk: 120, def: 84, spa: 60, spd: 96, spe: 110 } },
  { itemId: 'cornerstone-mask', itemEn: 'Cornerstone Mask', itemHe: 'מסכת אבן פינה', speciesId: 1017, formId: 10275, formName: 'ogerpon-cornerstone-mask', kind: 'form', types: ['grass', 'rock'], base: { hp: 80, atk: 120, def: 84, spa: 60, spd: 96, spe: 110 } },
  { itemId: 'prison-bottle', itemEn: 'Prison Bottle', itemHe: 'בקבוק כלא', speciesId: 720, formId: 10086, formName: 'hoopa-unbound', kind: 'form', types: ['psychic', 'dark'], base: { hp: 80, atk: 160, def: 60, spa: 170, spd: 130, spe: 80 } },
  { itemId: 'reveal-glass', itemEn: 'Reveal Glass', itemHe: 'מראת גילוי', speciesId: 641, formId: 10019, formName: 'tornadus-therian', kind: 'form', types: ['flying'], base: { hp: 79, atk: 100, def: 80, spa: 110, spd: 90, spe: 121 }, note: 'חפץ אחד לארבעת ה-Therian.' },
  { itemId: 'reveal-glass', itemEn: 'Reveal Glass', itemHe: 'מראת גילוי', speciesId: 642, formId: 10020, formName: 'thundurus-therian', kind: 'form', types: ['electric', 'flying'], base: { hp: 79, atk: 105, def: 70, spa: 145, spd: 80, spe: 101 }, note: 'חפץ אחד לארבעת ה-Therian.' },
  { itemId: 'reveal-glass', itemEn: 'Reveal Glass', itemHe: 'מראת גילוי', speciesId: 645, formId: 10021, formName: 'landorus-therian', kind: 'form', types: ['ground', 'flying'], base: { hp: 89, atk: 145, def: 90, spa: 105, spd: 80, spe: 91 }, note: 'חפץ אחד לארבעת ה-Therian.' },
  { itemId: 'reveal-glass', itemEn: 'Reveal Glass', itemHe: 'מראת גילוי', speciesId: 905, formId: 10249, formName: 'enamorus-therian', kind: 'form', types: ['fairy', 'flying'], base: { hp: 74, atk: 115, def: 110, spa: 135, spd: 100, spe: 46 }, note: 'חפץ אחד לארבעת ה-Therian.' },
  { itemId: 'douse-drive', itemEn: 'Douse Drive', itemHe: 'כונן מים', speciesId: 649, formId: 10075, formName: 'genesect-douse', kind: 'form', types: ['bug', 'steel'], base: { hp: 71, atk: 120, def: 95, spa: 120, spd: 95, spe: 99 }, formIdKind: 'pokemon-form', note: 'הטיפוס לא משתנה (bug/steel); הכונן משנה רק את טיפוס המהלך Techno Blast ל-water.' },
  { itemId: 'shock-drive', itemEn: 'Shock Drive', itemHe: 'כונן חשמל', speciesId: 649, formId: 10076, formName: 'genesect-shock', kind: 'form', types: ['bug', 'steel'], base: { hp: 71, atk: 120, def: 95, spa: 120, spd: 95, spe: 99 }, formIdKind: 'pokemon-form', note: 'הטיפוס לא משתנה (bug/steel); הכונן משנה רק את טיפוס המהלך Techno Blast ל-electric.' },
  { itemId: 'burn-drive', itemEn: 'Burn Drive', itemHe: 'כונן אש', speciesId: 649, formId: 10077, formName: 'genesect-burn', kind: 'form', types: ['bug', 'steel'], base: { hp: 71, atk: 120, def: 95, spa: 120, spd: 95, spe: 99 }, formIdKind: 'pokemon-form', note: 'הטיפוס לא משתנה (bug/steel); הכונן משנה רק את טיפוס המהלך Techno Blast ל-fire.' },
  { itemId: 'chill-drive', itemEn: 'Chill Drive', itemHe: 'כונן קרח', speciesId: 649, formId: 10078, formName: 'genesect-chill', kind: 'form', types: ['bug', 'steel'], base: { hp: 71, atk: 120, def: 95, spa: 120, spd: 95, spe: 99 }, formIdKind: 'pokemon-form', note: 'הטיפוס לא משתנה (bug/steel); הכונן משנה רק את טיפוס המהלך Techno Blast ל-ice.' },
  { itemId: 'fire-memory', itemEn: 'Fire Memory', itemHe: 'זיכרון אש', speciesId: 773, formId: 10240, formName: 'silvally-fire', kind: 'form', types: ['fire'], base: { hp: 95, atk: 95, def: 95, spa: 95, spd: 95, spe: 95 }, formIdKind: 'pokemon-form' },
  { itemId: 'water-memory', itemEn: 'Water Memory', itemHe: 'זיכרון מים', speciesId: 773, formId: 10241, formName: 'silvally-water', kind: 'form', types: ['water'], base: { hp: 95, atk: 95, def: 95, spa: 95, spd: 95, spe: 95 }, formIdKind: 'pokemon-form' },
  { itemId: 'electric-memory', itemEn: 'Electric Memory', itemHe: 'זיכרון חשמל', speciesId: 773, formId: 10243, formName: 'silvally-electric', kind: 'form', types: ['electric'], base: { hp: 95, atk: 95, def: 95, spa: 95, spd: 95, spe: 95 }, formIdKind: 'pokemon-form' },
  { itemId: 'grass-memory', itemEn: 'Grass Memory', itemHe: 'זיכרון עשב', speciesId: 773, formId: 10242, formName: 'silvally-grass', kind: 'form', types: ['grass'], base: { hp: 95, atk: 95, def: 95, spa: 95, spd: 95, spe: 95 }, formIdKind: 'pokemon-form' },
  { itemId: 'ice-memory', itemEn: 'Ice Memory', itemHe: 'זיכרון קרח', speciesId: 773, formId: 10245, formName: 'silvally-ice', kind: 'form', types: ['ice'], base: { hp: 95, atk: 95, def: 95, spa: 95, spd: 95, spe: 95 }, formIdKind: 'pokemon-form' },
  { itemId: 'fighting-memory', itemEn: 'Fighting Memory', itemHe: 'זיכרון לחימה', speciesId: 773, formId: 10232, formName: 'silvally-fighting', kind: 'form', types: ['fighting'], base: { hp: 95, atk: 95, def: 95, spa: 95, spd: 95, spe: 95 }, formIdKind: 'pokemon-form' },
  { itemId: 'poison-memory', itemEn: 'Poison Memory', itemHe: 'זיכרון רעל', speciesId: 773, formId: 10234, formName: 'silvally-poison', kind: 'form', types: ['poison'], base: { hp: 95, atk: 95, def: 95, spa: 95, spd: 95, spe: 95 }, formIdKind: 'pokemon-form' },
  { itemId: 'ground-memory', itemEn: 'Ground Memory', itemHe: 'זיכרון אדמה', speciesId: 773, formId: 10235, formName: 'silvally-ground', kind: 'form', types: ['ground'], base: { hp: 95, atk: 95, def: 95, spa: 95, spd: 95, spe: 95 }, formIdKind: 'pokemon-form' },
  { itemId: 'flying-memory', itemEn: 'Flying Memory', itemHe: 'זיכרון תעופה', speciesId: 773, formId: 10233, formName: 'silvally-flying', kind: 'form', types: ['flying'], base: { hp: 95, atk: 95, def: 95, spa: 95, spd: 95, spe: 95 }, formIdKind: 'pokemon-form' },
  { itemId: 'psychic-memory', itemEn: 'Psychic Memory', itemHe: 'זיכרון פסיכי', speciesId: 773, formId: 10244, formName: 'silvally-psychic', kind: 'form', types: ['psychic'], base: { hp: 95, atk: 95, def: 95, spa: 95, spd: 95, spe: 95 }, formIdKind: 'pokemon-form' },
  { itemId: 'bug-memory', itemEn: 'Bug Memory', itemHe: 'זיכרון חרק', speciesId: 773, formId: 10237, formName: 'silvally-bug', kind: 'form', types: ['bug'], base: { hp: 95, atk: 95, def: 95, spa: 95, spd: 95, spe: 95 }, formIdKind: 'pokemon-form' },
  { itemId: 'rock-memory', itemEn: 'Rock Memory', itemHe: 'זיכרון אבן', speciesId: 773, formId: 10236, formName: 'silvally-rock', kind: 'form', types: ['rock'], base: { hp: 95, atk: 95, def: 95, spa: 95, spd: 95, spe: 95 }, formIdKind: 'pokemon-form' },
  { itemId: 'ghost-memory', itemEn: 'Ghost Memory', itemHe: 'זיכרון רוח', speciesId: 773, formId: 10238, formName: 'silvally-ghost', kind: 'form', types: ['ghost'], base: { hp: 95, atk: 95, def: 95, spa: 95, spd: 95, spe: 95 }, formIdKind: 'pokemon-form' },
  { itemId: 'dragon-memory', itemEn: 'Dragon Memory', itemHe: 'זיכרון דרקון', speciesId: 773, formId: 10246, formName: 'silvally-dragon', kind: 'form', types: ['dragon'], base: { hp: 95, atk: 95, def: 95, spa: 95, spd: 95, spe: 95 }, formIdKind: 'pokemon-form' },
  { itemId: 'dark-memory', itemEn: 'Dark Memory', itemHe: 'זיכרון אופל', speciesId: 773, formId: 10247, formName: 'silvally-dark', kind: 'form', types: ['dark'], base: { hp: 95, atk: 95, def: 95, spa: 95, spd: 95, spe: 95 }, formIdKind: 'pokemon-form' },
  { itemId: 'steel-memory', itemEn: 'Steel Memory', itemHe: 'זיכרון פלדה', speciesId: 773, formId: 10239, formName: 'silvally-steel', kind: 'form', types: ['steel'], base: { hp: 95, atk: 95, def: 95, spa: 95, spd: 95, spe: 95 }, formIdKind: 'pokemon-form' },
  { itemId: 'fairy-memory', itemEn: 'Fairy Memory', itemHe: 'זיכרון פיות', speciesId: 773, formId: 10248, formName: 'silvally-fairy', kind: 'form', types: ['fairy'], base: { hp: 95, atk: 95, def: 95, spa: 95, spd: 95, spe: 95 }, formIdKind: 'pokemon-form' },
];

/** itemId -> entries (an item can drive several forms/species). */
export const FORM_CHANGES_BY_ITEM: Record<string, FormChange[]> = {};
/** speciesId -> entries available to that species. */
export const FORM_CHANGES_BY_SPECIES: Record<number, FormChange[]> = {};
/** formId -> entry, pokemon-id forms only (see header re collisions). */
export const FORM_CHANGE_BY_FORM_ID: Record<number, FormChange> = {};
for (const fc of FORM_CHANGES) {
  (FORM_CHANGES_BY_ITEM[fc.itemId] ??= []).push(fc);
  (FORM_CHANGES_BY_SPECIES[fc.speciesId] ??= []).push(fc);
  if (!fc.formIdKind) FORM_CHANGE_BY_FORM_ID[fc.formId] = fc;
}

export const formChangesForSpecies = (speciesId: number): FormChange[] =>
  FORM_CHANGES_BY_SPECIES[speciesId] ?? [];
export const formChangesForItem = (itemId: string): FormChange[] =>
  FORM_CHANGES_BY_ITEM[itemId] ?? [];
/** Sprite file key for a form: numeric pokemon id for mega/primal/Rotom/
 *  Giratina/… forms, and "{speciesId}-{suffix}" for pokemon-form-only
 *  forms (arceus-fire -> "493-fire", silvally-fire -> "773-fire",
 *  genesect-burn -> "649-burn") so the type-coloured wheel/crest/drive
 *  actually shows instead of the base sprite. */
export const formSpriteKey = (f: FormChange): string =>
  f.formIdKind === 'pokemon-form'
    ? `${f.speciesId}-${f.formName.split('-').slice(1).join('-')}`
    : String((f as any).spriteId || f.formId);

/** The one generic mega stone that drops in field battles. Specific mega
 *  stones no longer drop: the player converts a generic stone into the
 *  specific stone of the pokemon they want to mega-evolve (the generic
 *  stone is consumed and replaced by the specific one). Specific stones
 *  already owned stay usable as before. */
export const GENERIC_MEGA_STONE_ID = 'mega-stone';
/** Every specific mega stone a generic stone can become (unique by item). */
export const MEGA_STONES: { itemId: string; itemEn: string; itemHe: string;
  speciesId: number; formName: string }[] =
  [...new Map(FORM_CHANGES.filter(f => f.kind === 'mega')
    .map(f => [f.itemId, { itemId: f.itemId, itemEn: f.itemEn, itemHe: f.itemHe,
      speciesId: f.speciesId, formName: f.formName }])).values()];
/** Conversion target lookup; null for anything that is not a specific
 *  mega stone (primal orbs, plates, the generic stone itself, junk). */
export const megaStoneConversion = (targetItemId: string) =>
  MEGA_STONES.find(s => s.itemId === targetItemId) ?? null;

/** Form changes that are NOT item-driven — documented so they are not
 *  re-added here by mistake. `how` is the canonical trigger. */
export const NON_ITEM_FORMS: { formName: string; how: string }[] = [
  { formName: 'terapagos-terastal / terapagos-stellar', how: 'Terastallization in battle, no item' },
  { formName: 'keldeo-resolute', how: 'knowing the move Secret Sword' },
  { formName: 'meloetta-pirouette', how: 'Relic Song in battle' },
  { formName: 'urshifu-single-strike / urshifu-rapid-strike', how: 'evolution of Kubfu (Scroll of Darkness/Waters), not a form change' },
  { formName: 'cramorant-gulping / cramorant-gorging', how: 'Gulp Missile ability in battle' },
  { formName: 'darmanitan-zen / darmanitan-galar-zen', how: 'Zen Mode ability in battle' },
  { formName: 'morpeko-hangry', how: 'Hunger Switch ability in battle' },
  { formName: 'wishiwashi-school', how: 'Schooling ability in battle' },
  { formName: 'minior-meteor', how: 'Shields Down ability in battle' },
  { formName: 'castform-sunny / castform-rainy / castform-snowy', how: 'Forecast ability + weather in battle' },
  { formName: 'cherrim-sunshine', how: 'Flower Gift ability + sun in battle' },
  { formName: 'aegislash-blade', how: 'Stance Change ability in battle' },
  { formName: 'mimikyu-busted', how: 'Disguise ability in battle' },
  { formName: 'eiscue-noice', how: 'Ice Face ability in battle' },
];
