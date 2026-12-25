// Switch-in ("entry") abilities, shared by the regular battle engine
// (field / trainer / gym / league / async PvP) and live PvP. Before this
// module existed no entry ability ever fired — a Kyogre could enter and
// Drizzle simply did nothing. Both engines call applyEntryAbility after
// switch-in hazards resolve (a pokemon knocked out by hazards does not
// get to activate its ability), and applyEntryAbilities for the opening
// pair, in speed order so the slower weather/terrain setter wins, as in
// the games.
import { activeAbility, ensureVolatile, stageMult, type Combatant } from './ailments.js';
import { ensureField, type FieldState, type SideField } from './move-effects.js';
import { CANONICAL_MOVES } from './move-data.js';
import { typeEffectiveness } from './data.js';

export interface EntryCombatant extends Combatant {
  moves?: string[];
}

export const WEATHER_ENTRY_ABILITIES: Record<string, { weather: string; turns: number; he: string }> = {
  drizzle: { weather: 'rain', turns: 5, he: 'גשם התחיל לרדת!' },
  drought: { weather: 'sun', turns: 5, he: 'אור השמש התחזק!' },
  'sand-stream': { weather: 'sand', turns: 5, he: 'סופת חול התחילה!' },
  'snow-warning': { weather: 'snow', turns: 5, he: 'שלג התחיל לרדת!' },
  // Primal weather lasts while its bearer is on the field (turns 0 =
  // no countdown in fieldEndTurn) and cannot be replaced by ordinary
  // weather while the bearer stays in.
  'primordial-sea': { weather: 'rain', turns: 0, he: 'גשם כבד התחיל לרדת!' },
  'desolate-land': { weather: 'sun', turns: 0, he: 'אור השמש הפך לצורב!' },
  'delta-stream': { weather: 'strong-winds', turns: 0, he: 'רוחות חזקות התחילו לנשוב!' },
};
export const PRIMAL_WEATHER_ABILITIES = new Set([
  'primordial-sea', 'desolate-land', 'delta-stream',
]);
export const TERRAIN_ENTRY_ABILITIES: Record<string, { terrain: string; he: string }> = {
  'electric-surge': { terrain: 'electric', he: 'השטח נטען בחשמל!' },
  'grassy-surge': { terrain: 'grassy', he: 'השטח הפך לעשבוני!' },
  'misty-surge': { terrain: 'misty', he: 'ערפל כיסה את השטח!' },
  'psychic-surge': { terrain: 'psychic', he: 'השטח נטען בכוח נפשי!' },
};
const WEATHER_SUPPRESSORS = new Set(['air-lock', 'cloud-nine']);
const ANNOUNCE_ONLY: Record<string, string> = {
  pressure: 'מפעיל לחץ על היריב!',
  unnerve: 'מלחיץ את היריב — אי אפשר לאכול פירות!',
  'mold-breaker': 'שובר את יכולות היריב!',
  turboblaze: 'שובר את יכולות היריב!',
  teravolt: 'שובר את יכולות היריב!',
  'dark-aura': 'הילה אפלה אופפת את הזירה!',
  'fairy-aura': 'הילת פיות אופפת את הזירה!',
  'aura-break': 'הופך את השפעת ההילות!',
  'neutralizing-gas': 'הגז מנטרל את יכולות כולם!',
};
// Abilities Trace cannot copy.
const TRACE_BLOCKED = new Set([
  'trace', 'forecast', 'illusion', 'imposter', 'multitype', 'zen-mode',
  'stance-change', 'schooling', 'shields-down', 'disguise', 'battle-bond',
  'power-construct', 'comatose', 'receiver', 'power-of-alchemy',
  'neutralizing-gas', 'hunger-switch', 'ice-face', 'gulp-missile',
  'as-one', 'flower-gift', 'slow-start',
]);
const INTIMIDATE_IMMUNE = new Set([
  'own-tempo', 'oblivious', 'scrappy', 'inner-focus',
  'clear-body', 'white-smoke', 'full-metal-body',
]);

const abilityLabel = (a: string) => a.split('-')
  .map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

function changeStage(c: EntryCombatant, key: string, delta: number,
  logs: string[], he: string) {
  c.stages = c.stages || {};
  const before = c.stages[key] || 0;
  const after = Math.max(-6, Math.min(6, before + delta));
  c.stages[key] = after;
  if (after === before)
    logs.push(`${he} של ${c.name} לא יכולה ${delta > 0 ? 'לעלות' : 'לרדת'} עוד!`);
  else
    logs.push(`${he} של ${c.name} ${delta > 0 ? 'עלתה' : 'ירדה'}!`);
}

export interface EntryOptions {
  entrySide?: SideField;
  opponentSide?: SideField;
  // Set when the entry ability itself was just copied by Trace, so a
  // copied Trace cannot chain.
  viaTrace?: boolean;
}

// Apply one pokemon's switch-in ability. Mutates field / stages /
// volatile in place and returns Hebrew log lines. `opponent` is whoever
// is already active on the other side (null if none / fainted).
export function applyEntryAbility(entry: EntryCombatant,
  opponent: EntryCombatant | null, fieldIn: FieldState,
  opts: EntryOptions = {}): string[] {
  const logs: string[] = [];
  if (!entry || entry.hp <= 0) return logs;
  const field = ensureField(fieldIn);
  entry.volatile = ensureVolatile(entry.volatile);
  if (opponent) opponent.volatile = ensureVolatile(opponent.volatile);
  const ability = activeAbility(entry);
  if (!ability || ability === 'none') return logs;
  const foeAbility = opponent && opponent.hp > 0 ? activeAbility(opponent) : '';
  // Primal weather (turns 0 = no countdown) ends when its bearer
  // leaves: if neither side now carries a primal ability, clear it.
  if (field.weather && field.weatherTurns === 0
    && !PRIMAL_WEATHER_ABILITIES.has(ability)
    && !PRIMAL_WEATHER_ABILITIES.has(foeAbility)) {
    field.weather = '';
    logs.push('מזג האוויר הקדום התפוגג!');
  }
  const announce = () => logs.push(
    `${entry.name} נכנס לקרב — היכולת ${abilityLabel(ability)} הופעלה!`);

  const weather = WEATHER_ENTRY_ABILITIES[ability];
  if (weather) {
    announce();
    if (PRIMAL_WEATHER_ABILITIES.has(foeAbility)
      && !PRIMAL_WEATHER_ABILITIES.has(ability)) {
      logs.push('מזג האוויר הקדום חזק מדי ולא השתנה!');
      return logs;
    }
    field.weather = weather.weather;
    field.weatherTurns = weather.turns;
    logs.push(weather.he);
    if (WEATHER_SUPPRESSORS.has(foeAbility))
      logs.push('אבל השפעת מזג האוויר מנוטרלת!');
    return logs;
  }

  const terrain = TERRAIN_ENTRY_ABILITIES[ability];
  if (terrain) {
    announce();
    field.terrain = terrain.terrain;
    field.terrainTurns = 5;
    logs.push(terrain.he);
    return logs;
  }

  if (WEATHER_SUPPRESSORS.has(ability)) {
    announce();
    logs.push(field.weather
      ? 'השפעת מזג האוויר מנוטרלת כל עוד הוא בקרב!'
      : 'מזג האוויר לא ישפיע על הקרב!');
    return logs;
  }

  switch (ability) {
    case 'intimidate': {
      announce();
      if (!opponent || opponent.hp <= 0) return logs;
      if (opponent.volatile.substituteHp > 0) {
        logs.push(`התחליף של ${opponent.name} חסם את ההפחדה!`);
      } else if (foeAbility === 'guard-dog') {
        changeStage(opponent, 'atk', 1, logs, 'התקפה');
      } else if (foeAbility === 'mirror-armor') {
        logs.push(`השריון של ${opponent.name} החזיר את ההפחדה!`);
        changeStage(entry, 'atk', -1, logs, 'התקפה');
      } else if (INTIMIDATE_IMMUNE.has(foeAbility)) {
        logs.push(`${opponent.name} לא נבהל בזכות ${abilityLabel(foeAbility)}!`);
      } else {
        changeStage(opponent, 'atk', -1, logs, 'התקפה');
        if (foeAbility === 'rattled')
          changeStage(opponent, 'spe', 1, logs, 'מהירות');
      }
      return logs;
    }
    case 'download': {
      announce();
      if (!opponent || opponent.hp <= 0) return logs;
      const def = (opponent.stats?.def || 1) * stageMult(opponent.stages?.def);
      const spd = (opponent.stats?.spd || 1) * stageMult(opponent.stages?.spd);
      changeStage(entry, def < spd ? 'atk' : 'spa', 1, logs,
        def < spd ? 'התקפה' : 'התקפה מיוחדת');
      return logs;
    }
    case 'trace': {
      if (opts.viaTrace || !opponent || opponent.hp <= 0 || !foeAbility
        || TRACE_BLOCKED.has(foeAbility)) return logs;
      announce();
      entry.volatile.abilityOverride = foeAbility;
      logs.push(`${entry.name} העתיק את היכולת ${abilityLabel(foeAbility)} של ${opponent.name}!`);
      // A copied entry ability activates immediately (Trace into
      // Drizzle starts rain, Trace into Intimidate intimidates…).
      logs.push(...applyEntryAbility(entry, opponent, field,
        { ...opts, viaTrace: true }));
      return logs;
    }
    case 'screen-cleaner': {
      announce();
      let cleared = false;
      for (const side of [opts.entrySide, opts.opponentSide]) {
        if (!side) continue;
        if (side.reflectTurns || side.lightScreenTurns || side.auroraVeilTurns)
          cleared = true;
        side.reflectTurns = 0; side.lightScreenTurns = 0;
        side.auroraVeilTurns = 0;
      }
      for (const c of [entry, opponent]) {
        if (!c) continue;
        if (c.volatile.reflectTurns || c.volatile.lightScreenTurns)
          cleared = true;
        c.volatile.reflectTurns = 0; c.volatile.lightScreenTurns = 0;
      }
      logs.push(cleared ? 'כל המסכים בזירה נוקו!' : 'אין מסכים לנקות.');
      return logs;
    }
    case 'intrepid-sword':
    case 'dauntless-shield':
    case 'supersweet-syrup': {
      // Once per battle (Gen IX rule), even across switch-outs — the
      // flag rides the volatile and switch-out clearing preserves it.
      if (entry.volatile.entryOnceUsed) return logs;
      entry.volatile.entryOnceUsed = true;
      announce();
      if (ability === 'intrepid-sword')
        changeStage(entry, 'atk', 1, logs, 'התקפה');
      else if (ability === 'dauntless-shield')
        changeStage(entry, 'def', 1, logs, 'הגנה');
      else if (opponent && opponent.hp > 0
        && opponent.volatile.substituteHp <= 0)
        changeStage(opponent, 'eva', -1, logs, 'חמיקה');
      return logs;
    }
    case 'frisk': {
      announce();
      logs.push(opponent && opponent.hp > 0
        ? `${entry.name} בדק את ${opponent.name} — אין פריט מוחזק.`
        : `${entry.name} סרק את הזירה.`);
      return logs;
    }
    case 'forewarn': {
      announce();
      const moves = (opponent?.moves || [])
        .map(m => CANONICAL_MOVES[m]).filter(Boolean);
      const strongest = moves.sort((a: any, b: any) =>
        (b.power || 0) - (a.power || 0))[0];
      if (opponent && opponent.hp > 0 && strongest)
        logs.push(`${entry.name} מזהיר: ל${opponent.name} יש את ${strongest.name}!`);
      return logs;
    }
    case 'anticipation': {
      announce();
      const dangerous = (opponent?.moves || []).some(m => {
        const md: any = CANONICAL_MOVES[m];
        if (!md) return false;
        if (['guillotine', 'horn-drill', 'fissure', 'sheer-cold'].includes(m))
          return true;
        return !!md.power && typeEffectiveness(md.type, entry.types) > 1;
      });
      if (opponent && opponent.hp > 0)
        logs.push(dangerous
          ? `${entry.name} רועד — ליריב יש מתקפה מסוכנת!`
          : `${entry.name} רגוע — אין סכנה מיוחדת.`);
      return logs;
    }
    default:
      if (ANNOUNCE_ONLY[ability]) {
        announce();
        logs.push(`${entry.name} ${ANNOUNCE_ONLY[ability]}`);
      }
      return logs;
  }
}

// Opening pair: both enter at once, abilities resolve in speed order
// (faster first), so the slower weather/terrain setter has the last
// word — exactly how the games settle Drizzle vs Drought leads.
export function applyEntryAbilities(
  a: EntryCombatant, b: EntryCombatant, field: FieldState,
  sides: { aSide?: SideField; bSide?: SideField } = {}): string[] {
  const speed = (c: EntryCombatant) =>
    (c.stats?.spe || 0) * stageMult(c.stages?.spe);
  const order = speed(a) >= speed(b)
    ? [{ c: a, foe: b, side: sides.aSide, foeSide: sides.bSide },
       { c: b, foe: a, side: sides.bSide, foeSide: sides.aSide }]
    : [{ c: b, foe: a, side: sides.bSide, foeSide: sides.aSide },
       { c: a, foe: b, side: sides.aSide, foeSide: sides.bSide }];
  const logs: string[] = [];
  for (const { c, foe, side, foeSide } of order)
    logs.push(...applyEntryAbility(c, foe.hp > 0 ? foe : null, field,
      { entrySide: side, opponentSide: foeSide }));
  return logs;
}

// True while a weather-suppressing ability (Air Lock / Cloud Nine) is
// on the field: weather stays set but has no effect.
export const weatherSuppressedBy = (...cs: (EntryCombatant | null | undefined)[]) =>
  cs.some(c => c && c.hp > 0 && WEATHER_SUPPRESSORS.has(activeAbility(c)));
