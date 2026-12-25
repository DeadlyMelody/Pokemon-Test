// False Swipe (and its twin Hold Back) can never knock the target out:
// the hit always leaves the defender with at least 1 HP. The cap lives
// here, in one place, and damageCalc applies it — so the regular battle
// engine (field / trainer / gym / league / async PvP) and the live PvP
// engine, which both route through damageCalc, behave identically.
export const NON_KO_MOVES = new Set(['false-swipe', 'hold-back']);

export const isNonKoMove = (moveName: string) => NON_KO_MOVES.has(moveName);

// Cap a rolled damage number so a non-KO move leaves >= 1 HP. A target
// already at 1 HP takes 0 damage (the move still lands). Any other move
// is returned untouched, lethal damage included.
export function capNonKoDamage(moveName: string, defenderHp: number, dmg: number): number {
  const rolled = Math.max(0, Math.floor(Number(dmg) || 0));
  if (!isNonKoMove(moveName)) return rolled;
  const hp = Math.floor(Number(defenderHp) || 0);
  if (hp <= 1) return 0;
  return Math.min(rolled, hp - 1);
}
