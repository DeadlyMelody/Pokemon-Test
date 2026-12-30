// Status-ailment engine: every major status (paralysis / sleep / freeze /
// burn / poison / badly-poisoned) and volatile condition (confusion,
// curse, leech seed, trap, infatuation, flinch, taunt, encore, disable,
// yawn, nightmare, perish song, ingrain, embargo, heal block, torment,
// silence, identified) in one pure, testable module. The battle route in
// index.ts owns HP persistence and turn order; everything about *whether*
// an ailment applies, blocks a move, or ticks at end of turn lives here
// so both sides (player and wild/trainer/PvP opponent) share one code path.

export interface Volatile {
  confusionTurns: number; cursed: boolean; leechSeed: boolean;
  trapTurns: number; infatuation: boolean; nightmare: boolean;
  torment: boolean; disableMove: string; disableTurns: number;
  yawnTurns: number; healBlockTurns: number; embargoTurns: number;
  perishTurns: number; ingrain: boolean; silenceTurns: number;
  tauntTurns: number; encoreMove: string; encoreTurns: number;
  flinch: boolean; identified: boolean; identifiedPsychic: boolean;
  activeTurns: number; lastMove: string;
  protectedTurn: boolean; protectStreak: number;
  reflectTurns: number; lightScreenTurns: number; abilityOverride: string;
  // move-effects state (see move-effects.ts)
  substituteHp: number; aquaRing: boolean; magnetRiseTurns: number;
  focusEnergy: boolean; laserFocus: boolean; destinyBond: boolean;
  endureTurn: boolean; chargingMove: string; semiInvulnerable: string;
  lockedMove: string; lockedTurns: number; rechargeTurn: boolean;
  rampageTurns: number; consecutiveMove: string; consecutiveCount: number;
  stockpile: number; trappedBy: string; octolock: boolean;
  lastDamageTaken: number; lastDamageClass: string; damageTakenThisTurn: number;
  statDroppedThisTurn: boolean; timesHit: number; alliesFainted: number;
  bideTurns: number; bideDamage: number; typesOverride: string[];
  transformed: boolean; movePpCursed: string; grudge: boolean;
  powderTurn: boolean; electrified: boolean; lastMoveFailed: boolean;
  throatChopTurns: number; healWishPending: boolean; roosted: boolean;
  tarShot: boolean; saltCure: boolean; syrupTurns: number; charged: boolean;
  defenseCurl: boolean; lockOn: boolean; imprisonedMoves: string[]; grounded: boolean;
  atkDefSwapped: boolean; disguiseUsed: boolean; uproarTurns: number;
  // Once-per-battle entry ability (Intrepid Sword / Dauntless Shield /
  // Supersweet Syrup) already fired; preserved across switch-outs.
  entryOnceUsed: boolean;
}
export const defaultVolatile = (): Volatile => ({
  confusionTurns: 0, cursed: false, leechSeed: false, trapTurns: 0,
  infatuation: false, nightmare: false, torment: false, disableMove: '',
  disableTurns: 0, yawnTurns: 0, healBlockTurns: 0, embargoTurns: 0,
  perishTurns: 0, ingrain: false, silenceTurns: 0, tauntTurns: 0,
  encoreMove: '', encoreTurns: 0, flinch: false, identified: false, identifiedPsychic: false,
  activeTurns: 0, lastMove: '',
  protectedTurn: false, protectStreak: 0,
  reflectTurns: 0, lightScreenTurns: 0, abilityOverride: '',
  substituteHp: 0, aquaRing: false, magnetRiseTurns: 0,
  focusEnergy: false, laserFocus: false, destinyBond: false,
  endureTurn: false, chargingMove: '', semiInvulnerable: '',
  lockedMove: '', lockedTurns: 0, rechargeTurn: false,
  rampageTurns: 0, consecutiveMove: '', consecutiveCount: 0,
  stockpile: 0, trappedBy: '', octolock: false,
  lastDamageTaken: 0, lastDamageClass: '', damageTakenThisTurn: 0,
  statDroppedThisTurn: false, timesHit: 0, alliesFainted: 0,
  bideTurns: 0, bideDamage: 0, typesOverride: [],
  transformed: false, movePpCursed: '', grudge: false,
  powderTurn: false, electrified: false, lastMoveFailed: false,
  throatChopTurns: 0, healWishPending: false, roosted: false,
  tarShot: false, saltCure: false, syrupTurns: 0, charged: false,
  defenseCurl: false, lockOn: false, imprisonedMoves: [], grounded: false,
  atkDefSwapped: false, disguiseUsed: false, uproarTurns: 0,
  entryOnceUsed: false,
});
export const ensureVolatile = (v?: Partial<Volatile> | null): Volatile =>
  ({ ...defaultVolatile(), ...(v || {}) });

export interface Combatant {
  name: string; types: string[]; abilities?: string[]; level: number;
  gender?: string;
  stats: any; hp: number; maxHp: number; status: string;
  sleepTurns: number; toxicCounter: number; volatile: Volatile;
  stages: Record<string, number>;
}
export interface AilmentEvent { kind: string; text: string; damage?: number; heal?: number; healOpponent?: number }
const ev = (kind: string, text: string, extra: any = {}): AilmentEvent => ({ kind, text, ...extra });

export const MAJOR_STATUSES = ['paralysis', 'sleep', 'freeze', 'burn', 'poison', 'badly-poisoned'];
export const POWDER_MOVES = ['sleep-powder', 'stun-spore', 'poison-powder', 'spore', 'rage-powder', 'magic-powder'];
export const SOUND_MOVES = new Set(['growl', 'sing', 'supersonic', 'screech', 'snore', 'uproar', 'hyper-voice',
  'bug-buzz', 'chatter', 'round', 'echoed-voice', 'relic-song', 'snarl', 'disarming-voice', 'boomburst',
  'confide', 'noble-roar', 'parting-shot', 'sparkling-aria', 'clangorous-soul', 'overdrive', 'metal-sound',
  'grass-whistle', 'heal-bell', 'perish-song', 'roar', 'psychic-noise', 'alluring-voice', 'torch-song']);
export const SELF_THAW_MOVES = new Set(['flame-wheel', 'flare-blitz', 'fusion-flare', 'burn-up', 'pyro-ball', 'scorching-sands', 'steam-eruption']);

// Canonical secondary-effect chances for damaging moves whose cached row
// may predate ailment_chance storage. PokeAPI meta.ailment_chance is the
// source of truth when present; this table only fills gaps — the old
// house rule of a flat 35% for every damaging move is gone.
export const SECONDARY_AILMENT_CHANCE: Record<string, number> = {
  'body-slam': 30, 'ember': 10, 'flamethrower': 10, 'fire-blast': 10, 'flame-wheel': 10,
  'fire-punch': 10, 'heat-wave': 10, 'lava-plume': 30, 'inferno': 50, 'scald': 30,
  'thunder-shock': 10, 'thunderbolt': 10, 'thunder': 30, 'spark': 30, 'discharge': 30,
  'thunder-punch': 10, 'volt-tackle': 10, 'wild-charge': 0, 'zap-cannon': 100, 'nuzzle': 100,
  'ice-beam': 10, 'blizzard': 10, 'powder-snow': 10, 'ice-punch': 10, 'ice-fang': 10,
  'freezing-glare': 10, 'tri-attack': 20,
  'poison-sting': 30, 'sludge-bomb': 30, 'sludge': 30, 'sludge-wave': 10, 'poison-jab': 30,
  'poison-fang': 50, 'gunk-shot': 30, 'acid-spray': 0, 'cross-poison': 10, 'smog': 40,
  'lick': 30, 'dragon-breath': 30, 'force-palm': 30, 'bounce': 30, 'secret-power': 30,
  'confusion': 10, 'psybeam': 10, 'signal-beam': 10, 'water-pulse': 20, 'dynamic-punch': 100,
  'rock-climb': 20, 'chatter': 100, 'strange-steam': 20, 'throat-chop': 100,
  // Partial-trapping moves always trap on hit.
  'wrap': 100, 'bind': 100, 'fire-spin': 100, 'whirlpool': 100, 'sand-tomb': 100,
  'magma-storm': 100, 'infestation': 100, 'snap-trap': 100, 'thunder-cage': 100, 'clamp': 100,
};
export const FLINCH_CHANCE: Record<string, number> = {
  'bite': 30, 'air-slash': 30, 'iron-head': 30, 'rock-slide': 30, 'dark-pulse': 20,
  'zen-headbutt': 20, 'extrasensory': 10, 'stomp': 30, 'headbutt': 30, 'waterfall': 20,
  'steamroller': 30, 'icicle-crash': 30, 'dragon-rush': 20, 'sky-attack': 30, 'twister': 20,
  'snore': 30, 'fake-out': 100, 'astonish': 30, 'needle-arm': 30, 'bone-club': 10,
  'hyper-fang': 10, 'rolling-kick': 30, 'zing-zap': 30, 'double-iron-bash': 30,
};

const isStatusMove = (move: any) => !move?.power || move?.cls === 'status';
export function ailmentChance(move: any): number {
  if (!move?.ailment) return 0;
  if (isStatusMove(move)) return 1;
  const fromData = Number(move.ailmentChance);
  if (Number.isFinite(fromData) && fromData > 0) return Math.min(1, fromData / 100);
  const known = SECONDARY_AILMENT_CHANCE[move.name];
  return known != null ? known / 100 : 0;
}
export function flinchChance(move: any): number {
  const fromData = Number(move?.flinchChance);
  if (Number.isFinite(fromData) && fromData > 0) return Math.min(1, fromData / 100);
  const known = FLINCH_CHANCE[move?.name];
  return known != null ? known / 100 : 0;
}
export function statChance(move: any): number {
  if (!move?.statChanges?.length) return 0;
  if (isStatusMove(move)) return 1;
  const fromData = Number(move.statChance);
  if (Number.isFinite(fromData) && fromData > 0) return Math.min(1, fromData / 100);
  // Self-inflicted drops from damaging moves (close-combat, leaf-storm…)
  // are guaranteed; target drops without data use their canonical table
  // entries below, everything else does not proc rather than guessing.
  if (statChangesApplyToSelf(move)) return 1;
  const known: Record<string, number> = { acid: 10, 'bubble-beam': 10, 'iron-tail': 30, crunch: 20,
    'shadow-ball': 20, moonblast: 30, 'play-rough': 10, 'energy-ball': 10, 'focus-blast': 10,
    'mud-shot': 100, 'metal-claw': 10, 'flash-cannon': 10, 'bug-buzz': 10, 'psychic': 10,
    'aurora-beam': 10, 'constrict': 10, 'rock-smash': 50, 'lunge': 100, 'skitter-smack': 100 };
  return (known[move.name] ?? 0) / 100;
}

// ---------- type immunity vs status moves ----------
// A status move aimed at the opponent respects type immunity exactly like
// a damaging move: Confuse Ray (Ghost) does nothing to a Normal type,
// Thunder Wave (Electric) nothing to Ground, Toxic (Poison) nothing to
// Steel, Growl/Sing/Supersonic (Normal) nothing to Ghost, Hypnosis
// (Psychic) nothing to Dark. Self-target and field status moves are NOT
// blocked by the opponent's type (Swords Dance, Recover, Reflect,
// Sunny Day, Spikes, Electric Terrain, Trick Room…), and the
// identification moves are meant to hit through immunity.
// STAB/effectiveness multipliers never apply to status moves (no damage);
// effectiveness 0 is the only part that matters, as immunity.
export const SELF_OR_FIELD_TARGETS = new Set([
  'user', 'user-and-allies', 'users-field', 'opponents-field',
  'entire-field', 'all-pokemon', 'all-allies', 'ally', 'user-or-ally',
  'fainted-pokemon',
]);
// Fallback for moves whose cached row has no target (static catalog /
// overrides): self and field status moves by name.
export const SELF_OR_FIELD_MOVES = new Set([
  'protect', 'detect', 'kings-shield', 'spiky-shield', 'baneful-bunker',
  'obstruct', 'silk-trap', 'burning-bulwark', 'reflect', 'light-screen',
  'aurora-veil', 'rest', 'sleep-talk', 'ingrain', 'recover', 'roost',
  'soft-boiled', 'milk-drink', 'heal-order', 'moonlight', 'morning-sun',
  'synthesis', 'shore-up', 'strength-sap', 'life-dew', 'heal-bell',
  'aromatherapy', 'swords-dance', 'dragon-dance', 'calm-mind', 'bulk-up',
  'nasty-plot', 'quiver-dance', 'shell-smash', 'cotton-guard', 'iron-defense',
  'acid-armor', 'amnesia', 'barrier', 'cosmic-power', 'defend-order',
  'stockpile', 'harden', 'withdraw', 'defense-curl', 'growth', 'work-up',
  'hone-claws', 'coil', 'shift-gear', 'autotomize', 'agility', 'rock-polish',
  'tail-glow', 'meditate', 'sharpen', 'howl', 'curse', 'belly-drum',
  'substitute', 'conversion', 'conversion-2', 'camouflage', 'reflect-type',
  'sunny-day', 'rain-dance', 'sandstorm', 'hail', 'snowscape', 'trick-room',
  'magic-room', 'wonder-room', 'gravity', 'electric-terrain', 'grassy-terrain',
  'misty-terrain', 'psychic-terrain', 'spikes', 'toxic-spikes', 'stealth-rock',
  'sticky-web', 'tailwind', 'safeguard', 'mist', 'lucky-chant', 'perish-song',
  'teatime', 'magnetic-flux', 'flower-shield', 'rototiller', 'geomancy',
  'clangorous-soul', 'no-retreat', 'victory-dance', 'tidy-up', 'shed-tail',
  'revival-blessing', 'healing-wish', 'lunar-dance',
  'baton-pass', 'wish', 'focus-energy',
  'laser-focus', 'charge', 'stockpile', 'swallow', 'spit-up', 'minimize',
  'double-team', 'acupressure', 'aromatic-mist', 'coaching', 'decorate',
  'helping-hand', 'hold-hands', 'instruct', 'after-you', 'ally-switch',
  'quick-guard', 'wide-guard', 'crafty-shield', 'mat-block',
]);
// Moves whose whole point is removing type immunity: they hit through it.
export const IMMUNITY_PIERCING_MOVES = new Set([
  'foresight', 'odor-sleuth', 'miracle-eye',
]);

export function isStatusMoveDef(move: any): boolean {
  return isStatusMove(move);
}
// True when a status move does not aim at the opponent, so the opponent's
// type immunity cannot block it. Curse is the special case: a Ghost user
// aims it at the opponent (Normal is immune), anyone else buffs itself.
// Perish Song hits everyone, so it is field for immunity purposes but
// still applies to the defender — callers special-case its application.
export function isSelfOrFieldStatusMove(move: any, attackerTypes: string[] = []): boolean {
  if (!isStatusMove(move)) return false;
  if (move.name === 'curse') return !attackerTypes.includes('ghost');
  if (move.target) return SELF_OR_FIELD_TARGETS.has(move.target);
  return SELF_OR_FIELD_MOVES.has(move.name);
}
// The single immunity gate both battle engines use. `effectiveness` is
// the type-chart multiplier of the move type vs the defender (already
// adjusted for identification). Damaging moves are always blocked at 0 —
// including ones whose stat change targets the user (Close Combat vs
// Ghost) — status moves only when aimed at the opponent.
export function typeImmunityBlocksMove(move: any, attackerTypes: string[],
  effectiveness: number): boolean {
  if (effectiveness !== 0) return false;
  if (IMMUNITY_PIERCING_MOVES.has(move?.name)) return false;
  if (!isStatusMove(move)) return true;
  return !isSelfOrFieldStatusMove(move, attackerTypes);
}

// Whose stat stages a move's statChanges move. PokeAPI's target is the
// move's target, not the stat change's: Close Combat / Leaf Storm drop
// the USER's stats while aimed at the opponent, Metal Claw may raise the
// user's Attack. Positive changes on a damaging move are the user's;
// known self-drop damaging moves are listed; Swagger/Flatter raise the
// OPPONENT's stats as their drawback.
const SELF_STAT_DROP_MOVES = new Set([
  'close-combat', 'superpower', 'leaf-storm', 'overheat', 'draco-meteor',
  'psycho-boost', 'fleur-cannon', 'hammer-arm', 'ice-hammer', 'dragon-ascent',
  'v-create', 'clangorous-soulblaze', 'armor-cannon', 'make-it-rain',
  'spin-out', 'torch-song', 'raging-bull',
]);
const OPPONENT_STAT_RAISE_MOVES = new Set(['swagger', 'flatter']);
export function statChangesApplyToSelf(move: any): boolean {
  if (!move?.statChanges?.length) return false;
  if (OPPONENT_STAT_RAISE_MOVES.has(move.name)) return false;
  if (SELF_STAT_DROP_MOVES.has(move.name)) return true;
  if (move.target === 'user' || move.target === 'user-and-allies'
    || move.target === 'users-field') return true;
  if (isStatusMove(move)) {
    if (move.target) return SELF_OR_FIELD_TARGETS.has(move.target);
    if (SELF_OR_FIELD_MOVES.has(move.name)) return true;
    // A status move that only raises stats and is not a known
    // opponent-raiser buffs the user (static rows without a target).
    return move.statChanges.every((c: any) => c.change > 0);
  }
  // Damaging: raises are the user's secondary effect, drops the target's.
  return move.statChanges.every((c: any) => c.change > 0);
}

// PokeAPI ailment name -> engine ailment. Toxic / Poison Fang badly poison.
export function normalizeAilment(move: any): string {
  const a = String(move?.ailment || '');
  if (!a || a === 'none') return '';
  if (move?.name === 'toxic' || move?.name === 'poison-fang') return 'badly-poisoned';
  if (a === 'trap') return 'trap';
  return a;
}

export const activeAbility = (c: Combatant) => c.volatile?.abilityOverride || (c.abilities || [])[0] || '';

// Protect-family moves: full shield for the turn, priority +4, and the
// success chance drops with consecutive use (1, 1/3, 1/9, …). Feint and
// friends pierce the shield; self-target moves are unaffected.
export const PROTECT_MOVES = new Set(['protect', 'detect', 'kings-shield', 'spiky-shield',
  'baneful-bunker', 'obstruct', 'silk-trap', 'burning-bulwark']);
export const PROTECT_PIERCE_MOVES = new Set(['feint', 'hyperspace-hole', 'hyperspace-fury', 'phantom-force', 'shadow-force']);
export const SCREEN_MOVES: Record<string, 'reflect' | 'light-screen' | 'both'> = {
  reflect: 'reflect', 'light-screen': 'light-screen', 'aurora-veil': 'both',
};
export function tryProtect(c: Combatant, moveName: string, rng: () => number = Math.random):
  { success: boolean; events: AilmentEvent[] } {
  const chance = 1 / Math.pow(3, c.volatile.protectStreak || 0);
  if (rng() >= chance) {
    c.volatile.protectStreak = 0; c.volatile.protectedTurn = false;
    return { success: false, events: [ev('protect', `${c.name} השתמש ב־${moveName} — אבל ההגנה נכשלה!`)] };
  }
  c.volatile.protectedTurn = true;
  c.volatile.protectStreak = (c.volatile.protectStreak || 0) + 1;
  return { success: true, events: [ev('protect', `${c.name} הגן על עצמו עם ${moveName}!`)] };
}
export const isProtectedFrom = (defender: Combatant, moveName: string) =>
  !!defender.volatile?.protectedTurn && !PROTECT_PIERCE_MOVES.has(moveName);
// Reflect / Light Screen / Aurora Veil: 5 turns, halved damage of the
// matching class (crits ignore screens, handled in damageCalc).
export function tryScreen(c: Combatant, moveName: string):
  { success: boolean; events: AilmentEvent[] } {
  const kind = SCREEN_MOVES[moveName];
  if (!kind) return { success: false, events: [] };
  const v = c.volatile;
  const wantReflect = kind === 'reflect' || kind === 'both';
  const wantLight = kind === 'light-screen' || kind === 'both';
  if ((wantReflect && v.reflectTurns > 0) || (wantLight && v.lightScreenTurns > 0))
    return { success: false, events: [ev('screen', `${c.name} השתמש ב־${moveName} — אבל המסך כבר פעיל, המהלך נכשל.`)] };
  const events: AilmentEvent[] = [];
  if (wantReflect) { v.reflectTurns = 5; events.push(ev('reflect', `מסך Reflect מגן על ${c.name} מפני מתקפות פיזיות!`)); }
  if (wantLight) { v.lightScreenTurns = 5; events.push(ev('light-screen', `מסך Light Screen מגן על ${c.name} מפני מתקפות מיוחדות!`)); }
  return { success: true, events };
}
// Worry Seed: target ability becomes Insomnia (and sleep is cured).
export function tryWorrySeed(attacker: Combatant, defender: Combatant):
  { success: boolean; events: AilmentEvent[] } {
  const ability = activeAbility(defender);
  if (ability === 'insomnia' || ability === 'truant' || ability === 'multitype'
    || ability === 'zen-mode' || ability === 'comatose')
    return { success: false, events: [ev('fail', `${attacker.name} השתמש ב־worry-seed — אבל זה לא עבד על ${defender.name}!`)] };
  defender.volatile.abilityOverride = 'insomnia';
  const events = [ev('worry-seed', `היכולת של ${defender.name} הפכה ל־Insomnia בגלל worry-seed!`)];
  if (defender.status === 'sleep') {
    defender.status = ''; defender.sleepTurns = 0; defender.volatile.nightmare = false;
    events.push(ev('sleep', `${defender.name} התעורר!`));
  }
  return { success: true, events };
}

const ABILITY_IMMUNE: Record<string, string[]> = {
  paralysis: ['limber'],
  sleep: ['insomnia', 'vital-spirit', 'sweet-veil', 'comatose'],
  freeze: ['magma-armor'],
  burn: ['water-veil', 'water-bubble'],
  poison: ['immunity', 'pastel-veil'],
  'badly-poisoned': ['immunity', 'pastel-veil'],
  confusion: ['own-tempo'],
  infatuation: ['oblivious'],
  flinch: ['inner-focus', 'shield-dust'],
  taunt: ['oblivious', 'aroma-veil'],
  disable: ['aroma-veil'],
  encore: ['aroma-veil'],
  'heal-block': ['aroma-veil'],
};
export function statusImmune(defender: Combatant, ailment: string, moveName: string): boolean {
  const t = defender.types || [];
  const ability = activeAbility(defender);
  if (MAJOR_STATUSES.includes(ailment) && ability === 'purifying-salt') return true;
  if ((ABILITY_IMMUNE[ailment] || []).includes(ability)) return true;
  if (ailment === 'paralysis' && (t.includes('electric') || (moveName === 'thunder-wave' && t.includes('ground')))) return true;
  if (ailment === 'burn' && t.includes('fire')) return true;
  if (ailment === 'freeze' && t.includes('ice')) return true;
  if ((ailment === 'poison' || ailment === 'badly-poisoned') && (t.includes('poison') || t.includes('steel'))) return true;
  if (ailment === 'leech-seed' && t.includes('grass')) return true;
  if (ailment === 'trap' && t.includes('ghost')) return true;
  if (POWDER_MOVES.includes(moveName) && (t.includes('grass') || ability === 'overcoat')) return true;
  if (SOUND_MOVES.has(moveName) && ability === 'soundproof') return true;
  return false;
}

export const STATUS_HE: Record<string, string> = {
  poison: 'הרעלה', 'badly-poisoned': 'הרעלה חמורה', burn: 'כוויה', paralysis: 'שיתוק',
  sleep: 'שינה', freeze: 'קיפאון', confusion: 'בלבול', curse: 'קללה',
};
const STATUS_LOG: Record<string, string> = {
  poison: 'הורעל — יאבד HP בכל תור', 'badly-poisoned': 'הורעל קשות — נזק הרעל יגדל בכל תור',
  burn: 'נכווה — יאבד HP בכל תור וההתקפה הפיזית שלו חלשה יותר',
  paralysis: 'שותק — המהירות שלו ירדה ועלול לא לזוז בתורו',
  sleep: 'נרדם — לא יוכל לתקוף עד שיתעורר', freeze: 'קפא — לא יוכל לתקוף עד שיפשיר',
};
const randInt = (rng: () => number, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));

// Apply a move's ailment to the defender (chance roll included). Mutates
// defender state; returns events for the battle log.
export function tryApplyAilment(attacker: Combatant, defender: Combatant, move: any,
  rng: () => number = Math.random): { applied: boolean; events: AilmentEvent[] } {
  const ailment = normalizeAilment(move);
  if (!ailment || defender.hp <= 0) return { applied: false, events: [] };
  const statusMove = isStatusMove(move);
  const fail = (text: string) => ({ applied: false, events: statusMove ? [ev('fail', text)] : [] });
  if (rng() >= ailmentChance(move)) return { applied: false, events: [] };
  const v = defender.volatile;
  const immune = () => fail(`אין השפעה על ${defender.name}!`);

  if (MAJOR_STATUSES.includes(ailment)) {
    if (defender.status) return fail(`${defender.name} כבר סובל מ${STATUS_HE[defender.status] || defender.status} — המהלך נכשל.`);
    if (statusImmune(defender, ailment, move.name)) return immune();
    defender.status = ailment;
    defender.toxicCounter = 0;
    if (ailment === 'sleep') defender.sleepTurns = randInt(rng, 2, 3);
    return { applied: true, events: [ev(ailment, `${defender.name} ${STATUS_LOG[ailment]}!`)] };
  }
  switch (ailment) {
    case 'confusion': {
      if (v.confusionTurns > 0) return fail(`${defender.name} כבר מבולבל!`);
      if (statusImmune(defender, ailment, move.name)) return immune();
      v.confusionTurns = randInt(rng, 2, 5);
      return { applied: true, events: [ev('confusion', `${defender.name} התבלבל — עלול לפגוע בעצמו במקום לתקוף!`)] };
    }
    case 'leech-seed': {
      if (v.leechSeed) return fail(`${defender.name} כבר נזרע בזרעי יניקה!`);
      if (statusImmune(defender, ailment, move.name)) return immune();
      v.leechSeed = true;
      return { applied: true, events: [ev('leech-seed', `${defender.name} נזרע בזרעי יניקה — בכל תור יאבד HP שיעבור ליריב!`)] };
    }
    case 'trap': {
      if (v.trapTurns > 0) return { applied: false, events: [] };
      if (statusImmune(defender, ailment, move.name)) return immune();
      v.trapTurns = randInt(rng, 4, 5);
      return { applied: true, events: [ev('trap', `${defender.name} לכוד — לא יכול לברוח או להתחלף ויאבד HP בכל תור!`)] };
    }
    case 'infatuation': {
      if (v.infatuation) return fail(`${defender.name} כבר מאוהב!`);
      if (statusImmune(defender, ailment, move.name)) return immune();
      v.infatuation = true;
      return { applied: true, events: [ev('infatuation', `${defender.name} התאהב ב${attacker.name} — עלול לא לתקוף מרוב אהבה!`)] };
    }
    case 'nightmare': {
      if (defender.status !== 'sleep') return fail(`${defender.name} לא ישן — הסיוט נכשל.`);
      if (v.nightmare) return fail(`${defender.name} כבר בסיוט!`);
      v.nightmare = true;
      return { applied: true, events: [ev('nightmare', `${defender.name} נקלע לסיוט — יאבד HP בכל תור שהוא ישן!`)] };
    }
    case 'yawn': {
      if (defender.status || v.yawnTurns > 0) return fail(`הפיהוק לא השפיע על ${defender.name}.`);
      if (statusImmune(defender, 'sleep', move.name)) return immune();
      v.yawnTurns = 1;
      return { applied: true, events: [ev('yawn', `${defender.name} מפהק — יירדם בסוף התור הבא!`)] };
    }
    case 'torment': {
      if (v.torment) return fail(`${defender.name} כבר מיוסר!`);
      v.torment = true;
      return { applied: true, events: [ev('torment', `${defender.name} מיוסר — לא יוכל לחזור על אותו מהלך פעמיים ברצף!`)] };
    }
    case 'disable': {
      if (!v.lastMove || v.disableTurns > 0) return fail(`הנטרול נכשל על ${defender.name}.`);
      if (statusImmune(defender, ailment, move.name)) return immune();
      v.disableMove = v.lastMove; v.disableTurns = 4;
      return { applied: true, events: [ev('disable', `המהלך ${v.disableMove} של ${defender.name} נוטרל!`)] };
    }
    case 'heal-block': {
      if (v.healBlockTurns > 0) return fail(`${defender.name} כבר חסום מריפוי!`);
      if (statusImmune(defender, ailment, move.name)) return immune();
      v.healBlockTurns = 5;
      return { applied: true, events: [ev('heal-block', `${defender.name} לא יוכל להתרפא לזמן מה!`)] };
    }
    case 'embargo': {
      if (v.embargoTurns > 0) return fail(`על ${defender.name} כבר חל אמברגו!`);
      v.embargoTurns = 5;
      return { applied: true, events: [ev('embargo', `חל אמברגו על ${defender.name} — אי אפשר להשתמש בפריטים!`)] };
    }
    case 'perish-song': {
      if (v.perishTurns > 0) return fail(`${defender.name} כבר שמע את שיר הכיליון!`);
      if (statusImmune(defender, ailment, move.name)) return immune();
      v.perishTurns = 3;
      return { applied: true, events: [ev('perish-song', `${defender.name} שמע את שיר הכיליון — יתעלף בעוד 3 תורות אם לא יתחלף!`)] };
    }
    case 'ingrain': {
      // Ingrain targets the user; handled in the engine, never the foe.
      return { applied: false, events: [] };
    }
    case 'silence': {
      if (v.silenceTurns > 0) return { applied: false, events: [] };
      v.silenceTurns = 2;
      return { applied: true, events: [ev('silence', `${defender.name} הושתק — מהלכי קול חסומים!`)] };
    }
    case 'no-type-immunity': {
      // Foresight/Odor Sleuth let Normal/Fighting hit Ghost; Miracle
      // Eye lets Psychic hit Dark. They are not interchangeable.
      if (move.name === 'miracle-eye') v.identifiedPsychic = true;
      else v.identified = true;
      defender.stages.eva = 0;
      return { applied: true, events: [ev('identified', `${defender.name} זוהה — חסינויות הטיפוס שלו בוטלו!`)] };
    }
    case 'tar-shot': {
      v.tarShot = true;
      defender.stages.spe = Math.max(-6, (defender.stages.spe || 0) - 1);
      return { applied: true, events: [ev('tar-shot', `${defender.name} כוסה בזפת — מהירות ירדה וחולשה לאש!`)] };
    }
    default:
      return { applied: false, events: [] };
  }
}

// Moves that inflict a volatile by name even though PokeAPI reports no
// ailment for them (taunt / encore), plus self-target volatiles.
export function applyNamedVolatile(attacker: Combatant, defender: Combatant, moveName: string,
  rng: () => number = Math.random): { applied: boolean; events: AilmentEvent[] } {
  const v = defender.volatile;
  if (moveName === 'taunt') {
    if (v.tauntTurns > 0) return { applied: false, events: [ev('fail', `${defender.name} כבר מושמץ!`)] };
    if (statusImmune(defender, 'taunt', moveName))
      return { applied: false, events: [ev('fail', `אין השפעה על ${defender.name}!`)] };
    v.tauntTurns = 3;
    return { applied: true, events: [ev('taunt', `${defender.name} הושמץ — רק מהלכי תקיפה ל־3 תורות!`)] };
  }
  if (moveName === 'encore') {
    if (!v.lastMove || v.encoreTurns > 0)
      return { applied: false, events: [ev('fail', `ההדרן נכשל על ${defender.name}.`)] };
    if (statusImmune(defender, 'encore', moveName))
      return { applied: false, events: [ev('fail', `אין השפעה על ${defender.name}!`)] };
    v.encoreMove = v.lastMove; v.encoreTurns = 3;
    return { applied: true, events: [ev('encore', `${defender.name} חייב לחזור על ${v.encoreMove}!`)] };
  }
  if (moveName === 'ingrain') {
    if (attacker.volatile.ingrain)
      return { applied: false, events: [ev('fail', `${attacker.name} כבר מושרש!`)] };
    attacker.volatile.ingrain = true;
    return { applied: true, events: [ev('ingrain', `${attacker.name} השריש שורשים ויתרפא בכל תור!`)] };
  }
  if (moveName === 'perish-song') {
    // Both sides hear it; the defender half goes through tryApplyAilment.
    if (attacker.volatile.perishTurns <= 0 && activeAbility(attacker) !== 'soundproof') {
      attacker.volatile.perishTurns = 3;
      return { applied: true, events: [ev('perish-song', `${attacker.name} שמע את שיר הכיליון!`)] };
    }
  }
  return { applied: false, events: [] };
}

const STAT_NAME_MAP: Record<string, string> = {
  attack: 'atk', defense: 'def', 'special-attack': 'spa', 'special-defense': 'spd',
  speed: 'spe', accuracy: 'acc', evasion: 'eva', hp: 'hp',
};
const STAT_HE: Record<string, string> = {
  atk: 'התקפה', def: 'הגנה', spa: 'התקפה מיוחדת', spd: 'הגנה מיוחדת',
  spe: 'מהירות', acc: 'דיוק', eva: 'חמיקה',
};
// Plain-Hebrew meaning of a stage change, so the log explains what
// Smokescreen/Growl/Swords Dance etc. actually did to the battle.
const STAT_MEANING: Record<string, [string, string]> = {
  atk: ['הנזק הפיזי שלו חזק יותר', 'הנזק הפיזי שלו חלש יותר'],
  def: ['יספוג פחות נזק פיזי', 'יספוג יותר נזק פיזי'],
  spa: ['הנזק המיוחד שלו חזק יותר', 'הנזק המיוחד שלו חלש יותר'],
  spd: ['יספוג פחות נזק מיוחד', 'יספוג יותר נזק מיוחד'],
  spe: ['יזוז מוקדם יותר בתור', 'יזוז מאוחר יותר בתור'],
  acc: ['המהלכים שלו יפגעו בקלות רבה יותר', 'המהלכים שלו עלולים להחטיא יותר'],
  eva: ['קשה יותר לפגוע בו', 'קל יותר לפגוע בו'],
};
export function applyStatChanges(target: Combatant, move: any,
  rng: () => number = Math.random): { applied: boolean; events: AilmentEvent[] } {
  const changes = move?.statChanges || [];
  if (!changes.length || target.hp <= 0) return { applied: false, events: [] };
  if (rng() >= statChance(move)) return { applied: false, events: [] };
  const events: AilmentEvent[] = [];
  for (const c of changes) {
    const key = STAT_NAME_MAP[c.stat] || c.stat;
    if (!STAT_HE[key] || !c.change) continue;
    const before = target.stages[key] || 0;
    const after = Math.max(-6, Math.min(6, before + c.change));
    target.stages[key] = after;
    if (after === before) events.push(ev('stat', `${STAT_HE[key]} של ${target.name} לא יכולה ${c.change > 0 ? 'לעלות' : 'לרדת'} עוד (שלב ${after > 0 ? '+' : ''}${after})!`));
    else events.push(ev('stat', `${STAT_HE[key]} של ${target.name} ${c.change > 0 ? 'עלתה' : 'ירדה'}${Math.abs(c.change) >= 2 ? ' בחדות' : ''}! (שלב ${after > 0 ? '+' : ''}${after} — ${STAT_MEANING[key][c.change > 0 ? 0 : 1]})`));
  }
  return { applied: events.length > 0, events };
}

// Can this combatant execute moveName this turn? Mutates counters/status
// (sleep & confusion tick, freeze may thaw) and reports log events.
// Order follows the games: sleep/freeze, flinch, infatuation, confusion,
// paralysis, then move restrictions (taunt/disable/torment/silence…).
export function preMoveCheck(c: Combatant, moveName: string, move: any,
  rng: () => number = Math.random): { canMove: boolean; events: AilmentEvent[]; selfDamage?: number } {
  const events: AilmentEvent[] = [];
  const v = c.volatile;
  if (c.hp <= 0) return { canMove: false, events };

  if (c.status === 'freeze' && SELF_THAW_MOVES.has(moveName)) {
    c.status = '';
    events.push(ev('freeze', `${c.name} הפשיר מהחום של המתקפה!`));
  }
  if (c.status === 'sleep') {
    if (moveName === 'sleep-talk' || moveName === 'snore') {
      // Usable while asleep; the sleep counter still ticks.
      if (c.sleepTurns <= 0) c.sleepTurns = 2;
      c.sleepTurns--;
      if (c.sleepTurns <= 0) { c.status = ''; v.nightmare = false; }
      return { canMove: true, events };
    }
    if (c.sleepTurns <= 0) c.sleepTurns = 2;
    events.push(ev('sleep', `${c.name} ישן…`));
    c.sleepTurns--;
    if (c.sleepTurns <= 0) {
      c.status = ''; v.nightmare = false;
      events.push(ev('sleep', `${c.name} התעורר!`));
    }
    return { canMove: false, events };
  }
  if (moveName === 'sleep-talk' || moveName === 'snore') {
    return { canMove: false, events: [ev('fail', `${c.name} לא ישן — המהלך נכשל.`)] };
  }
  if (c.status === 'freeze') {
    if (rng() < 0.2) {
      c.status = '';
      events.push(ev('freeze', `${c.name} הפשיר!`));
    } else {
      return { canMove: false, events: [ev('freeze', `${c.name} קפוא ולא יכול לזוז!`)] };
    }
  }
  if (v.flinch) {
    v.flinch = false;
    if (activeAbility(c) !== 'inner-focus')
      return { canMove: false, events: [...events, ev('flinch', `${c.name} נרתע ולא יכול לזוז!`)] };
  }
  if (v.infatuation && rng() < 0.5) {
    return { canMove: false, events: [...events, ev('infatuation', `${c.name} מאוהב ולא יכול לתקוף!`)] };
  }
  if (v.confusionTurns > 0) {
    events.push(ev('confusion', `${c.name} מבולבל…`));
    v.confusionTurns--;
    if (v.confusionTurns <= 0) {
      events.push(ev('confusion', `${c.name} יצא מהבלבול!`));
    } else if (rng() < 1 / 3) {
      const atk = (c.stats.atk || 1) * stageMult(c.stages.atk) * (c.status === 'burn' ? 0.5 : 1);
      const def = Math.max(1, (c.stats.def || 1) * stageMult(c.stages.def));
      const dmg = Math.max(1, Math.floor((((2 * c.level / 5 + 2) * 40 * atk / def) / 50 + 2)
        * (0.85 + rng() * 0.15)));
      events.push(ev('confusion', `${c.name} פגע בעצמו בבלבול ועשה לעצמו ${dmg} נזק!`, { damage: dmg }));
      return { canMove: false, events, selfDamage: dmg };
    }
  }
  if (c.status === 'paralysis' && rng() < 0.25) {
    return { canMove: false, events: [...events, ev('paralysis', `${c.name} משותק ולא יכול לזוז!`)] };
  }
  // Move restrictions.
  if (moveName === 'fake-out' && v.activeTurns > 0)
    return { canMove: false, events: [...events, ev('fail', `fake-out עובד רק בתור הראשון בקרב!`)] };
  if (v.disableTurns > 0 && v.disableMove === moveName)
    return { canMove: false, events: [...events, ev('disable', `המהלך ${moveName} של ${c.name} מנוטרל!`)] };
  if (v.tauntTurns > 0 && isStatusMove(move))
    return { canMove: false, events: [...events, ev('taunt', `${c.name} מושמץ ולא יכול להשתמש במהלכי סטטוס!`)] };
  if (v.torment && v.lastMove === moveName)
    return { canMove: false, events: [...events, ev('torment', `${c.name} מיוסר ולא יכול לחזור על ${moveName}!`)] };
  if (v.silenceTurns > 0 && SOUND_MOVES.has(moveName))
    return { canMove: false, events: [...events, ev('silence', `${c.name} מושתק ולא יכול להשתמש במהלכי קול!`)] };
  if (v.healBlockTurns > 0 && (move?.healing || ['recover', 'rest', 'soft-boiled', 'milk-drink', 'heal-order', 'roost', 'moonlight', 'morning-sun', 'synthesis', 'shore-up', 'life-dew', 'jungle-healing'].includes(moveName)))
    return { canMove: false, events: [...events, ev('heal-block', `${c.name} חסום מריפוי!`)] };
  return { canMove: true, events };
}

// Selection-time restriction: moves the player cannot even pick in the
// games (the route rejects them without consuming the turn). Torment
// only blocks repeating the immediately previous move — once a
// different move is used (lastMove changes) or the pokemon switches
// out (volatile resets), the move is selectable again.
export function selectionRestriction(v: Volatile, moveName: string, move: any,
  status = ''): string {
  if (v.disableTurns > 0 && v.disableMove === moveName)
    return `המהלך ${moveName} מנוטרל`;
  if (v.tauntTurns > 0 && isStatusMove(move))
    return 'מושמץ — רק מהלכי תקיפה';
  if (v.torment && v.lastMove === moveName)
    return 'מיוסר — אי אפשר לחזור על אותו מהלך פעמיים ברצף';
  if (v.silenceTurns > 0 && SOUND_MOVES.has(moveName))
    return 'מושתק — מהלכי קול חסומים';
  if (v.healBlockTurns > 0 && move?.healing)
    return 'חסום מריפוי';
  if ((moveName === 'snore' || moveName === 'sleep-talk') && status !== 'sleep')
    return 'המהלך עובד רק בשינה';
  if (moveName === 'fake-out' && v.activeTurns > 0)
    return 'fake-out עובד רק בתור הראשון';
  return '';
}

// Turn-timer auto-play must never pick a move the selection rules
// reject — a rejected auto-action leaves the deadline in the past and
// the battle frozen at 0. Picks a random usable move (encore forces
// its move when usable); when nothing is usable, Struggle.
export function pickTimeoutMove(
  candidates: { name: string; move: any; ppOk: boolean }[],
  v: Volatile, status = '', rng: () => number = Math.random): string {
  const usable = candidates.filter(c => c.ppOk
    && !selectionRestriction(v, c.name, c.move, status));
  if (v.encoreTurns > 0 && v.encoreMove) {
    const forced = usable.find(c => c.name === v.encoreMove);
    return forced ? forced.name : 'struggle';
  }
  if (!usable.length) return 'struggle';
  return usable[Math.floor(rng() * usable.length)].name;
}

export const stageMult = (stage = 0) => {
  const s = Math.max(-6, Math.min(6, stage || 0));
  return s >= 0 ? (2 + s) / 2 : 2 / (2 - s);
};
export const accuracyMult = (accStage = 0, evaStage = 0) => {
  const s = Math.max(-6, Math.min(6, (accStage || 0) - (evaStage || 0)));
  return s >= 0 ? (3 + s) / 3 : 3 / (3 - s);
};
export const effectiveSpeed = (c: Combatant) =>
  Math.max(1, Math.floor((c.stats?.spe || 1) * stageMult(c.stages?.spe) * (c.status === 'paralysis' ? 0.5 : 1)));

// End-of-turn residuals + volatile countdowns for one combatant. Returns
// damage/heal amounts for the engine to apply through its HP persistence.
export function endTurnResiduals(c: Combatant, opponentAlive: boolean): AilmentEvent[] {
  const events: AilmentEvent[] = [];
  const v = c.volatile;
  if (c.hp > 0) {
    const frac = (n: number) => Math.max(1, Math.floor(c.maxHp / n));
    if (c.status === 'poison') {
      const dmg = frac(8);
      events.push(ev('poison', `${c.name} סובל מההרעלה ואיבד ${dmg} HP.`, { damage: dmg }));
    } else if (c.status === 'badly-poisoned') {
      c.toxicCounter = Math.min(15, (c.toxicCounter || 0) + 1);
      const dmg = Math.max(1, Math.floor(c.maxHp * c.toxicCounter / 16));
      events.push(ev('badly-poisoned', `${c.name} סובל מההרעלה החמורה ואיבד ${dmg} HP.`, { damage: dmg }));
    } else if (c.status === 'burn') {
      const dmg = frac(16);
      events.push(ev('burn', `${c.name} סובל מהכוויה ואיבד ${dmg} HP.`, { damage: dmg }));
    }
    if (v.cursed) {
      const dmg = frac(4);
      events.push(ev('curse', `הקללה על ${c.name} פעלה — איבד ${dmg} HP.`, { damage: dmg }));
    }
    if (v.leechSeed) {
      const dmg = frac(8);
      events.push(ev('leech-seed', `זרעי היניקה שאבו ${dmg} HP מ${c.name}.`,
        { damage: dmg, healOpponent: opponentAlive ? dmg : 0 }));
    }
    if (v.trapTurns > 0) {
      const dmg = frac(8);
      events.push(ev('trap', `${c.name} נפגע מהלכידה ואיבד ${dmg} HP.`, { damage: dmg }));
    }
    if (v.nightmare && c.status === 'sleep') {
      const dmg = frac(4);
      events.push(ev('nightmare', `${c.name} סובל מהסיוט ואיבד ${dmg} HP.`, { damage: dmg }));
    }
    if (v.aquaRing && c.hp < c.maxHp) {
      const heal = Math.min(c.maxHp - c.hp, frac(16));
      if (heal > 0) events.push(ev('aqua-ring', `${c.name} התרפא ${heal} HP מטבעת המים.`, { heal }));
    }
    if (v.saltCure) {
      const dmg = (c.types.includes('steel') || c.types.includes('water')) ? frac(4) : frac(8);
      events.push(ev('salt-cure', `${c.name} סובל מהמלח ואיבד ${dmg} HP.`, { damage: dmg }));
    }
    if (v.octolock) {
      c.stages.def = Math.max(-6, (c.stages.def || 0) - 1);
      c.stages.spd = Math.max(-6, (c.stages.spd || 0) - 1);
      events.push(ev('octolock', `ההגנות של ${c.name} ירדו מהאחיזה!`));
    }
    if (v.syrupTurns > 0) {
      v.syrupTurns--;
      c.stages.spe = Math.max(-6, (c.stages.spe || 0) - 1);
      events.push(ev('syrup', `המהירות של ${c.name} ירדה מהסירופ!`));
    }
    if (v.ingrain && c.hp < c.maxHp) {
      const heal = Math.min(c.maxHp - c.hp, frac(16));
      if (heal > 0) events.push(ev('ingrain', `${c.name} התרפא ${heal} HP מהשורשים.`, { heal }));
    }
  }
  // Countdowns (run even at 0 HP so state stays consistent).
  if (v.trapTurns > 0 && --v.trapTurns === 0 && c.hp > 0)
    events.push(ev('trap', `${c.name} השתחרר מהלכידה!`));
  if (v.yawnTurns > 0 && --v.yawnTurns === 0 && c.hp > 0 && !c.status) {
    c.status = 'sleep'; c.sleepTurns = 2;
    events.push(ev('sleep', `${c.name} נרדם מהפיהוק!`));
  }
  if (v.perishTurns > 0) {
    v.perishTurns--;
    if (v.perishTurns === 0 && c.hp > 0)
      events.push(ev('perish-song', `שיר הכיליון הכריע את ${c.name}!`, { damage: c.hp }));
    else if (c.hp > 0)
      events.push(ev('perish-song', `ספירת הכיליון של ${c.name}: ${v.perishTurns}`));
  }
  for (const k of ['disableTurns', 'healBlockTurns', 'embargoTurns', 'silenceTurns', 'tauntTurns', 'encoreTurns', 'magnetRiseTurns', 'throatChopTurns', 'uproarTurns'] as const) {
    if (v[k] > 0 && --v[k] === 0) {
      if (k === 'disableTurns') v.disableMove = '';
      if (k === 'encoreTurns') v.encoreMove = '';
    }
  }
  if (v.reflectTurns > 0 && --v.reflectTurns === 0 && c.hp > 0)
    events.push(ev('reflect', `מסך ה־Reflect של ${c.name} התפוגג.`));
  if (v.lightScreenTurns > 0 && --v.lightScreenTurns === 0 && c.hp > 0)
    events.push(ev('light-screen', `מסך ה־Light Screen של ${c.name} התפוגג.`));
  v.flinch = false;
  v.protectedTurn = false;
  v.activeTurns++;
  return events;
}

// Rich ailment detail for the living battle UI.
export function ailmentsDetail(c: Combatant) {
  const out: any[] = [];
  const v = c.volatile;
  const residual = (n: number) => c.maxHp > 0 ? Math.max(1, Math.floor(c.maxHp / n)) : null;
  if (c.status === 'sleep') out.push({ type: 'sleep', turnsRemaining: Math.max(1, c.sleepTurns || 1), until: 'turns' });
  else if (c.status === 'poison') out.push({ type: 'poison', turnsRemaining: null, until: 'cured', perTurnDamage: residual(8) });
  else if (c.status === 'badly-poisoned') out.push({ type: 'badly-poisoned', turnsRemaining: null, until: 'cured',
    perTurnDamage: c.maxHp > 0 ? Math.max(1, Math.floor(c.maxHp * ((c.toxicCounter || 0) + 1) / 16)) : null, toxicCounter: c.toxicCounter || 0 });
  else if (c.status === 'burn') out.push({ type: 'burn', turnsRemaining: null, until: 'cured', perTurnDamage: residual(16), attackHalved: true });
  else if (c.status === 'paralysis') out.push({ type: 'paralysis', turnsRemaining: null, until: 'cured', speedHalved: true, immobileChance: 25 });
  else if (c.status === 'freeze') out.push({ type: 'freeze', turnsRemaining: null, until: 'thaw', thawChance: 20 });
  else if (c.status) out.push({ type: c.status, turnsRemaining: null, until: 'cured' });
  if (v.confusionTurns > 0) out.push({ type: 'confusion', turnsRemaining: v.confusionTurns, until: 'turns', selfHitChance: 33 });
  if (v.cursed) out.push({ type: 'curse', turnsRemaining: null, until: 'switch', perTurnDamage: residual(4) });
  if (v.leechSeed) out.push({ type: 'leech-seed', turnsRemaining: null, until: 'switch', perTurnDamage: residual(8) });
  if (v.trapTurns > 0) out.push({ type: 'trap', turnsRemaining: v.trapTurns, until: 'turns', perTurnDamage: residual(8) });
  if (v.infatuation) out.push({ type: 'infatuation', turnsRemaining: null, until: 'switch', immobileChance: 50 });
  if (v.nightmare && c.status === 'sleep') out.push({ type: 'nightmare', turnsRemaining: null, until: 'wake', perTurnDamage: residual(4) });
  if (v.tauntTurns > 0) out.push({ type: 'taunt', turnsRemaining: v.tauntTurns, until: 'turns' });
  if (v.encoreTurns > 0) out.push({ type: 'encore', turnsRemaining: v.encoreTurns, until: 'turns', move: v.encoreMove });
  if (v.disableTurns > 0) out.push({ type: 'disable', turnsRemaining: v.disableTurns, until: 'turns', move: v.disableMove });
  if (v.yawnTurns > 0) out.push({ type: 'yawn', turnsRemaining: v.yawnTurns, until: 'turns' });
  if (v.perishTurns > 0) out.push({ type: 'perish-song', turnsRemaining: v.perishTurns, until: 'turns' });
  if (v.ingrain) out.push({ type: 'ingrain', turnsRemaining: null, until: 'switch', perTurnHeal: residual(16) });
  if (v.embargoTurns > 0) out.push({ type: 'embargo', turnsRemaining: v.embargoTurns, until: 'turns' });
  if (v.healBlockTurns > 0) out.push({ type: 'heal-block', turnsRemaining: v.healBlockTurns, until: 'turns' });
  if (v.torment) out.push({ type: 'torment', turnsRemaining: null, until: 'switch' });
  if (v.silenceTurns > 0) out.push({ type: 'silence', turnsRemaining: v.silenceTurns, until: 'turns' });
  if (v.protectedTurn) out.push({ type: 'protect', turnsRemaining: 1, until: 'turns' });
  if (v.reflectTurns > 0) out.push({ type: 'reflect', turnsRemaining: v.reflectTurns, until: 'turns' });
  if (v.lightScreenTurns > 0) out.push({ type: 'light-screen', turnsRemaining: v.lightScreenTurns, until: 'turns' });
  if (v.abilityOverride) out.push({ type: 'ability', turnsRemaining: null, until: 'switch', ability: v.abilityOverride });
  return out;
}
export const statusTagsOf = (c: Combatant) => ailmentsDetail(c).map(a => a.type);
