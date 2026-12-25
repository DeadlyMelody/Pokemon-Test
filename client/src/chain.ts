// מהיר field-battle chain state machine (pure, unit-testable).
// A chain is armed whenever fast mode is on during a wild battle — it must
// never depend on fast having been on at the moment the battle started.
export interface ChainState {
  zone: string; levelLow: number;
  count: number; wins: number; caught: number; silver: number; xp: number;
  pending: boolean; stoppedReason: string;
  // Battle id of the last result already folded in — toggling מהיר at the
  // result screen must never count the same battle twice.
  lastCountedKey?: string;
}

// Battle-to-battle transition: the next encounter is requested immediately
// and the compact result summary overlays the arena for at most this long
// (measured from the moment the previous battle ended, load time included).
export const CHAIN_SUMMARY_MS = 500;
export const summaryRemainingMs = (since: number, now: number): number =>
  Math.max(0, CHAIN_SUMMARY_MS - Math.max(0, now - since));

export const freshChain = (zone: string, levelLow: number): ChainState => ({
  zone, levelLow, count: 0, wins: 0, caught: 0, silver: 0, xp: 0,
  pending: false, stoppedReason: '',
});

// Fold one finished wild battle into the chain. `prev` may be null (fast was
// toggled on mid-battle / at the result screen, or the view remounted) — a
// fresh chain is synthesized from the battle's own zone/range in that case.
export function advanceChain(
  prev: ChainState | null,
  r: { result: string; rewardSilver?: number; xpGain?: number; timeoutForfeit?: boolean },
  zone: string, levelLow: number, ballsLeft: number, countedKey = '',
): ChainState {
  if (prev && countedKey && prev.lastCountedKey === countedKey) return prev;
  const c = prev && prev.zone === zone ? prev : freshChain(zone, levelLow);
  const next: ChainState = { ...c, levelLow, lastCountedKey: countedKey || c.lastCountedKey,
    count: c.count + 1,
    wins: c.wins + (r.result === 'won' ? 1 : 0),
    caught: c.caught + (r.result === 'caught' ? 1 : 0),
    silver: c.silver + (r.rewardSilver || 0),
    xp: c.xp + (r.xpGain || 0),
    pending: false, stoppedReason: '' };
  if (r.result === 'lost' && r.timeoutForfeit)
    next.stoppedReason = 'השרשרת נעצרה: הפסד בגלל חוסר פעולה';
  else if (r.result === 'lost') next.stoppedReason = 'השרשרת נעצרה: הצוות התעלף';
  else if (r.result === 'fled') next.stoppedReason = 'השרשרת נעצרה: ברחת מהקרב';
  else if (r.result === 'caught' && ballsLeft <= 0) next.stoppedReason = 'השרשרת נעצרה: נגמרו הכדורים';
  else if (r.result === 'won' || r.result === 'caught') next.pending = true;
  else next.stoppedReason = 'השרשרת נעצרה';
  return next;
}
