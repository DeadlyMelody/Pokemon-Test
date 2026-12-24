// Capture-rate math (pure + unit-tested): the ONE formula the battle
// engine rolls with, exposed to the client as a full breakdown so the
// capture meter can show the real percentage instead of guessing.
//
//   chance = min(1, captureRate/255 * hpFactor * ballMultiplier
//                   * statusBonus * CAPTURE_BALANCE)
//   hpFactor = (3*maxHp - 2*hp) / (3*maxHp)   (1/3 at full HP, -> 1 at 0)
//
// CAPTURE_BALANCE is this game's tuning constant (the canonical games
// shake-check instead of rolling one flat chance); it is reported in
// every breakdown so the displayed math always adds up to the roll.
import { ballMultiplier, type BallContext } from './expansion.js';

export const CAPTURE_BALANCE = 2.6;

// Major-status capture bonus, as a plain number the client can print:
// sleep/freeze x2, every other major status x1.5, none x1. Volatile
// conditions (confusion etc.) never add a bonus, as in the games.
export function statusBonusFor(status?: string | null): number {
  if (status === 'sleep' || status === 'freeze') return 2;
  if (status === 'paralysis' || status === 'poison'
    || status === 'badly-poisoned' || status === 'burn') return 1.5;
  return 1;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const round4 = (n: number) => Math.round(n * 10000) / 10000;

export interface CaptureBreakdown {
  captureRate: number;          // species capture rate, 0-255
  basePercent: number;          // captureRate/255 as a percentage
  hp: number; maxHp: number;
  hpPercent: number;            // current HP as % of max
  hpFactor: number;             // (3*maxHp-2*hp)/(3*maxHp), 1/3..1
  ballMultiplier: number;       // conditional multiplier for this ball
  status: string;               // target's major status ('' = none)
  statusBonus: number;          // numeric bonus from that status
  balanceMultiplier: number;    // CAPTURE_BALANCE, for transparency
  chance: number;               // 0..1, exactly what the server rolls
  chancePercent: number;        // chance * 100, 2dp — the meter value
  guaranteed: boolean;          // chance >= 1 (e.g. Master Ball)
}

export function captureBreakdown(input: {
  captureRate: number; hp: number; maxHp: number;
  ballMultiplier: number; status?: string | null;
}): CaptureBreakdown {
  const captureRate = Math.max(0, Math.min(255, Number(input.captureRate) || 0));
  const maxHp = Math.max(1, Math.floor(Number(input.maxHp) || 1));
  const hp = Math.max(0, Math.min(maxHp, Math.floor(Number(input.hp) || 0)));
  const hpFactor = (3 * maxHp - 2 * hp) / (3 * maxHp);
  const ballMult = Math.max(0, Number(input.ballMultiplier) || 0);
  const status = input.status || '';
  const statusBonus = statusBonusFor(status);
  const chance = Math.min(1,
    (captureRate / 255) * hpFactor * ballMult * statusBonus * CAPTURE_BALANCE);
  return {
    captureRate,
    basePercent: round2((captureRate / 255) * 100),
    hp, maxHp,
    hpPercent: round2((hp / maxHp) * 100),
    hpFactor: round4(hpFactor),
    ballMultiplier: round4(ballMult),
    status, statusBonus,
    balanceMultiplier: CAPTURE_BALANCE,
    chance: round4(chance),
    chancePercent: round2(chance * 100),
    guaranteed: chance >= 1,
  };
}

// Plain chance (0..1) for callers that only need the roll itself.
// hpFrac is current HP as a fraction of max (guide table scenarios).
export function captureChance(captureRate: number, ballMult: number,
  hpFrac: number, statusBonus = 1): number {
  const frac = Math.max(0, Math.min(1, Number(hpFrac) || 0));
  const hpFactor = (3 - 2 * frac) / 3;
  return Math.min(1, ((Math.max(0, Math.min(255, captureRate)) / 255)
    * hpFactor * ballMult * statusBonus) * CAPTURE_BALANCE);
}

// Every major status the meter can preview, in display order.
export const CAPTURE_STATUS_SCENARIOS = [
  '', 'sleep', 'freeze', 'paralysis', 'poison', 'badly-poisoned', 'burn',
] as const;

// Full per-ball breakdown for one wild target: the live numbers for the
// target's current HP/status, plus a preview per major status (the ball
// multiplier is recomputed per status — Dream Ball is x4 only asleep).
export function captureForBall(
  ball: { id: string; he?: string; en?: string; sprite?: string; power?: number; qty?: number },
  target: { captureRate: number; hp: number; maxHp: number; status?: string | null },
  ctx: BallContext,
) {
  const multFor = (status: string) => ball.id === 'master-ball' ? 255
    : ballMultiplier(ball.id, ball.power || 1, { ...ctx, targetStatus: status });
  const current = captureBreakdown({
    captureRate: target.captureRate, hp: target.hp, maxHp: target.maxHp,
    ballMultiplier: multFor(target.status || ''), status: target.status || '',
  });
  const byStatus: Record<string, CaptureBreakdown & { statusKey: string }> = {};
  for (const s of CAPTURE_STATUS_SCENARIOS) {
    byStatus[s || 'none'] = {
      statusKey: s || 'none',
      ...captureBreakdown({
        captureRate: target.captureRate, hp: target.hp, maxHp: target.maxHp,
        ballMultiplier: multFor(s), status: s,
      }),
    };
  }
  return {
    itemId: ball.id, he: ball.he || ball.id, en: ball.en || ball.id,
    sprite: ball.sprite || '', qty: ball.qty ?? null,
    ...current,
    byStatus,
  };
}
