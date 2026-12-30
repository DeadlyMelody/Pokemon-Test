// Juicy battle effects, generic by move type — one system covers every
// move: 18 types (colour / particles / synth sound) x 3 forms by move
// category (physical = melee slash, special = projectile with trail,
// status = aura marks). Visual only; never touches mechanics or results.
import React from 'react';
import { TYPE_COLOR } from './lib';

export type FxSide = 'player' | 'opponent';
export type FxSpeedMode = 'off' | 'fast' | 'cinematic';
// Total on-screen time per hit by mode (ms, before the מהיר chain divisor).
export const FX_TIMING: Record<FxSpeedMode, { hit: number; counterAt: number; total: number }> = {
  off: { hit: 500, counterAt: 260, total: 760 },
  fast: { hit: 880, counterAt: 620, total: 1500 },
  cinematic: { hit: 1850, counterAt: 1300, total: 3150 },
};
export interface BattleFxState {
  id: number;
  side: FxSide;            // attacker side
  type: string;            // move type
  cls: string;             // physical | special | status
  stage: 'charge' | 'flight' | 'hit';
  dmg?: number;
  crit?: boolean;
  effText?: string;        // סופר אפקטיבי! / לא ממש אפקטיבי…
  missed?: boolean;
  landed?: boolean; // flight already shown optimistically; hit = impact only
  ailment?: string;
  optimistic?: boolean; // instant click feedback before the server reply        // burn | poison | paralysis | sleep | freeze…
}

// Per-type sound flavour: base pitch + waveform. Colour comes from
// TYPE_COLOR so the arena, move buttons and effects always agree.
const TYPE_SOUND: Record<string, { freq: number; wave: OscillatorType }> = {
  normal: { freq: 320, wave: 'triangle' }, fire: { freq: 180, wave: 'sawtooth' },
  water: { freq: 520, wave: 'sine' }, electric: { freq: 880, wave: 'square' },
  grass: { freq: 440, wave: 'triangle' }, ice: { freq: 990, wave: 'sine' },
  fighting: { freq: 140, wave: 'square' }, poison: { freq: 260, wave: 'sawtooth' },
  ground: { freq: 90, wave: 'triangle' }, flying: { freq: 660, wave: 'sine' },
  psychic: { freq: 740, wave: 'sine' }, bug: { freq: 560, wave: 'square' },
  rock: { freq: 120, wave: 'triangle' }, ghost: { freq: 220, wave: 'sine' },
  dragon: { freq: 200, wave: 'sawtooth' }, dark: { freq: 160, wave: 'triangle' },
  steel: { freq: 720, wave: 'square' }, fairy: { freq: 840, wave: 'sine' },
};

let sharedCtx: any = null;
export function playFxSound(type: string, crit: boolean, enabled: boolean) {
  if (!enabled) return;
  try {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    if (!sharedCtx) sharedCtx = new AC();
    const ac = sharedCtx;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const s = TYPE_SOUND[type] || TYPE_SOUND.normal;
    const t0 = ac.currentTime;
    // whoosh up, then impact thump (bigger + brighter on crit)
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = s.wave;
    o.frequency.setValueAtTime(s.freq * 0.6, t0);
    o.frequency.exponentialRampToValueAtTime(s.freq * 1.8, t0 + 0.16);
    o.frequency.exponentialRampToValueAtTime(s.freq * 0.5, t0 + 0.34);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(crit ? 0.16 : 0.1, t0 + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (crit ? 0.5 : 0.38));
    o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + 0.55);
    if (crit) {
      const o2 = ac.createOscillator(), g2 = ac.createGain();
      o2.type = 'triangle'; o2.frequency.value = 1560;
      g2.gain.setValueAtTime(0.08, t0 + 0.14);
      g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.45);
      o2.connect(g2); g2.connect(ac.destination); o2.start(t0 + 0.14); o2.stop(t0 + 0.5);
    }
  } catch { /* audio unavailable — visuals still play */ }
}

// Parse the newest log lines for one attacker's hit: damage, crit,
// effectiveness, miss. Log format (server battle-move.ts):
// "<name> השתמש ב־<move> ועשה <dmg> נזק … (קריטי!) — סופר אפקטיבי!"
export function parseHit(lines: string[], attackerName: string) {
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i] || '';
    if (attackerName && !l.includes(attackerName)) continue;
    const m = l.match(/עשה\s+(\d+)\s+נזק/);
    if (m) return {
      dmg: Number(m[1]),
      crit: /קריטי/.test(l),
      effText: /סופר אפקטיבי/.test(l) ? 'סופר אפקטיבי!'
        : /לא ממש אפקטיבי/.test(l) ? 'לא ממש אפקטיבי…' : '',
      missed: false,
    };
    if (/החטיא|פספס/.test(l)) return { dmg: 0, crit: false, effText: '', missed: true };
  }
  return null;
}

const AILMENT_HE: Record<string, string> = {
  burn: 'נשרף!', poison: 'הורעל!', badlyPoisoned: 'הורעל קשות!',
  paralysis: 'שותק!', sleep: 'נרדם!', freeze: 'קפא!', confusion: 'מבולבל!',
};

export function BattleFx({ fx, speed, mode = 'fast' }: { fx: BattleFxState | null; speed: number; mode?: FxSpeedMode }) {
  if (!fx) return null;
  const color = TYPE_COLOR[fx.type] || '#ffb020';
  const form = fx.cls === 'physical' ? 'melee' : fx.cls === 'status' ? 'aura' : 'projectile';
  const scale = mode === 'cinematic' ? 2.1 : 1;
  const dur = (ms: number) => `${Math.round(ms * scale / Math.max(1, speed))}ms`;
  return (
    <div className={`battle-fx mode-${mode} from-${fx.side} form-${form} stage-${fx.stage}`}
      style={{ ['--fx' as any]: color }} aria-hidden>
      {mode !== 'off' && fx.stage === 'charge' && <span className="fx-charge" style={{ animationDuration: `${Math.round(250 / Math.max(1, speed))}ms` }}>{mode === 'cinematic' && Array.from({ length: 14 }).map((_, i) => <i key={i} className="fx-converge" style={{ ['--i' as any]: i, animationDuration: `${Math.round(250 / Math.max(1, speed))}ms` }} />)}</span>}
      {mode !== 'off' && (fx.stage === 'flight' || (fx.stage === 'hit' && !fx.landed)) && form === 'projectile' && (
        <span className="fx-projectile" style={{ animationDuration: dur(300) }}>
          <i className="fx-core" /><i className="fx-trail t1" /><i className="fx-trail t2" /><i className="fx-trail t3" />
        </span>
      )}
      {mode !== 'off' && (fx.stage === 'flight' || (fx.stage === 'hit' && !fx.landed)) && form === 'melee' && (
        <span className="fx-slash" style={{ animationDuration: dur(340) }}><i /><i /><i /></span>
      )}
      {mode !== 'off' && (fx.stage === 'flight' || (fx.stage === 'hit' && !fx.landed)) && form === 'aura' && (
        <span className="fx-aura" style={{ animationDuration: dur(620) }}>
          {Array.from({ length: 8 }).map((_, i) => <i key={i} style={{ ['--i' as any]: i }} />)}
        </span>
      )}
      {(mode !== 'off' || fx.optimistic) && fx.stage === 'hit' && !fx.missed && form !== 'aura' && (
        <span className="fx-impact" style={{ animationDuration: dur(460) }}>
          <i className="fx-flash" />
          {Array.from({ length: mode === 'cinematic' ? 22 : 12 }).map((_, i) => <i key={i} className="fx-shard" style={{ ['--i' as any]: i }} />)}
        </span>
      )}
      {fx.stage === 'hit' && fx.missed && <span className="fx-dmg miss" style={{ animationDuration: dur(700) }}>החטיא!</span>}
      {fx.stage === 'hit' && !fx.missed && fx.dmg != null && fx.dmg > 0 && (
        <span className={`fx-dmg ${fx.crit ? 'crit' : ''}`} style={{ animationDuration: dur(820) }}>
          {fx.crit && <small>קריטי!</small>}
          <b dir="ltr">-{fx.dmg}</b>
          {fx.effText && <small className="fx-eff">{fx.effText}</small>}
        </span>
      )}
      {fx.stage === 'hit' && fx.ailment && AILMENT_HE[fx.ailment] && (
        <span className={`fx-ailment ail-${fx.ailment}`} style={{ animationDuration: dur(900) }}>
          {AILMENT_HE[fx.ailment]}
        </span>
      )}
    </div>
  );
}
