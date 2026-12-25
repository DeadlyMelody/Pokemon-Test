// Level-up move learning queue: crossing a learn level never silently
// changes the moveset. Each newly unlocked move waits in a queue for the
// player's decision (learn into a free slot / sacrifice one of the four /
// refuse — refused moves stay relearnable in the Move Master).
export interface PendingMove { move: string; level: number }

export function normalizePendingMoves(raw: any): PendingMove[] {
  const list = Array.isArray(raw) ? raw : [];
  const seen = new Set<string>();
  const out: PendingMove[] = [];
  for (const e of list) {
    const move = typeof e === 'string' ? e : String(e?.move || '');
    if (!move || seen.has(move)) continue;
    seen.add(move);
    out.push({ move, level: Math.max(0, Math.floor(Number(e?.level) || 0)) });
  }
  return out;
}

// Moves whose learn level was crossed (oldLevel, newLevel], in learn
// order, excluding known and already-queued moves.
export function crossedMoves(learnset: any[], oldLevel: number, newLevel: number,
  known: string[], queue: PendingMove[]): PendingMove[] {
  const have = new Set([...(known || []), ...queue.map(q => q.move)]);
  const out: PendingMove[] = [];
  const entries = [...(learnset || [])]
    .filter(l => l?.move && Number(l.level) > oldLevel && Number(l.level) <= newLevel)
    .sort((a, b) => Number(a.level) - Number(b.level));
  for (const l of entries) {
    if (have.has(l.move)) continue;
    have.add(l.move);
    out.push({ move: l.move, level: Number(l.level) });
  }
  return out;
}

// On evolution the new form offers its evolution moves (learn level 0)
// and any move it learns at exactly the current level.
export function evolutionMoves(learnset: any[], level: number,
  known: string[], queue: PendingMove[]): PendingMove[] {
  const have = new Set([...(known || []), ...queue.map(q => q.move)]);
  const out: PendingMove[] = [];
  for (const l of learnset || []) {
    if (!l?.move || have.has(l.move)) continue;
    if (Number(l.level) !== 0 && Number(l.level) !== level) continue;
    have.add(l.move);
    out.push({ move: l.move, level: Number(l.level) });
  }
  return out;
}

export type MoveDecision =
  | { ok: true; moves: string[]; queue: PendingMove[]; learned: string | null; refused: string | null; replaced: string | null }
  | { ok: false; error: string };

// Decide the head of the queue. Approve with a full moveset requires
// naming the move to sacrifice; it is replaced in its own slot.
export function decidePendingMove(movesIn: string[], queueIn: PendingMove[],
  approve: boolean, replaceMove?: string): MoveDecision {
  const queue = normalizePendingMoves(queueIn);
  const moves = [...new Set((movesIn || []).filter(Boolean))].slice(0, 4);
  const head = queue[0];
  if (!head) return { ok: false, error: 'אין מהלך ממתין להחלטה' };
  const rest = queue.slice(1);
  if (!approve)
    return { ok: true, moves, queue: rest, learned: null, refused: head.move, replaced: null };
  if (moves.includes(head.move))
    return { ok: true, moves, queue: rest, learned: head.move, refused: null, replaced: null };
  if (moves.length < 4)
    return { ok: true, moves: [...moves, head.move], queue: rest, learned: head.move, refused: null, replaced: null };
  const idx = replaceMove ? moves.indexOf(replaceMove) : -1;
  if (idx < 0)
    return { ok: false, error: 'כל המשבצות תפוסות — בחר מהלך להקריב' };
  const replaced = moves[idx];
  moves[idx] = head.move;
  return { ok: true, moves, queue: rest, learned: head.move, refused: null, replaced };
}
