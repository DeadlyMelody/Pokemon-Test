// Client-side turn-timer expiry decision (pure, unit-testable).
//
// Regression this guards: in fast (מהיר) chain mode the previous
// battle's `result` stayed in state after the next battle swapped in,
// and the expiry effect bailed on `result` forever — the countdown sat
// frozen at 0 and the battle never advanced, while manual play still
// worked. A stale result must never block the live battle's timer.
// Only a genuinely open decision modal (pending move/evolution for the
// active pokemon) pauses expiry, matching the server.

export interface TimerExpiryState {
  hasBattle: boolean;
  busy: boolean;
  searching: boolean;
  // A result panel object exists. During a fast chain it is the
  // PREVIOUS battle's summary, kept only as an overlay while the next
  // encounter loads — it must not block the new battle's timer.
  hasStaleResult: boolean;
  decisionPending: boolean;
  enabled: boolean;
  deadline: number;
  now: number;
  // Key (`battleId|deadline`) of the last expiry we already fired, and
  // when. A fired expiry whose deadline never moved (auto-action
  // bounced off the busy guard, network failure, rejected pick) must
  // re-fire instead of freezing at 0.
  firedKey: string;
  firedAt: number;
  key: string;
}

export const TIMER_REFIRE_MS = 3000;

export function timerShouldFire(s: TimerExpiryState): boolean {
  if (!s.hasBattle || s.busy || s.searching || s.decisionPending) return false;
  if (!s.enabled || !s.deadline || s.now < s.deadline) return false;
  if (s.firedKey === s.key && s.now - s.firedAt < TIMER_REFIRE_MS) return false;
  return true;
}
