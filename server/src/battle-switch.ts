// Forced replacement after the active pokemon faints in a regular battle
// (field / gym / trainer — the /api/battle/action engine), pure +
// unit-tested like capture.ts / weather.ts.
//
// Rule: when the active faints and a healthy teammate remains, the battle
// does NOT auto-send a replacement. The fainted pokemon stays active, the
// response carries battle.needSwitch=true, every action except 'switch'
// is blocked, and the chosen replacement enters WITHOUT giving the
// opponent a free turn (unlike a voluntary switch, which costs the turn).
// With no healthy teammate left the battle is simply lost.

export interface SwitchTeamMember { id: string; hp: number }

export type FaintOutcome = 'none' | 'need-switch' | 'lost';

// A healthy teammate other than the (fainted) active itself.
export function hasHealthyReplacement(
  team: SwitchTeamMember[], activeId: string,
): boolean {
  return team.some(p => p.id !== activeId && p.hp > 0);
}

// What a fainted active means right now: keep fighting, wait for the
// player to pick a replacement, or lose because nobody is left standing.
export function faintOutcome(
  activeHp: number, team: SwitchTeamMember[], activeId: string,
): FaintOutcome {
  if (activeHp > 0) return 'none';
  return hasHealthyReplacement(team, activeId) ? 'need-switch' : 'lost';
}

// The battle.needSwitch flag the client reads: true exactly while the
// active is fainted and a replacement can still be chosen.
export function battleNeedSwitch(
  activeHp: number, team: SwitchTeamMember[], activeId: string,
): boolean {
  return faintOutcome(activeHp, team, activeId) === 'need-switch';
}

// While a replacement is owed, switching is the only legal action —
// no moves, balls, items or running away with a fainted active.
export function actionAllowedWhileNeedSwitch(action: unknown): boolean {
  return action === 'switch';
}

// A voluntary switch costs the turn (the opponent hits the newcomer);
// a forced replacement after a faint does not.
export function switchGivesOpponentTurn(forced: boolean): boolean {
  return !forced;
}
