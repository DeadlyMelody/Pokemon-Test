// Shared move execution for BOTH battle engines (regular field/trainer/
// gym/league/async-PvP and live PvP). One code path, so a move can never
// work in one engine and silently do nothing in the other — the exact
// class of bug behind the False Swipe report. Canonical numbers come from
// move-data.ts (PokeAPI snapshot); special mechanics from move-effects.ts;
// ailments/stat stages from ailments.ts.
import {
  Combatant, ensureVolatile, preMoveCheck, tryApplyAilment, applyNamedVolatile,
  applyStatChanges, statChangesApplyToSelf, isSelfOrFieldStatusMove,
  typeImmunityBlocksMove, statusImmune, flinchChance, PROTECT_MOVES,
  PROTECT_PIERCE_MOVES, SCREEN_MOVES, tryProtect, tryScreen, tryWorrySeed,
  isProtectedFrom, stageMult, accuracyMult, activeAbility, SOUND_MOVES,
  SELF_THAW_MOVES,
} from './ailments.js';
import {
  FieldState, SideField, ensureField, WEATHER_MOVES, TERRAIN_MOVES,
  HAZARD_MOVES, PHAZE_MOVES, SWITCH_MOVES, OHKO_MOVES, TWO_TURN_MOVES,
  RECHARGE_MOVES, RAMPAGE_MOVES, TRAP_LOCK_MOVES, SCREEN_BREAK_MOVES,
  HAZARD_CLEAR_MOVES, rollHits, critChance, ohkoAccuracy, effectivePower,
  fixedDamage, FIXED_DAMAGE_MOVES, effectiveMoveType, fieldWeatherMult,
  terrainMult, CONTACT_MOVES,
} from './move-effects.js';
import { typeEffectiveness } from './data.js';
import { capNonKoDamage } from './false-swipe.js';
import { weatherSuppressedBy, PRIMAL_WEATHER_ABILITIES } from './entry-abilities.js';

export interface MoveActor extends Combatant {
  moves: string[];
  happiness?: number; weightHg?: number;
  setHp: (hp: number) => Promise<void> | void;
  sync?: () => void;
}
export interface MoveContext {
  field: FieldState;
  atkSide: SideField; defSide: SideField;
  defenderMoved?: boolean;
  defenderMoveName?: string; defenderMoveDef?: any;
  getMoveDef: (name: string) => Promise<any>;
  log: (text: string) => void;
  deductPp: (md: any) => Promise<boolean>;
  cureTeam?: () => void;
  weatherBonusType?: string; // zone weather house bonus (+20%)
  rng?: () => number;
}
export interface MoveOutcome {
  switchOut?: boolean; batonPass?: boolean; phaze?: boolean; flee?: boolean;
  payday?: number; sketchMove?: string; transformed?: boolean;
}

export const BULLETPROOF_MOVES = new Set(['bullet-seed', 'seed-bomb', 'sludge-bomb', 'acid-spray',
  'aura-sphere', 'focus-blast', 'energy-ball', 'shadow-ball', 'gyro-ball',
  'electro-ball', 'weather-ball', 'mist-ball', 'rock-wrecker', 'zap-cannon',
  'octazooka', 'magnet-bomb', 'barrage', 'egg-bomb', 'pyro-ball', 'beak-blast',
  'pollen-puff', 'misty-explosion', 'armor-cannon', 'mystical-power']);

// Ability immunities the damage engine actually applies (battle-move.ts):
// the displayed effectiveness must include them, or Earthquake vs
// Levitate shows x2 and then deals 0 (audit item 14). Returns the
// ability slug that negates the move, or ''.
export function abilityImmunity(md: any, opp: any, rawEff: number): string {
  const ab = String(opp?.volatile?.abilityOverride || (opp?.abilities || [])[0] || '');
  if (!ab) return '';
  const t = md.type;
  if (ab === 'levitate' && t === 'ground'
    && !opp.volatile?.grounded && !opp.volatile?.ingrain) return ab;
  if (ab === 'flash-fire' && t === 'fire') return ab;
  if ((ab === 'water-absorb' || ab === 'dry-skin' || ab === 'storm-drain') && t === 'water') return ab;
  if ((ab === 'volt-absorb' || ab === 'motor-drive' || ab === 'lightning-rod') && t === 'electric') return ab;
  if (ab === 'sap-sipper' && t === 'grass') return ab;
  if (ab === 'soundproof' && SOUND_MOVES.has(md.name)) return ab;
  if (ab === 'bulletproof' && BULLETPROOF_MOVES.has(md.name)) return ab;
  if (ab === 'wonder-guard' && md.cls !== 'status' && Number(md.power) > 0 && rawEff <= 1) return ab;
  return '';
}

const PUNCH = new Set(['mega-punch', 'fire-punch', 'ice-punch', 'thunder-punch',
  'mach-punch', 'drain-punch', 'dynamic-punch', 'focus-punch', 'hammer-arm',
  'ice-hammer', 'shadow-punch', 'sky-uppercut', 'comet-punch', 'bullet-punch',
  'power-up-punch', 'plasma-fists', 'surging-strikes', 'wicked-blow',
  'double-iron-bash', 'meteor-mash', 'rage-fist', 'jet-punch']);
const BITE = new Set(['bite', 'crunch', 'fire-fang', 'ice-fang', 'thunder-fang',
  'poison-fang', 'hyper-fang', 'psychic-fangs', 'jaw-lock', 'fishious-rend']);
const PULSE = new Set(['water-pulse', 'dark-pulse', 'dragon-pulse', 'aura-sphere',
  'origin-pulse', 'terrain-pulse', 'heal-pulse']);
const RECOIL_FREE = new Set(['rock-head', 'magic-guard']);
const HIT_SEMI: Record<string, string[]> = {
  air: ['thunder', 'hurricane', 'gust', 'twister', 'sky-uppercut', 'smack-down',
    'thousand-arrows', 'upper-hand'],
  underground: ['earthquake', 'magnitude', 'fissure'],
  underwater: ['surf', 'whirlpool'],
  vanish: [],
};
const METRONOME_EXCLUDE = new Set(['metronome', 'mirror-move', 'copycat', 'assist',
  'sketch', 'transform', 'sleep-talk', 'struggle', 'splash', 'celebrate',
  'happy-hour', 'hold-hands', 'destiny-bond', 'endure', 'protect', 'detect',
  'counter', 'mirror-coat', 'metal-burst', 'focus-punch', 'shell-trap',
  'beak-blast', 'snore', 'fling', 'natural-gift', 'recycle', 'bestow', 'trick',
  'switcheroo', 'thief', 'covet', 'knock-off', 'corrosive-gas', 'revival-blessing']);

export function effectivePriority(move: any, field?: FieldState | null,
  atkTypes: string[] = []): number {
  let p = Number(move?.priority) || 0;
  if (move?.name === 'grassy-glide' && field?.terrain === 'grassy') p = 1;
  return p;
}

function abilityOf(c: Combatant): string { return activeAbility(c); }

// Damage calculation: canonical formula with stages, burn, screens,
// weather/terrain, crit stages, variable/fixed power, OHKO, multi-hit,
// ability modifiers and type-override moves.
export function calculateDamage(atk: MoveActor, def: MoveActor, move: any,
  ctx: MoveContext): any {
  const rng = ctx.rng || Math.random;
  // Air Lock / Cloud Nine: weather stays set but has no effect.
  const field = weatherSuppressedBy(atk, def)
    ? { ...ctx.field, weather: '' } : ctx.field;
  const moveType = effectiveMoveType(move, atk, field);
  const defTypes = def.volatile.typesOverride?.length ? def.volatile.typesOverride : def.types;
  let eff = typeEffectiveness(moveType, defTypes);
  if (move.name === 'freeze-dry' && defTypes.includes('water')) eff *= 4;
  if (move.name === 'flying-press') eff *= typeEffectiveness('flying', defTypes);
  if (move.name === 'thousand-arrows' && defTypes.includes('flying')) eff = Math.max(eff, 1);
  if (eff === 0 && ((def.volatile.identified && ['normal', 'fighting'].includes(moveType))
    || (def.volatile.identifiedPsychic && moveType === 'psychic'))) eff = 1;
  if (move.name === 'struggle') eff = 1;
  // Delta Stream: Flying types lose their weaknesses in strong winds.
  if (field.weather === 'strong-winds' && defTypes.includes('flying')
    && typeEffectiveness(moveType, ['flying']) > 1 && eff > 1) eff /= 2;
  // Levitate / gravity / grounded
  if (moveType === 'ground' && abilityOf(def) === 'levitate'
    && !(field.gravityTurns > 0) && !def.volatile.grounded && !def.volatile.ingrain
    && !def.volatile.magnetRiseTurns) eff = 0;
  if (moveType === 'ground' && def.volatile.magnetRiseTurns > 0) eff = 0;
  if (field.gravityTurns > 0 && defTypes.includes('flying') && moveType === 'ground')
    eff = Math.max(eff, 1);

  const isStatus = !move.power && move.cls === 'status'
    && !FIXED_DAMAGE_MOVES.has(move.name) && !OHKO_MOVES.has(move.name)
    && effectivePower(move, atk, def, powerCtx({ ...ctx, field }, atk, def)) == null;
  // Accuracy
  let acc = move.accuracy;
  if (OHKO_MOVES.has(move.name)) acc = ohkoAccuracy(move.name, atk, def);
  if ((move.name === 'thunder' || move.name === 'hurricane') && field.weather === 'rain') acc = null;
  if ((move.name === 'thunder' || move.name === 'hurricane') && field.weather === 'sun') acc = 50;
  if (move.name === 'blizzard' && (field.weather === 'snow' || field.weather === 'hail')) acc = null;
  if (move.name === 'toxic' && atk.types.includes('poison')) acc = null;
  if (atk.volatile.lockOn) acc = null;
  if (abilityOf(atk) === 'no-guard' || abilityOf(def) === 'no-guard') acc = null;
  const semi = def.volatile.semiInvulnerable;
  if (semi && !(HIT_SEMI[semi] || []).includes(move.name)
    && !isSelfOrFieldStatusMove(move, atk.types))
    return { dmg: 0, move, moveType, missed: true, semiDodge: true, eff, crit: false };
  if (acc != null) {
    let a = acc * accuracyMult(atk.stages?.acc, def.stages?.eva);
    if (field.gravityTurns > 0) a *= 5 / 3;
    if (abilityOf(atk) === 'compound-eyes') a *= 1.3;
    if (abilityOf(atk) === 'victory-star') a *= 1.1;
    if (abilityOf(def) === 'sand-veil' && field.weather === 'sand') a *= 0.8;
    if (abilityOf(def) === 'snow-cloak' && (field.weather === 'snow' || field.weather === 'hail')) a *= 0.8;
    if (rng() * 100 > a) return { dmg: 0, move, moveType, missed: true, eff, crit: false };
  }
  if (isStatus || move.cls === 'status' && !FIXED_DAMAGE_MOVES.has(move.name)
    && !OHKO_MOVES.has(move.name))
    return { dmg: 0, move, moveType, missed: false, eff, crit: false, stab: 1, weatherMult: 1 };
  if (eff === 0) return { dmg: 0, move, moveType, missed: false, eff, crit: false, immune: true };

  if (OHKO_MOVES.has(move.name))
    return { dmg: def.hp, move, moveType, missed: false, eff, crit: false, ohko: true, hits: 1 };
  const fixed = fixedDamage(move, atk, def, powerCtx({ ...ctx, field }, atk, def));
  if (fixed != null)
    return { dmg: capNonKoDamage(move.name, def.hp, fixed), move, moveType,
      missed: false, eff, crit: false, fixed: true, hits: 1 };

  const power = effectivePower(move, atk, def, powerCtx({ ...ctx, field }, atk, def));
  if (!power) return { dmg: 0, move, moveType, missed: false, eff, crit: false, failed: true };

  const physical = move.cls !== 'special';
  // Psyshock/Psystrike/Secret Sword hit Defense; Body Press uses Defense.
  const atkKey = move.name === 'body-press' ? 'def' : physical ? 'atk' : 'spa';
  const defKey = ['psyshock', 'psystrike', 'secret-sword'].includes(move.name) ? 'def'
    : physical ? 'def' : 'spd';
  let atkStat = (atk.stats[atkKey] || 1) * stageMult(atk.stages?.[atkKey]);
  if (atk.volatile.atkDefSwapped && atkKey === 'atk')
    atkStat = (atk.stats.def || 1) * stageMult(atk.stages?.def);
  if (atk.status === 'burn' && physical && move.name !== 'facade'
    && abilityOf(atk) !== 'guts') atkStat = Math.floor(atkStat / 2);
  if (abilityOf(atk) === 'guts' && atk.status && physical) atkStat *= 1.5;
  if (abilityOf(atk) === 'toxic-boost' && (atk.status === 'poison' || atk.status === 'badly-poisoned') && physical) atkStat *= 1.5;
  if (abilityOf(atk) === 'flare-boost' && atk.status === 'burn' && !physical) atkStat *= 1.5;
  if (abilityOf(atk) === 'huge-power' || abilityOf(atk) === 'pure-power') { if (physical) atkStat *= 2; }
  if (abilityOf(atk) === 'hustle' && physical) atkStat *= 1.5;
  let defStat = Math.max(1, (def.stats[defKey] || 1) * stageMult(def.stages?.[defKey]));
  if (field.weather === 'sand' && defTypes.includes('rock') && defKey === 'spd') defStat *= 1.5;
  if ((field.weather === 'snow') && defTypes.includes('ice') && defKey === 'def') defStat *= 1.5;
  if (abilityOf(def) === 'marvel-scale' && def.status && defKey === 'def') defStat *= 1.5;
  if (abilityOf(def) === 'fur-coat' && physical) defStat *= 2;
  if (abilityOf(def) === 'ice-scales' && !physical) defStat *= 2;
  if (abilityOf(def) === 'grass-pelt' && field.terrain === 'grassy' && defKey === 'def') defStat *= 1.5;

  const stab = atk.types.includes(moveType) ? (abilityOf(atk) === 'adaptability' ? 2 : 1.5) : 1;
  let mult = stab * eff;
  mult *= fieldWeatherMult(field, moveType);
  mult *= terrainMult(field, moveType, move.name);
  if (!field.weather && ctx.weatherBonusType === moveType) mult *= 1.2;
  // Ability power modifiers
  const ab = abilityOf(atk);
  if (ab === 'technician' && power <= 60) mult *= 1.5;
  if (ab === 'iron-fist' && PUNCH.has(move.name)) mult *= 1.2;
  if (ab === 'strong-jaw' && BITE.has(move.name)) mult *= 1.5;
  if (ab === 'mega-launcher' && PULSE.has(move.name)) mult *= 1.5;
  if (ab === 'punk-rock' && SOUND_MOVES.has(move.name)) mult *= 1.3;
  if (ab === 'reckless' && (move.drain || 0) < 0) mult *= 1.2;
  if (ab === 'sheer-force' && (move.ailmentChance || move.flinchChance || move.statChance)) mult *= 1.3;
  if (ab === 'sand-force' && field.weather === 'sand'
    && ['rock', 'ground', 'steel'].includes(moveType)) mult *= 1.3;
  if (ab === 'analytic' && ctx.defenderMoved) mult *= 1.3;
  if (ab === 'tinted-lens' && eff < 1) mult *= 2;
  if (ab === 'sniper') { /* crit boost below */ }
  if (atk.volatile.charged && moveType === 'electric') mult *= 2;
  if (def.volatile.tarShot && moveType === 'fire') mult *= 2;
  const dab = abilityOf(def);
  // Aura abilities (field-wide, announced on entry).
  const auraOf = (kind: string) => abilityOf(atk) === kind || abilityOf(def) === kind;
  if (moveType === 'dark' && auraOf('dark-aura'))
    mult *= auraOf('aura-break') ? 0.75 : 1.33;
  if (moveType === 'fairy' && auraOf('fairy-aura'))
    mult *= auraOf('aura-break') ? 0.75 : 1.33;
  if (dab === 'thick-fat' && (moveType === 'fire' || moveType === 'ice')) mult *= 0.5;
  if (dab === 'heatproof' && moveType === 'fire') mult *= 0.5;
  if (dab === 'water-bubble' && moveType === 'fire') mult *= 0.5;
  if (dab === 'fluffy') mult *= moveType === 'fire' ? 2 : 0.5;
  if (dab === 'punk-rock' && SOUND_MOVES.has(move.name)) mult *= 0.5;
  if (['filter', 'solid-rock', 'prism-armor'].includes(dab) && eff > 1) mult *= 0.75;
  if (['multiscale', 'shadow-shield'].includes(dab) && def.hp >= def.maxHp) mult *= 0.5;

  const crit = ctx.defSide.luckyChantTurns > 0 ? false : rng() < critChance(move, atk.volatile);
  const screened = !crit && ((physical
    ? (def.volatile.reflectTurns > 0 || ctx.defSide.reflectTurns > 0
      || ctx.defSide.auroraVeilTurns > 0)
    : (def.volatile.lightScreenTurns > 0 || ctx.defSide.lightScreenTurns > 0
      || ctx.defSide.auroraVeilTurns > 0)));
  const hits = rollHits(move, rng);
  let perHitPower = power;
  if (move.name === 'triple-kick' || move.name === 'triple-axel')
    perHitPower = power; // escalating handled by hit multiplier below
  const base = (((2 * atk.level / 5 + 2) * perHitPower * atkStat / defStat) / 50 + 2);
  let dmg = Math.max(1, Math.floor(base * mult * (crit ? (ab === 'sniper' ? 2.25 : 1.5) : 1)
    * (screened ? 0.5 : 1) * (0.85 + rng() * 0.15)));
  if (hits > 1) {
    if (move.name === 'triple-kick' || move.name === 'triple-axel')
      dmg = Math.floor(dmg * (1 + 2 + 3) / 1) && Math.floor(dmg * 6 / 3);
    else if (move.name === 'double-iron-bash' || move.name === 'dragon-darts'
      || move.name === 'dual-wingbeat' || move.name === 'double-kick'
      || move.name === 'twineedle' || move.name === 'bonemerang'
      || move.name === 'gear-grind' || move.name === 'double-hit')
      dmg *= hits;
    else dmg *= hits;
  }
  if (move.name === 'surging-strikes' || move.name === 'triple-axel'
    || move.name === 'triple-kick') { /* hits already in canonical data */ }
  const capped = capNonKoDamage(move.name, def.hp, dmg);
  return { dmg: capped, move, moveType, missed: false, eff, crit, screened,
    stab, weatherMult: fieldWeatherMult(field, moveType), hits, power,
    nonKoCapped: capped < dmg };
}
function powerCtx(ctx: MoveContext, atk: MoveActor, def: MoveActor): any {
  return {
    field: ctx.field, defenderMoved: ctx.defenderMoved,
    attackerMovedFirst: !ctx.defenderMoved,
    happiness: atk.happiness ?? 70,
    atkWeightHg: atk.weightHg || 0, defWeightHg: def.weightHg || 0,
    consecutive: atk.volatile.consecutiveCount || 0,
    stockpile: atk.volatile.stockpile || 0,
    lastDamageTaken: atk.volatile.damageTakenThisTurn || 0,
    lastDamageClass: atk.volatile.lastDamageClass || '',
    rng: ctx.rng,
  };
}

// Apply damage respecting substitute / endure / sturdy / disguise /
// destiny bond bookkeeping. Returns actual HP damage dealt to defender.
async function applyDamage(atk: MoveActor, def: MoveActor, dmg: number,
  move: any, ctx: MoveContext): Promise<number> {
  if (dmg <= 0 || def.hp <= 0) return 0;
  const v = def.volatile;
  if (v.substituteHp > 0 && !SOUND_MOVES.has(move.name)
    && abilityOf(atk) !== 'infiltrator') {
    v.substituteHp -= dmg;
    ctx.log(`התחליף של ${def.name} ספג את הנזק!`);
    if (v.substituteHp <= 0) { v.substituteHp = 0; ctx.log(`התחליף של ${def.name} נשבר!`); }
    return 0;
  }
  if (abilityOf(def) === 'disguise' && !v.disguiseUsed) {
    v.disguiseUsed = true;
    ctx.log(`התחפושת של ${def.name} ספגה את המכה!`);
    return 0;
  }
  let actual = dmg;
  if (actual >= def.hp && def.hp > 1
    && (v.endureTurn || (abilityOf(def) === 'sturdy' && def.hp >= def.maxHp))) {
    actual = def.hp - 1;
    ctx.log(v.endureTurn
      ? `${def.name} החזיק מעמד עם 1 HP בזכות Endure!`
      : `${def.name} החזיק מעמד עם 1 HP בזכות היכולת Sturdy!`);
  }
  const before = def.hp;
  await def.setHp(def.hp - actual);
  actual = before - def.hp;
  v.lastDamageTaken = actual;
  v.lastDamageClass = move.cls === 'special' ? 'special' : 'physical';
  v.damageTakenThisTurn = (v.damageTakenThisTurn || 0) + actual;
  v.timesHit = (v.timesHit || 0) + 1;
  if (v.bideTurns > 0) v.bideDamage = (v.bideDamage || 0) + actual;
  if (def.hp <= 0 && v.destinyBond && atk.hp > 0) {
    ctx.log(`${def.name} לקח את ${atk.name} איתו בקשר הגורל!`);
    await atk.setHp(0);
  }
  if (def.hp <= 0 && v.grudge && atk.hp > 0)
    ctx.log(`הטינה של ${def.name} מחקה את ה־PP של ${move.name}!`);
  return actual;
}

const healBy = async (c: MoveActor, amount: number, ctx: MoveContext, what: string) => {
  const healed = Math.min(c.maxHp - c.hp, Math.max(0, Math.floor(amount)));
  if (healed > 0 && c.hp > 0) {
    await c.setHp(c.hp + healed);
    ctx.log(`${c.name} ריפא ${healed} HP ${what}.`);
  }
  return healed;
};

export async function executeMoveCore(atk: MoveActor, def: MoveActor,
  moveName: string, ctx: MoveContext, opts: { bypassPrecheck?: boolean } = {},
): Promise<MoveOutcome> {
  const out: MoveOutcome = {};
  const logged: string[] = [];
  const origLog = ctx.log;
  ctx = { ...ctx, log: (t: string) => { logged.push(t); origLog(t); } };
  const rng = ctx.rng || Math.random;
  const field = ctx.field = ensureField(ctx.field);
  atk.volatile = ensureVolatile(atk.volatile);
  def.volatile = ensureVolatile(def.volatile);
  if (atk.hp <= 0) { ctx.log(`${atk.name} התעלף ולא הספיק להשתמש ב־${moveName}.`); return out; }
  if (!opts.bypassPrecheck && atk.volatile.encoreTurns > 0 && atk.volatile.encoreMove
    && moveName !== atk.volatile.encoreMove) {
    moveName = atk.volatile.encoreMove;
    ctx.log(`${atk.name} חייב לחזור על ${moveName} בגלל ההדרן!`);
  }
  if (atk.volatile.lockedMove && atk.volatile.lockedTurns > 0)
    moveName = atk.volatile.lockedMove;
  if (atk.volatile.rampageTurns > 0 && atk.volatile.lastMove
    && RAMPAGE_MOVES.has(atk.volatile.lastMove)) moveName = atk.volatile.lastMove;
  let md = await ctx.getMoveDef(moveName);
  const releasing = atk.volatile.chargingMove === moveName;
  if (!opts.bypassPrecheck) {
    if (atk.volatile.rechargeTurn) {
      atk.volatile.rechargeTurn = false;
      ctx.log(`${atk.name} חייב להיטען מחדש ולא יכול לזוז!`);
      atk.sync?.(); return out;
    }
    const pre = preMoveCheck(atk, moveName, md, rng);
    pre.events.forEach(e => ctx.log(e.text));
    if (pre.selfDamage) await atk.setHp(atk.hp - pre.selfDamage);
    atk.sync?.();
    if (!pre.canMove) {
      atk.volatile.chargingMove = ''; atk.volatile.semiInvulnerable = '';
      atk.volatile.lockedMove = ''; atk.volatile.lockedTurns = 0;
      atk.volatile.rampageTurns = 0;
      return out;
    }
  }
  // Imprison: foe cannot use moves the imprisoner knows.
  if (def.volatile.imprisonedMoves?.includes(moveName)) {
    ctx.log(`${moveName} חסום על ידי הכליאה!`); return out;
  }
  if (atk.volatile.throatChopTurns > 0 && SOUND_MOVES.has(moveName)) {
    ctx.log(`${atk.name} לא יכול להשתמש במהלכי קול אחרי מכת גרון!`); return out;
  }
  if (!releasing && !(await ctx.deductPp(md))) {
    ctx.log(`ל${atk.name} אין PP למהלך ${moveName}!`); return out;
  }
  // Pressure: moves aimed at the bearer cost 1 extra PP.
  if (!releasing && abilityOf(def) === 'pressure'
    && !isSelfOrFieldStatusMove(md, atk.types))
    await ctx.deductPp(md).catch(() => false);
  // Primal weather: heavy rain extinguishes Fire moves, harsh sun
  // evaporates Water moves, while the bearer is on the field.
  const primalOf = (c: MoveActor) => PRIMAL_WEATHER_ABILITIES.has(abilityOf(c))
    ? abilityOf(c) : '';
  const primal = primalOf(atk) || primalOf(def);
  const primalMoveType = effectiveMoveType(md, atk, field);
  if ((primal === 'primordial-sea' && primalMoveType === 'fire')
    || (primal === 'desolate-land' && primalMoveType === 'water')) {
    ctx.log(`${moveName} נכשל — מזג האוויר הקדום ביטל אותו!`);
    atk.sync?.(); return out;
  }
  const prevMove = atk.volatile.lastMove;
  atk.volatile.lastMove = moveName;
  if (prevMove === moveName) atk.volatile.consecutiveCount = (atk.volatile.consecutiveCount || 0) + 1;
  else { atk.volatile.consecutiveMove = moveName; atk.volatile.consecutiveCount = 0; }

  // --- move-calling moves ---
  if (moveName === 'sleep-talk' || moveName === 'metronome' || moveName === 'mirror-move'
    || moveName === 'copycat' || moveName === 'assist' || moveName === 'nature-power') {
    let called = '';
    if (moveName === 'sleep-talk') {
      const choices = atk.moves.filter(m => !['sleep-talk', 'snore', 'rest', 'metronome'].includes(m));
      called = choices.length ? choices[Math.floor(rng() * choices.length)] : '';
    } else if (moveName === 'metronome') {
      const pool = ['tackle', 'flamethrower', 'surf', 'thunderbolt', 'ice-beam',
        'psychic', 'earthquake', 'shadow-ball', 'dragon-claw', 'moonblast',
        'close-combat', 'energy-ball', 'stone-edge', 'dark-pulse', 'iron-tail',
        'brave-bird', 'sludge-bomb', 'bug-buzz', 'flash-cannon', 'play-rough'];
      called = pool[Math.floor(rng() * pool.length)];
    } else if (moveName === 'mirror-move' || moveName === 'copycat') {
      called = def.volatile.lastMove || '';
    } else if (moveName === 'assist') {
      const choices = atk.moves.filter(m => m !== 'assist');
      called = choices.length ? choices[Math.floor(rng() * choices.length)] : '';
    } else {
      called = field.terrain === 'electric' ? 'thunderbolt'
        : field.terrain === 'grassy' ? 'energy-ball'
        : field.terrain === 'misty' ? 'moonblast'
        : field.terrain === 'psychic' ? 'psychic' : 'tri-attack';
    }
    if (!called || METRONOME_EXCLUDE.has(called) && moveName === 'metronome') {
      ctx.log(`${atk.name} השתמש ב־${moveName} — אבל זה נכשל!`); return out;
    }
    ctx.log(`${atk.name} השתמש ב־${moveName} וקרא ל־${called}!`);
    return executeMoveCore(atk, def, called,
      { ...ctx, deductPp: async () => true }, { bypassPrecheck: true });
  }
  if (moveName === 'sketch') {
    const target = def.volatile.lastMove;
    if (!target || target === 'sketch') { ctx.log(`sketch נכשל — אין מהלך להעתיק.`); return out; }
    out.sketchMove = target;
    ctx.log(`${atk.name} העתיק את ${target} לצמיתות!`);
    return out;
  }
  if (moveName === 'transform') {
    atk.types = [...def.types]; atk.stats = { ...def.stats, hp: atk.stats.hp };
    atk.stages = { ...def.stages }; atk.moves = [...def.moves];
    atk.volatile.transformed = true; out.transformed = true;
    ctx.log(`${atk.name} הפך ל${def.name}!`);
    atk.sync?.(); return out;
  }

  if (PROTECT_MOVES.has(moveName) || moveName === 'max-guard') {
    tryProtect(atk, moveName, rng).events.forEach(e => ctx.log(e.text));
    atk.sync?.(); return out;
  }
  atk.volatile.protectStreak = 0;
  if (SCREEN_MOVES[moveName]) {
    const r = tryScreen(atk, moveName);
    r.events.forEach(e => ctx.log(e.text));
    if (r.success) {
      if (SCREEN_MOVES[moveName] !== 'light-screen') ctx.atkSide.reflectTurns = 5;
      if (SCREEN_MOVES[moveName] !== 'reflect') ctx.atkSide.lightScreenTurns = 5;
    }
    atk.sync?.(); return out;
  }
  if (moveName === 'rest') {
    if (atk.hp >= atk.maxHp) { ctx.log(`${atk.name} כבר ב־HP מלא — rest נכשל.`); return out; }
    await atk.setHp(atk.maxHp);
    atk.status = 'sleep'; atk.sleepTurns = 2; atk.toxicCounter = 0;
    atk.volatile.nightmare = false;
    ctx.log(`${atk.name} השתמש ב־rest — נרדם ל־2 תורות, HP התמלא לגמרי והסטטוס נרפא!`);
    atk.sync?.(); return out;
  }
  if (moveName === 'curse') {
    ctx.log(`${atk.name} השתמש ב־curse.`);
    if (atk.types.includes('ghost')) {
      if (typeImmunityBlocksMove(md, atk.types, typeEffectiveness('ghost', def.types))) {
        ctx.log(`אין השפעה על ${def.name}!`); atk.sync?.(); return out;
      }
      if (def.volatile.cursed) { ctx.log(`${def.name} כבר מקולל — המהלך נכשל.`); return out; }
      const cost = Math.floor(atk.maxHp / 2);
      await atk.setHp(atk.hp - cost);
      def.volatile.cursed = true;
      ctx.log(`${atk.name} הקריב ${cost} HP והטיל קללה על ${def.name}!`);
    } else {
      atk.stages.atk = Math.min(6, (atk.stages.atk || 0) + 1);
      atk.stages.def = Math.min(6, (atk.stages.def || 0) + 1);
      atk.stages.spe = Math.max(-6, (atk.stages.spe || 0) - 1);
      ctx.log(`${atk.name} התחזק מהקללה: התקפה עלתה (שלב ${atk.stages.atk > 0 ? '+' : ''}${atk.stages.atk}), הגנה עלתה (שלב ${atk.stages.def > 0 ? '+' : ''}${atk.stages.def}), מהירות ירדה (שלב ${atk.stages.spe})!`);
    }
    atk.sync?.(); def.sync?.(); return out;
  }

  // Two-turn charge
  if (TWO_TURN_MOVES[moveName] && !releasing) {
    const instant = ((moveName === 'solar-beam' || moveName === 'solar-blade')
      && field.weather === 'sun'
      || moveName === 'electro-shot' && field.weather === 'rain')
      && !weatherSuppressedBy(atk, def);
    if (!instant) {
      atk.volatile.chargingMove = moveName;
      atk.volatile.semiInvulnerable = TWO_TURN_MOVES[moveName] === 'charge'
        ? '' : TWO_TURN_MOVES[moveName];
      if (moveName === 'skull-bash') atk.stages.def = Math.min(6, (atk.stages.def || 0) + 1);
      if (moveName === 'meteor-beam' || moveName === 'electro-shot')
        atk.stages.spa = Math.min(6, (atk.stages.spa || 0) + 1);
      ctx.log(`${atk.name} מתכונן להשתמש ב־${moveName}…`);
      atk.sync?.(); return out;
    }
  }
  if (releasing) { atk.volatile.chargingMove = ''; atk.volatile.semiInvulnerable = ''; }

  // Conditional priority / first-turn moves
  const defMove = ctx.defenderMoveDef;
  if (moveName === 'first-impression' && atk.volatile.activeTurns > 0) {
    ctx.log(`first-impression עובד רק בתור הראשון!`); return out;
  }
  if ((moveName === 'sucker-punch' || moveName === 'thunderclap' || moveName === 'upper-hand')
    && (!defMove || defMove.cls === 'status' || ctx.defenderMoved)) {
    ctx.log(`${moveName} נכשל — היריב לא תוקף!`); return out;
  }
  if (moveName === 'focus-punch' && (atk.volatile.damageTakenThisTurn || 0) > 0) {
    ctx.log(`${atk.name} איבד ריכוז ולא יכול להשתמש ב־focus-punch!`); return out;
  }
  if ((moveName === 'shell-trap' || moveName === 'beak-blast')
    && (atk.volatile.damageTakenThisTurn || 0) <= 0 && moveName === 'shell-trap') {
    ctx.log(`shell-trap נכשל — לא נפגע בתור הזה.`); return out;
  }
  if (moveName === 'dream-eater' && def.status !== 'sleep') {
    ctx.log(`dream-eater עובד רק על יריב ישן!`); return out;
  }
  if (moveName === 'steel-roller' && !field.terrain) {
    ctx.log(`steel-roller נכשל — אין שטח פעיל.`); return out;
  }
  if (moveName === 'endeavor' && atk.hp >= def.hp) {
    ctx.log(`endeavor נכשל — ה־HP שלך לא נמוך משל היריב.`); return out;
  }
  if ((moveName === 'counter' || moveName === 'mirror-coat' || moveName === 'metal-burst')
    && !(atk.volatile.damageTakenThisTurn || 0)) {
    ctx.log(`${moveName} נכשל — לא ספגת נזק בתור הזה.`); return out;
  }
  if (moveName === 'bide' && atk.volatile.bideTurns <= 0) {
    atk.volatile.bideTurns = 2; atk.volatile.bideDamage = 0;
    ctx.log(`${atk.name} מחכה וסופג נזק…`);
    atk.sync?.(); return out;
  }

  const r = calculateDamage(atk, def, md, ctx);
  md = r.move;
  if (r.missed) {
    const accStage = atk.stages?.acc || 0, evaStage = def.stages?.eva || 0;
    ctx.log(r.semiDodge
      ? `${atk.name} השתמש ב־${moveName} — אבל ${def.name} לא נמצא שם!`
      : `${atk.name} החטיא עם ${moveName}!${accStage < 0 ? ` (הדיוק שלו מופחת, שלב ${accStage})` : ''}${evaStage > 0 ? ` (החמיקה של ${def.name} מוגברת, שלב +${evaStage})` : ''}`);
    if (moveName === 'jump-kick' || moveName === 'high-jump-kick' || moveName === 'supercell-slam') {
      const crash = Math.floor(atk.maxHp / 2);
      await atk.setHp(atk.hp - crash);
      ctx.log(`${atk.name} התרסק ואיבד ${crash} HP!`);
    }
    atk.volatile.lastMoveFailed = true;
    atk.sync?.(); return out;
  }
  const selfTarget = moveName !== 'perish-song'
    && isSelfOrFieldStatusMove(md, atk.types);
  if (typeImmunityBlocksMove(md, atk.types, r.eff)
    && !['soak', 'magic-powder', 'trick-or-treat', 'forests-curse'].includes(moveName)) {
    ctx.log(`${atk.name} השתמש ב־${moveName} — אין השפעה על ${def.name}!`);
    atk.sync?.(); return out;
  }
  if (!selfTarget && isProtectedFrom(def, moveName)) {
    ctx.log(`${atk.name} השתמש ב־${moveName} — אבל ${def.name} הגן על עצמו!`);
    if (def.volatile.protectedTurn && moveName && CONTACT_MOVES.has(moveName)) { /* contact punish below via protect kind */ }
    atk.sync?.(); def.sync?.(); return out;
  }
  // Psychic terrain blocks priority moves against grounded targets.
  if (field.terrain === 'psychic' && effectivePriority(md, field) > 0
    && !def.types.includes('flying') && !selfTarget) {
    ctx.log(`השטח העל־חושי חסם את ${moveName}!`); return out;
  }
  // Ability immunities that absorb/negate
  const dab = abilityOf(def);
  if (!selfTarget && r.dmg >= 0 && def.hp > 0) {
    const absorb = async (text: string, heal = false) => {
      ctx.log(`${atk.name} השתמש ב־${moveName} — ${text}`);
      if (heal) await healBy(def, def.maxHp / 4, ctx, 'מהספיגה');
      atk.sync?.(); def.sync?.();
    };
    if (dab === 'flash-fire' && r.moveType === 'fire') { await absorb(`${def.name} ספג את האש והתחזק!`); return out; }
    if ((dab === 'water-absorb' || dab === 'dry-skin') && r.moveType === 'water') { await absorb(`${def.name} ספג את המים!`, true); return out; }
    if (dab === 'volt-absorb' && r.moveType === 'electric') { await absorb(`${def.name} ספג את החשמל!`, true); return out; }
    if (dab === 'motor-drive' && r.moveType === 'electric') {
      def.stages.spe = Math.min(6, (def.stages.spe || 0) + 1);
      await absorb(`המהירות של ${def.name} עלתה!`); return out;
    }
    if (dab === 'lightning-rod' && r.moveType === 'electric') {
      def.stages.spa = Math.min(6, (def.stages.spa || 0) + 1);
      await absorb(`ההתקפה המיוחדת של ${def.name} עלתה!`); return out;
    }
    if (dab === 'storm-drain' && r.moveType === 'water') {
      def.stages.spa = Math.min(6, (def.stages.spa || 0) + 1);
      await absorb(`ההתקפה המיוחדת של ${def.name} עלתה!`); return out;
    }
    if (dab === 'sap-sipper' && r.moveType === 'grass') {
      def.stages.atk = Math.min(6, (def.stages.atk || 0) + 1);
      await absorb(`ההתקפה של ${def.name} עלתה!`); return out;
    }
    if (dab === 'soundproof' && SOUND_MOVES.has(moveName)) { await absorb(`אין השפעה על ${def.name}!`); return out; }
    if (dab === 'bulletproof' && BULLETPROOF_MOVES.has(moveName)) { await absorb(`אין השפעה על ${def.name}!`); return out; }
    if (dab === 'wonder-guard' && md.cls !== 'status' && r.eff <= 1) { await absorb(`אין השפעה על ${def.name}!`); return out; }
  }
  if (moveName === 'worry-seed') {
    tryWorrySeed(atk, def).events.forEach(e => ctx.log(e.text));
    atk.sync?.(); def.sync?.(); return out;
  }

  // Screen breaking before damage
  if (SCREEN_BREAK_MOVES.has(moveName)) {
    if (def.volatile.reflectTurns || def.volatile.lightScreenTurns
      || ctx.defSide.reflectTurns || ctx.defSide.lightScreenTurns
      || ctx.defSide.auroraVeilTurns) {
      def.volatile.reflectTurns = 0; def.volatile.lightScreenTurns = 0;
      ctx.defSide.reflectTurns = 0; ctx.defSide.lightScreenTurns = 0;
      ctx.defSide.auroraVeilTurns = 0;
      ctx.log(`המסכים של ${def.name} נשברו!`);
    }
  }

  let dealt = 0;
  if (r.dmg > 0) {
    dealt = await applyDamage(atk, def, r.dmg, md, ctx);
    ctx.log(`${atk.name} השתמש ב־${moveName} ועשה ${r.dmg} נזק${r.hits > 1 ? ` ב־${r.hits} מכות` : ''}${r.crit ? ' (קריטי!)' : ''}${r.ohko ? ' — נוקאאוט במכה אחת!' : ''}${r.eff > 1 ? ' — סופר אפקטיבי!' : r.eff < 1 ? ' — לא ממש אפקטיבי…' : ''}${r.screened ? ' (המסך הפחית את הנזק)' : ''}`);
    if (r.moveType === 'fire' && def.status === 'freeze' && def.hp > 0) {
      def.status = ''; ctx.log(`${def.name} הפשיר מהאש!`);
    }
    if (['scald', 'steam-eruption', 'sparkling-aria'].includes(moveName)
      && def.status === 'burn' && def.hp > 0 && moveName === 'sparkling-aria') {
      def.status = ''; ctx.log(`הכוויה של ${def.name} נרפאה!`);
    }
    if (moveName === 'wake-up-slap' && def.status === 'sleep') {
      def.status = ''; def.sleepTurns = 0; ctx.log(`${def.name} התעורר!`);
    }
    if (moveName === 'smelling-salts' && def.status === 'paralysis') {
      def.status = ''; ctx.log(`השיתוק של ${def.name} נרפא!`);
    }
    if (moveName === 'thousand-arrows' || moveName === 'smack-down') {
      def.volatile.grounded = true;
      if (def.types.includes('flying')) {
        def.volatile.typesOverride = def.types.filter(t => t !== 'flying');
        ctx.log(`${def.name} הופל לקרקע!`);
      }
    }
    // Drain / recoil (canonical drain: positive heals, negative recoils)
    if (md.drain && atk.hp > 0 && dealt > 0) {
      if (md.drain > 0) await healBy(atk, dealt * md.drain / 100, ctx, 'מהיניקה');
      else if (!RECOIL_FREE.has(abilityOf(atk))) {
        const recoil = Math.max(1, Math.floor(dealt * -md.drain / 100));
        await atk.setHp(atk.hp - recoil);
        ctx.log(`${atk.name} ספג ${recoil} נזק חוזר.`);
      }
    }
    if (def.hp > 0 && !ctx.defenderMoved && abilityOf(atk) !== 'sheer-force'
      && rng() < flinchChance(md) && !statusImmune(def, 'flinch', moveName))
      def.volatile.flinch = true;
    if (moveName === 'payday') out.payday = atk.level * 5;
  } else if (!selfTarget || true) {
    ctx.log(`${atk.name} השתמש ב־${moveName}.`);
  }
  if (r.nonKoCapped)
    ctx.log(`${def.name} נשאר עם 1 HP — ${moveName} לא יכול להפיל אותו!`);
  atk.volatile.charged = false;
  atk.volatile.laserFocus = false;

  // Self HP costs / explosions
  const hpCost: Record<string, number> = {
    'explosion': 1, 'self-destruct': 1, 'misty-explosion': 1, 'memento': 1,
    'healing-wish': 1, 'lunar-dance': 1, 'final-gambit': 1,
    'mind-blown': 0.5, 'steel-beam': 0.5, 'chloroblast': 0.5,
    'belly-drum': 0.5, 'fillet-away': 0.5, 'shed-tail': 0.5, 'substitute': 0.25,
    'clangorous-soul': 1 / 3,
  };
  if (moveName === 'struggle' && atk.hp > 0 && abilityOf(atk) !== 'magic-guard') {
    const recoil = Math.max(1, Math.floor(atk.maxHp / 4));
    await atk.setHp(atk.hp - recoil);
    ctx.log(`${atk.name} ספג ${recoil} נזק מהמאבק.`);
  }

  // --- field / side effects ---
  if (WEATHER_MOVES[moveName]) {
    if (primal) ctx.log(`${moveName} נכשל — מזג האוויר הקדום חזק מדי!`);
    else {
      field.weather = WEATHER_MOVES[moveName]; field.weatherTurns = 5;
      ctx.log(`מזג האוויר השתנה בגלל ${moveName}!`);
    }
  }
  if (TERRAIN_MOVES[moveName]) {
    field.terrain = TERRAIN_MOVES[moveName]; field.terrainTurns = 5;
    ctx.log(`השטח הפך ל־${moveName}!`);
  }
  if (moveName === 'trick-room') {
    field.trickRoomTurns = field.trickRoomTurns > 0 ? 0 : 5;
    ctx.log(field.trickRoomTurns ? 'הממדים התהפכו — האיטיים זזים ראשונים!' : 'הממדים חזרו לקדמותם.');
  }
  if (moveName === 'gravity') { field.gravityTurns = 5; ctx.log('הכבידה התחזקה!'); }
  if (moveName === 'magic-room') { field.magicRoomTurns = 5; ctx.log('חדר הקסם פעיל — פריטים מוחזקים מושבתים.'); }
  if (moveName === 'wonder-room') { field.wonderRoomTurns = 5; ctx.log('חדר הפלאים החליף הגנות.'); }
  if (HAZARD_MOVES.has(moveName)) {
    const s = ctx.defSide;
    if (moveName === 'spikes') s.spikes = Math.min(3, s.spikes + 1);
    if (moveName === 'toxic-spikes') s.toxicSpikes = Math.min(2, s.toxicSpikes + 1);
    if (moveName === 'stealth-rock') s.stealthRock = true;
    if (moveName === 'sticky-web') s.stickyWeb = true;
    ctx.log(`${moveName} הונח בצד של ${def.name}!`);
  }
  if (moveName === 'tailwind') { ctx.atkSide.tailwindTurns = 4; ctx.log(`רוח גבית מאחורי ${atk.name}!`); }
  if (moveName === 'safeguard') { ctx.atkSide.safeguardTurns = 5; ctx.log(`מגן סטטוס סביב ${atk.name}!`); }
  if (moveName === 'mist') { ctx.atkSide.mistTurns = 5; ctx.log(`ערפל מגן על ${atk.name} מירידת סטטים!`); }
  if (moveName === 'lucky-chant') { ctx.atkSide.luckyChantTurns = 5; ctx.log(`שירת המזל מונעת קריטיים!`); }
  if (moveName === 'aurora-veil') {
    if ((field.weather === 'snow' || field.weather === 'hail')
      && !weatherSuppressedBy(atk, def)) {
      ctx.atkSide.auroraVeilTurns = 5; ctx.log(`מסך Aurora Veil מגן על ${atk.name}!`);
    } else ctx.log(`aurora-veil נכשל — צריך שלג.`);
  }
  if (HAZARD_CLEAR_MOVES.has(moveName) || moveName === 'court-change') {
    const clear = (s: SideField) => { s.spikes = 0; s.toxicSpikes = 0; s.stealthRock = false; s.stickyWeb = false; };
    if (moveName === 'court-change') {
      const a = { ...ctx.atkSide }, d = { ...ctx.defSide };
      Object.assign(ctx.atkSide, { spikes: d.spikes, toxicSpikes: d.toxicSpikes, stealthRock: d.stealthRock, stickyWeb: d.stickyWeb });
      Object.assign(ctx.defSide, { spikes: a.spikes, toxicSpikes: a.toxicSpikes, stealthRock: a.stealthRock, stickyWeb: a.stickyWeb });
      ctx.log('המלכודות החליפו צדדים!');
    } else {
      clear(ctx.atkSide);
      if (moveName === 'defog' || moveName === 'tidy-up') clear(ctx.defSide);
      if (moveName === 'defog') {
        ctx.defSide.reflectTurns = 0; ctx.defSide.lightScreenTurns = 0;
        ctx.defSide.auroraVeilTurns = 0;
        def.volatile.reflectTurns = 0; def.volatile.lightScreenTurns = 0;
      }
      if (moveName === 'rapid-spin' || moveName === 'mortal-spin') {
        atk.volatile.leechSeed = false; atk.volatile.trapTurns = 0;
        atk.volatile.trappedBy = '';
      }
      ctx.log(`המלכודות נוקו!`);
    }
  }
  if (moveName === 'steel-roller' && field.terrain) {
    field.terrain = ''; field.terrainTurns = 0; ctx.log('השטח נהרס!');
  }

  // --- healing / support ---
  const weatherHeal = (base: number) => weatherSuppressedBy(atk, def) ? base
    : field.weather === 'sun' ? 2 / 3 : field.weather ? 1 / 4 : base;
  if (md.healing && atk.hp > 0 && !['rest', 'struggle'].includes(moveName)) {
    let frac = md.healing / 100;
    if (['synthesis', 'moonlight', 'morning-sun'].includes(moveName)) frac = weatherHeal(0.5);
    if (moveName === 'shore-up' && field.weather === 'sand') frac = 2 / 3;
    if (moveName === 'swallow') frac = [0, 0.25, 0.5, 1][atk.volatile.stockpile] || 0;
    if (['heal-pulse', 'floral-healing'].includes(moveName)) {
      await healBy(def, def.maxHp * frac, ctx, 'מהריפוי');
    } else if (frac > 0) {
      if (atk.hp >= atk.maxHp && ['recover', 'roost', 'soft-boiled', 'milk-drink',
        'heal-order', 'slack-off', 'synthesis', 'moonlight', 'morning-sun',
        'shore-up'].includes(moveName)) ctx.log(`${atk.name} כבר ב־HP מלא.`);
      else await healBy(atk, atk.maxHp * frac, ctx, 'מהריפוי');
    }
    if (moveName === 'roost' && atk.types.includes('flying')) {
      atk.volatile.typesOverride = atk.types.filter(t => t !== 'flying');
      atk.volatile.roosted = true;
    }
    if (moveName === 'swallow') atk.volatile.stockpile = 0;
  }
  if (['jungle-healing', 'life-dew', 'lunar-blessing'].includes(moveName)) {
    await healBy(atk, atk.maxHp / 4, ctx, 'מהריפוי');
    if (atk.status) { atk.status = ''; ctx.log(`הסטטוס של ${atk.name} נרפא!`); }
  }
  if (moveName === 'wish') { ctx.atkSide.wishTurns = 2; ctx.log(`${atk.name} הביע משאלה…`); }
  if (moveName === 'future-sight' || moveName === 'doom-desire') {
    ctx.defSide.futureSightTurns = 3;
    ctx.defSide.futureSightDamage = Math.max(1, Math.floor(
      ((2 * atk.level / 5 + 2) * (moveName === 'doom-desire' ? 140 : 120)
        * (atk.stats.spa || 1) / Math.max(1, def.stats.spd || 1)) / 50 + 2));
    ctx.log(`${atk.name} חזה מתקפה עתידית!`);
  }
  if (moveName === 'heal-bell' || moveName === 'aromatherapy') {
    atk.status = ''; atk.sleepTurns = 0; ctx.cureTeam?.();
    ctx.log(`הסטטוסים של הצוות נרפאו!`);
  }
  if (moveName === 'refresh') {
    if (atk.status) { atk.status = ''; ctx.log(`${atk.name} התרענן ונרפא!`); }
  }
  if (moveName === 'purify') {
    if (def.status) {
      def.status = ''; ctx.log(`הסטטוס של ${def.name} טוהר!`);
      await healBy(atk, atk.maxHp / 2, ctx, 'מהטיהור');
    } else ctx.log(`purify נכשל — ליריב אין סטטוס.`);
  }
  if (moveName === 'strength-sap') {
    const amount = (def.stats.atk || 1) * stageMult(def.stages?.atk);
    await healBy(atk, amount, ctx, 'משאיבת הכוח');
  }
  if (moveName === 'pain-split') {
    const avg = Math.floor((atk.hp + def.hp) / 2);
    await atk.setHp(Math.min(atk.maxHp, avg));
    await def.setHp(Math.min(def.maxHp, avg));
    ctx.log(`ה־HP של ${atk.name} ו${def.name} התחלק שווה!`);
  }
  if (moveName === 'present' && r.power === 0) {
    await healBy(def, def.maxHp / 4, ctx, 'מהמתנה');
  }

  // --- volatile self/foe setups ---
  if (moveName === 'substitute') {
    const cost = Math.floor(atk.maxHp / 4);
    if (atk.hp <= cost || atk.volatile.substituteHp > 0) ctx.log(`substitute נכשל.`);
    else {
      await atk.setHp(atk.hp - cost);
      atk.volatile.substituteHp = cost;
      ctx.log(`${atk.name} יצר תחליף!`);
    }
  }
  if (moveName === 'shed-tail') {
    const cost = Math.floor(atk.maxHp / 2);
    if (atk.hp > cost) {
      await atk.setHp(atk.hp - cost);
      atk.volatile.substituteHp = Math.floor(atk.maxHp / 4);
    }
    out.switchOut = true;
  }
  if (moveName === 'aqua-ring') { atk.volatile.aquaRing = true; ctx.log(`טבעת מים סביב ${atk.name}!`); }
  if (moveName === 'magnet-rise') { atk.volatile.magnetRiseTurns = 5; ctx.log(`${atk.name} מרחף באוויר!`); }
  if (moveName === 'focus-energy') { atk.volatile.focusEnergy = true; ctx.log(`${atk.name} מתרכז לקריטי!`); }
  if (moveName === 'laser-focus') { atk.volatile.laserFocus = true; ctx.log(`${atk.name} ממוקד — המכה הבאה קריטית!`); }
  if (moveName === 'destiny-bond') { atk.volatile.destinyBond = true; ctx.log(`${atk.name} קשר את גורלו ביריב!`); }
  if (moveName === 'endure') { atk.volatile.endureTurn = true; ctx.log(`${atk.name} השתמש ב־endure — בתור הזה לא יתעלף ויישאר עם לפחות 1 HP!`); }
  if (moveName === 'grudge') { atk.volatile.grudge = true; ctx.log(`${atk.name} מטיל טינה!`); }
  if (moveName === 'stockpile') {
    atk.volatile.stockpile = Math.min(3, atk.volatile.stockpile + 1);
    ctx.log(`${atk.name} אגר ${atk.volatile.stockpile}!`);
  }
  if (moveName === 'charge') { atk.volatile.charged = true; ctx.log(`${atk.name} נטען בחשמל!`); }
  if (moveName === 'defense-curl') atk.volatile.defenseCurl = true;
  if (moveName === 'lock-on' || moveName === 'mind-reader') {
    atk.volatile.lockOn = true; ctx.log(`${atk.name} נעל מטרה על ${def.name}!`);
  }
  if (moveName === 'imprison') {
    atk.volatile.imprisonedMoves = [...atk.moves];
    def.volatile.imprisonedMoves = [...atk.moves];
    ctx.log(`${def.name} לא יכול להשתמש במהלכים ש${atk.name} מכיר!`);
  }
  if (TRAP_LOCK_MOVES.has(moveName) && def.hp > 0) {
    def.volatile.trappedBy = atk.name;
    if (moveName === 'octolock') def.volatile.octolock = true;
    if (moveName === 'jaw-lock') atk.volatile.trappedBy = def.name;
    if (moveName === 'no-retreat') atk.volatile.trappedBy = atk.name;
    ctx.log(`${def.name} לא יכול לברוח או להתחלף!`);
  }
  if (moveName === 'salt-cure' && def.hp > 0) {
    def.volatile.saltCure = true; ctx.log(`${def.name} כוסה במלח!`);
  }
  if (moveName === 'syrup-bomb' && def.hp > 0) {
    def.volatile.syrupTurns = 3; ctx.log(`${def.name} כוסה בסירופ!`);
  }
  if (moveName === 'throat-chop' && def.hp > 0) def.volatile.throatChopTurns = 2;

  // --- type / ability manipulation ---
  if (moveName === 'soak') { def.volatile.typesOverride = ['water']; ctx.log(`${def.name} הפך לטיפוס מים!`); }
  if (moveName === 'magic-powder') { def.volatile.typesOverride = ['psychic']; ctx.log(`${def.name} הפך לטיפוס על־חושי!`); }
  if (moveName === 'trick-or-treat' && !def.types.includes('ghost')) {
    def.volatile.typesOverride = [...def.types, 'ghost']; ctx.log(`${def.name} קיבל טיפוס רוח!`);
  }
  if (moveName === 'forests-curse' && !def.types.includes('grass')) {
    def.volatile.typesOverride = [...def.types, 'grass']; ctx.log(`${def.name} קיבל טיפוס עשב!`);
  }
  if (moveName === 'conversion') {
    const first = atk.moves.find(m => m !== 'conversion');
    const fd = first ? await ctx.getMoveDef(first) : null;
    if (fd) { atk.volatile.typesOverride = [fd.type]; atk.types = [fd.type]; ctx.log(`${atk.name} הפך לטיפוס ${fd.type}!`); }
  }
  if (moveName === 'reflect-type') {
    atk.volatile.typesOverride = [...def.types]; atk.types = [...def.types];
    ctx.log(`${atk.name} העתיק את טיפוסי ${def.name}!`);
  }
  if (moveName === 'camouflage') {
    const t = field.terrain === 'electric' ? 'electric' : field.terrain === 'grassy' ? 'grass'
      : field.terrain === 'misty' ? 'fairy' : field.terrain === 'psychic' ? 'psychic' : 'normal';
    atk.volatile.typesOverride = [t]; atk.types = [t];
    ctx.log(`${atk.name} התמזג והפך לטיפוס ${t}!`);
  }
  if (moveName === 'burn-up' && atk.types.includes('fire')) {
    atk.volatile.typesOverride = atk.types.filter(t => t !== 'fire');
    atk.types = atk.volatile.typesOverride.length ? atk.volatile.typesOverride : ['normal'];
    ctx.log(`${atk.name} שרף את טיפוס האש שלו!`);
  }
  if (moveName === 'double-shock' && atk.types.includes('electric')) {
    atk.volatile.typesOverride = atk.types.filter(t => t !== 'electric');
    atk.types = atk.volatile.typesOverride.length ? atk.volatile.typesOverride : ['normal'];
    ctx.log(`${atk.name} פרק את טיפוס החשמל שלו!`);
  }
  if (moveName === 'gastro-acid' || moveName === 'core-enforcer') {
    def.volatile.abilityOverride = 'none'; ctx.log(`היכולת של ${def.name} בוטלה!`);
  }
  if (moveName === 'simple-beam') { def.volatile.abilityOverride = 'simple'; ctx.log(`היכולת של ${def.name} הפכה ל־Simple!`); }
  if (moveName === 'entrainment') { def.volatile.abilityOverride = abilityOf(atk); ctx.log(`${def.name} קיבל את היכולת של ${atk.name}!`); }
  if (moveName === 'role-play') { atk.volatile.abilityOverride = abilityOf(def); ctx.log(`${atk.name} העתיק את היכולת של ${def.name}!`); }
  if (moveName === 'skill-swap') {
    const a = abilityOf(atk), d = abilityOf(def);
    atk.volatile.abilityOverride = d; def.volatile.abilityOverride = a;
    ctx.log(`היכולות הוחלפו!`);
  }

  // --- stat manipulation ---
  const resetStages = (c: MoveActor) => { c.stages = { atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0 }; };
  if (moveName === 'haze') { resetStages(atk); resetStages(def); ctx.log('כל שינויי הסטט התאפסו!'); }
  if (moveName === 'clear-smog') { resetStages(def); ctx.log(`שינויי הסטט של ${def.name} התאפסו!`); }
  if (moveName === 'topsy-turvy') {
    for (const k of Object.keys(def.stages)) def.stages[k] = -(def.stages[k] || 0);
    ctx.log(`שינויי הסטט של ${def.name} התהפכו!`);
  }
  if (moveName === 'psych-up') { atk.stages = { ...def.stages }; ctx.log(`${atk.name} העתיק שינויי סטט!`); }
  if (moveName === 'heart-swap') {
    const t = { ...atk.stages }; atk.stages = { ...def.stages }; def.stages = t;
    ctx.log('שינויי הסטט הוחלפו!');
  }
  if (moveName === 'power-swap' || moveName === 'guard-swap') {
    const keys = moveName === 'power-swap' ? ['atk', 'spa'] : ['def', 'spd'];
    for (const k of keys) { const t = atk.stages[k]; atk.stages[k] = def.stages[k]; def.stages[k] = t; }
    ctx.log('שינויי הסטט הוחלפו!');
  }
  if (moveName === 'power-split' || moveName === 'guard-split') {
    const keys = moveName === 'power-split' ? ['atk', 'spa'] : ['def', 'spd'];
    for (const k of keys) {
      const avg = Math.floor(((atk.stats[k] || 0) + (def.stats[k] || 0)) / 2);
      atk.stats[k] = avg; def.stats[k] = avg;
    }
    ctx.log('הסטטים התחלקו שווה!');
  }
  if (moveName === 'speed-swap') {
    const t = atk.stats.spe; atk.stats.spe = def.stats.spe; def.stats.spe = t;
    ctx.log('המהירויות הוחלפו!');
  }
  if (moveName === 'power-trick') {
    atk.volatile.atkDefSwapped = !atk.volatile.atkDefSwapped;
    ctx.log(`${atk.name} החליף התקפה והגנה!`);
  }
  if (moveName === 'acupressure') {
    const keys = ['atk', 'def', 'spa', 'spd', 'spe', 'acc', 'eva'];
    const k = keys[Math.floor(rng() * keys.length)];
    atk.stages[k] = Math.min(6, (atk.stages[k] || 0) + 2);
    ctx.log(`נקודת לחיצה העלתה סטט של ${atk.name}!`);
  }
  if (moveName === 'belly-drum') {
    if (atk.hp <= atk.maxHp / 2) ctx.log(`belly-drum נכשל — אין מספיק HP.`);
    else {
      await atk.setHp(atk.hp - Math.floor(atk.maxHp / 2));
      atk.stages.atk = 6;
      ctx.log(`${atk.name} הקריב HP וההתקפה במקסימום!`);
    }
  }
  if (moveName === 'growth' && field.weather === 'sun'
    && !weatherSuppressedBy(atk, def) && md.statChanges) {
    md = { ...md, statChanges: md.statChanges.map((c: any) => ({ ...c, change: 2 })) };
  }
  if (moveName === 'clangorous-soul' || moveName === 'fillet-away') {
    const cost = Math.floor(atk.maxHp * (hpCost[moveName] || 0));
    if (atk.hp <= cost) { ctx.log(`${moveName} נכשל — אין מספיק HP.`); atk.sync?.(); return out; }
    await atk.setHp(atk.hp - cost);
  }
  if (['mind-blown', 'steel-beam', 'chloroblast'].includes(moveName) && atk.hp > 0) {
    const cost = Math.max(1, Math.floor(atk.maxHp / 2));
    await atk.setHp(atk.hp - cost);
    ctx.log(`${atk.name} איבד ${cost} HP מהמתקפה!`);
  }

  // Ailment + named volatile (safeguard/mist/terrain blocks)
  if (moveName === 'attract' && def.hp > 0
    && !(atk.gender && def.gender && atk.gender !== def.gender
      && atk.gender !== 'genderless' && def.gender !== 'genderless')) {
    ctx.log(`attract נכשל — צריך מין נגדי!`);
    atk.sync?.(); def.sync?.(); return out;
  }
  const sheerForce = abilityOf(atk) === 'sheer-force' && md.cls !== 'status';
  if (def.hp > 0 && !selfTarget && !sheerForce) {
    const blockedBySafeguard = ctx.defSide.safeguardTurns > 0 && md.cls === 'status';
    const blockedByTerrain = (field.terrain === 'misty' && md.cls === 'status')
      || (field.terrain === 'electric' && md.ailment === 'sleep');
    if (blockedBySafeguard || blockedByTerrain) {
      if (md.ailment) ctx.log(`${def.name} מוגן מהסטטוס!`);
    } else if (moveName === 'dire-claw' && rng() < 0.5) {
      const ail = ['poison', 'paralysis', 'sleep'][Math.floor(rng() * 3)];
      tryApplyAilment(atk, def, { ...md, ailment: ail, ailmentChance: 100, cls: 'status' }, rng)
        .events.forEach(e => ctx.log(e.text));
    } else if (moveName === 'tri-attack' && rng() < 0.2) {
      const ail = ['burn', 'freeze', 'paralysis'][Math.floor(rng() * 3)];
      tryApplyAilment(atk, def, { ...md, ailment: ail, ailmentChance: 100, cls: 'status' }, rng)
        .events.forEach(e => ctx.log(e.text));
    } else {
      tryApplyAilment(atk, def, md, rng).events.forEach(e => ctx.log(e.text));
    }
    applyNamedVolatile(atk, def, moveName, rng).events.forEach(e => ctx.log(e.text));
  } else if (selfTarget) {
    applyNamedVolatile(atk, def, moveName, rng).events.forEach(e => ctx.log(e.text));
  }
  if (md.statChanges?.length && !sheerForce) {
    const target = statChangesApplyToSelf(md) ? atk : def;
    const mistBlocks = target === def && ctx.defSide.mistTurns > 0
      && md.statChanges.some((c: any) => c.change < 0);
    if (mistBlocks) ctx.log(`הערפל הגן על ${def.name} מירידת סטט!`);
    else if (target.hp > 0) {
      const before = { ...target.stages };
      applyStatChanges(target, md, rng).events.forEach(e => ctx.log(e.text));
      if (target === def && Object.keys(before).some(k => (target.stages[k] || 0) < (before[k] || 0)))
        def.volatile.statDroppedThisTurn = true;
    }
  }
  if (moveName === 'psycho-shift' && atk.status && !def.status) {
    def.status = atk.status; def.sleepTurns = atk.sleepTurns;
    atk.status = ''; atk.sleepTurns = 0;
    ctx.log(`${atk.name} העביר את הסטטוס ל${def.name}!`);
  }
  if (moveName === 'spite' && def.volatile.lastMove)
    ctx.log(`ה־PP של ${def.volatile.lastMove} של ${def.name} ירד!`);

  // Locked / rampage / recharge bookkeeping
  if (RECHARGE_MOVES.has(moveName) && dealt > 0) atk.volatile.rechargeTurn = true;
  if (RAMPAGE_MOVES.has(moveName)) {
    if (atk.volatile.rampageTurns <= 0) atk.volatile.rampageTurns = 2 + Math.floor(rng() * 2);
    atk.volatile.rampageTurns--;
    if (atk.volatile.rampageTurns <= 0 && atk.hp > 0) {
      atk.volatile.confusionTurns = 2 + Math.floor(rng() * 4);
      ctx.log(`${atk.name} התבלבל מהעייפות!`);
    }
  }
  if (['rollout', 'ice-ball', 'uproar'].includes(moveName)) {
    if (atk.volatile.lockedMove !== moveName) {
      atk.volatile.lockedMove = moveName; atk.volatile.lockedTurns = moveName === 'uproar' ? 3 : 5;
    }
    atk.volatile.lockedTurns--;
    if (atk.volatile.lockedTurns <= 0) atk.volatile.lockedMove = '';
    if (moveName === 'uproar') {
      atk.volatile.uproarTurns = 3;
      if (def.status === 'sleep') { def.status = ''; def.sleepTurns = 0; ctx.log(`${def.name} התעורר מהרעש!`); }
      if (atk.status === 'sleep') { atk.status = ''; atk.sleepTurns = 0; }
    }
  }
  if (moveName === 'bide' && atk.volatile.bideTurns > 0) {
    atk.volatile.bideTurns--;
    if (atk.volatile.bideTurns === 0) {
      const dmg = (atk.volatile.bideDamage || 0) * 2;
      if (dmg > 0 && def.hp > 0) {
        await applyDamage(atk, def, dmg, md, ctx);
        ctx.log(`${atk.name} שחרר את האנרגיה ועשה ${dmg} נזק!`);
      } else ctx.log(`bide נכשל — לא ספג נזק.`);
      atk.volatile.bideDamage = 0;
    }
  }

  // Self-faint moves
  if (['explosion', 'self-destruct', 'misty-explosion', 'memento',
    'healing-wish', 'lunar-dance', 'final-gambit'].includes(moveName)) {
    if (moveName === 'memento' && def.hp > 0) {
      def.stages.atk = Math.max(-6, (def.stages.atk || 0) - 2);
      def.stages.spa = Math.max(-6, (def.stages.spa || 0) - 2);
    }
    if (moveName === 'healing-wish' || moveName === 'lunar-dance')
      ctx.atkSide.healingWish = true;
    await atk.setHp(0);
    ctx.log(`${atk.name} התעלף מהמתקפה!`);
  }
  if (PHAZE_MOVES.has(moveName) && def.hp > 0 && dealt >= 0
    && (moveName === 'roar' || moveName === 'whirlwind' || dealt > 0)) {
    if (def.volatile.ingrain || abilityOf(def) === 'suction-cups') {
      ctx.log(`${def.name} מושרש ולא ניתן לגרש אותו!`);
    } else out.phaze = true;
  }
  if (SWITCH_MOVES.has(moveName) && atk.hp > 0
    && (moveName === 'baton-pass' || moveName === 'parting-shot'
      || moveName === 'chilly-reception' || dealt > 0 || r.dmg > 0)) {
    out.switchOut = true;
    out.batonPass = moveName === 'baton-pass';
    if (moveName === 'chilly-reception') {
      field.weather = 'snow'; field.weatherTurns = 5;
      ctx.log('התחיל לרדת שלג!');
    }
  }
  if (moveName === 'teleport') out.switchOut = true;
  if (['splash', 'celebrate', 'happy-hour', 'hold-hands'].includes(moveName))
    ctx.log('אבל שום דבר לא קרה…');
  if (['fling', 'natural-gift', 'recycle', 'bestow', 'trick', 'switcheroo',
    'helping-hand', 'ally-switch', 'follow-me', 'rage-powder', 'spotlight',
    'instruct', 'after-you', 'quash', 'revival-blessing', 'teatime',
    'magic-coat', 'snatch', 'powder', 'electrify', 'ion-deluge',
    'fairy-lock', 'magnetic-flux', 'flower-shield', 'rototiller',
    'corrosive-gas'].includes(moveName) && r.dmg <= 0)
    ctx.log(`${moveName} לא השפיע בקרב יחידים בלי פריט מוחזק.`);
  // A status move must always explain itself in the log (owner rule
  // 2026-12-30): if nothing beyond the use line was logged, say what
  // the move was supposed to do, from its own data.
  if (md.cls === 'status' && logged.length <= 1) {
    const parts: string[] = [];
    for (const c of md.statChanges || [])
      parts.push(`${c.stat} ${c.change > 0 ? 'עולה' : 'יורד'}`);
    if (md.ailment) parts.push(`מטיל ${md.ailment}`);
    if (md.healing) parts.push('מרפא HP');
    ctx.log(parts.length
      ? `${moveName}: ${parts.join(', ')} — אבל לא הייתה השפעה נוספת בתור הזה.`
      : `${moveName} לא שינה את מצב הקרב בתור הזה.`);
  }
  atk.volatile.lastMoveFailed = false;
  atk.sync?.(); def.sync?.();
  return out;
}

// End-of-turn field tick: weather/terrain countdown + chip/heal, wish and
// future sight landing. Returns per-side events for the engine to apply.
export function fieldEndTurn(field: FieldState,
  sides: { name: string; types: string[]; hp: number; maxHp: number; status: string; abilities?: string[]; volatile?: any }[],
): { side: number; damage?: number; heal?: number; text: string }[] {
  const out: { side: number; damage?: number; heal?: number; text: string }[] = [];
  const suppressed = weatherSuppressedBy(...sides.map(s => ({
    ...s, volatile: ensureVolatile(s.volatile),
  } as any)));
  sides.forEach((s, i) => {
    if (s.hp <= 0) return;
    if (!suppressed && field.weather === 'sand' && !s.types.some(t => ['rock', 'ground', 'steel'].includes(t)))
      out.push({ side: i, damage: Math.max(1, Math.floor(s.maxHp / 16)), text: `${s.name} נפגע מסופת החול.` });
    if (!suppressed && field.weather === 'hail' && !s.types.includes('ice'))
      out.push({ side: i, damage: Math.max(1, Math.floor(s.maxHp / 16)), text: `${s.name} נפגע מהברד.` });
    if (field.terrain === 'grassy' && !s.types.includes('flying') && s.hp < s.maxHp)
      out.push({ side: i, heal: Math.max(1, Math.floor(s.maxHp / 16)), text: `${s.name} התרפא מהשטח העשבוני.` });
    const sf = i === 0 ? field.player : field.foe;
    if (sf.wishTurns > 0 && --sf.wishTurns === 0)
      out.push({ side: i, heal: Math.floor(s.maxHp / 2), text: `המשאלה התגשמה וריפאה את ${s.name}!` });
    if (sf.futureSightTurns > 0 && --sf.futureSightTurns === 0)
      out.push({ side: i, damage: sf.futureSightDamage, text: `המתקפה העתידית פגעה ב${s.name}!` });
    for (const k of ['tailwindTurns', 'safeguardTurns', 'mistTurns',
      'luckyChantTurns', 'auroraVeilTurns', 'reflectTurns', 'lightScreenTurns'] as const)
      if (sf[k] > 0) sf[k]--;
  });
  if (field.weatherTurns > 0 && --field.weatherTurns === 0) field.weather = '';
  if (field.terrainTurns > 0 && --field.terrainTurns === 0) field.terrain = '';
  if (field.trickRoomTurns > 0) field.trickRoomTurns--;
  if (field.gravityTurns > 0) field.gravityTurns--;
  if (field.magicRoomTurns > 0) field.magicRoomTurns--;
  if (field.wonderRoomTurns > 0) field.wonderRoomTurns--;
  return out;
}
