// Special move mechanics that PokeAPI's meta fields alone do not describe:
// variable/fixed power, OHKO, multi-hit distribution, crit stages, field
// state (weather / terrain / trick room / hazards / side conditions),
// two-turn and locked moves, phazing/switch moves, and the long tail of
// unique effects. Pure and unit-tested (move-effects.test.ts); both battle
// engines (regular + live PvP) call into here so a move behaves the same
// everywhere. Canonical numbers live in move-data.ts (PokeAPI snapshot).

export interface SideField {
  spikes: number; toxicSpikes: number; stealthRock: boolean; stickyWeb: boolean;
  tailwindTurns: number; safeguardTurns: number; mistTurns: number;
  luckyChantTurns: number; auroraVeilTurns: number;
  reflectTurns: number; lightScreenTurns: number;
  wishTurns: number; futureSightTurns: number; futureSightDamage: number;
  healingWish: boolean;
}
export const defaultSideField = (): SideField => ({
  spikes: 0, toxicSpikes: 0, stealthRock: false, stickyWeb: false,
  tailwindTurns: 0, safeguardTurns: 0, mistTurns: 0, luckyChantTurns: 0,
  auroraVeilTurns: 0, reflectTurns: 0, lightScreenTurns: 0,
  wishTurns: 0, futureSightTurns: 0, futureSightDamage: 0, healingWish: false,
});
export interface FieldState {
  weather: string; weatherTurns: number;       // sun|rain|sand|snow|hail|''
  terrain: string; terrainTurns: number;       // electric|grassy|misty|psychic|''
  trickRoomTurns: number; gravityTurns: number;
  magicRoomTurns: number; wonderRoomTurns: number;
  player: SideField; foe: SideField;
}
export const defaultField = (): FieldState => ({
  weather: '', weatherTurns: 0, terrain: '', terrainTurns: 0,
  trickRoomTurns: 0, gravityTurns: 0, magicRoomTurns: 0, wonderRoomTurns: 0,
  player: defaultSideField(), foe: defaultSideField(),
});
// Mutates in place and returns the same object: callers hold references
// to the field and its sides (b.field, ctx.atkSide), so a copy would
// silently drop weather/terrain set during a move.
export const ensureField = (f?: Partial<FieldState> | null): FieldState => {
  const d = defaultField();
  if (!f) return d;
  const out = f as FieldState;
  for (const k of Object.keys(d) as (keyof FieldState)[])
    if (out[k] === undefined) (out as any)[k] = d[k];
  // Preserve side identity too: ctx.atkSide/defSide point at these objects.
  out.player = out.player || d.player;
  out.foe = out.foe || d.foe;
  for (const side of [out.player, out.foe])
    for (const k of Object.keys(d.player) as (keyof SideField)[])
      if ((side as any)[k] === undefined) (side as any)[k] = d.player[k];
  return out;
};

export const WEATHER_MOVES: Record<string, string> = {
  'sunny-day': 'sun', 'rain-dance': 'rain', sandstorm: 'sand',
  snowscape: 'snow', hail: 'hail',
};
export const TERRAIN_MOVES: Record<string, string> = {
  'electric-terrain': 'electric', 'grassy-terrain': 'grassy',
  'misty-terrain': 'misty', 'psychic-terrain': 'psychic',
};
export const HAZARD_MOVES = new Set(['spikes', 'toxic-spikes', 'stealth-rock', 'sticky-web']);
export const PHAZE_MOVES = new Set(['roar', 'whirlwind', 'circle-throw', 'dragon-tail']);
export const SWITCH_MOVES = new Set(['u-turn', 'volt-switch', 'flip-turn',
  'parting-shot', 'baton-pass', 'shed-tail', 'chilly-reception']);
export const OHKO_MOVES = new Set(['guillotine', 'horn-drill', 'fissure', 'sheer-cold']);
export const ALWAYS_CRIT = new Set(['frost-breath', 'storm-throw', 'wicked-blow',
  'surging-strikes', 'flower-trick']);
export const TWO_TURN_MOVES: Record<string, string> = {
  fly: 'air', bounce: 'air', 'sky-drop': 'air', dig: 'underground',
  dive: 'underwater', 'phantom-force': 'vanish', 'shadow-force': 'vanish',
  'solar-beam': 'charge', 'solar-blade': 'charge', 'sky-attack': 'charge',
  'razor-wind': 'charge', 'skull-bash': 'charge', 'meteor-beam': 'charge',
  'electro-shot': 'charge', geomancy: 'charge', 'freeze-shock': 'charge',
  'ice-burn': 'charge',
};
export const RECHARGE_MOVES = new Set(['hyper-beam', 'giga-impact', 'blast-burn',
  'hydro-cannon', 'frenzy-plant', 'rock-wrecker', 'roar-of-time', 'prismatic-laser',
  'meteor-assault', 'eternabeam']);
export const RAMPAGE_MOVES = new Set(['outrage', 'thrash', 'petal-dance', 'raging-fury']);
export const TRAP_LOCK_MOVES = new Set(['mean-look', 'block', 'spider-web',
  'fairy-lock', 'jaw-lock', 'octolock', 'no-retreat', 'anchor-shot',
  'spirit-shackle', 'thousand-waves']);
export const SCREEN_BREAK_MOVES = new Set(['brick-break', 'psychic-fangs', 'raging-bull']);
export const HAZARD_CLEAR_MOVES = new Set(['rapid-spin', 'mortal-spin', 'defog', 'tidy-up']);
export const SOUND = new Set(['growl', 'sing', 'supersonic', 'screech', 'snore',
  'uproar', 'hyper-voice', 'bug-buzz', 'chatter', 'round', 'echoed-voice',
  'relic-song', 'snarl', 'disarming-voice', 'boomburst', 'confide', 'noble-roar',
  'parting-shot', 'sparkling-aria', 'clangorous-soul', 'overdrive', 'metal-sound',
  'grass-whistle', 'heal-bell', 'perish-song', 'roar', 'psychic-noise',
  'alluring-voice', 'torch-song', 'eerie-spell']);
export const CONTACT_MOVES = new Set(['tackle', 'scratch', 'quick-attack',
  'body-slam', 'fake-out', 'false-swipe', 'hold-back', 'endeavor']);

// Multi-hit distribution (Gen V+): 2-5 hit moves land 2/3/4/5 with
// 35/35/15/15%. Fixed counts come from canonical minHits==maxHits.
export function rollHits(move: any, rng: () => number = Math.random): number {
  const min = Number(move?.minHits) || 0, max = Number(move?.maxHits) || 0;
  if (!min || !max) return 1;
  if (min === max) return min;
  if (move.name === 'beat-up') return 6;
  const r = rng();
  return r < 0.35 ? 2 : r < 0.70 ? 3 : r < 0.85 ? 4 : 5;
}

// Crit chance by stage: 0=1/24, 1=1/8, 2=1/2, 3+=always.
export function critChance(move: any, volatile: any): number {
  if (ALWAYS_CRIT.has(move?.name)) return 1;
  if (volatile?.laserFocus) return 1;
  let stage = Number(move?.critRate) || 0;
  if (volatile?.focusEnergy) stage += 2;
  return [1 / 24, 1 / 8, 1 / 2, 1][Math.min(3, stage)];
}

// OHKO accuracy: 30% + (user level - target level), fails outright when
// the target is higher level. Sheer Cold is 20% for non-Ice users.
export function ohkoAccuracy(moveName: string, atk: any, def: any): number {
  if (def.level > atk.level) return 0;
  const base = moveName === 'sheer-cold' && !atk.types.includes('ice') ? 20 : 30;
  return base + (atk.level - def.level);
}

const clampStage = (s: number) => Math.max(-6, Math.min(6, s || 0));
export const positiveStages = (stages: any) =>
  ['atk', 'def', 'spa', 'spd', 'spe', 'acc', 'eva']
    .reduce((sum, k) => sum + Math.max(0, clampStage(stages?.[k])), 0);

// Weight-based power (target weight in hectograms, PokeAPI units).
export function weightPower(moveName: string, atkWeightHg: number, defWeightHg: number): number {
  const defKg = (defWeightHg || 100) / 10;
  if (moveName === 'low-kick' || moveName === 'grass-knot') {
    return defKg < 10 ? 20 : defKg < 25 ? 40 : defKg < 50 ? 60
      : defKg < 100 ? 80 : defKg < 200 ? 100 : 120;
  }
  // heavy-slam / heat-crash: ratio of user to target weight.
  const ratio = (atkWeightHg || 100) / Math.max(1, defWeightHg || 100);
  return ratio >= 5 ? 120 : ratio >= 4 ? 100 : ratio >= 3 ? 80 : ratio >= 2 ? 60 : 40;
}

export interface PowerContext {
  field?: FieldState | null;
  defenderMoved?: boolean;
  attackerMovedFirst?: boolean;
  happiness?: number;
  atkWeightHg?: number; defWeightHg?: number;
  consecutive?: number;   // rollout / fury-cutter / echoed-voice streak
  stockpile?: number;
  teamAlive?: number;
  lastDamageTaken?: number; lastDamageClass?: string;
  rng?: () => number;
}

// Effective base power for variable-power moves; returns the canonical
// power unchanged for ordinary moves, and null for fixed-damage moves
// (handled by fixedDamage) / non-damaging moves.
export function effectivePower(move: any, atk: any, def: any, ctx: PowerContext = {}): number | null {
  const name = move?.name;
  const rng = ctx.rng || Math.random;
  const field = ctx.field;
  switch (name) {
    case 'gyro-ball': {
      const aSpe = Math.max(1, atk.stats?.spe || 1), dSpe = Math.max(1, def.stats?.spe || 1);
      return Math.min(150, Math.floor(25 * dSpe / aSpe) + 1);
    }
    case 'electro-ball': {
      const ratio = (atk.stats?.spe || 1) / Math.max(1, def.stats?.spe || 1);
      return ratio >= 4 ? 150 : ratio >= 3 ? 120 : ratio >= 2 ? 80 : 60;
    }
    case 'eruption': case 'water-spout': case 'dragon-energy':
      return Math.max(1, Math.floor(150 * atk.hp / Math.max(1, atk.maxHp)));
    case 'flail': case 'reversal': {
      const p = atk.hp / Math.max(1, atk.maxHp) * 100;
      return p <= 4.17 ? 200 : p <= 10.42 ? 150 : p <= 20.83 ? 100
        : p <= 35.42 ? 80 : p <= 68.75 ? 40 : 20;
    }
    case 'return': return Math.max(1, Math.floor((ctx.happiness ?? 70) * 10 / 25));
    case 'frustration': return Math.max(1, Math.floor((255 - (ctx.happiness ?? 70)) * 10 / 25));
    case 'stored-power': case 'power-trip':
      return 20 + 20 * positiveStages(atk.stages);
    case 'punishment': {
      const pos = positiveStages(def.stages);
      return Math.min(200, 60 + 20 * pos);
    }
    case 'hex': return def.status ? 130 : 65;
    case 'venoshock': return (def.status === 'poison' || def.status === 'badly-poisoned') ? 130 : 65;
    case 'facade': return atk.status ? 140 : 70;
    case 'brine': return def.hp <= def.maxHp / 2 ? 130 : 65;
    case 'wake-up-slap': return def.status === 'sleep' ? 140 : 70;
    case 'smelling-salts': return def.status === 'paralysis' ? 140 : 70;
    case 'weather-ball': return field?.weather ? 100 : 50;
    case 'terrain-pulse': return field?.terrain ? 100 : 50;
    case 'acrobatics': return 110; // no held items in this game
    case 'assurance': case 'payback':
      return ctx.defenderMoved ? (name === 'assurance' ? 120 : 100)
        : (name === 'assurance' ? 60 : 50);
    case 'avalanche': case 'revenge':
      return (ctx.lastDamageTaken || 0) > 0 ? 120 : 60;
    case 'lash-out': return atk.volatile?.statDroppedThisTurn ? 150 : 75;
    case 'rising-voltage':
      return field?.terrain === 'electric' ? 140 : 70;
    case 'misty-explosion':
      return field?.terrain === 'misty' ? 150 : 100;
    case 'expanding-force':
      return field?.terrain === 'psychic' ? 120 : 80;
    case 'grass-pledge': case 'fire-pledge': case 'water-pledge': return 80;
    case 'low-kick': case 'grass-knot': case 'heavy-slam': case 'heat-crash':
      return weightPower(name, ctx.atkWeightHg || 0, ctx.defWeightHg || 0);
    case 'wring-out': case 'crush-grip':
      return Math.max(1, Math.floor(120 * def.hp / Math.max(1, def.maxHp)));
    case 'hard-press':
      return Math.max(1, Math.floor(100 * def.hp / Math.max(1, def.maxHp)));
    case 'magnitude': {
      const r = rng() * 100;
      return r < 5 ? 10 : r < 15 ? 30 : r < 35 ? 50 : r < 65 ? 70
        : r < 85 ? 90 : r < 95 ? 110 : 150;
    }
    case 'present': {
      const r = rng();
      return r < 0.4 ? 40 : r < 0.7 ? 80 : r < 0.8 ? 120 : 0; // 0 = heals foe
    }
    case 'spit-up': return 100 * Math.max(0, Math.min(3, ctx.stockpile || 0));
    case 'trump-card': return 40; // PP-based; PP is infinite in field battles
    case 'natural-gift': case 'fling': return 0; // no held items: fails
    case 'beat-up': return 60;
    case 'triple-kick': return 10; // per-hit handled by hits multiplier below
    case 'triple-axel': return 20;
    case 'rollout': case 'ice-ball':
      return 30 * Math.pow(2, Math.min(4, ctx.consecutive || 0));
    case 'fury-cutter':
      return Math.min(160, 40 * Math.pow(2, Math.min(2, ctx.consecutive || 0)));
    case 'echoed-voice':
      return Math.min(200, 40 + 40 * (ctx.consecutive || 0));
    case 'rage-fist':
      return Math.min(350, 50 + 50 * (atk.volatile?.timesHit || 0));
    case 'last-respects':
      return 50 + 50 * (atk.volatile?.alliesFainted || 0);
    case 'bolt-beak': case 'fishious-rend':
      return ctx.attackerMovedFirst ? 170 : 85;
    case 'grav-apple': return field && field.gravityTurns > 0 ? 120 : 80;
    case 'steel-roller': return field?.terrain ? 130 : 0;
    case 'pika-papow': return Math.max(1, Math.floor((ctx.happiness ?? 70) * 10 / 25));
    case 'veevee-volley': return Math.max(1, Math.floor((ctx.happiness ?? 70) * 10 / 25));
    default: return move?.power ?? null;
  }
}

// Fixed-damage moves: return exact damage, or null when not fixed.
export function fixedDamage(move: any, atk: any, def: any, ctx: PowerContext = {}): number | null {
  const rng = ctx.rng || Math.random;
  switch (move?.name) {
    case 'seismic-toss': case 'night-shade': return atk.level;
    case 'dragon-rage': return 40;
    case 'sonic-boom': return 20;
    case 'super-fang': case 'natures-madness': case 'ruination':
      return Math.max(1, Math.floor(def.hp / 2));
    case 'guardian-of-alola': return Math.max(1, Math.floor(def.hp * 3 / 4));
    case 'endeavor': return Math.max(0, def.hp - atk.hp);
    case 'final-gambit': return atk.hp;
    case 'counter':
      return ctx.lastDamageClass === 'physical' ? Math.floor((ctx.lastDamageTaken || 0) * 2) : 0;
    case 'mirror-coat':
      return ctx.lastDamageClass === 'special' ? Math.floor((ctx.lastDamageTaken || 0) * 2) : 0;
    case 'metal-burst': return Math.floor((ctx.lastDamageTaken || 0) * 1.5);
    case 'psywave': return Math.max(1, Math.floor(atk.level * (0.5 + rng())));
    case 'bide': return (atk.volatile?.bideDamage || 0) * 2;
    case 'pain-split': return 0; // handled as HP averaging in the engine
    default: return null;
  }
}
export const FIXED_DAMAGE_MOVES = new Set(['seismic-toss', 'night-shade',
  'dragon-rage', 'sonic-boom', 'super-fang', 'natures-madness', 'ruination',
  'guardian-of-alola', 'endeavor', 'final-gambit', 'counter', 'mirror-coat',
  'metal-burst', 'psywave', 'bide']);

// Type of a move after field/form overrides (Weather Ball, Terrain Pulse,
// Judgment by plate type, Techno Blast by drive, Multi-Attack by memory,
// Revelation Dance / Aura Wheel by user type, Natural Gift n/a).
export function effectiveMoveType(move: any, atk: any, field?: FieldState | null): string {
  const name = move?.name;
  if (name === 'weather-ball' && field?.weather)
    return { sun: 'fire', rain: 'water', sand: 'rock', snow: 'ice', hail: 'ice',
      'strong-winds': 'flying' }[field.weather] || move.type;
  if (name === 'terrain-pulse' && field?.terrain)
    return { electric: 'electric', grassy: 'grass', misty: 'fairy', psychic: 'psychic' }[field.terrain] || move.type;
  if (name === 'judgment' || name === 'multi-attack' || name === 'techno-blast')
    return atk.types?.[0] || move.type;
  if (name === 'revelation-dance' || name === 'aura-wheel')
    return atk.types?.[0] || move.type;
  if (name === 'ivy-cudgel') return atk.types?.[0] || move.type;
  if (name === 'raging-bull') return atk.types?.includes('fighting') ? 'fighting' : 'normal';
  return move.type;
}

// Weather damage multiplier (canonical): sun boosts fire / weakens water,
// rain the reverse. Sand/snow give defensive boosts handled in damageCalc.
export function fieldWeatherMult(field: FieldState | null | undefined, moveType: string): number {
  if (!field?.weather) return 1;
  if (field.weather === 'sun') return moveType === 'fire' ? 1.5 : moveType === 'water' ? 0.5 : 1;
  if (field.weather === 'rain') return moveType === 'water' ? 1.5 : moveType === 'fire' ? 0.5 : 1;
  return 1;
}
export function terrainMult(field: FieldState | null | undefined, moveType: string,
  moveName: string): number {
  if (!field?.terrain) return 1;
  if (field.terrain === 'electric' && moveType === 'electric') return 1.3;
  if (field.terrain === 'grassy' && moveType === 'grass') return 1.3;
  if (field.terrain === 'psychic' && moveType === 'psychic') return 1.3;
  if (field.terrain === 'misty' && moveType === 'dragon') return 0.5;
  if (field.terrain === 'grassy' && ['earthquake', 'bulldoze', 'magnitude'].includes(moveName)) return 0.5;
  return 1;
}

// Hazard damage on switch-in. Returns {damage, status, speedDrop, text}.
export function hazardOnSwitch(side: SideField, types: string[], maxHp: number,
  effOf: (t: string) => number): { damage: number; status: string; speedDrop: boolean; texts: string[] } {
  const texts: string[] = [];
  let damage = 0; let status = ''; let speedDrop = false;
  const grounded = !types.includes('flying');
  if (side.stealthRock) {
    const eff = effOf('rock');
    damage += Math.max(1, Math.floor(maxHp * eff / 8));
    texts.push('סלעים חדים פגעו בכניסה!');
  }
  if (grounded && side.spikes > 0) {
    const frac = [0, 1 / 8, 1 / 6, 1 / 4][Math.min(3, side.spikes)];
    damage += Math.max(1, Math.floor(maxHp * frac));
    texts.push('הקוצים על הקרקע פגעו בכניסה!');
  }
  if (grounded && side.toxicSpikes > 0 && !types.includes('poison') && !types.includes('steel')) {
    status = side.toxicSpikes >= 2 ? 'badly-poisoned' : 'poison';
    texts.push('קוצי הרעל הרעילו בכניסה!');
  }
  if (grounded && side.stickyWeb) {
    speedDrop = true;
    texts.push('רשת דביקה האטה את המהירות!');
  }
  return { damage, status, speedDrop, texts };
}

// Signature/form moves: when a form is taken, the appliance/signature move
// replaces the previous one (Rotom) or is learned (Zacian/Zamazenta).
export const FORM_SIGNATURE_MOVES: Record<string, { learn: string; replace?: string[] }> = {
  'rotom-heat': { learn: 'overheat', replace: ['hydro-pump', 'blizzard', 'air-slash', 'leaf-storm'] },
  'rotom-wash': { learn: 'hydro-pump', replace: ['overheat', 'blizzard', 'air-slash', 'leaf-storm'] },
  'rotom-frost': { learn: 'blizzard', replace: ['overheat', 'hydro-pump', 'air-slash', 'leaf-storm'] },
  'rotom-fan': { learn: 'air-slash', replace: ['overheat', 'hydro-pump', 'blizzard', 'leaf-storm'] },
  'rotom-mow': { learn: 'leaf-storm', replace: ['overheat', 'hydro-pump', 'blizzard', 'air-slash'] },
  'zacian-crowned': { learn: 'behemoth-blade', replace: ['iron-head'] },
  'zamazenta-crowned': { learn: 'behemoth-bash', replace: ['iron-head'] },
  'kyurem-black': { learn: 'freeze-shock' },
  'kyurem-white': { learn: 'ice-burn' },
  'necrozma-dusk-mane': { learn: 'sunsteel-strike' },
  'necrozma-dawn-wings': { learn: 'moongeist-beam' },
  'calyrex-ice': { learn: 'glacial-lance' },
  'calyrex-shadow': { learn: 'astral-barrage' },
  'shaymin-sky': { learn: 'air-slash' },
  'giratina-origin': { learn: 'shadow-force' },
  'hoopa-unbound': { learn: 'hyperspace-fury' },
  'ogerpon-wellspring-mask': { learn: 'ivy-cudgel' },
  'ogerpon-hearthflame-mask': { learn: 'ivy-cudgel' },
  'ogerpon-cornerstone-mask': { learn: 'ivy-cudgel' },
};
export function movesAfterFormChange(current: string[], formName: string): string[] {
  const sig = FORM_SIGNATURE_MOVES[formName];
  const moves = [...new Set((current || []).filter(Boolean))].slice(0, 4);
  if (!sig) return moves.length ? moves : ['tackle'];
  if (moves.includes(sig.learn)) return moves;
  const replaceIdx = (sig.replace || []).map(m => moves.indexOf(m)).find(i => i >= 0);
  if (replaceIdx != null && replaceIdx >= 0) { moves[replaceIdx] = sig.learn; return moves; }
  if (moves.length < 4) { moves.push(sig.learn); return moves; }
  return moves; // full moveset: signature waits for the Move Master
}
