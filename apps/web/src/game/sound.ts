import type { GameEvent } from '@acg/engine';

/*
 * Tiny synthesized sound effects (Web Audio), so there are no audio assets to license or ship.
 * Placeholder until the retheme brings real sound design.
 */

type Cue = 'play' | 'draw' | 'buy' | 'hit' | 'heal' | 'turn' | 'error' | 'win';

let ctx: AudioContext | null = null;
let muted = false;

export function setMuted(value: boolean): void {
  muted = value;
}

function tone(freq: number, start: number, duration: number, type: OscillatorType, gain = 0.06) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
  amp.gain.setValueAtTime(0, ctx.currentTime + start);
  amp.gain.linearRampToValueAtTime(gain, ctx.currentTime + start + 0.01);
  amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + duration);
  osc.connect(amp).connect(ctx.destination);
  osc.start(ctx.currentTime + start);
  osc.stop(ctx.currentTime + start + duration + 0.02);
}

export function play(cue: Cue): void {
  if (muted || typeof window === 'undefined' || !('AudioContext' in window)) return;
  ctx ??= new AudioContext();
  switch (cue) {
    case 'play':
      tone(520, 0, 0.08, 'triangle');
      break;
    case 'draw':
      tone(880, 0, 0.05, 'sine', 0.03);
      break;
    case 'buy':
      tone(660, 0, 0.07, 'triangle');
      tone(990, 0.06, 0.1, 'triangle');
      break;
    case 'hit':
      tone(140, 0, 0.18, 'sawtooth', 0.05);
      break;
    case 'heal':
      tone(600, 0, 0.12, 'sine', 0.04);
      tone(800, 0.08, 0.14, 'sine', 0.04);
      break;
    case 'turn':
      tone(440, 0, 0.12, 'sine', 0.04);
      tone(660, 0.1, 0.18, 'sine', 0.04);
      break;
    case 'error':
      tone(180, 0, 0.12, 'square', 0.03);
      break;
    case 'win':
      [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.12, 0.3, 'triangle', 0.05));
      break;
  }
}

/** One sound per action, picked from its most notable event. */
export function playForEvents(events: GameEvent[]): void {
  const types = new Set(events.map((e) => e.type));
  if (types.has('gameEnded')) play('win');
  else if (events.some((e) => e.type === 'lifeChanged' && e.delta < 0)) play('hit');
  else if (types.has('cardBought')) play('buy');
  else if (types.has('cardPlayed')) play('play');
  else if (types.has('turnStarted')) play('turn');
  else if (events.some((e) => e.type === 'lifeChanged' && e.delta > 0)) play('heal');
  else if (types.has('cardsDrawn')) play('draw');
}
