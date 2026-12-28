// Field trainer bots: occasionally ambush field battles. Pure config +
// loot math; index.ts wires encounters, battles and rewards.
export interface FieldTrainerBot {
  id: string; name: string; title: string; intro: string;
  avatar: string; // builtin trainer character shown behind opponent
  enabled: boolean; weight: number; joker: boolean;
  teamSpeciesIds: number[]; // 1..6, custom team chosen by admin
  silverChancePct: number; silverPerLevel: number; // x level x team size
  goldChancePct: number; goldMin: number; goldMax: number; // scaled by team size
  ticketBannerId: string; ticketQty: number; // summon ticket reward (joker)
}
export interface FieldTrainersConfig {
  enabled: boolean;
  encounterChancePct: number; // per field battle started
  jokerChancePct: number; // of trainer encounters, joker instead of regular
  lossSilverPct: number; // % of user's silver drained on loss (default 10)
  bots: FieldTrainerBot[];
}
const bot = (o: Partial<FieldTrainerBot> & { id: string; name: string; teamSpeciesIds: number[] }): FieldTrainerBot => ({
  title: 'מאמן שדה', intro: '', avatar: 'trainer-1', enabled: true, weight: 10, joker: false,
  silverChancePct: 100, silverPerLevel: 6, goldChancePct: 10, goldMin: 1, goldMax: 2,
  ticketBannerId: '', ticketQty: 0, ...o,
});
export const DEFAULT_FIELD_TRAINERS: FieldTrainersConfig = {
  enabled: true, encounterChancePct: 12, jokerChancePct: 2, lossSilverPct: 10,
  bots: [
    bot({ id: 'rookie-ran', avatar: 'trainer-1', name: 'רן המתחיל', title: 'מאמן מתחיל', weight: 30,
      intro: 'היי! בוא נראה מה אתה שווה!', teamSpeciesIds: [19],
      silverPerLevel: 4, goldChancePct: 5, goldMin: 1, goldMax: 1 }),
    bot({ id: 'hiker-dor', avatar: 'trainer-4', name: 'דור המטייל', title: 'מטייל', weight: 25,
      intro: 'טיילתי בכל האזור — עכשיו תורך!', teamSpeciesIds: [74, 66],
      silverPerLevel: 6, goldChancePct: 15, goldMin: 1, goldMax: 2 }),
    bot({ id: 'ranger-noa', avatar: 'trainer-2', name: 'נועה הסיירת', title: 'סיירת שדה', weight: 20,
      intro: 'השדה הזה שלי. תוכיח אחרת!', teamSpeciesIds: [58, 43, 120],
      silverPerLevel: 8, goldChancePct: 30, goldMin: 1, goldMax: 3 }),
    bot({ id: 'ace-yael', avatar: 'trainer-3', name: 'יעל האלופה', title: 'מאמנת עלית', weight: 12,
      intro: 'צוות מלא, בלי רחמים. מוכן?', teamSpeciesIds: [6, 9, 3, 65, 94, 130],
      silverPerLevel: 12, goldChancePct: 60, goldMin: 2, goldMax: 5 }),
    bot({ id: 'joker', avatar: 'joker', name: 'הג׳וקר', title: '🃏 הג׳וקר האגדי', weight: 1, joker: true,
      intro: '🃏 הפתעה! שישה אגדיים. תנצח — ותקבל כרטיס זימון אגדיים!',
      teamSpeciesIds: [150, 249, 384, 483, 484, 487],
      silverPerLevel: 20, goldChancePct: 100, goldMin: 5, goldMax: 10,
      ticketBannerId: 'legendary', ticketQty: 1 }),
  ],
};
const num = (v: any, lo: number, hi: number, fb: number) => {
  const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fb;
};
export function sanitizeFieldTrainerBot(raw: any, fb?: FieldTrainerBot): FieldTrainerBot | null {
  const id = String(raw?.id || fb?.id || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 60);
  if (!id) return null;
  const team = (Array.isArray(raw?.teamSpeciesIds) ? raw.teamSpeciesIds : fb?.teamSpeciesIds || [])
    .map((x: any) => Math.round(Number(x))).filter((x: number) => x >= 1 && x <= 100000).slice(0, 6);
  if (!team.length) return null;
  const goldMin = Math.round(num(raw?.goldMin, 0, 100000, fb?.goldMin ?? 1));
  return {
    id,
    name: String(raw?.name || fb?.name || 'מאמן שדה').slice(0, 60),
    title: String(raw?.title ?? fb?.title ?? 'מאמן שדה').slice(0, 60),
    intro: String(raw?.intro ?? fb?.intro ?? '').slice(0, 200),
    avatar: ['trainer-1','trainer-2','trainer-3','trainer-4','joker'].includes(raw?.avatar) ? raw.avatar : (fb?.avatar || 'trainer-1'),
    enabled: raw?.enabled !== false,
    weight: num(raw?.weight, 0, 10000, fb?.weight ?? 10),
    joker: raw?.joker === true || (raw?.joker === undefined && !!fb?.joker),
    teamSpeciesIds: team,
    silverChancePct: num(raw?.silverChancePct, 0, 100, fb?.silverChancePct ?? 100),
    silverPerLevel: num(raw?.silverPerLevel, 0, 10000, fb?.silverPerLevel ?? 6),
    goldChancePct: num(raw?.goldChancePct, 0, 100, fb?.goldChancePct ?? 10),
    goldMin, goldMax: Math.max(goldMin, Math.round(num(raw?.goldMax, 0, 100000, fb?.goldMax ?? 2))),
    ticketBannerId: String(raw?.ticketBannerId ?? fb?.ticketBannerId ?? '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 60),
    ticketQty: Math.round(num(raw?.ticketQty, 0, 99, fb?.ticketQty ?? 0)),
  };
}
export function sanitizeFieldTrainers(input: any): FieldTrainersConfig {
  const d = DEFAULT_FIELD_TRAINERS;
  if (!input || typeof input !== 'object') return structuredClone(d);
  let bots: FieldTrainerBot[] = [];
  if (Array.isArray(input.bots)) {
    const seen = new Set<string>();
    for (const raw of input.bots) {
      const b = sanitizeFieldTrainerBot(raw, d.bots.find(x => x.id === raw?.id));
      if (b && !seen.has(b.id)) { seen.add(b.id); bots.push(b); }
      if (bots.length >= 100) break;
    }
  } else bots = structuredClone(d.bots);
  return {
    enabled: input.enabled !== false,
    encounterChancePct: num(input.encounterChancePct, 0, 100, d.encounterChancePct),
    jokerChancePct: num(input.jokerChancePct, 0, 100, d.jokerChancePct),
    lossSilverPct: num(input.lossSilverPct, 0, 100, d.lossSilverPct),
    bots,
  };
}
// Team level = user's HIGHEST pokemon level (team), even if the rest are low.
export const scaledTeamLevel = (levels: number[]) =>
  Math.max(1, Math.min(100, Math.max(0, ...levels.map(l => Math.round(Number(l) || 0))) || 1));
// Pick a bot for an encounter: joker roll first, then weighted regular.
export function pickFieldTrainer(cfg: FieldTrainersConfig, rand = Math.random): FieldTrainerBot | null {
  const enabled = cfg.bots.filter(b => b.enabled && b.teamSpeciesIds.length);
  if (!enabled.length) return null;
  const jokers = enabled.filter(b => b.joker);
  const regular = enabled.filter(b => !b.joker && b.weight > 0);
  if (jokers.length && rand() * 100 < cfg.jokerChancePct)
    return jokers[Math.floor(rand() * jokers.length)];
  const pool = regular.length ? regular : enabled;
  const total = pool.reduce((s, b) => s + Math.max(0, b.weight), 0);
  if (total <= 0) return pool[0];
  let roll = rand() * total;
  for (const b of pool) { roll -= Math.max(0, b.weight); if (roll < 0) return b; }
  return pool[pool.length - 1];
}
export const shouldEncounterTrainer = (cfg: FieldTrainersConfig, userDisabled: boolean, rand = Math.random) =>
  cfg.enabled && !userDisabled && cfg.encounterChancePct > 0 && rand() * 100 < cfg.encounterChancePct;
// Loot scaled by strength: team size multiplies silver and gold range.
export function rollTrainerLoot(botCfg: FieldTrainerBot, level: number, rand = Math.random) {
  const size = Math.max(1, botCfg.teamSpeciesIds.length);
  const silver = rand() * 100 < botCfg.silverChancePct
    ? Math.round(botCfg.silverPerLevel * Math.max(1, level) * size) : 0;
  let gold = 0;
  if (rand() * 100 < botCfg.goldChancePct) {
    const lo = botCfg.goldMin * size, hi = Math.max(lo, botCfg.goldMax * size);
    gold = lo + Math.floor(rand() * (hi - lo + 1));
  }
  return { silver, gold, ticketBannerId: botCfg.ticketBannerId, ticketQty: botCfg.ticketQty };
}
export const trainerLossDrain = (silver: number, pct: number) =>
  Math.max(0, Math.floor(Math.max(0, silver) * Math.max(0, Math.min(100, pct)) / 100));
