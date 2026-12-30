// Server watchdog for the battle turn timer.
//
// The client normally fires the timeout auto-action itself when the
// countdown hits 0. But that path can silently die: a stale fast-chain
// result left in state blocked the expiry effect forever (timer frozen
// at 0, battle never advancing), a backgrounded/frozen tab never runs
// the effect at all, and a rejected auto-action used to leave the
// deadline in the past. Expiry must therefore not depend on the client:
// this watchdog re-checks every live battle on the server and, once the
// deadline is past by a short grace (long enough for a healthy client
// to act first), plays the timeout action itself through the exact
// same battle-action handler — so streak/forfeit/penalty rules are
// judged in one place only.

// Grace after the deadline before the server steps in. The client fires
// at the deadline; 1.5s is ample for its request to land and re-arm the
// next deadline, and short enough that a stuck arena visibly recovers.
export const WATCHDOG_GRACE_MS = 1500;
export const WATCHDOG_INTERVAL_MS = 1000;

export interface WatchdogBattleState {
  enabled: boolean;
  deadline: number;
  // A pending move/evolution decision modal pauses the turn clock:
  // deciding slowly must never expire the turn or forfeit the battle.
  decisionPending: boolean;
  // Timer paused by an open client window (flee confirm / move-info /
  // intro): the deadline is frozen and must never expire.
  paused?: boolean;
}

// Should the watchdog play the timeout action for this battle now?
export function watchdogDue(s: WatchdogBattleState, at: number,
  graceMs = WATCHDOG_GRACE_MS): boolean {
  if (!s.enabled || !s.deadline || s.decisionPending || s.paused) return false;
  return at >= s.deadline + graceMs;
}

export interface WatchdogTeamMember { id: string; hp: number }

// The action the watchdog submits on expiry. A fainted active that owes
// a replacement (or a voluntary switch-out move) gets the first healthy
// teammate; otherwise a move — the first known one, because the action
// handler itself swaps a restricted/unknown/no-PP timeout pick for a
// random usable move (Struggle if none), so any name advances the turn.
export function watchdogAction(input: {
  needSwitch: boolean;
  activeId: string;
  activeHp: number;
  team: WatchdogTeamMember[];
  moves: string[];
  kind?: string;
}): { action: 'switch'; switchTo: string; timeout: true }
  | { action: 'move'; move: string; timeout: true }
  | { action: 'timeout'; timeout: true } {
  if (input.needSwitch || input.activeHp <= 0) {
    const sub = input.team.find(p => p.hp > 0 && p.id !== input.activeId);
    if (sub) return { action: 'switch', switchTo: sub.id, timeout: true };
  }
  // Field battles: expiry skips the player's move — the handler lets
  // the opponent attack (and faints the active on a 2nd in a row).
  if (input.kind === 'wild' || input.kind === 'field-trainer')
    return { action: 'timeout', timeout: true };
  return { action: 'move', move: input.moves[0] || 'struggle', timeout: true };
}
